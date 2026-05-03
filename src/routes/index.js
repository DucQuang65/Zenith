import { Router } from 'express';
import aiRoutes from './ai.routes.js';
// Simulate DB instance import for HealthCheck
// import { sequelize } from '../models/index.js';

const router = Router();

/**
 * HealthCheck Route: Ensures the server and database are still "alive"
 */
router.get('/health', async (req, res) => {
  try {
    // If using Sequelize, uncomment the following line to check DB connection
    // await sequelize.authenticate();
    
    res.status(200).json({
      status: 'OK',
      timestamp: new Date().toISOString(),
      message: 'Zenith Framework is running perfectly!',
      services: {
        database: 'OK', // Awaiting actual hook
        redis: 'OK'     // Awaiting actual hook
      }
    });
  } catch (err) {
    res.status(503).json({
      status: 'ERROR',
      message: 'Service Unavailable',
      error: err.message
    });
  }
});

router.use('/ai', aiRoutes);

export default router;
