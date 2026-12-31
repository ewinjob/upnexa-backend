import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';
import { connectDB } from './config/db.js';

const PORT = Number(process.env.PORT) || 5000;
const dbConnected = await connectDB();

if (!process.env.JWT_SECRET) {
  console.warn('[api] JWT_SECRET is missing from server/.env.');
}

if (!dbConnected && process.env.NODE_ENV === 'production') {
  console.error('[api] Database connection is required in production. Exiting.');
  process.exit(1);
}

const server = app.listen(PORT, () => {
  console.log(`[api] UpNexa API running at http://localhost:${PORT}`);
  console.log(`[api] Health check: http://localhost:${PORT}/api/health`);

  if (!dbConnected) {
    console.log(
      '[api] Setup mode: add a real MONGO_URI to server/.env, then restart to connect Atlas.'
    );
  }
});

async function shutdown(signal) {
  console.log(`\n[api] ${signal} received. Shutting down...`);

  server.close(async () => {
    await mongoose.connection.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
