import Product from '../models/Product.js';
import Order from '../models/Order.js';
import { CATEGORIES } from '../constants/catalog.js';
import { makeSlug } from '../utils/slug.js';
import { saveImage, deleteImage } from '../utils/imageStorage.js';

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function parseUpgrades(raw) {
  let list = raw;

  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return { error: 'Upgrades data is invalid. Please try again.' };
    }
  }

  if (!Array.isArray(list)) {
    return { error: 'Add at least one upgrade.' };
  }

  const cleaned = list
    .slice(0, 10)
    .map((item) => ({
      title: clean(item?.title),
      detail: clean(item?.detail),
    }))
    .filter((item) => item.title || item.detail);

  if (cleaned.length === 0) {
    return { error: 'Add at least one upgrade.' };
  }

  if (cleaned.some((item) => !item.title || !item.detail)) {
    return {
      error: 'Each upgrade needs both a short title and an explanation.',
    };
  }

  return { upgrades: cleaned };
}

function parseProductPayload(body) {
  const title = clean(body.title);
  const tagline = clean(body.tagline);
  const description = clean(body.description);
  const category = clean(body.category);
  const baseProduct = clean(body.baseProduct);
  const price = Number(body.price);
  const stock = Number(body.stock);
  const rawCompare = body.compareAtPrice;

  if (title.length < 3) {
    return { error: 'Product title must be at least 3 characters.' };
  }

  if (tagline.length < 8) {
    return { error: 'Please write a short tagline (at least 8 characters).' };
  }

  if (description.length < 20) {
    return { error: 'Description must be at least 20 characters.' };
  }

  if (!CATEGORIES.includes(category)) {
    return { error: 'Please choose a valid category.' };
  }

  if (baseProduct.length < 3) {
    return { error: 'Please describe the base product.' };
  }

  const upgradesResult = parseUpgrades(body.upgrades);
  if (upgradesResult.error) {
    return { error: upgradesResult.error };
  }

  if (!Number.isFinite(price) || price < 1) {
    return { error: 'Price must be at least ₹1.' };
  }

  if (!Number.isInteger(stock) || stock < 0) {
    return { error: 'Stock must be a whole number of 0 or more.' };
  }

  let compareAtPrice = null;
  if (rawCompare !== undefined && rawCompare !== null && String(rawCompare).trim() !== '') {
    const parsedCompare = Number(rawCompare);
    if (!Number.isFinite(parsedCompare) || parsedCompare < 0) {
      return { error: 'Compare-at price must be a valid amount.' };
    }
    if (parsedCompare > 0 && parsedCompare <= price) {
      return { error: 'Compare-at price should be higher than the selling price.' };
    }
    compareAtPrice = parsedCompare > 0 ? parsedCompare : null;
  }

  return {
    values: {
      title,
      tagline,
      description,
      category,
      baseProduct,
      upgrades: upgradesResult.upgrades,
      price,
      compareAtPrice,
      stock,
    },
  };
}

export async function listSellerProducts(req, res) {
  const products = await Product.find({ seller: req.user._id })
    .sort({ createdAt: -1 })
    .lean();

  res.json({ products });
}

export async function getSellerProduct(req, res) {
  const product = await Product.findOne({
    _id: req.params.id,
    seller: req.user._id,
  }).lean();

  if (!product) {
    return res.status(404).json({ message: 'Product not found.' });
  }

  res.json({ product });
}

export async function createProduct(req, res) {
  const parsed = parseProductPayload(req.body);

  if (parsed.error) {
    return res.status(400).json({ message: parsed.error });
  }

  if (!req.file) {
    return res.status(400).json({ message: 'Please upload a cover image.' });
  }

  const image = await saveImage(req.file);

  try {
    const product = await Product.create({
      ...parsed.values,
      slug: makeSlug(parsed.values.title),
      image,
      seller: req.user._id,
      status: 'pending',
    });

    res.status(201).json({
      message: 'Product submitted for admin approval.',
      product,
    });
  } catch (error) {
    await deleteImage(image.publicId);
    throw error;
  }
}

