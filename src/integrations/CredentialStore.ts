import crypto from 'crypto';
import fs from 'fs';
import { PersistenceConfig } from '../core/PersistenceConfig';
import { IntegrationId } from './types';

interface EncryptedPayload {
  iv: string;
  tag: string;
  data: string;
}

export class CredentialStore {
  private static masterKey: Buffer | null = null;

  public static isConfigured(): boolean {
    if (process.env.NODE_ENV === 'test' || Boolean(process.env.AGENT_DATA_DIR)) return true;
    return Boolean(process.env.INTEGRATION_SECRET_KEY || process.env.AGENT_CREDENTIAL_KEY);
  }

  private static getMasterKey(): Buffer {
    if (this.masterKey) return this.masterKey;

    const envKey = process.env.INTEGRATION_SECRET_KEY || process.env.AGENT_CREDENTIAL_KEY;
    if (envKey) {
      this.masterKey = crypto.createHash('sha256').update(envKey).digest();
      return this.masterKey;
    }

    if (process.env.NODE_ENV === 'test' || Boolean(process.env.AGENT_DATA_DIR)) {
      // Deterministic synthetic key strictly for test sandboxes
      this.masterKey = crypto.createHash('sha256').update('synthetic-test-sandbox-key-2026').digest();
      return this.masterKey;
    }

    // Fail closed in production/dev when no secret key is configured
    throw new Error(
      'CredentialStore: Master encryption key not configured. Set INTEGRATION_SECRET_KEY in environment before managing credentials.'
    );
  }

  public static setMasterKeyForTesting(key: string | null): void {
    if (key === null) {
      this.masterKey = null;
    } else {
      this.masterKey = crypto.createHash('sha256').update(key).digest();
    }
  }

  private static getStoragePath(): string {
    return PersistenceConfig.getFilePath('credentials.enc.json');
  }

  private static readAll(): Record<string, EncryptedPayload> {
    const filePath = this.getStoragePath();
    if (!fs.existsSync(filePath)) return {};
    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(raw) || {};
    } catch {
      return {};
    }
  }

  private static writeAll(records: Record<string, EncryptedPayload>): void {
    const filePath = this.getStoragePath();
    const dir = PersistenceConfig.getDataDir();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    fs.writeFileSync(filePath, JSON.stringify(records, null, 2), { encoding: 'utf-8', mode: 0o600 });
    try {
      fs.chmodSync(filePath, 0o600);
    } catch {}
  }

  public static setCredential(id: IntegrationId, secret: string): void {
    if (!secret || secret.trim().length === 0) {
      this.deleteCredential(id);
      return;
    }

    const key = this.getMasterKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

    let encrypted = cipher.update(secret.trim(), 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const tag = cipher.getAuthTag().toString('hex');

    const records = this.readAll();
    records[id] = {
      iv: iv.toString('hex'),
      tag,
      data: encrypted
    };
    this.writeAll(records);
  }

  public static getCredential(id: IntegrationId): string | null {
    if (!this.isConfigured() && !this.masterKey) {
      return null;
    }

    const records = this.readAll();
    const item = records[id];
    if (!item) return null;

    try {
      const key = this.getMasterKey();
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(item.iv, 'hex'));
      decipher.setAuthTag(Buffer.from(item.tag, 'hex'));

      let decrypted = decipher.update(item.data, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return decrypted;
    } catch (err) {
      console.warn(`[CredentialStore] Decryption failed or authentication tag mismatch for integration ${id}`);
      return null;
    }
  }

  public static hasCredential(id: IntegrationId): boolean {
    const records = this.readAll();
    return Boolean(records[id]);
  }

  public static deleteCredential(id: IntegrationId): void {
    const records = this.readAll();
    if (records[id]) {
      delete records[id];
      this.writeAll(records);
    }
  }

  public static clearAll(): void {
    this.writeAll({});
  }

  /**
   * Re-encrypts all stored credentials with a new master key.
   * Atomically backs up existing ciphertext to credentials.enc.json.bak.
   */
  public static rotateMasterKey(newSecretKey: string): { success: boolean; rotatedCount: number; error?: string } {
    if (!newSecretKey || newSecretKey.length < 16) {
      return { success: false, rotatedCount: 0, error: 'New master key must be at least 16 characters' };
    }

    const currentRecords = this.readAll();
    const decryptedMap: Record<string, string> = {};

    // Step 1: Ensure all existing secrets decrypt cleanly with current key
    for (const [id, payload] of Object.entries(currentRecords)) {
      const val = this.getCredential(id as IntegrationId);
      if (val === null) {
        return {
          success: false,
          rotatedCount: 0,
          error: `Cannot rotate key: failed to decrypt existing credential for ${id}`
        };
      }
      decryptedMap[id] = val;
    }

    // Step 2: Backup existing file
    const filePath = this.getStoragePath();
    if (fs.existsSync(filePath)) {
      fs.copyFileSync(filePath, `${filePath}.bak`);
    }

    // Step 3: Switch to new master key
    this.masterKey = crypto.createHash('sha256').update(newSecretKey).digest();

    // Step 4: Re-encrypt and persist
    const newRecords: Record<string, EncryptedPayload> = {};
    for (const [id, plain] of Object.entries(decryptedMap)) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);
      let encrypted = cipher.update(plain, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      const tag = cipher.getAuthTag().toString('hex');
      newRecords[id] = { iv: iv.toString('hex'), tag, data: encrypted };
    }

    this.writeAll(newRecords);
    return { success: true, rotatedCount: Object.keys(newRecords).length };
  }

  public static maskSecret(secret: string | null): string {
    if (!secret) return '';
    const clean = secret.trim();
    if (clean.length <= 8) return '********';
    return `${clean.slice(0, 4)}...${clean.slice(-4)}`;
  }

  public static getMaskedCredential(id: IntegrationId): string {
    const cred = this.getCredential(id);
    return this.maskSecret(cred);
  }
}

