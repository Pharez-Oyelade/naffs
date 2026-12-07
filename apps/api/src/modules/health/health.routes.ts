import { Router, type IRouter } from 'express';
import { getDbHealthStatus } from '../../config/db.js';

export function createHealthRouter(): IRouter {
  const router = Router();

  router.get('/health', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      status: 'ok',
      service: 'naffs-api',
      db: getDbHealthStatus(),
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      requestId: req.requestId,
    });
  });

  return router;
}
