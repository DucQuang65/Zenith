import quotaService from '../services/quota.service.js';
import { RESOURCE_WEIGHTS } from '../config/resources.js';
import httpStatus from 'http-status';
import { ApiError } from '../utils/ApiError.js';
import logger from '../config/logger.js';

export const quotaGuard = (taskType) => {
  return async (req, res, next) => {
    // 1. Check BYoK (Bring Your Own Key) via Header or Body
    const zenithKey = req.headers['x-zenith-key'] || req.body.byok?.apiKey;
    const provider = req.headers['x-zenith-provider'] || req.body.byok?.provider;

    if (zenithKey && provider) {
      req.isBYoK = true;
      req.byokConfig = { apiKey: zenithKey, provider };
      logger.info(`[QuotaGuard] BYoK bypass accepted for provider: ${provider}`);
      return next(); // Bypass system quota check
    }

    // 2. If no BYoK, check system resource limits
    if (!req.user) {
      return next(new ApiError(httpStatus.UNAUTHORIZED, 'Auth required for system quota'));
    }

    const weight = RESOURCE_WEIGHTS[taskType] || 1;
    
    try {
      // Call service to check and "reserve" quota (minimum predicted cost)
      const canProceed = await quotaService.consumeResource(req.user, weight);
      if (!canProceed.success) {
        throw new ApiError(httpStatus.TOO_MANY_REQUESTS, 'System quota exceeded. Use x-zenith-key to bypass.');
      }
      
      logger.info(`[QuotaGuard] System Quota verified. Required: ${weight} units.`);
      next();
    } catch (error) {
      next(error);
    }
  };
};
