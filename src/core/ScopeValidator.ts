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

  public static validate(
    targetUrlOrHost: string,
    scope: EngagementScope,
    requiresActiveScan: boolean = false
  ): ScopeValidationResult {
    const normalized = this.normalizeTarget(targetUrlOrHost);
    if (!normalized) {
      return { allowed: false, reason: 'Target is empty or invalid.', normalizedTarget: '' };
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
      const normExclusion = this.normalizeTarget(exclusion);
      if (normExclusion && (normalized === normExclusion || normalized.endsWith(`.${normExclusion}`) || targetUrlOrHost.includes(exclusion))) {
        return {
          allowed: false,
          reason: `Target matches explicitly excluded scope: "${exclusion}".`,
          normalizedTarget: normalized
        };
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
