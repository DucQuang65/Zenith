/**
 * QuotaService — Adapter-driven quota management.
 *
 * This service is infrastructure-agnostic. It delegates all persistence
 * operations to an IQuotaAdapter injected at construction time.
 * No direct database calls happen inside this class.
 */
export class QuotaService {
  /**
   * @param {import('../adapters/IQuotaAdapter.js').IQuotaAdapter} adapter
   */
  constructor(adapter) {
    if (!adapter) {
      throw new Error('[QuotaService] An IQuotaAdapter instance must be provided.');
    }
    this.adapter = adapter;
  }

  /**
   * Check and consume quota for a tenant.
   * BYoK requests bypass quota entirely.
   *
   * @param {string|number} tenantId
   * @param {number} complexityScore — Cost of the operation in quota units
   * @param {boolean} isByok — If true, skips quota check (user provides their own API key)
   * @returns {Promise<{ success: boolean, mode: 'BYoK'|'SystemKey', remaining?: number }>}
   * @throws {Error} if quota is exceeded
   */
  async consumeResource(tenantId, complexityScore = 1, isByok = false) {
    if (isByok) {
      return { success: true, mode: 'BYoK' };
    }

    if (!tenantId) {
      throw new Error('[QuotaService] tenantId is required for system quota check.');
    }

    const ok = await this.adapter.consumeQuota(tenantId, complexityScore);

    if (!ok) {
      const err = new Error('Quota exceeded. Please provide your own API key (BYoK) to continue.');
      err.code = 'QUOTA_EXCEEDED';
      err.statusCode = 429;
      throw err;
    }

    const { used, limit } = await this.adapter.getQuota(tenantId);
    return { success: true, mode: 'SystemKey', remaining: limit - used };
  }

  /**
   * Check quota availability without consuming it.
   * @param {string|number} tenantId
   * @param {number} required
   * @returns {Promise<boolean>}
   */
  async checkQuota(tenantId, required = 1) {
    return this.adapter.hasQuota(tenantId, required);
  }
}
