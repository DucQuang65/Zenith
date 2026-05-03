import 'dotenv/config';
import app from './app.js';
import logger from './config/logger.js';
import { pathToFileURL } from 'url';

const PORT = process.env.PORT || 3000;

let server = null;

export const startServer = async () => {
  if (server) {
    return server;
  }

  try {
    // If using a DB, we would test the connection here before starting the web server
    // await sequelize.authenticate();
    // logger.info('Connected to Database successfully');

    await new Promise((resolve, reject) => {
      server = app.listen(PORT, () => {
        logger.info(`[Zenith] Server is running on port ${PORT}`);
        logger.info(`[Zenith] Environment: ${process.env.NODE_ENV || 'development'}`);
        logger.info(`[Zenith] HealthCheck: http://localhost:${PORT}/api/v1/health`);
        resolve();
      });

      server.on('error', reject);
    });

    return server;
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

export const stopServer = async () => {
  if (!server) {
    return;
  }

  await new Promise((resolve) => {
    server.close(() => {
      logger.info('Server closed');
      resolve();
    });
  });

  server = null;
};

// Handle graceful shutdown signals
const exitHandler = async () => {
  try {
    await stopServer();
  } finally {
    process.exit(1);
  }
};

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  exitHandler();
});

process.on('unhandledRejection', (error) => {
  logger.error('Unhandled Rejection:', error);
  exitHandler();
});

process.on('SIGTERM', () => {
  logger.info('SIGTERM received');
  stopServer();
});

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  startServer();
}
