import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import { ProductionPointer, IProductionPointerStore } from './types';
import { SqliteWriteGateway } from './SqliteWriteGateway';

export class ProductionPointerStore implements IProductionPointerStore {
  constructor(
    private db: DatabaseSync,
    private writeGateway: SqliteWriteGateway
  ) {}

  public async getActivePointer(pointerName: string): Promise<ProductionPointer | null> {
    const stmt = this.db.prepare(
      'SELECT pointer_name, active_version, artifact_digest, governance_grant_seq, switched_at, previous_pointer_ref FROM production_pointers WHERE pointer_name = ?'
    );
    const row: any = stmt.get(pointerName);
    if (!row) return null;
    return {
      pointer_name: row.pointer_name,
      active_version: row.active_version,
      artifact_digest: row.artifact_digest,
      governance_grant_seq: row.governance_grant_seq,
      switched_at: row.switched_at,
      previous_pointer_ref: row.previous_pointer_ref
    };
  }

  public async switchPointer(pointer: ProductionPointer): Promise<void> {
    await this.writeGateway.executeWrite(() => {
      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO production_pointers (
          pointer_name, active_version, artifact_digest,
          governance_grant_seq, switched_at, previous_pointer_ref
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        pointer.pointer_name,
        pointer.active_version,
        pointer.artifact_digest,
        pointer.governance_grant_seq,
        pointer.switched_at || new Date().toISOString(),
        pointer.previous_pointer_ref || null
      );
    });
  }

  public async listPointers(): Promise<ProductionPointer[]> {
    const stmt = this.db.prepare('SELECT * FROM production_pointers ORDER BY pointer_name ASC');
    const rows: any[] = stmt.all();
    return rows.map(r => ({
      pointer_name: r.pointer_name,
      active_version: r.active_version,
      artifact_digest: r.artifact_digest,
      governance_grant_seq: r.governance_grant_seq,
      switched_at: r.switched_at,
      previous_pointer_ref: r.previous_pointer_ref
    }));
  }

  /**
   * Regenerates or verifies a secondary filesystem projection (e.g. symlink)
   * from the authoritative database pointer.
   */
  public async reconcileSecondaryProjection(
    pointerName: string,
    projectionPath: string,
    targetResolver: (version: string) => string
  ): Promise<{ reconciled: boolean; target: string }> {
    const pointer = await this.getActivePointer(pointerName);
    if (!pointer) {
      throw new Error(`Cannot reconcile projection: No authoritative pointer for [${pointerName}].`);
    }

    const expectedTarget = targetResolver(pointer.active_version);

    let needsRecreation = true;
    try {
      if (fs.existsSync(projectionPath) || fs.lstatSync(projectionPath).isSymbolicLink()) {
        const currentTarget = fs.readlinkSync(projectionPath);
        if (currentTarget === expectedTarget) {
          needsRecreation = false;
        } else {
          fs.unlinkSync(projectionPath);
        }
      }
    } catch {
      needsRecreation = true;
    }

    if (needsRecreation) {
      const parent = path.dirname(projectionPath);
      if (!fs.existsSync(parent)) {
        fs.mkdirSync(parent, { recursive: true });
      }
      try {
        fs.symlinkSync(expectedTarget, projectionPath);
      } catch (err: any) {
        // Fallback for filesystems that do not support symlinks: write a pointer metadata file
        fs.writeFileSync(projectionPath, expectedTarget, 'utf8');
      }
    }

    return { reconciled: true, target: expectedTarget };
  }
}
