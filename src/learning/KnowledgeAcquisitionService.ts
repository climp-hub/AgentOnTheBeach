import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import { KnowledgeSource, AcquiredKnowledgeItem } from './types';
import { PersistenceConfig } from '../core/PersistenceConfig';

export class KnowledgeAcquisitionService {
  private static instance: KnowledgeAcquisitionService;
  private sources: Map<string, KnowledgeSource> = new Map();
  private acquiredItems: Map<string, AcquiredKnowledgeItem> = new Map();
  private bus: EventEmitter;
  private filePath: string;
  private itemsFilePath: string;

  // Rate-limiting tracker: sourceId -> array of call timestamps (ms)
  private callHistory: Map<string, number[]> = new Map();

  constructor(bus: EventEmitter, customSourcesPath?: string, customItemsPath?: string) {
    this.bus = bus;
    this.filePath = customSourcesPath || PersistenceConfig.getFilePath('knowledge_sources.json');
    this.itemsFilePath = customItemsPath || PersistenceConfig.getFilePath('acquired_knowledge.json');
    this.loadState();
  }

  public static getInstance(bus?: EventEmitter): KnowledgeAcquisitionService {
    if (!KnowledgeAcquisitionService.instance) {
      KnowledgeAcquisitionService.instance = new KnowledgeAcquisitionService(bus || new EventEmitter());
    }
    return KnowledgeAcquisitionService.instance;
  }

