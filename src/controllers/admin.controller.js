import Product from '../models/Product.js';
import User from '../models/User.js';
import Order from '../models/Order.js';
import {
  ORDER_STATUSES,
  PRODUCT_STATUSES,
} from '../constants/catalog.js';
import { restoreOrderStock } from '../utils/orderHelpers.js';

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const NEXT_ORDER_STATUSES = {
  placed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

export async function getAdminDashboard(req, res) {
  const [
    totalSellers,
    activeSellers,
    totalCustomers,
    pendingProducts,
    approvedProducts,
    totalOrders,
    revenueOrders,
    recentOrders,
  ] = await Promise.all([
    User.countDocuments({ role: 'seller' }),
    User.countDocuments({ role: 'seller', status: 'active' }),
    User.countDocuments({ role: 'customer' }),
    Product.countDocuments({ status: 'pending' }),
    Product.countDocuments({ status: 'approved' }),
    Order.countDocuments({}),
    Order.find({ orderStatus: { $ne: 'cancelled' } }).select('total').lean(),
    Order.find()
      .populate('customer', 'name email')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const revenue = revenueOrders.reduce((sum, order) => sum + order.total, 0);

  res.json({
    stats: {
      totalSellers,
      activeSellers,
      totalCustomers,
      pendingProducts,
      approvedProducts,
      totalOrders,
      revenue,
    },
    recentOrders,
  });
}

export async function listAdminProducts(req, res) {
  const status = clean(req.query.status);
  const search = clean(req.query.search).slice(0, 80);

  const baseMatch = {};
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    baseMatch.$or = [
      { title: regex },
      { baseProduct: regex },
      { category: regex },
    ];
  }

  const [countRows, products] = await Promise.all([
    Product.aggregate([
      { $match: baseMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Product.find({
      ...baseMatch,
      ...(PRODUCT_STATUSES.includes(status) ? { status } : {}),
    })
      .populate('seller', 'name shopName email status')
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const counts = { all: 0, pending: 0, approved: 0, rejected: 0 };
  countRows.forEach((row) => {
    if (row._id in counts) counts[row._id] = row.count;
    counts.all += row.count;
  });

  res.json({ products, counts });
}

export async function updateProductStatus(req, res) {
  const status = clean(req.body.status);
  const rejectionReason = clean(req.body.rejectionReason);

  if (!['approved', 'rejected'].includes(status)) {
    return res
      .status(400)
      .json({ message: 'Status must be either approved or rejected.' });
  }

  if (status === 'rejected' && rejectionReason.length < 3) {
    return res.status(400).json({
      message: 'Please give the seller a short reason for rejecting the product.',
    });
  }

  const product = await Product.findById(req.params.id);

  if (!product) {
    return res.status(404).json({ message: 'Product not found.' });
  }

  product.status = status;
  product.rejectionReason = status === 'rejected' ? rejectionReason : '';
  await product.save();

  res.json({
    message:
      status === 'approved'
        ? 'Product approved and published to the shop.'
        : 'Product rejected with feedback for the seller.',
    product,
  });
}

export async function listSellers(req, res) {
  const sellers = await User.find({ role: 'seller' })
    .select('-__v')
    .sort({ createdAt: -1 })
    .lean();

  const sellerIds = sellers.map((seller) => seller._id);

  const [productStats, orderStats] = await Promise.all([
    Product.aggregate([
      { $match: { seller: { $in: sellerIds } } },
      {
        $group: {
          _id: '$seller',
          total: { $sum: 1 },
          approved: {
            $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] },
          },
          pending: {
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] },
          },
        },
      },
    ]),
    Order.aggregate([
      {
        $match: {
          orderStatus: { $ne: 'cancelled' },
          'items.seller': { $in: sellerIds },
        },
      },
      { $unwind: '$items' },
      { $match: { 'items.seller': { $in: sellerIds } } },
      {
        $group: {
          _id: '$items.seller',
          orders: { $addToSet: '$_id' },
          units: { $sum: '$items.quantity' },
          revenue: {
            $sum: { $multiply: ['$items.unitPrice', '$items.quantity'] },
          },
        },
      },
      {
        $project: {
          orders: { $size: '$orders' },
          units: 1,
          revenue: 1,
        },
      },
    ]),
  ]);

  const productsById = new Map(productStats.map((row) => [String(row._id), row]));
  const ordersById = new Map(orderStats.map((row) => [String(row._id), row]));

  const result = sellers.map((seller) => {
    const productRow = productsById.get(String(seller._id)) || {};
    const orderRow = ordersById.get(String(seller._id)) || {};

    return {
      ...seller,
      productCount: productRow.total || 0,
      approvedCount: productRow.approved || 0,
      pendingCount: productRow.pending || 0,
      ordersCount: orderRow.orders || 0,
      unitsSold: orderRow.units || 0,
      revenue: orderRow.revenue || 0,
    };
  });

  res.json({ sellers: result });
}

export async function updateSellerStatus(req, res) {
  const status = clean(req.body.status);

  if (!['active', 'suspended'].includes(status)) {
    return res
      .status(400)
      .json({ message: 'Seller status must be active or suspended.' });
  }

  const seller = await User.findOne({ _id: req.params.id, role: 'seller' });

  if (!seller) {
    return res.status(404).json({ message: 'Seller not found.' });
  }

  seller.status = status;
  await seller.save();

  res.json({
    message:
      status === 'suspended'
        ? 'Seller suspended. Their products are now hidden from the shop.'
        : 'Seller reactivated. Their approved products are visible again.',
    seller: seller.toJSON(),
  });
}

export async function listOrders(req, res) {
  const status = clean(req.query.status);
  const search = clean(req.query.search).slice(0, 80);

  const filter = {};
  if (ORDER_STATUSES.includes(status)) {
    filter.orderStatus = status;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { orderNumber: regex },
      { 'shipping.name': regex },
      { 'shipping.phone': regex },
    ];
  }

  const orders = await Order.find(filter)
    .populate('customer', 'name email')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ orders });
}

export async function updateOrderStatus(req, res) {
  const nextStatus = clean(req.body.orderStatus);

  if (!ORDER_STATUSES.includes(nextStatus)) {
    return res.status(400).json({ message: 'Please choose a valid order status.' });
  }

  const order = await Order.findById(req.params.id);

  if (!order) {
    return res.status(404).json({ message: 'Order not found.' });
  }

  const allowedNext = NEXT_ORDER_STATUSES[order.orderStatus] || [];

  if (!allowedNext.includes(nextStatus)) {
    return res.status(400).json({
      message: `An order marked "${order.orderStatus}" cannot be changed to "${nextStatus}".`,
    });
  }

  if (nextStatus === 'cancelled') {
    await restoreOrderStock(order);
  }

  if (nextStatus === 'delivered' && order.paymentMethod === 'cod') {
    order.paymentStatus = 'paid';
  }

  order.orderStatus = nextStatus;
  await order.save();

  res.json({
    message:
      nextStatus === 'cancelled'
        ? 'Order cancelled and stock restored.'
        : order.paymentMethod === 'cod' && nextStatus === 'delivered'
          ? 'Order delivered and marked as paid.'
          : `Order marked as ${nextStatus}.`,
    order,
  });
}
