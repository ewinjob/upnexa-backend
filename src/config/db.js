import mongoose from 'mongoose';

const PLACEHOLDER_PATTERN = /<username>|<password>|<cluster-host>/;

export async function connectDB() {
  const uri = process.env.MONGO_URI?.trim();

  if (!uri || PLACEHOLDER_PATTERN.test(uri)) {
    console.warn(
      '[db] MONGO_URI is not configured yet. Add your MongoDB Atlas connection string to server/.env.'
    );
    return false;
  }

  try {
    const connection = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
    });

    console.log(`[db] MongoDB connected: ${connection.connection.host}`);
    return true;
  } catch (error) {
    console.error(`[db] MongoDB connection failed: ${error.message}`);
    return false;
  }
}