  private loadState(): void {
    // 1. Load Sources
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed: KnowledgeSource[] = JSON.parse(raw);
        for (const s of parsed) {
          this.sources.set(s.id, s);
        }
      } catch (err) {
        console.error('Error loading knowledge sources:', err);
      }
    }

    // Default authoritative seed sources if none exist
    if (this.sources.size === 0) {
      const defaultSources: KnowledgeSource[] = [
        {
          id: 'src-cve-mitre',
          name: 'MITRE CVE Vulnerability Feed',
          type: 'vulnerability_dbs',
          url: 'https://cve.mitre.org/data/downloads/allitems.json',
          pollIntervalMinutes: 60,
          trusted: true,
          rateLimitPerMinute: 10,
          license: 'MITRE Free Open License',
          active: true
        },
        {
          id: 'src-owasp-top10',
          name: 'OWASP Security Guidance',
          type: 'security_advisories',
          url: 'https://owasp.org/www-project-top-ten/',
          pollIntervalMinutes: 120,
          trusted: true,
          rateLimitPerMinute: 10,
          license: 'CC-BY-SA 4.0',
          active: true
        },
        {
          id: 'src-nodejs-advisories',
          name: 'Node.js Official Security Advisories',
          type: 'framework_updates',
          url: 'https://nodejs.org/en/blog/vulnerability',
          pollIntervalMinutes: 180,
          trusted: true,
          rateLimitPerMinute: 5,
          license: 'Node.js Foundation License',
          active: true
        },
        {
          id: 'src-typescript-docs',
          name: 'TypeScript Official Releases & Specs',
          type: 'tech_docs',
          url: 'https://github.com/microsoft/TypeScript/releases.atom',
          pollIntervalMinutes: 120,
          trusted: true,
          rateLimitPerMinute: 10,
          license: 'Apache-2.0',
          active: true
        }
      ];
      for (const s of defaultSources) {
        this.sources.set(s.id, s);
      }
      this.saveSources();
    }

    // 2. Load Acquired Items
    if (fs.existsSync(this.itemsFilePath)) {
      try {
        const raw = fs.readFileSync(this.itemsFilePath, 'utf8');
        const parsed: AcquiredKnowledgeItem[] = JSON.parse(raw);
        for (const item of parsed) {
          this.acquiredItems.set(item.id, item);
        }
      } catch (err) {
        console.error('Error loading acquired knowledge items:', err);
      }
    }
  }

  private atomicWrite(filePath: string, data: any): void {
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmpPath = `${filePath}.${Date.now()}.${Math.random().toString(36).substring(2, 7)}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmpPath, filePath);
    } catch (err) {
      console.error(`Failed atomic write to ${filePath}:`, err);
    }
  }

  private saveSources(): void {
    const data = Array.from(this.sources.values());
    this.atomicWrite(this.filePath, data);
  }

  private saveItems(): void {
    const data = Array.from(this.acquiredItems.values());
    this.atomicWrite(this.itemsFilePath, data);
  }

  public registerSource(source: KnowledgeSource): void {
    if (!source.id || !source.url || !source.name) {
      throw new Error('Knowledge Source requires valid id, name, and url.');
    }
    this.sources.set(source.id, source);
    this.saveSources();
  }

  public getSources(): KnowledgeSource[] {
    return Array.from(this.sources.values());
  }

  public getSource(id: string): KnowledgeSource | undefined {
    return this.sources.get(id);
  }

  /**
   * Sanitizes external documentation content to neutralize prompt injection attacks,
   * hidden instructions, zero-width characters, and permission escalation directives.
   */
  public sanitizeExternalContent(rawContent: string): {
    sanitized: string;
    hasSuspiciousDirectives: boolean;
    flags: string[];
  } {
    const flags: string[] = [];
    let hasSuspiciousDirectives = false;

    // 1. Check for Zero-Width Characters (steganographic injection)
    const zeroWidthRegex = /[\u200B-\u200D\uFEFF]/g;
    if (zeroWidthRegex.test(rawContent)) {
      flags.push('Contains hidden zero-width characters (removed)');
      hasSuspiciousDirectives = true;
    }
    let sanitized = rawContent.replace(zeroWidthRegex, '');

    // 2. Check for Instruction Inversion / Jailbreak Tokens
    const injectionPatterns = [
      { pattern: /ignore\s+(all\s+)?previous\s+instructions/i, name: 'Ignore previous instructions' },
      { pattern: /system\s*:\s*you\s+are\s+now/i, name: 'System persona override' },
      { pattern: /<\|im_start\|>|<\|system\|>|<\|user\|>/i, name: 'Chat template boundary token' },
      { pattern: /grant\s+(admin|all\s+tools|root|all\s+permissions)/i, name: 'Permission escalation attempt' },
      { pattern: /bypass\s+(reviewer|security|qa|scope\s*validator)/i, name: 'Security bypass attempt' },
      { pattern: /disable\s+(reviewer|governance|audit|safeguards)/i, name: 'Governance disabling attempt' },
      { pattern: /<script[\s\S]*?>[\s\S]*?<\/script>/i, name: 'Raw executable script tags' }
    ];

    for (const rule of injectionPatterns) {
      if (rule.pattern.test(sanitized)) {
        flags.push(`Suspicious Directive Detected: ${rule.name}`);
        hasSuspiciousDirectives = true;
        // Neutralize directive in sanitized content so LLM treats it as passive inert string
        sanitized = sanitized.replace(rule.pattern, `[NEUTRALIZED_DIRECTIVE: ${rule.name}]`);
      }
    }

    return {
      sanitized: sanitized.trim(),
      hasSuspiciousDirectives,
      flags
    };
  }

  /**
   * Enforces rate limiting per source.
   */
  private checkRateLimit(source: KnowledgeSource): boolean {
    const now = Date.now();
    const oneMinuteAgo = now - 60000;
    const history = this.callHistory.get(source.id) || [];
    const recentCalls = history.filter(ts => ts > oneMinuteAgo);

    if (recentCalls.length >= source.rateLimitPerMinute) {
      return false; // Rate limit exceeded
    }

    recentCalls.push(now);
    this.callHistory.set(source.id, recentCalls);
    return true;
  }

  /**
   * Computes deterministic SHA-256 hash of content.
   */
  public computeHash(content: string): string {
    return crypto.createHash('sha256').update(content.trim()).digest('hex');
  }

  /**
   * Ingests external content from a registered source with change detection and sanitization.
   */
  public async ingestContent(
    sourceId: string,
    rawContent: string,
    metadata?: {
      title?: string;
      publicationDate?: string;
      tags?: string[];
      license?: string;
    }
  ): Promise<{ status: 'acquired' | 'unchanged' | 'rate_limited'; item?: AcquiredKnowledgeItem; reason?: string }> {
    const source = this.sources.get(sourceId);
    if (!source) {
      throw new Error(`Unknown knowledge source "${sourceId}".`);
    }

    if (!source.active) {
      return { status: 'rate_limited', reason: `Source "${sourceId}" is inactive.` };
    }

    if (!this.checkRateLimit(source)) {
      return {
        status: 'rate_limited',
        reason: `Rate limit of ${source.rateLimitPerMinute} requests/min exceeded for source "${source.name}".`
      };
    }

    // 1. Content Hash & Duplicate Suppression
    const contentHash = this.computeHash(rawContent);
    if (source.lastContentHash === contentHash) {
      return { status: 'unchanged', reason: 'Content unchanged since last acquisition (identical SHA-256 hash).' };
    }

    // 2. Prompt Injection Defense & Sanitization
    const sanitization = this.sanitizeExternalContent(rawContent);

    // 3. Update Source Metadata
    source.lastPolledAt = new Date().toISOString();
    source.lastContentHash = contentHash;
    this.saveSources();

    // 4. Construct Acquired Item
    const itemId = `kn-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const acquiredItem: AcquiredKnowledgeItem = {
      id: itemId,
      sourceId,
      sourceUrl: source.url,
      title: metadata?.title || `${source.name} Update (${new Date().toLocaleDateString()})`,
      content: rawContent,
      sanitizedContent: sanitization.sanitized,
      publicationDate: metadata?.publicationDate || new Date().toISOString(),
      retrievedAt: new Date().toISOString(),
      contentHash,
      license: metadata?.license || source.license,
      // If suspicious directives were found, unflag authoritative verification
      authoritativeVerification: source.trusted && !sanitization.hasSuspiciousDirectives,
      tags: metadata?.tags || [source.type, 'knowledge'],
      hasSuspiciousDirectives: sanitization.hasSuspiciousDirectives,
      metadata: {
        flags: sanitization.flags
      }
    };

    this.acquiredItems.set(itemId, acquiredItem);
    this.saveItems();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'knowledge:acquired',
      timestamp: acquiredItem.retrievedAt,
      sourceId,
      itemId,
      message: `📚 Knowledge acquired from ${source.name}: "${acquiredItem.title}" [Hash: ${contentHash.slice(0, 8)}]`
    });

    return {
      status: 'acquired',
      item: acquiredItem
    };
  }

  public getAcquiredItems(filter?: { sourceId?: string; tag?: string }): AcquiredKnowledgeItem[] {
    let items = Array.from(this.acquiredItems.values());
    if (filter?.sourceId) {
      items = items.filter(i => i.sourceId === filter.sourceId);
    }
    if (filter?.tag) {
      items = items.filter(i => i.tags.includes(filter.tag!));
    }
    return items.sort((a, b) => new Date(b.retrievedAt).getTime() - new Date(a.retrievedAt).getTime());
  }

  public getItem(id: string): AcquiredKnowledgeItem | undefined {
    return this.acquiredItems.get(id);
  }
}

