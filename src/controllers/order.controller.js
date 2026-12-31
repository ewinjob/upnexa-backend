import crypto from 'node:crypto';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import {
  FREE_SHIPPING_THRESHOLD,
  SHIPPING_FEE,
} from '../constants/catalog.js';
import { makeOrderNumber } from '../utils/orderNumber.js';
import { restoreOrderStock } from '../utils/orderHelpers.js';

const PINCODE_PATTERN = /^\d{6}$/;
const PHONE_PATTERN = /^[0-9+\-\s]{10,15}$/;

// Test card numbers that always decline in the simulated Stripe-style gateway.
const DECLINED_TEST_CARDS = {
  '4000000000000002': 'Your card was declined.',
  '4000000000009995': 'Your card has insufficient funds.',
};

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function luhnValid(digits) {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let value = Number(digits[i]);
    if (double) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
    double = !double;
  }
  return sum % 10 === 0;
}

function detectCardBrand(digits) {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  if (/^(60|65|81|82|508)/.test(digits)) return 'RuPay';
  if (/^6/.test(digits)) return 'Discover';
  return 'Card';
}

// Simulated Stripe-style payment: the card is validated like a real checkout
// (Luhn, expiry, CVC) and the test numbers above are declined, but no money
// moves and no Stripe keys are needed.
function parsePayment(raw) {
  const payment = raw && typeof raw === 'object' ? raw : {};
  const method = clean(payment.method) || 'demo';

  if (method === 'demo') {
    return { payment: { paymentMethod: 'demo', paymentStatus: 'demo_paid' } };
  }

  if (method === 'cod') {
    return { payment: { paymentMethod: 'cod', paymentStatus: 'pending' } };
  }

  if (method !== 'card') {
    return { status: 400, error: 'Please choose a valid payment method.' };
  }

  const cardName = clean(payment.cardName);
  const digits = clean(String(payment.cardNumber ?? '')).replace(/[\s-]/g, '');
  const expiry = clean(payment.expiry);
  const cvc = clean(payment.cvc);

  if (cardName.length < 2) {
    return { error: 'Please enter the name on your card.' };
  }

  if (!/^\d{12,19}$/.test(digits) || !luhnValid(digits)) {
    return { error: 'Your card number is invalid.' };
  }

  const expiryMatch = expiry.match(/^(\d{1,2})\s*\/\s*(\d{2})$/);
  if (!expiryMatch) {
    return { error: 'Enter the card expiry date as MM/YY.' };
  }
  const month = Number(expiryMatch[1]);
  const year = 2000 + Number(expiryMatch[2]);
  if (month < 1 || month > 12) {
    return { error: 'The expiry month must be between 01 and 12.' };
  }
  if (new Date(year, month, 0, 23, 59, 59) < new Date()) {
    return { error: 'This card appears to be expired.' };
  }

  if (!/^\d{3,4}$/.test(cvc)) {
    return { error: 'Enter the 3-digit security code from your card.' };
  }

  const decline = DECLINED_TEST_CARDS[digits];
  if (decline) {
    return { status: 402, error: decline };
  }

  return {
    payment: {
      paymentMethod: 'card',
      paymentStatus: 'paid',
      paymentRef: `pi_${crypto.randomBytes(12).toString('hex')}`,
      cardBrand: detectCardBrand(digits),
      cardLast4: digits.slice(-4),
    },
  };
}

function parseShipping(raw) {
  const shipping = raw && typeof raw === 'object' ? raw : {};
  const cleaned = {
    name: clean(shipping.name),
    phone: clean(shipping.phone),
    address: clean(shipping.address),
    city: clean(shipping.city),
    state: clean(shipping.state),
    pincode: clean(shipping.pincode),
  };

  if (cleaned.name.length < 2) {
    return { error: 'Please enter the recipient’s full name.' };
  }
  if (!PHONE_PATTERN.test(cleaned.phone)) {
    return { error: 'Please enter a valid phone number.' };
  }
  if (cleaned.address.length < 10) {
    return { error: 'Please enter a complete street address.' };
  }
  if (cleaned.city.length < 2 || cleaned.state.length < 2) {
    return { error: 'Please enter your city and state.' };
  }
  if (!PINCODE_PATTERN.test(cleaned.pincode)) {
    return { error: 'Please enter a valid 6-digit pincode.' };
  }

  return { shipping: cleaned };
}

