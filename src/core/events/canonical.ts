/**
 * RFC 8785: JSON Canonicalization Scheme (JCS)
 * Deterministic serialization for cryptographic hashing and signatures.
 */

export function canonicalizeJson(val: any): string {
  if (val === null) {
    return 'null';
  }

  const type = typeof val;

  if (type === 'boolean') {
    return val ? 'true' : 'false';
  }

  if (type === 'number') {
    if (!Number.isFinite(val)) {
      throw new TypeError('JCS: Non-finite numbers (NaN, Infinity) are prohibited in canonical JSON');
    }
    // Normalize -0 to 0
    if (Object.is(val, -0)) {
      return '0';
    }
    return JSON.stringify(val);
  }

  if (type === 'string') {
    return JSON.stringify(val);
  }

  if (Array.isArray(val)) {
    return '[' + val.map(item => canonicalizeJson(item)).join(',') + ']';
  }

  if (type === 'object') {
    // Sort keys strictly by UTF-16 code unit values
    const keys = Object.keys(val).sort();
    return '{' + keys.map(k => `${JSON.stringify(k)}:${canonicalizeJson(val[k])}`).join(',') + '}';
  }

  throw new TypeError(`JCS: Unsupported data type "${type}" in canonical JSON`);
}
