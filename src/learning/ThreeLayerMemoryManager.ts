import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import {
  EpisodicMemoryRecord,
  SemanticMemoryRecord,
  ProceduralMemoryRecord,
  MemoryLayer
} from './types';
import { PersistenceConfig } from '../core/PersistenceConfig';
import { Department } from '../core/types';

export class ThreeLayerMemoryManager {
  private static instance: ThreeLayerMemoryManager;
  private bus: EventEmitter;

  private episodic: EpisodicMemoryRecord[] = [];
  private semantic: SemanticMemoryRecord[] = [];
  private procedural: ProceduralMemoryRecord[] = [];

  private episodicPath: string;
  private semanticPath: string;
  private proceduralPath: string;

  constructor(
    bus: EventEmitter,
    customEpisodicPath?: string,
    customSemanticPath?: string,
    customProceduralPath?: string
  ) {
    this.bus = bus;
    this.episodicPath = customEpisodicPath || PersistenceConfig.getFilePath('memory_episodic.json');
    this.semanticPath = customSemanticPath || PersistenceConfig.getFilePath('memory_semantic.json');
    this.proceduralPath = customProceduralPath || PersistenceConfig.getFilePath('memory_procedural.json');
    this.loadState();
  }

  public static getInstance(bus?: EventEmitter): ThreeLayerMemoryManager {
    if (!ThreeLayerMemoryManager.instance) {
      ThreeLayerMemoryManager.instance = new ThreeLayerMemoryManager(bus || new EventEmitter());
    }
    return ThreeLayerMemoryManager.instance;
  }

  public static setInstance(instance: ThreeLayerMemoryManager): void {
    ThreeLayerMemoryManager.instance = instance;
  }

