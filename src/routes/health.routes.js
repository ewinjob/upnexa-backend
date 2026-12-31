import { Router } from 'express';
import mongoose from 'mongoose';

const router = Router();

const DB_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

router.get('/', (req, res) => {
  const database = DB_STATES[mongoose.connection.readyState] ?? 'unknown';

  res.json({
    status: database === 'connected' ? 'ok' : 'degraded',
    service: 'UpNexa API',
    database,
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
  });
});

export default router;
