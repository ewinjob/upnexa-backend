import mongoose from 'mongoose';
import { CATEGORIES } from '../constants/catalog.js';

const upgradeSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Every upgrade needs a short title.'],
      trim: true,
      maxlength: [80, 'Upgrade title is too long.'],
    },
    detail: {
      type: String,
      required: [true, 'Every upgrade needs a short explanation.'],
      trim: true,
      maxlength: [240, 'Upgrade detail is too long.'],
    },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Product title is required.'],
      trim: true,
      maxlength: [100, 'Product title is too long.'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    tagline: {
      type: String,
      required: [true, 'A short tagline is required.'],
      trim: true,
      maxlength: [160, 'Tagline is too long.'],
    },
    description: {
      type: String,
      required: [true, 'Description is required.'],
      trim: true,
      maxlength: [2000, 'Description is too long.'],
    },
    category: {
      type: String,
      required: [true, 'Category is required.'],
      enum: {
        values: CATEGORIES,
        message: 'Please choose a valid category.',
      },
    },
    baseProduct: {
      type: String,
      required: [true, 'Tell customers what the base product was.'],
      trim: true,
      maxlength: [120, 'Base product text is too long.'],
    },
    upgrades: {
      type: [upgradeSchema],
      validate: {
        validator: (value) => Array.isArray(value) && value.length > 0,
        message: 'Add at least one upgrade.',
      },
    },
    price: {
      type: Number,
      required: [true, 'Price is required.'],
      min: [1, 'Price must be at least ₹1.'],
      max: [10000000, 'Price is too high.'],
    },
    compareAtPrice: {
      type: Number,
      default: null,
      min: [0, 'Compare-at price cannot be negative.'],
    },
    stock: {
      type: Number,
      required: [true, 'Stock is required.'],
      min: [0, 'Stock cannot be negative.'],
      max: [100000, 'Stock is too high.'],
      default: 0,
    },
    image: {
      url: {
        type: String,
        required: [true, 'A cover image is required.'],
      },
      publicId: {
        type: String,
        default: '',
      },
    },
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: [400, 'Rejection reason is too long.'],
      default: '',
    },
  },
  { timestamps: true }
);

productSchema.index({ status: 1, category: 1, createdAt: -1 });
productSchema.index({ seller: 1, createdAt: -1 });

const Product = mongoose.model('Product', productSchema);

export default Product;