  private loadState(): void {
    // 1. Episodic
    if (fs.existsSync(this.episodicPath)) {
      try {
        this.episodic = JSON.parse(fs.readFileSync(this.episodicPath, 'utf8'));
      } catch {}
    }

    // 2. Semantic
    if (fs.existsSync(this.semanticPath)) {
      try {
        this.semantic = JSON.parse(fs.readFileSync(this.semanticPath, 'utf8'));
      } catch {}
    } else {
      // Seed initial verified semantic knowledge
      this.semantic = [
        {
          id: 'sem-seed-1',
          concept: 'Distributed Lock Architecture',
          category: 'architecture',
          summary: 'Redis Redlock protocol for multi-cluster state synchronization',
          content: 'Redlock algorithm requires quorum across N independent Redis nodes to prevent split-brain states.',
          provenanceSource: 'Redis Official Architecture Spec',
          sourceUrl: 'https://redis.io/topics/distlock',
          confidence: 0.95,
          verificationStatus: 'verified',
          verifiedBy: 'mgr-ava',
          createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
          updatedAt: new Date(Date.now() - 86400000 * 7).toISOString(),
          staleAfterDays: 90,
          tags: ['redis', 'architecture', 'distributed-systems'],
          departments: ['Engineering', 'Executive']
        },
        {
          id: 'sem-seed-2',
          concept: 'Strict Reviewer Independence',
          category: 'org_policy',
          summary: 'Author and worker cannot review their own deliverables',
          content: 'Hermes and Staffroom quality governance mandate: Task author or worker cannot verify evidence for their own initiative.',
          provenanceSource: 'Agent Office Governance Charter',
          confidence: 1.0,
          verificationStatus: 'verified',
          verifiedBy: 'boss-user',
          createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
          updatedAt: new Date(Date.now() - 86400000 * 14).toISOString(),
          staleAfterDays: 365,
          tags: ['governance', 'qa', 'compliance'],
          departments: ['Quality & Testing', 'Executive']
        }
      ];
      this.saveSemantic();
    }

    // 3. Procedural
    if (fs.existsSync(this.proceduralPath)) {
      try {
        this.procedural = JSON.parse(fs.readFileSync(this.proceduralPath, 'utf8'));
      } catch {}
    } else {
      // Seed initial procedural playbook
      this.procedural = [
        {
          id: 'proc-seed-1',
          skillId: 'secops:vulnerability-scan',
          name: 'Passive Security Reconnaissance Playbook',
          procedureType: 'troubleshooting',
          content: 'Steps to perform passive scope-validated DNS and HTTP security recon without active probe escalation.',
          codeOrInstructions: '1. Validate target against authorized scope.\n2. Execute dns_recon.\n3. Execute http_probe.\n4. Correlate findings.',
          allowedTools: ['dns_recon', 'http_probe', 'code_audit'],
          confidence: 0.9,
          provenance: 'SecOps Standard Playbook v1.0',
          version: '1.0.0',
          lastValidatedAt: new Date().toISOString(),
          isDeprecated: false,
          tags: ['secops', 'playbook', 'recon']
        }
      ];
      this.saveProcedural();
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

  private saveEpisodic(): void {
    this.atomicWrite(this.episodicPath, this.episodic);
  }

  private saveSemantic(): void {
    this.atomicWrite(this.semanticPath, this.semantic);
  }

  private saveProcedural(): void {
    this.atomicWrite(this.proceduralPath, this.procedural);
  }

  public isAccessAllowed(
    item: {
      isPrivate?: boolean;
      ownerEmployeeId?: string;
      restrictedToEmployeeId?: string;
      employeeId?: string;
      restrictedDepartments?: (Department | string)[];
      departments?: (Department | string)[];
    },
    queryingContext?: {
      employeeId?: string;
      department?: Department | string;
      isExecutiveOrAdmin?: boolean;
    }
  ): boolean {
    if (!queryingContext) return true; // Unspecified internal query (e.g. system maintenance/sweep)
    if (queryingContext.isExecutiveOrAdmin) return true;

    // 1. Check Private record boundary: employee cannot access private records of another
    if (item.isPrivate) {
      const targetEmp = item.restrictedToEmployeeId || item.ownerEmployeeId || item.employeeId;
      if (targetEmp && targetEmp !== queryingContext.employeeId) {
        return false;
      }
    }

    // 2. Check Restricted Departments boundary
    if (item.restrictedDepartments && item.restrictedDepartments.length > 0) {
      if (!queryingContext.department || !item.restrictedDepartments.includes(queryingContext.department)) {
        return false;
      }
    }

    return true;
  }

  // =========================================================================
  // 1. Episodic Memory Operations
  // =========================================================================

  public recordExperience(record: Omit<EpisodicMemoryRecord, 'id' | 'timestamp'>): EpisodicMemoryRecord {
    // Deduplication check: Avoid recording exact duplicate within last 5 minutes
    const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
    const isDuplicate = this.episodic.some(e =>
      e.taskId === record.taskId &&
      e.summary === record.summary &&
      e.outcome === record.outcome &&
      new Date(e.timestamp).getTime() > fiveMinutesAgo
    );

    if (isDuplicate) {
      return this.episodic.find(e => e.taskId === record.taskId && e.summary === record.summary)!;
    }

    const item: EpisodicMemoryRecord = {
      id: `ep-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      ...record,
      timestamp: new Date().toISOString()
    };

    this.episodic.unshift(item);
    // Bounded episodic retention (max 1000 items)
    if (this.episodic.length > 1000) {
      this.episodic.pop();
    }
    this.saveEpisodic();

    return item;
  }

  public getEpisodicRecords(filter?: {
    taskId?: string;
    employeeId?: string;
    outcome?: 'success' | 'failure' | 'blocked';
    category?: EpisodicMemoryRecord['category'];
    limit?: number;
    queryingContext?: {
      employeeId?: string;
      department?: Department | string;
      isExecutiveOrAdmin?: boolean;
    };
  }): EpisodicMemoryRecord[] {
    let list = [...this.episodic];
    if (filter?.queryingContext) {
      list = list.filter(e => this.isAccessAllowed(e, filter.queryingContext));
    }
    if (filter?.taskId) list = list.filter(e => e.taskId === filter.taskId);
    if (filter?.employeeId) list = list.filter(e => e.employeeId === filter.employeeId);
    if (filter?.outcome) list = list.filter(e => e.outcome === filter.outcome);
    if (filter?.category) list = list.filter(e => e.category === filter.category);
    return list.slice(0, filter?.limit || 100);
  }

  // =========================================================================
  // 2. Semantic Memory Operations
  // =========================================================================

  public storeKnowledge(
    record: Omit<SemanticMemoryRecord, 'id' | 'createdAt' | 'updatedAt'>
  ): SemanticMemoryRecord {
    const now = new Date().toISOString();
    const targetConcept = (record.concept || 'untitled-concept').toLowerCase();
    // Check if concept already exists -> update if newer/higher confidence
    const existingIdx = this.semantic.findIndex(s => (s.concept || '').toLowerCase() === targetConcept);

    if (existingIdx !== -1) {
      const existing = this.semantic[existingIdx];
      existing.summary = record.summary;
      existing.content = record.content;
      existing.confidence = Math.max(existing.confidence, record.confidence);
      existing.verificationStatus = record.verificationStatus;
      existing.verifiedBy = record.verifiedBy || existing.verifiedBy;
      existing.updatedAt = now;
      existing.staleAfterDays = record.staleAfterDays || existing.staleAfterDays;
      if (record.tags) {
        existing.tags = Array.from(new Set([...existing.tags, ...record.tags]));
      }
      this.saveSemantic();
      return existing;
    }

    const item: SemanticMemoryRecord = {
      id: `sem-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      ...record,
      createdAt: now,
      updatedAt: now
    };

    this.semantic.unshift(item);
    this.saveSemantic();
    return item;
  }

  public getSemanticRecords(filter?: {
    category?: SemanticMemoryRecord['category'];
    verificationStatus?: SemanticMemoryRecord['verificationStatus'];
    department?: Department | string;
    queryingContext?: {
      employeeId?: string;
      department?: Department | string;
      isExecutiveOrAdmin?: boolean;
    };
  }): SemanticMemoryRecord[] {
    let list = [...this.semantic];
    if (filter?.queryingContext) {
      list = list.filter(s => this.isAccessAllowed(s, filter.queryingContext));
    }
    if (filter?.category) list = list.filter(s => s.category === filter.category);
    if (filter?.verificationStatus) list = list.filter(s => s.verificationStatus === filter.verificationStatus);
    if (filter?.department) {
      list = list.filter(s => s.departments.includes(filter.department!));
    }
    return list;
  }

  // =========================================================================
  // 3. Procedural Memory Operations
  // =========================================================================

  public storeProcedure(
    record: Omit<ProceduralMemoryRecord, 'id' | 'lastValidatedAt' | 'isDeprecated'>
  ): ProceduralMemoryRecord {
    const existing = this.procedural.find(p => p.name.toLowerCase() === record.name.toLowerCase());
    if (existing) {
      existing.content = record.content;
      existing.codeOrInstructions = record.codeOrInstructions;
      existing.allowedTools = record.allowedTools;
      existing.version = record.version;
      existing.confidence = record.confidence;
      existing.lastValidatedAt = new Date().toISOString();
      this.saveProcedural();
      return existing;
    }

    const item: ProceduralMemoryRecord = {
      id: `proc-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      ...record,
      lastValidatedAt: new Date().toISOString(),
      isDeprecated: false
    };

    this.procedural.unshift(item);
    this.saveProcedural();
    return item;
  }

  public getProceduralRecords(filter?: {
    skillId?: string;
    procedureType?: ProceduralMemoryRecord['procedureType'];
    activeOnly?: boolean;
  }): ProceduralMemoryRecord[] {
    let list = [...this.procedural];
    if (filter?.skillId) list = list.filter(p => p.skillId === filter.skillId);
    if (filter?.procedureType) list = list.filter(p => p.procedureType === filter.procedureType);
    if (filter?.activeOnly) list = list.filter(p => !p.isDeprecated);
    return list;
  }

  // =========================================================================
  // 4. Stale Knowledge Sweeping & Memory Consolidation
  // =========================================================================

  /**
   * Sweeps semantic memory for records past their review window (staleAfterDays) or expiresAt date,
   * transitioning them to 'deprecated' status.
   */
  public sweepStaleKnowledge(): { deprecatedCount: number; deprecatedItems: string[] } {
    const now = Date.now();
    const deprecatedItems: string[] = [];

    for (const record of this.semantic) {
      if (record.verificationStatus === 'deprecated') continue;

      let isStale = false;

      // 1. Check explicit expiration
      if (record.expiresAt && new Date(record.expiresAt).getTime() < now) {
        isStale = true;
      }

      // 2. Check stale window
      const updatedTime = new Date(record.updatedAt).getTime();
      const ageDays = (now - updatedTime) / (1000 * 60 * 60 * 24);
      if (ageDays > (record.staleAfterDays || 30)) {
        isStale = true;
      }

      if (isStale) {
        record.verificationStatus = 'deprecated';
        deprecatedItems.push(record.concept);
      }
    }

    if (deprecatedItems.length > 0) {
      this.saveSemantic();
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'memory:stale_swept',
        timestamp: new Date().toISOString(),
        message: `🧹 Stale knowledge sweep: Marked ${deprecatedItems.length} concept(s) as deprecated: ${deprecatedItems.join(', ')}`
      });
    }

    return {
      deprecatedCount: deprecatedItems.length,
      deprecatedItems
    };
  }

  /**
   * Consolidates repeated episodic patterns into generalized semantic insights,
   * avoiding unbounded raw log growth.
   */
  public consolidateExperiences(): { consolidatedCount: number; newConcepts: string[] } {
    const newConcepts: string[] = [];
    const failureGroups: Map<string, EpisodicMemoryRecord[]> = new Map();

    // Group failure records by error reason / category
    for (const ep of this.episodic) {
      if (ep.outcome === 'failure' && ep.errorReason) {
        const key = ep.errorReason.slice(0, 60).toLowerCase();
        const group = failureGroups.get(key) || [];
        group.push(ep);
        failureGroups.set(key, group);
      }
    }

    // If an error pattern occurred 3+ times, consolidate into a semantic vulnerability/defect concept
    for (const [errorKey, records] of failureGroups.entries()) {
      if (records.length >= 3) {
        const conceptName = `Recurrent Operational Defect: ${errorKey.slice(0, 40)}`;
        const exists = this.semantic.some(s => s.concept === conceptName);
        if (!exists) {
          const consolidated = this.storeKnowledge({
            concept: conceptName,
            category: 'org_policy',
            summary: `Consolidated from ${records.length} episodic failures: ${errorKey}`,
            content: `Observed recurring failures across tasks: ${records.map(r => r.taskId).filter(Boolean).slice(0, 5).join(', ')}. Root cause: ${errorKey}. Avoid repeating identical parameters.`,
            provenanceSource: 'Consolidated Episodic Memory',
            confidence: 0.85,
            verificationStatus: 'verified',
            verifiedBy: 'system-consolidator',
            staleAfterDays: 60,
            tags: ['consolidated-experience', 'defect-pattern', 'preventative'],
            departments: ['Engineering', 'Quality & Testing']
          });
          newConcepts.push(consolidated.concept);
        }
      }
    }

    return {
      consolidatedCount: newConcepts.length,
      newConcepts
    };
  }

  /**
   * Evaluates memory retrieval relevance across all three layers with employee privacy boundaries.
   */
  public search(query: string, options?: {
    layer?: MemoryLayer;
    limit?: number;
    employeeId?: string;
    department?: Department | string;
    isExecutiveOrAdmin?: boolean;
  }): {
    episodic: Array<EpisodicMemoryRecord & { score: number }>;
    semantic: Array<SemanticMemoryRecord & { score: number }>;
    procedural: Array<ProceduralMemoryRecord & { score: number }>;
  } {
    const terms = query.toLowerCase().split(/\W+/).filter(t => t.length > 2);
    const scoreItem = (text: string): number => {
      if (terms.length === 0) return 1.0;
      let matches = 0;
      for (const t of terms) {
        if (text.toLowerCase().includes(t)) matches++;
      }
      return matches / terms.length;
    };

    const limit = options?.limit || 10;
    const queryingContext = options ? {
      employeeId: options.employeeId,
      department: options.department,
      isExecutiveOrAdmin: options.isExecutiveOrAdmin
    } : undefined;

    const scoredEpisodic = (options?.layer && options.layer !== 'episodic')
      ? []
      : this.episodic
          .filter(e => this.isAccessAllowed(e, queryingContext))
          .map(e => ({ ...e, score: scoreItem(`${e.summary} ${e.details} ${(e.tags || []).join(' ')}`) }))
          .filter(e => e.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, limit);

    const scoredSemantic = (options?.layer && options.layer !== 'semantic')
      ? []
      : this.semantic
          .filter(s => this.isAccessAllowed(s, queryingContext))
          .map(s => ({ ...s, score: scoreItem(`${s.concept} ${s.summary} ${s.content} ${(s.tags || []).join(' ')}`) }))
          .filter(s => s.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, limit);

    const scoredProcedural = (options?.layer && options.layer !== 'procedural')
      ? []
      : this.procedural
          .map(p => ({ ...p, score: scoreItem(`${p.name} ${p.content} ${p.codeOrInstructions} ${(p.tags || []).join(' ')}`) }))
          .filter(p => p.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, limit);

    return {
      episodic: scoredEpisodic,
      semantic: scoredSemantic,
      procedural: scoredProcedural
    };
  }
}

