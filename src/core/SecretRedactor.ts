/**
 * Utility to detect and redact sensitive credentials, API keys, tokens,
 * and private keys from conversation logs, user inputs, and LLM context.
 */
export class SecretRedactor {
  private static readonly PATTERNS: Array<{ regex: RegExp; replacement: string }> = [
    // Google Gemini API keys (AIza...)
    { regex: /AIza[0-9A-Za-z\-_]{35}/g, replacement: '[REDACTED_GEMINI_KEY]' },
    // Anthropic API keys (sk-ant-...)
    { regex: /sk-ant-[0-9A-Za-z\-_]{20,}/g, replacement: '[REDACTED_ANTHROPIC_KEY]' },
    // OpenAI / OpenCode keys (sk-...)
    { regex: /sk-[0-9A-Za-z\-_]{20,}/g, replacement: '[REDACTED_API_KEY]' },
    // Authorization Bearer tokens
    { regex: /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, replacement: 'Bearer [REDACTED_TOKEN]' },
    // Private keys
    { regex: /-----BEGIN [A-Z\s]+ PRIVATE KEY-----[\s\S]+?-----END [A-Z\s]+ PRIVATE KEY-----/g, replacement: '[REDACTED_PRIVATE_KEY]' },
    // URL embedded credentials (http://user:pass@host)
    { regex: /([a-z]+:\/\/)([^:\/\s]+):([^@\/\s]+)@/gi, replacement: '$1[REDACTED_USER]:[REDACTED_PASS]@' },
    // Key-value password/token patterns
    { regex: /(["']?(?:password|api_key|token|secret|access_token)["']?\s*[:=]\s*["']?)([^"',;\s]{4,})(["']?)/gi, replacement: '$1[REDACTED]$3' }
  ];

  public static redact(text: string): string {
    if (!text || typeof text !== 'string') return text || '';
    let sanitized = text;
    for (const { regex, replacement } of this.PATTERNS) {
      sanitized = sanitized.replace(regex, replacement);
    }
    return sanitized;
  }

  public static containsSecrets(text: string): boolean {
    if (!text || typeof text !== 'string') return false;
    for (const { regex } of this.PATTERNS) {
      // Create new regex without global flag for test
      const testRegex = new RegExp(regex.source, regex.flags.replace('g', ''));
      if (testRegex.test(text)) {
        return true;
      }
    }
    return false;
  }
}

