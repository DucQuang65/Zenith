import { IQuotaAdapter } from '@ducquang/zenith-core';

/**
 * SequelizeAdapter — Persistent quota storage via Sequelize ORM.
 *
 * Supports MySQL, PostgreSQL, SQLite, and any other Sequelize-compatible DB.
 * The user provides their own Sequelize Model — Zenith does not dictate schema.
 *
 * Required Model columns:
 *   - tenantId:       STRING | INTEGER (matches the tenantId passed to QuotaService)
 *   - resourceUsed:   INTEGER (default 0)
 *   - resourceLimit:  INTEGER (e.g. 1000)
 *
 * @example
 * import { AIOrchestrator, QuotaService } from '@zenith/core';
 * import { SequelizeAdapter } from '@zenith/adapter-sequelize';
 * import { UserQuota } from './models/index.js'; // Your Sequelize model
 *
 * const adapter = new SequelizeAdapter(UserQuota);
 * const quotaService = new QuotaService(adapter);
 */
export class SequelizeAdapter extends IQuotaAdapter {
  /**
   * @param {object} QuotaModel — A Sequelize Model class with tenantId, resourceUsed, resourceLimit
   * @param {object} [options]
   * @param {string} [options.tenantField='tenantId'] — Column name for tenant lookup
   */
  constructor(QuotaModel, options = {}) {
    super();
    this.Model = QuotaModel;
    this.tenantField = options.tenantField || 'tenantId';
  }

  async _find(tenantId) {
    const record = await this.Model.findOne({ where: { [this.tenantField]: tenantId } });
    if (!record) throw new Error(`[SequelizeAdapter] No quota record found for tenant: ${tenantId}`);
    return record;
  }

  async getQuota(tenantId) {
    const record = await this._find(tenantId);
    return { used: record.resourceUsed, limit: record.resourceLimit };
  }

  async consumeQuota(tenantId, amount) {
    const record = await this._find(tenantId);
    if (record.resourceUsed + amount > record.resourceLimit) return false;
    // Atomic DB-level increment prevents race conditions in concurrent environments
    await record.increment('resourceUsed', { by: amount });
    return true;
  }

  async hasQuota(tenantId, required) {
    const record = await this._find(tenantId);
    return record.resourceUsed + required <= record.resourceLimit;
  }
}
