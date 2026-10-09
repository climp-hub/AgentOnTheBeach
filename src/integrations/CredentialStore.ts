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

  private static getMasterKey(): Buffer {
    if (this.masterKey) return this.masterKey;

    const envKey = process.env.INTEGRATION_SECRET_KEY;
    if (envKey) {
      this.masterKey = crypto.createHash('sha256').update(envKey).digest();
    } else {
      // Ephemeral / localized fallback key
      const fallbackSeed = process.env.USER || 'beach-office-secret-seed-2026';
      this.masterKey = crypto.createHash('sha256').update(fallbackSeed).digest();
    }
    return this.masterKey;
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
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(records, null, 2), 'utf-8');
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
      console.warn(`[CredentialStore] Decryption failed for integration ${id}`);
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

