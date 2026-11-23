/**
 * SecretRedactor: Sanitizes secrets, tokens, API keys, and private credentials
 * before terminal events reach buffers, logs, or UI clients.
 */
export class SecretRedactor {
  private static readonly REDACTED = '[REDACTED]';

  private static readonly PATTERNS: Array<{ regex: RegExp; replacement: string }> = [
    // Bearer / Auth tokens
    { regex: /Bearer\s+[A-Za-z0-9_\-\.]{12,}/gi, replacement: 'Bearer [REDACTED_TOKEN]' },
    // Google Gemini API keys
    { regex: /AIzaSy[A-Za-z0-9_\-]{15,}/g, replacement: '[REDACTED_GEMINI_KEY]' },
    // Anthropic API keys
    { regex: /sk-ant-[A-Za-z0-9_\-]{15,}/g, replacement: '[REDACTED_CLAUDE_KEY]' },
    // OpenRouter / OpenAI API keys
    { regex: /sk-or-[A-Za-z0-9_\-]{15,}/g, replacement: '[REDACTED_OPENROUTER_KEY]' },
    { regex: /sk-[A-Za-z0-9_\-]{15,}/g, replacement: '[REDACTED_API_KEY]' },
    // Session & Admin keys
    { regex: /(x-admin-key:\s*)[^\s,"']+/gi, replacement: '$1[REDACTED_ADMIN_KEY]' },
    { regex: /(x-office-token:\s*)[^\s,"']+/gi, replacement: '$1[REDACTED_SESSION_TOKEN]' },
    { regex: /(office-session-token=["'])[^\s"']+/gi, replacement: '$1[REDACTED_SESSION_TOKEN]' },
    // Query parameter tokens
    { regex: /([?&](?:token|key|api_key|password|secret)=)[^&\s]+/gi, replacement: '$1[REDACTED]' },
    // Key-value pairs in json or env strings
    { regex: /(["']?(?:apiKey|password|secret|token|privateKey)["']?\s*[:=]\s*["'])[^"']+(["'])/gi, replacement: '$1[REDACTED]$2' }
  ];

  /**
   * Sanitizes a text string by redacting any sensitive token or secret pattern.
   */
  public static redact(text: string): string {
    if (!text || typeof text !== 'string') return text;
    let sanitized = text;
    for (const pattern of this.PATTERNS) {
      sanitized = sanitized.replace(pattern.regex, pattern.replacement);
    }
    return sanitized;
  }

  /**
   * Deeply redacts object values recursively.
   */
  public static redactObject<T>(obj: T): T {
    if (!obj || typeof obj !== 'object') {
      return typeof obj === 'string' ? (this.redact(obj) as any) : obj;
    }

    if (Array.isArray(obj)) {
      return obj.map(item => this.redactObject(item)) as any;
    }

    const result: any = {};
    for (const [key, value] of Object.entries(obj)) {
      const lowerKey = key.toLowerCase();
      if (
        lowerKey.includes('key') ||
        lowerKey.includes('secret') ||
        lowerKey.includes('token') ||
        lowerKey.includes('password') ||
        lowerKey.includes('auth')
      ) {
        result[key] = this.REDACTED;
      } else {
        result[key] = this.redactObject(value);
      }
    }
    return result;
  }
}