export async function updateProduct(req, res) {
  const product = await Product.findOne({
    _id: req.params.id,
    seller: req.user._id,
  });

  if (!product) {
    return res.status(404).json({ message: 'Product not found.' });
  }

  const parsed = parseProductPayload(req.body);

  if (parsed.error) {
    return res.status(400).json({ message: parsed.error });
  }

  let uploadedImage = null;
  const oldPublicId = product.image?.publicId || '';
  let nextImage = product.image;

  if (req.file) {
    uploadedImage = await saveImage(req.file);
    nextImage = uploadedImage;
  }

  try {
    Object.assign(product, parsed.values);
    product.image = nextImage;
    product.status = 'pending';
    product.rejectionReason = '';
    await product.save();

    if (uploadedImage && oldPublicId) {
      await deleteImage(oldPublicId);
    }

    res.json({
      message: 'Product updated and sent for approval again.',
      product,
    });
  } catch (error) {
    if (uploadedImage) {
      await deleteImage(uploadedImage.publicId);
    }
    throw error;
  }
}

export async function deleteProduct(req, res) {
  const product = await Product.findOne({
    _id: req.params.id,
    seller: req.user._id,
  });

  if (!product) {
    return res.status(404).json({ message: 'Product not found.' });
  }

  await deleteImage(product.image?.publicId);
  await product.deleteOne();

  res.json({ message: 'Product deleted.' });
}

export async function getSellerOrders(req, res) {
  const sellerId = String(req.user._id);
  const orders = await Order.find({ 'items.seller': req.user._id })
    .populate('customer', 'name email')
    .sort({ createdAt: -1 })
    .lean();

  const sales = orders
    .map((order) => {
      const items = order.items.filter(
        (item) => String(item.seller) === sellerId
      );
      const units = items.reduce((sum, item) => sum + item.quantity, 0);
      const total = items.reduce(
        (sum, item) => sum + item.unitPrice * item.quantity,
        0
      );

      return {
        _id: order._id,
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        orderStatus: order.orderStatus,
        customer: order.customer
          ? { name: order.customer.name, email: order.customer.email }
          : null,
        shipping: order.shipping,
        items,
        units,
        total,
      };
    })
    .filter((order) => order.items.length > 0);

  res.json({ orders: sales });
}

export async function getSellerDashboard(req, res) {
  const sellerId = String(req.user._id);

  const [statusRows, orders] = await Promise.all([
    Product.aggregate([
      { $match: { seller: req.user._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Order.find({ 'items.seller': req.user._id })
      .populate('customer', 'name')
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const statusCounts = { pending: 0, approved: 0, rejected: 0 };
  statusRows.forEach((row) => {
    if (row._id in statusCounts) statusCounts[row._id] = row.count;
  });

  let revenue = 0;
  let unitsSold = 0;
  const saleOrderIds = new Set();
  const recentSales = [];

  orders.forEach((order) => {
    const items = order.items.filter(
      (item) => String(item.seller) === sellerId
    );

    if (order.orderStatus !== 'cancelled') {
      items.forEach((item) => {
        revenue += item.unitPrice * item.quantity;
        unitsSold += item.quantity;
      });
      saleOrderIds.add(String(order._id));
    }

    items.forEach((item) => {
      recentSales.push({
        orderId: order._id,
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        orderStatus: order.orderStatus,
        customerName:
          order.customer?.name || order.shipping?.name || 'Customer',
        title: item.title,
        quantity: item.quantity,
        lineTotal: item.unitPrice * item.quantity,
      });
    });
  });

  recentSales.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  res.json({
    stats: {
      totalProducts:
        statusCounts.pending + statusCounts.approved + statusCounts.rejected,
      approvedProducts: statusCounts.approved,
      pendingProducts: statusCounts.pending,
      rejectedProducts: statusCounts.rejected,
      totalSalesOrders: saleOrderIds.size,
      unitsSold,
      revenue,
    },
    recentSales: recentSales.slice(0, 6),
  });
}
