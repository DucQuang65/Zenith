import { ApiError } from '../utils/ApiError.js';
import httpStatus from 'http-status';

class QuotaService {
  constructor() {
    // Lightweight fallback for environments where ORM relations are not wired yet.
    this.inMemoryQuotas = new Map();
  }

  _getFallbackQuota(userId) {
    if (!this.inMemoryQuotas.has(userId)) {
      this.inMemoryQuotas.set(userId, {
        resourceLimit: 1000,
        resourceUsed: 0,
      });
    }
    return this.inMemoryQuotas.get(userId);
  }

  /**
   * Check and consume resources
   * @param {Object} user - User object
   * @param {Number} complexityScore - Task complexity (default is 1)
   * @param {String} bypassKey - Optional BYoK bypass key
   */
  async consumeResource(user, complexityScore = 1, bypassKey = null) {
    // 1. BYoK Logic: If the user provides their own Key, do not consume system quota
    if (bypassKey) {
      return { success: true, mode: 'BYoK' };
    }

    if (!user?.id) {
      throw new ApiError(httpStatus.UNAUTHORIZED, 'User context is required for quota check.');
    }

    // If the user object has actual ORM methods (sequelize)
    if (typeof user.getQuota === 'function' && typeof user.sequelize !== 'undefined') {
      const quota = await user.getQuota();
      
      if (quota.resourceUsed + complexityScore > quota.resourceLimit) {
        throw new ApiError(httpStatus.TOO_MANY_REQUESTS, 'Resource quota exceeded. Please use your own API Key.');
      }
      
      // Use atomic increment at the DB level to handle high concurrency
      await quota.increment('resourceUsed', { by: complexityScore });
      await quota.reload(); // fetch the latest value after increment
      
      return { success: true, mode: 'SystemKey', remaining: quota.resourceLimit - quota.resourceUsed };
    } 
    
    // Fallback to in-memory quota (for non-persistent environments or lightweight testing)
    const quota = this._getFallbackQuota(user.id);
    
    if (quota.resourceUsed + complexityScore > quota.resourceLimit) {
      throw new ApiError(httpStatus.TOO_MANY_REQUESTS, 'Resource quota exceeded. Please use your own API Key.');
    }

    // Since Node.js is single-threaded, synchronous operations on this in-memory object 
    // are not subject to OS-level race conditions. However, to prevent logical race conditions 
    // if await calls are introduced, we increment directly.
    quota.resourceUsed += complexityScore;
    
    return { success: true, mode: 'SystemKey', remaining: quota.resourceLimit - quota.resourceUsed };
  }
}

export default new QuotaService();
