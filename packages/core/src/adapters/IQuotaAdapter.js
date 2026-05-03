/**
 * IQuotaAdapter — Interface contract for all Zenith quota/persistence adapters.
 *
 * To add persistence support (MySQL, MongoDB, etc.), create a class that
 * extends this interface and implements all three methods.
 *
 * @example
 * import { IQuotaAdapter } from '@zenith/core';
 * export class MyAdapter extends IQuotaAdapter {
 *   async getQuota(tenantId) { ... }
 *   async consumeQuota(tenantId, amount) { ... }
 *   async hasQuota(tenantId, required) { ... }
 * }
 */
export class IQuotaAdapter {
  /**
   * Retrieve current quota state for a tenant.
   * @param {string|number} tenantId
   * @returns {Promise<{ used: number, limit: number }>}
   */
  async getQuota(tenantId) {
    throw new Error(`[IQuotaAdapter] getQuota() not implemented.`);
  }

  /**
   * Attempt to consume 'amount' quota units for a tenant.
   * Must be atomic — should not over-commit if quota would be exceeded.
   * @param {string|number} tenantId
   * @param {number} amount
   * @returns {Promise<boolean>} — true if consumed, false if quota would be exceeded
   */
  async consumeQuota(tenantId, amount) {
    throw new Error(`[IQuotaAdapter] consumeQuota() not implemented.`);
  }

  /**
   * Check whether a tenant has sufficient quota without consuming it.
   * @param {string|number} tenantId
   * @param {number} required
   * @returns {Promise<boolean>}
   */
  async hasQuota(tenantId, required) {
    throw new Error(`[IQuotaAdapter] hasQuota() not implemented.`);
  }
}
