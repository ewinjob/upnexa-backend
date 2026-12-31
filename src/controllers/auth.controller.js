import crypto from 'node:crypto';
import User from '../models/User.js';
import { signToken } from '../utils/token.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export async function register(req, res) {
  const name = clean(req.body.name);
  const email = clean(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const role = clean(req.body.role) || 'customer';
  const shopName = clean(req.body.shopName);
  const phone = clean(req.body.phone);

  if (role === 'admin') {
    return res
      .status(403)
      .json({ message: 'Admin accounts cannot be created from registration.' });
  }

  if (!['customer', 'seller'].includes(role)) {
    return res
      .status(400)
      .json({ message: 'Please choose either a customer or seller account.' });
  }

  if (name.length < 2) {
    return res.status(400).json({ message: 'Please enter your full name.' });
  }

  if (!EMAIL_PATTERN.test(email)) {
    return res.status(400).json({ message: 'Please enter a valid email address.' });
  }

  if (password.length < 8) {
    return res
      .status(400)
      .json({ message: 'Password must be at least 8 characters long.' });
  }

  if (role === 'seller' && shopName.length < 2) {
    return res
      .status(400)
      .json({ message: 'Please enter a shop name for your seller account.' });
  }

  const existing = await User.findOne({ email });
  if (existing) {
    return res
      .status(409)
      .json({ message: 'An account with this email already exists.' });
  }

  const user = await User.create({
    name,
    email,
    password,
    role,
    shopName: role === 'seller' ? shopName : '',
    phone,
  });

  const token = signToken(user);

  res.status(201).json({
    message: 'Account created successfully.',
    token,
    user: user.toJSON(),
  });
}

export async function login(req, res) {
  const email = clean(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    return res
      .status(400)
      .json({ message: 'Please enter your email and password.' });
  }

  const user = await User.findOne({ email }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).json({ message: 'Incorrect email or password.' });
  }

  if (user.status === 'suspended') {
    return res.status(403).json({
      message: 'This account has been suspended. Please contact support.',
    });
  }

  res.json({
    message: 'Welcome back.',
    token: signToken(user),
    user: user.toJSON(),
  });
}

// Simulated Google sign-in for the college demo: the client sends the profile
// picked from the demo account chooser, we match or create the user and issue
// the same JWT as password login. No real Google OAuth credentials are used.
export async function googleAuth(req, res) {
  const name = clean(req.body.name);
  const email = clean(req.body.email).toLowerCase();

  if (name.length < 2) {
    return res
      .status(400)
      .json({ message: 'Please provide the name on your Google account.' });
  }

  if (!EMAIL_PATTERN.test(email)) {
    return res.status(400).json({ message: 'Please enter a valid Google email address.' });
  }

  let user = await User.findOne({ email });

  if (user) {
    if (user.status === 'suspended') {
      return res.status(403).json({
        message: 'This account has been suspended. Please contact support.',
      });
    }
  } else {
    user = await User.create({
      name,
      email,
      password: crypto.randomBytes(24).toString('hex'),
      role: 'customer',
      authProvider: 'google',
    });
  }

  res.json({
    message: 'Signed in with Google.',
    token: signToken(user),
    user: user.toJSON(),
  });
}

export async function getMe(req, res) {
  res.json({ user: req.user.toJSON() });
}
