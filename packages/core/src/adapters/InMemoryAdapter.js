import { IQuotaAdapter } from './IQuotaAdapter.js';

/**
 * InMemoryAdapter — Zero-dependency default adapter.
 *
 * Stores quota state in-process memory. Suitable for:
 *   - Development and local testing
 *   - Single-instance deployments without persistence requirements
 *   - Evaluating Zenith before wiring a real database
 *
 * ⚠ Not suitable for multi-instance (clustered) deployments,
 *   as each process maintains its own independent quota store.
 *
 * @example
 * import { AIOrchestrator, InMemoryAdapter } from '@zenith/core';
 * const orchestrator = new AIOrchestrator({
 *   providers: { gemini: process.env.GEMINI_API_KEY },
 *   adapter: new InMemoryAdapter(500), // 500 units per user by default
 * });
 */
export class InMemoryAdapter extends IQuotaAdapter {
  /**
   * @param {number} defaultLimit — Default quota limit for new tenants
   */
  constructor(defaultLimit = 1000) {
    super();
    this._store = new Map(); // Map<tenantId, { used: number, limit: number }>
    this._defaultLimit = defaultLimit;
  }

  _ensure(tenantId) {
    if (!this._store.has(tenantId)) {
      this._store.set(tenantId, { used: 0, limit: this._defaultLimit });
    }
    return this._store.get(tenantId);
  }

  async getQuota(tenantId) {
    const q = this._ensure(tenantId);
    return { used: q.used, limit: q.limit };
  }

  async consumeQuota(tenantId, amount) {
    const q = this._ensure(tenantId);
    if (q.used + amount > q.limit) return false;
    // Node.js is single-threaded — direct mutation is safe here
    q.used += amount;
    return true;
  }

  async hasQuota(tenantId, required) {
    const q = this._ensure(tenantId);
    return q.used + required <= q.limit;
  }

  /**
   * Reset quota for a specific tenant. Useful for testing.
   * @param {string|number} tenantId
   */
  reset(tenantId) {
    if (this._store.has(tenantId)) {
      this._store.get(tenantId).used = 0;
    }
  }
}