function parseItems(raw) {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { error: 'Your cart is empty.' };
  }

  const merged = new Map();

  for (const entry of raw.slice(0, 50)) {
    const productId = clean(entry?.productId || entry?.product);
    const quantity = Number(entry?.quantity);

    if (!productId) {
      return { error: 'One of the cart items is invalid.' };
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return { error: 'Item quantity must be between 1 and 99.' };
    }

    merged.set(productId, (merged.get(productId) || 0) + quantity);
  }

  return {
    items: Array.from(merged.entries()).map(([productId, quantity]) => ({
      productId,
      quantity,
    })),
  };
}

export async function createOrder(req, res) {
  if (req.user.role !== 'customer') {
    return res
      .status(403)
      .json({ message: 'Only customer accounts can place orders.' });
  }

  const shippingResult = parseShipping(req.body.shipping);
  if (shippingResult.error) {
    return res.status(400).json({ message: shippingResult.error });
  }

  const itemsResult = parseItems(req.body.items);
  if (itemsResult.error) {
    return res.status(400).json({ message: itemsResult.error });
  }

  // Validate (or decline) the payment before any stock is reserved.
  const paymentResult = parsePayment(req.body.payment);
  if (paymentResult.error) {
    return res
      .status(paymentResult.status || 400)
      .json({ message: paymentResult.error });
  }

  const reserved = [];

  try {
    const orderItems = [];

    for (const line of itemsResult.items) {
      const product = await Product.findOne({
        _id: line.productId,
        status: 'approved',
      }).populate('seller', 'role status');

      if (!product || !product.seller || product.seller.status !== 'active') {
        throw fail(400, 'One of the products in your cart is no longer available.');
      }

      if (product.stock < line.quantity) {
        throw fail(
          409,
          `Only ${product.stock} unit(s) of "${product.title}" are left.`
        );
      }

      const updated = await Product.findOneAndUpdate(
        {
          _id: product._id,
          status: 'approved',
          stock: { $gte: line.quantity },
        },
        { $inc: { stock: -line.quantity } },
        { new: true }
      );

      if (!updated) {
        throw fail(
          409,
          `"${product.title}" just went out of stock. Please update your cart.`
        );
      }

      reserved.push({ productId: product._id, quantity: line.quantity });

      orderItems.push({
        product: product._id,
        seller: product.seller._id,
        title: product.title,
        imageUrl: product.image?.url || '',
        unitPrice: product.price,
        quantity: line.quantity,
      });
    }

    const itemsTotal = orderItems.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );
    const shippingFee =
      itemsTotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;

    const order = await Order.create({
      orderNumber: makeOrderNumber(),
      customer: req.user._id,
      shipping: shippingResult.shipping,
      items: orderItems,
      itemsTotal,
      shippingFee,
      total: itemsTotal + shippingFee,
      ...paymentResult.payment,
    });

    res.status(201).json({
      message: 'Order placed successfully.',
      order,
    });
  } catch (error) {
    if (reserved.length > 0) {
      await Promise.all(
        reserved.map((entry) =>
          Product.updateOne(
            { _id: entry.productId },
            { $inc: { stock: entry.quantity } }
          )
        )
      );
    }
    throw error;
  }
}

export async function getMyOrders(req, res) {
  const orders = await Order.find({ customer: req.user._id })
    .sort({ createdAt: -1 })
    .lean();

  res.json({ orders });
}

export async function getMyOrderByNumber(req, res) {
  const order = await Order.findOne({
    orderNumber: req.params.orderNumber,
    customer: req.user._id,
  }).lean();

  if (!order) {
    return res.status(404).json({ message: 'Order not found.' });
  }

  res.json({ order });
}

export async function cancelMyOrder(req, res) {
  const order = await Order.findOne({
    _id: req.params.id,
    customer: req.user._id,
  });

  if (!order) {
    return res.status(404).json({ message: 'Order not found.' });
  }

  if (order.orderStatus !== 'placed') {
    return res.status(400).json({
      message: 'This order can only be cancelled while it is still being prepared.',
    });
  }

  await restoreOrderStock(order);
  order.orderStatus = 'cancelled';
  await order.save();

  res.json({
    message: 'Order cancelled and stock restored.',
    order,
  });
}
