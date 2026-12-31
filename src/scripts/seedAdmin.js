import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { connectDB } from '../config/db.js';

const name = process.env.ADMIN_NAME?.trim() || 'UpNexa Admin';
const email = (process.env.ADMIN_EMAIL || 'admin@upnexa.com').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || '';

async function seedAdmin() {
  if (password.length < 8) {
    throw new Error('Set ADMIN_PASSWORD (8+ characters) in server/.env first.');
  }

  const connected = await connectDB();
  if (!connected) {
    throw new Error('Could not connect to MongoDB Atlas. Check MONGO_URI.');
  }

  const existing = await User.findOne({ email }).select('+password');

  if (existing) {
    existing.name = name;
    existing.role = 'admin';
    existing.status = 'active';
    existing.password = password;
    await existing.save();
    console.log(`[seed] Admin account updated: ${email}`);
  } else {
    await User.create({
      name,
      email,
      password,
      role: 'admin',
      status: 'active',
    });
    console.log(`[seed] Admin account created: ${email}`);
  }
}

try {
  await seedAdmin();
  await mongoose.connection.close();
  process.exit(0);
} catch (error) {
  console.error(`[seed] ${error.message}`);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
}
