import fs from 'fs';
import path from 'path';
import { ProductionPointerStore } from './ProductionPointerStore';
import { GovernanceLedger } from './GovernanceLedger';

export interface PendingMutation {
  proposal_id: string;
  pointer_name: string;
  proposed_version: string;
  artifact_digest: string;
  staging_path?: string;
  status: 'PROMOTION_PENDING' | 'ACTIVE' | 'PROMOTION_ABORTED' | 'ROLLED_BACK';
}

export class CrashRecoveryCoordinator {
  constructor(
    private pointerStore: ProductionPointerStore,
    private governanceLedger: GovernanceLedger
  ) {}

  /**
   * Reconciles a mutation left in PROMOTION_PENDING following a process crash or power loss.
   * Disables premature Git rollbacks when no production state was ever modified.
   */
  public async reconcilePromotion(
    mutation: PendingMutation
  ): Promise<{ status: 'ACTIVE' | 'PROMOTION_ABORTED' | 'ROLLED_BACK'; reason: string }> {
    // 1. Query Governance Ledger for valid matching grant
    let grantRecord: any = null;
    try {
      // Query ledger for record matching proposal_id and artifact_digest
      const verification = await this.governanceLedger.verifyChainIntegrity();
      if (!verification.valid) {
        return {
          status: 'PROMOTION_ABORTED',
          reason: `RECOVERY_ABORTED: Governance chain integrity check failed: ${verification.error}`
        };
      }

      // Scan records to find matching grant
      for (let seq = 1; seq <= (verification.headSequence ?? 0); seq++) {
        const rec = await this.governanceLedger.getRecord(seq);
        if (
          rec &&
          rec.record_type === 'EXECUTIVE_GRANT' &&
          rec.target_id === mutation.proposal_id &&
          rec.payload?.artifact_digest === mutation.artifact_digest
        ) {
          // Check expiration if set
          if (rec.expires_at && new Date(rec.expires_at).getTime() < Date.now()) {
            continue; // Expired grant
          }
          grantRecord = rec;
          break;
        }
      }
    } catch (err: any) {
      return {
        status: 'PROMOTION_ABORTED',
        reason: `RECOVERY_ERROR: Failed to query governance ledger: ${err.message}`
      };
    }

    const currentPointer = await this.pointerStore.getActivePointer(mutation.pointer_name);
    const hasPointerSwitched = currentPointer?.active_version === mutation.proposed_version;

    // SCENARIO 1: Valid verified grant exists
    if (grantRecord) {
      if (!hasPointerSwitched) {
        // Atomic switch to proposed version
        await this.pointerStore.switchPointer({
          pointer_name: mutation.pointer_name,
          active_version: mutation.proposed_version,
          artifact_digest: mutation.artifact_digest,
          governance_grant_seq: grantRecord.sequence,
          switched_at: new Date().toISOString(),
          previous_pointer_ref: currentPointer?.active_version || null
        });
      }
      return {
        status: 'ACTIVE',
        reason: `Promotion activated: Verified executive grant #${grantRecord.sequence} found.`
      };
    }

    // SCENARIO 2: Grant is absent, invalid, or expired
    if (!hasPointerSwitched) {
      // Staging only. No production pointer was changed.
      // Clean up staging worktree without running any Git revert!
      if (mutation.staging_path && fs.existsSync(mutation.staging_path)) {
        try {
          fs.rmSync(mutation.staging_path, { recursive: true, force: true });
        } catch {}
      }
      return {
        status: 'PROMOTION_ABORTED',
        reason: 'Promotion aborted: No valid executive grant found in governance ledger. Staging cleaned up with zero Git rollback.'
      };
    } else {
      // Partial activation without valid grant: revert active pointer to previous version
      if (currentPointer.previous_pointer_ref) {
        await this.pointerStore.switchPointer({
          pointer_name: mutation.pointer_name,
          active_version: currentPointer.previous_pointer_ref,
          artifact_digest: 'reverted-digest',
          governance_grant_seq: currentPointer.governance_grant_seq,
          switched_at: new Date().toISOString()
        });
      }
      return {
        status: 'ROLLED_BACK',
        reason: 'Active pointer reverted to previous version due to absent governance grant.'
      };
    }
  }
}
