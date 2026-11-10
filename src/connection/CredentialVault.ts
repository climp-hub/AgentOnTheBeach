/**
 * Phase S.0: Credential Vault
 * Protected credential facade over CredentialStore providing strict validation,
 * masking, redaction, and confirmation enforcement.
 */

import { CredentialStore } from '../integrations/CredentialStore';
import { SecretRedactor } from '../core/SecretRedactor';
import { ProviderId } from './types';
import { IntegrationId } from '../integrations/types';

export class CredentialVault {
  private static mapProviderToIntegrationId(providerId: ProviderId): IntegrationId {
    switch (providerId) {
      case 'antigravity':
        return 'gemini'; // Maps to Gemini credential store
      case 'claude_code':
        return 'anthropic'; // Maps to Anthropic credential store
      case 'opencode':
        return 'opencode';
      case 'hermes':
        return 'hermes';
      default:
        throw new Error(`Unknown providerId: ${providerId}`);
    }
  }

  public static isConfigured(): boolean {
    return CredentialStore.isConfigured();
  }

  public static hasCredential(providerId: ProviderId): boolean {
    const integrationId = this.mapProviderToIntegrationId(providerId);
    return CredentialStore.hasCredential(integrationId);
  }

  public static getMaskedCredential(providerId: ProviderId): string | undefined {
    const integrationId = this.mapProviderToIntegrationId(providerId);
    return CredentialStore.getMaskedCredential(integrationId);
  }

  public static getRawCredential(providerId: ProviderId): string | null {
    const integrationId = this.mapProviderToIntegrationId(providerId);
    return CredentialStore.getCredential(integrationId);
  }

  public static storeCredential(providerId: ProviderId, secret: string): { success: boolean; maskedKey: string } {
    if (!secret || typeof secret !== 'string' || secret.trim().length === 0) {
      throw new Error(`CredentialVault: Invalid or empty secret provided for ${providerId}`);
    }

    const trimmed = secret.trim();

    // Provider-specific format checks
    if (providerId === 'claude_code' && !trimmed.startsWith('sk-ant-') && trimmed.length < 20) {
      throw new Error('CredentialVault: Invalid Anthropic API key format. Expected key starting with sk-ant-');
    }
    if (providerId === 'antigravity' && trimmed.length < 16) {
      throw new Error('CredentialVault: Invalid Google/Gemini API key. Key length is insufficient.');
    }

    const integrationId = this.mapProviderToIntegrationId(providerId);
    CredentialStore.setCredential(integrationId, trimmed);

    const masked = CredentialStore.getMaskedCredential(integrationId) || '***';
    return {
      success: true,
      maskedKey: masked
    };
  }

  public static revokeCredential(
    providerId: ProviderId,
    confirm: boolean
  ): { success: boolean; message: string } {
    if (!confirm) {
      throw new Error(`CredentialVault: Disconnecting ${providerId} requires explicit confirmation (confirm: true).`);
    }

    const integrationId = this.mapProviderToIntegrationId(providerId);
    CredentialStore.deleteCredential(integrationId);

    return {
      success: true,
      message: `Successfully disconnected and revoked credentials for ${providerId}.`
    };
  }

  public static sanitizeDiagnostic(text: string): string {
    return SecretRedactor.redact(text);
  }
}

