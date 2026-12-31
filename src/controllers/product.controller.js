import Product from '../models/Product.js';
import User from '../models/User.js';
import { CATEGORIES } from '../constants/catalog.js';

const PUBLIC_FIELDS =
  'title slug tagline description category baseProduct upgrades price compareAtPrice stock image seller status createdAt';

const SORT_OPTIONS = {
  newest: { createdAt: -1 },
  'price-asc': { price: 1 },
  'price-desc': { price: -1 },
  'name-asc': { title: 1 },
};

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getActiveSellerIds() {
  return User.find({ role: 'seller', status: 'active' }).distinct('_id');
}

export async function listProducts(req, res) {
  const search = String(req.query.search || '').trim().slice(0, 80);
  const category = String(req.query.category || '').trim();
  const sort = SORT_OPTIONS[req.query.sort] ? req.query.sort : 'newest';
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    24,
    Math.max(1, Number.parseInt(req.query.limit, 10) || 8)
  );

  const sellerIds = await getActiveSellerIds();
  const filter = {
    status: 'approved',
    seller: { $in: sellerIds },
  };

  if (CATEGORIES.includes(category)) {
    filter.category = category;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { title: regex },
      { tagline: regex },
      { baseProduct: regex },
      { category: regex },
    ];
  }

  const [total, products] = await Promise.all([
    Product.countDocuments(filter),
    Product.find(filter)
      .select(PUBLIC_FIELDS)
      .populate('seller', 'name shopName')
      .sort(SORT_OPTIONS[sort])
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
  ]);

  res.json({
    products,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    total,
  });
}

export async function getProductBySlug(req, res) {
  const sellerIds = await getActiveSellerIds();

  const product = await Product.findOne({
    slug: req.params.slug,
    status: 'approved',
    seller: { $in: sellerIds },
  })
    .select(PUBLIC_FIELDS)
    .populate('seller', 'name shopName')
    .lean();

  if (!product) {
    return res.status(404).json({ message: 'Product not found.' });
  }

  res.json({ product });
}
