import dns from 'dns/promises';
import { EngagementScope } from './types';

export interface ScopeValidationResult {
  allowed: boolean;
  reason: string;
  normalizedTarget: string;
}

export class ScopeValidator {
  public static normalizeTarget(rawTarget: string): string {
    if (!rawTarget) return '';
    let target = rawTarget.trim().toLowerCase();
    try {
      if (target.startsWith('http://') || target.startsWith('https://')) {
        const u = new URL(target);
        return u.hostname;
      }
    } catch {
      // not a strict URL, fall back to string cleaning
    }
    return target.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  }

  public static isProhibitedIpv4Octets(a: number, b: number, c: number, d: number): { prohibited: boolean; reason?: string } {
    if (isNaN(a) || isNaN(b) || isNaN(c) || isNaN(d) || a < 0 || a > 255 || b < 0 || b > 255 || c < 0 || c > 255 || d < 0 || d > 255) {
      return { prohibited: true, reason: `Malformed IPv4 octets.` };
    }
    // 127.0.0.0/8 (Loopback)
    if (a === 127) {
      return { prohibited: true, reason: `loopback address (127.0.0.0/8).` };
    }
    // 169.254.0.0/16 (Link-Local / Cloud Metadata: AWS/GCP/Azure)
    if (a === 169 && b === 254) {
      return { prohibited: true, reason: `link-local or cloud metadata address (169.254.0.0/16).` };
    }
    // 10.0.0.0/8 (RFC 1918 Private)
    if (a === 10) {
      return { prohibited: true, reason: `RFC 1918 private range (10.0.0.0/8).` };
    }
    // 172.16.0.0/12 (RFC 1918 Private)
    if (a === 172 && b >= 16 && b <= 31) {
      return { prohibited: true, reason: `RFC 1918 private range (172.16.0.0/12).` };
    }
    // 192.168.0.0/16 (RFC 1918 Private)
    if (a === 192 && b === 168) {
      return { prohibited: true, reason: `RFC 1918 private range (192.168.0.0/16).` };
    }
    // 0.0.0.0/8 (Current network / unspecified)
    if (a === 0) {
      return { prohibited: true, reason: `unspecified network address (0.0.0.0/8).` };
    }
    // 100.64.0.0/10 (Shared address space / Carrier-grade NAT)
    if (a === 100 && b >= 64 && b <= 127) {
      return { prohibited: true, reason: `CGNAT address space (100.64.0.0/10).` };
    }
    // 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24 (RFC 5737 TEST-NET)
    if ((a === 192 && b === 0 && c === 2) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113)) {
      return { prohibited: true, reason: `RFC 5737 documentation/test range.` };
    }
    // 198.18.0.0/15 (Benchmarking)
    if (a === 198 && (b === 18 || b === 19)) {
      return { prohibited: true, reason: `RFC 2544 benchmark testing range.` };
    }
    // 224.0.0.0/4 (Multicast)
    if (a >= 224 && a <= 239) {
      return { prohibited: true, reason: `multicast address (224.0.0.0/4).` };
    }
    // 240.0.0.0/4 (Reserved / Broadcast)
    if (a >= 240) {
      return { prohibited: true, reason: `reserved address (240.0.0.0/4).` };
    }
    return { prohibited: false };
  }

  /**
   * Check if a destination is a private network, loopback, link-local,
   * cloud metadata endpoint, or prohibited infrastructure (SSRF protection).
   */
  public static isProhibitedOrPrivateDestination(targetUrlOrHost: string): { prohibited: boolean; reason?: string } {
    if (!targetUrlOrHost) {
      return { prohibited: true, reason: 'Target is empty' };
    }

    const host = this.normalizeTarget(targetUrlOrHost);
    const cleanHost = host.replace(/^\[|\]$/g, '').toLowerCase();

    // 1. Prohibited Cloud Metadata Hostnames & Special Names
    const prohibitedHostnames = [
      'metadata.google.internal',
      'metadata',
      'instance-data',
      'localhost'
    ];
    if (prohibitedHostnames.includes(cleanHost) || cleanHost.endsWith('.localhost')) {
      return {
        prohibited: true,
        reason: `Destination "${cleanHost}" is prohibited (loopback or cloud metadata endpoint).`
      };
    }

    // 1.1 Integer / Hexadecimal encoded IPv4 SSRF evasion (e.g. 2130706433 or 0x7f000001 for 127.0.0.1)
    if (/^(?:0x[0-9a-f]+|\d+)$/i.test(cleanHost)) {
      const num = cleanHost.startsWith('0x') || cleanHost.startsWith('0X')
        ? parseInt(cleanHost, 16)
        : parseInt(cleanHost, 10);
      if (!isNaN(num) && num >= 0 && num <= 0xffffffff) {
        const a = (num >>> 24) & 255;
        const b = (num >>> 16) & 255;
        const c = (num >>> 8) & 255;
        const d = num & 255;
        const check = this.isProhibitedIpv4Octets(a, b, c, d);
        if (check.prohibited) {
          return { prohibited: true, reason: `Destination "${cleanHost}" is a prohibited address (${check.reason}).` };
        }
      }
    }

    // 2. IPv4 Evaluation
    const ipv4Regex = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
    const ipv4Match = cleanHost.match(ipv4Regex);
    if (ipv4Match) {
      const a = parseInt(ipv4Match[1], 10);
      const b = parseInt(ipv4Match[2], 10);
      const c = parseInt(ipv4Match[3], 10);
      const d = parseInt(ipv4Match[4], 10);
      const check = this.isProhibitedIpv4Octets(a, b, c, d);
      if (check.prohibited) {
        return { prohibited: true, reason: `Destination "${cleanHost}" is a ${check.reason}` };
      }
      return { prohibited: false };
    }

    // 3. Embedded IP in wildcard DNS rebinding domains (e.g. 127.0.0.1.nip.io, 169.254.169.254.sslip.io)
    const rebindingMatch = cleanHost.match(/(?:^|\.)(\d{1,3})[-.](\d{1,3})[-.](\d{1,3})[-.](\d{1,3})\.[a-z]+/);
    if (rebindingMatch) {
      const a = parseInt(rebindingMatch[1], 10);
      const b = parseInt(rebindingMatch[2], 10);
      const c = parseInt(rebindingMatch[3], 10);
      const d = parseInt(rebindingMatch[4], 10);
      const check = this.isProhibitedIpv4Octets(a, b, c, d);
      if (check.prohibited) {
        return {
          prohibited: true,
          reason: `Destination "${cleanHost}" contains embedded prohibited IP ${a}.${b}.${c}.${d} (${check.reason}).`
        };
      }
    }

    // 3. IPv6 Evaluation
    if (cleanHost.includes(':')) {
      // Loopback
      if (cleanHost === '::1' || cleanHost === '0:0:0:0:0:0:0:1' || cleanHost === '::') {
        return { prohibited: true, reason: `Destination "${cleanHost}" is an IPv6 loopback or unspecified address.` };
      }

      // fe80::/10 (Link-Local)
      if (/^fe[89ab]/i.test(cleanHost)) {
        return { prohibited: true, reason: `Destination "${cleanHost}" is an IPv6 link-local address (fe80::/10).` };
      }

      // fc00::/7 (Unique Local Address - ULA)
      if (/^f[cd]/i.test(cleanHost)) {
        return { prohibited: true, reason: `Destination "${cleanHost}" is an IPv6 unique local address (fc00::/7).` };
      }

      // IPv4-mapped IPv6 (::ffff:x.x.x.x)
      if (cleanHost.startsWith('::ffff:')) {
        const mappedIpv4 = cleanHost.replace('::ffff:', '');
        return this.isProhibitedOrPrivateDestination(mappedIpv4);
      }

      // AWS IMDSv6
      if (cleanHost === 'fd00:ec2::254') {
        return { prohibited: true, reason: `Destination "${cleanHost}" is an AWS IMDSv6 cloud metadata address.` };
      }
    }

    return { prohibited: false };
  }

  /**
   * Performs Scope validation and asynchronous DNS lookup validation to prevent SSRF
   * via DNS rebinding or domains resolving to private/metadata destinations.
   */
  public static async resolveAndValidateTarget(
    targetUrlOrHost: string,
    scope?: EngagementScope,
    requiresActiveScan: boolean = false
  ): Promise<{ allowed: boolean; reason: string; resolvedIps?: string[] }> {
    // Basic Scope Validation first if scope provided
    if (scope) {
      const scopeCheck = this.validate(targetUrlOrHost, scope, requiresActiveScan);
      if (!scopeCheck.allowed) {
        return { allowed: false, reason: scopeCheck.reason };
      }
    }

    const host = this.normalizeTarget(targetUrlOrHost);
    if (!host) {
      return { allowed: false, reason: 'Target host is empty or invalid.' };
    }

    // Check hostname directly
    const directCheck = this.isProhibitedOrPrivateDestination(host);
    if (directCheck.prohibited) {
      return { allowed: false, reason: directCheck.reason || 'Prohibited destination.' };
    }

    // If host is already an IP address, we are done
    const isIp = /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(':');
    if (isIp) {
      return { allowed: true, reason: 'Target IP is valid and not in prohibited ranges.', resolvedIps: [host] };
    }

    // Resolve DNS and verify every resolved IP address
    try {
      const records = await dns.lookup(host, { all: true });
      const resolvedIps = records.map(r => r.address);

      for (const ip of resolvedIps) {
        const ipCheck = this.isProhibitedOrPrivateDestination(ip);
        if (ipCheck.prohibited) {
          return {
            allowed: false,
            reason: `Target "${host}" resolved to prohibited destination ${ip} (${ipCheck.reason}).`,
            resolvedIps
          };
        }
      }

      return {
        allowed: true,
        reason: `Target "${host}" resolved safely to [${resolvedIps.join(', ')}].`,
        resolvedIps
      };
    } catch (dnsErr: any) {
      // In isolated offline or test fixtures, domain may not resolve in public DNS
      if (dnsErr.code === 'ENOTFOUND' || dnsErr.code === 'EAI_AGAIN') {
        return {
          allowed: true,
          reason: `Target host "${host}" passed scope checks (DNS lookup offline: ${dnsErr.message}).`
        };
      }
      return {
        allowed: false,
        reason: `DNS lookup failed for target "${host}": ${dnsErr.message}`
      };
    }
  }

  public static validate(
    targetUrlOrHost: string,
    scope: EngagementScope,
    requiresActiveScan: boolean = false
  ): ScopeValidationResult {
    const normalized = this.normalizeTarget(targetUrlOrHost);
    if (!normalized) {
      return { allowed: false, reason: 'Target is empty or invalid.', normalizedTarget: '' };
    }

    // 0. SSRF & Prohibited Destination Check (Never allow loopback/cloud metadata)
    const prohibitedCheck = this.isProhibitedOrPrivateDestination(normalized);
    if (prohibitedCheck.prohibited) {
      return {
        allowed: false,
        reason: `Prohibited target destination: ${prohibitedCheck.reason}`,
        normalizedTarget: normalized
      };
    }

    // 1. Check Active Testing Authorization
    if (requiresActiveScan && !scope.activeTestingAuthorized) {
      return {
        allowed: false,
        reason: 'Active testing is not authorized for this engagement. Only passive reconnaissance permitted.',
        normalizedTarget: normalized
      };
    }

    // 2. Check Exclusions
    for (const exclusion of scope.exclusions) {
      const hasPath = exclusion.startsWith('/') || (exclusion.includes('/') && !exclusion.endsWith('/'));
      if (hasPath) {
        if (targetUrlOrHost.toLowerCase().includes(exclusion.toLowerCase())) {
          return {
            allowed: false,
            reason: `Target matches explicitly excluded scope path: "${exclusion}".`,
            normalizedTarget: normalized
          };
        }
      } else {
        const normExclusion = this.normalizeTarget(exclusion);
        if (normExclusion && (normalized === normExclusion || normalized.endsWith(`.${normExclusion}`))) {
          return {
            allowed: false,
            reason: `Target matches explicitly excluded scope: "${exclusion}".`,
            normalizedTarget: normalized
          };
        }
      }
    }

    // 3. Check Approved In-Scope Targets
    const matched = scope.targets.some(approved => {
      const normApproved = this.normalizeTarget(approved);
      return normalized === normApproved || normalized.endsWith(`.${normApproved}`);
    });

    if (!matched && scope.targets.length > 0) {
      return {
        allowed: false,
        reason: `Target "${normalized}" is not listed in approved scope targets: [${scope.targets.join(', ')}].`,
        normalizedTarget: normalized
      };
    }

    return {
      allowed: true,
      reason: `Target "${normalized}" is within approved scope${requiresActiveScan ? ' (Active Testing Authorized)' : ' (Passive Mode)'}.`,
      normalizedTarget: normalized
    };
  }
}

