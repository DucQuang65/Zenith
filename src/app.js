import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import routes from './routes/index.js';
import { ApiError } from './utils/ApiError.js';
import httpStatus from 'http-status';
import logger from './config/logger.js';

export function createApp() {
  const app = express();

  // Security HTTP headers
  app.use(helmet());

  // Parse JSON request body
  app.use(express.json());

  // Parse urlencoded request body
  app.use(express.urlencoded({ extended: true }));

  // Enable CORS
  app.use(cors());

  // v1 API routes
  app.use('/api/v1', routes);

  // Catch 404 and forward to error handler
  app.use((req, res, next) => {
    next(new ApiError(httpStatus.NOT_FOUND, 'API Route Not Found'));
  });

  // Error handling middleware
  app.use((err, req, res, next) => {
    let { statusCode, message } = err;
    
    if (!statusCode) {
      statusCode = httpStatus.INTERNAL_SERVER_ERROR;
      message = 'Internal Server Error';
      logger.error(err);
    }

    res.status(statusCode).json({
      success: false,
      code: statusCode,
      message: message,
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    });
  });

  return app;
}

const app = createApp();

export default app;
