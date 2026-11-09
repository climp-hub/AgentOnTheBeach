import fs from 'fs';
import path from 'path';
import { PersistenceConfig } from '../core/PersistenceConfig';
import { UiUxSearchTool } from '../tools/UiUxSearchTool';
import { TaskBoard } from '../core/TaskBoard';

export interface DesignCategoryMetadata {
  id: string;
  title: string;
  domain: string;
  description: string;
  sourceFile: string;
  icon: string;
  itemCount: number;
}

export interface DesignThemeTokens {
  id: string;
  name: string;
  description: string;
  bgCanvas: string;
  bgCard: string;
  bgPopover: string;
  textPrimary: string;
  textMuted: string;
  accentPrimary: string;
  accentHover: string;
  borderSubtle: string;
  borderFocus: string;
  ring: string;
}

export interface ContrastEvaluation {
  element: string;
  foreground: string;
  background: string;
  ratio: number;
  meetsWcagAA: boolean;
  meetsWcagAAA: boolean;
  thresholdAA: number;
}

export interface DesignProposalInput {
  title: string;
  objective: string;
  authorId?: string;
  styleId?: string;
  palette?: Record<string, string>;
  typography?: {
    headingFont?: string;
    bodyFont?: string;
    category?: string;
    googleFontsUrl?: string;
    cssImport?: string;
  };
  uxRules?: string[];
  provenance?: string;
  notes?: string;
}

export type DesignProposalStatus = 'pending_review' | 'approved_by_qa' | 'rejected' | 'approved';

export interface DesignProposal {
  id: string;
  title: string;
  objective: string;
  authorId: string;
  authorName: string;
  styleId?: string;
  styleName?: string;
  palette?: Record<string, string>;
  typography?: {
    headingFont?: string;
    bodyFont?: string;
    category?: string;
    googleFontsUrl?: string;
    cssImport?: string;
  };
  uxRules?: string[];
  provenance: string;
  notes?: string;
  status: DesignProposalStatus;
  createdAt: string;
  updatedAt: string;
  contrastChecks?: ContrastEvaluation[];
  qaReview?: {
    reviewerId: string;
    reviewerName: string;
    decision: 'approved_by_qa' | 'rejected';
    notes: string;
    reviewedAt: string;
  };
  bossApproval?: {
    approverId: string;
    approverName: string;
    approvedAt: string;
  };
}

export interface DesignDecisionRecord {
  id: string;
  proposalId: string;
  title: string;
  objective: string;
  styleId?: string;
  palette?: Record<string, string>;
  typography?: {
    headingFont?: string;
    bodyFont?: string;
  };
  uxRules?: string[];
  approvedBy: string;
  approvedAt: string;
  qaReviewer: string;
  designer: string;
  provenance: string;
}

export class DesignIntelligenceService {
  private static instance: DesignIntelligenceService;
  private searchTool: UiUxSearchTool;
  private taskBoard?: TaskBoard;

  public static readonly THEMES: Record<string, DesignThemeTokens> = {
    obsidian: {
      id: 'obsidian',
      name: 'Obsidian Onyx',
      description: 'Ultra-dark onyx surfaces with vibrant violet accents for focused cyber operations.',
      bgCanvas: '#141416',
      bgCard: '#1c1d22',
      bgPopover: '#20222a',
      textPrimary: '#f3f4f6',
      textMuted: '#9ca3af',
      accentPrimary: '#8b5cf6',
      accentHover: '#7c3aed',
      borderSubtle: '#27272a',
      borderFocus: '#8b5cf6',
      ring: 'rgba(139, 92, 246, 0.4)'
    },
    claude: {
      id: 'claude',
      name: 'Claude Warm Dark',
      description: 'Warm charcoal surfaces with terracotta copper accents and ivory typography.',
      bgCanvas: '#181715',
      bgCard: '#22201c',
      bgPopover: '#282522',
      textPrimary: '#f5f4ee',
      textMuted: '#a39e93',
      accentPrimary: '#d97757',
      accentHover: '#c46243',
      borderSubtle: '#2e2b26',
      borderFocus: '#d97757',
      ring: 'rgba(217, 119, 87, 0.4)'
    },
    midnight: {
      id: 'midnight',
      name: 'Midnight Monochrome',
      description: 'Deep high-contrast monochrome dark mode with pure white accents.',
      bgCanvas: '#09090b',
      bgCard: '#18181b',
      bgPopover: '#1c1c20',
      textPrimary: '#fafafa',
      textMuted: '#a1a1aa',
      accentPrimary: '#ffffff',
      accentHover: '#e4e4e7',
      borderSubtle: '#27272a',
      borderFocus: '#ffffff',
      ring: 'rgba(255, 255, 255, 0.3)'
    },
    slate: {
      id: 'slate',
      name: 'Executive Slate',
      description: 'Professional enterprise navy-slate palette with tactical sky blue highlights.',
      bgCanvas: '#0f172a',
      bgCard: '#1e293b',
      bgPopover: '#243248',
      textPrimary: '#f8fafc',
      textMuted: '#94a3b8',
      accentPrimary: '#38bdf8',
      accentHover: '#0ea5e9',
      borderSubtle: '#334155',
      borderFocus: '#38bdf8',
      ring: 'rgba(56, 189, 248, 0.4)'
    }
  };

  /** Explicit destination for the decisions log (tests inject an isolated path). */
  private readonly decisionsDocPath?: string;

  constructor(searchTool?: UiUxSearchTool, taskBoard?: TaskBoard, options: { decisionsDocPath?: string } = {}) {
    this.searchTool = searchTool || new UiUxSearchTool();
    this.taskBoard = taskBoard;
    this.decisionsDocPath = options.decisionsDocPath ? path.resolve(options.decisionsDocPath) : undefined;
  }

  public static getInstance(taskBoard?: TaskBoard): DesignIntelligenceService {
    if (!DesignIntelligenceService.instance) {
      DesignIntelligenceService.instance = new DesignIntelligenceService(undefined, taskBoard);
    } else if (taskBoard && !DesignIntelligenceService.instance.taskBoard) {
      DesignIntelligenceService.instance.taskBoard = taskBoard;
    }
    return DesignIntelligenceService.instance;
  }

  public setTaskBoard(taskBoard: TaskBoard): void {
    this.taskBoard = taskBoard;
  }

  private getProposalsFilePath(): string {
    return PersistenceConfig.getFilePath('design_proposals.json');
  }

  private getDecisionsFilePath(): string {
    return PersistenceConfig.getFilePath('design_decisions.json');
  }

  /** Injected path, else PersistenceConfig (DESIGN_DECISIONS_DOC_PATH or the default docs/DESIGN_DECISIONS.md). */
  public getDesignDecisionsDocPath(): string {
    return this.decisionsDocPath || PersistenceConfig.getDesignDecisionsDocPath();
  }

  /**
   * Search offline design database across domains.
   */
  public async search(query: string, domain?: string, maxResults: number = 6): Promise<any> {
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      throw new Error('Search query is required and must be non-empty.');
    }

    const res = await this.searchTool.execute({
      query: query.trim(),
      domain: domain || undefined,
      maxResults
    });

    if (!res.success) {
      throw new Error(res.error || 'UI/UX search execution failed.');
    }

    return res.data || { output: res.output };
  }

  /**
   * Generate complete design system recommendation offline using BM25 engine.
   */
  public async generateRecommendation(
    query: string,
    options?: { variance?: number; motion?: number; density?: number; projectName?: string }
  ): Promise<any> {
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      throw new Error('Design recommendation query is required.');
    }

    const res = await this.searchTool.execute({
      query: query.trim(),
      designSystem: true,
      variance: options?.variance,
      motion: options?.motion,
      density: options?.density,
      projectName: options?.projectName
    });

    if (!res.success) {
      throw new Error(res.error || 'Design system generation failed.');
    }

    return res.data || { output: res.output };
  }

  /**
   * Retrieve catalog of design intelligence categories.
   */
  public getCategories(): DesignCategoryMetadata[] {
    return [
      {
        id: 'styles',
        title: 'UI Design Styles',
        domain: 'style',
        description: '79+ curated design styles with mood keywords, effects, light/dark support, and accessibility considerations.',
        sourceFile: 'styles.csv',
        icon: 'Palette',
        itemCount: 79
      },
      {
        id: 'colors',
        title: 'Color Palettes',
        domain: 'color',
        description: '192+ verified multi-color schemes with background, surface, primary, accent, and contrast notes.',
        sourceFile: 'colors.csv',
        icon: 'Droplet',
        itemCount: 192
      },
      {
        id: 'typography',
        title: 'Typography & Font Pairings',
        domain: 'typography',
        description: 'Curated Google Font pairings (Sans, Serif, Display) with CSS imports and mood descriptors.',
        sourceFile: 'typography.csv',
        icon: 'Type',
        itemCount: 45
      },
      {
        id: 'ux',
        title: 'UX Guidelines & Accessibility',
        domain: 'ux',
        description: '119+ UX heuristics, WCAG 2.2 AA contrast rules, mobile touch target standards, and anti-patterns.',
        sourceFile: 'ux-guidelines.csv',
        icon: 'CheckSquare',
        itemCount: 119
      },
      {
        id: 'recommendation',
        title: 'Design System Generator',
        domain: 'design-system',
        description: 'Unified synthesis combining matching style, color palette, typography pairing, and UX rules.',
        sourceFile: 'design_system.py',
        icon: 'Sparkles',
        itemCount: 1
      }
    ];
  }

  /**
   * Evaluate color contrast ratio according to WCAG 2.2 specs.
   */
  public static calculateContrastRatio(hex1: string, hex2: string): number {
    const lum1 = DesignIntelligenceService.getRelativeLuminance(hex1);
    const lum2 = DesignIntelligenceService.getRelativeLuminance(hex2);
    const brightest = Math.max(lum1, lum2);
    const darkest = Math.min(lum1, lum2);
    return Number(((brightest + 0.05) / (darkest + 0.05)).toFixed(2));
  }

  private static getRelativeLuminance(hexColor: string): number {
    let cleanHex = hexColor.replace(/^#/, '');
    if (cleanHex.length === 3) {
      cleanHex = cleanHex.split('').map(c => c + c).join('');
    }
    if (cleanHex.length !== 6) {
      return 0.5;
    }

    const r = parseInt(cleanHex.substring(0, 2), 16) / 255;
    const g = parseInt(cleanHex.substring(2, 4), 16) / 255;
    const b = parseInt(cleanHex.substring(4, 6), 16) / 255;

    const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  }

  /**
   * Compare proposed tokens against an active base theme.
   */
  public compareTokens(
    proposedTokens: Record<string, string>,
    baseThemeId: string = 'obsidian'
  ): {
    baseTheme: DesignThemeTokens;
    proposedTokens: Record<string, string>;
    diff: Array<{ token: string; baseValue: string; proposedValue: string; changed: boolean }>;
    contrastEvaluations: ContrastEvaluation[];
    allPassAA: boolean;
  } {
    const baseTheme = DesignIntelligenceService.THEMES[baseThemeId] || DesignIntelligenceService.THEMES.obsidian;

    const diff: Array<{ token: string; baseValue: string; proposedValue: string; changed: boolean }> = [];
    const evaluations: ContrastEvaluation[] = [];

    // Map common token names
    const tokenMap: Record<string, keyof DesignThemeTokens> = {
      background: 'bgCanvas',
      bgCanvas: 'bgCanvas',
      card: 'bgCard',
      bgCard: 'bgCard',
      primary: 'accentPrimary',
      accentPrimary: 'accentPrimary',
      foreground: 'textPrimary',
      textPrimary: 'textPrimary',
      muted: 'textMuted',
      textMuted: 'textMuted',
      border: 'borderSubtle',
      borderSubtle: 'borderSubtle'
    };

    for (const [propKey, baseField] of Object.entries(tokenMap)) {
      const baseVal = String(baseTheme[baseField]);
      const propVal = proposedTokens[propKey] || proposedTokens[baseField] || baseVal;
      diff.push({
        token: propKey,
        baseValue: baseVal,
        proposedValue: propVal,
        changed: baseVal.toLowerCase() !== propVal.toLowerCase()
      });
    }

    // Evaluate contrast for proposed text vs background
    const bg = proposedTokens.background || proposedTokens.bgCanvas || baseTheme.bgCanvas;
    const cardBg = proposedTokens.card || proposedTokens.bgCard || baseTheme.bgCard;
    const text = proposedTokens.foreground || proposedTokens.textPrimary || baseTheme.textPrimary;
    const primary = proposedTokens.primary || proposedTokens.accentPrimary || baseTheme.accentPrimary;
    const onPrimary = proposedTokens.onPrimary || '#ffffff';

    const textVsBg = DesignIntelligenceService.calculateContrastRatio(text, bg);
    evaluations.push({
      element: 'Body Text vs Canvas Background',
      foreground: text,
      background: bg,
      ratio: textVsBg,
      meetsWcagAA: textVsBg >= 4.5,
      meetsWcagAAA: textVsBg >= 7.0,
      thresholdAA: 4.5
    });

    const textVsCard = DesignIntelligenceService.calculateContrastRatio(text, cardBg);
    evaluations.push({
      element: 'Body Text vs Card Surface',
      foreground: text,
      background: cardBg,
      ratio: textVsCard,
      meetsWcagAA: textVsCard >= 4.5,
      meetsWcagAAA: textVsCard >= 7.0,
      thresholdAA: 4.5
    });

    const onPrimaryVsPrimary = DesignIntelligenceService.calculateContrastRatio(onPrimary, primary);
    evaluations.push({
      element: 'Button Label (onPrimary) vs Primary Accent',
      foreground: onPrimary,
      background: primary,
      ratio: onPrimaryVsPrimary,
      meetsWcagAA: onPrimaryVsPrimary >= 3.0,
      meetsWcagAAA: onPrimaryVsPrimary >= 4.5,
      thresholdAA: 3.0
    });

    const allPassAA = evaluations.every(e => e.meetsWcagAA);

    return {
      baseTheme,
      proposedTokens,
      diff,
      contrastEvaluations: evaluations,
      allPassAA
    };
  }

  /**
   * Load all design proposals from persistence.
   */
  public getProposals(): DesignProposal[] {
    const filePath = this.getProposalsFilePath();
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (err) {
      console.error('[DesignIntelligenceService] Failed to read design_proposals.json:', err);
    }
    return [];
  }

  /**
   * Save all design proposals to persistence.
   */
  private saveProposals(proposals: DesignProposal[]): void {
    const filePath = this.getProposalsFilePath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(proposals, null, 2), 'utf-8');
  }

  /**
   * Submit a new design proposal (by Designer Liam Rossi).
   */
  public proposeDesign(input: DesignProposalInput): DesignProposal {
    if (!input.title || input.title.trim().length === 0) {
      throw new Error('Proposal title is required.');
    }
    if (!input.objective || input.objective.trim().length === 0) {
      throw new Error('Design objective is required.');
    }

    const authorId = input.authorId || 'worker-designer';
    const authorName = authorId === 'worker-designer' ? 'Liam Rossi' : authorId;

    // Run contrast checks if palette is provided
    let contrastChecks: ContrastEvaluation[] | undefined;
    if (input.palette) {
      const comparison = this.compareTokens(input.palette);
      contrastChecks = comparison.contrastEvaluations;
    }

    const proposal: DesignProposal = {
      id: `prop-design-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5)}`,
      title: input.title.trim(),
      objective: input.objective.trim(),
      authorId,
      authorName,
      styleId: input.styleId,
      palette: input.palette,
      typography: input.typography,
      uxRules: input.uxRules,
      provenance: input.provenance || 'ui-ux-pro-max-skill (vendored offline BM25 catalog)',
      notes: input.notes,
      status: 'pending_review',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      contrastChecks
    };

    const proposals = this.getProposals();
    proposals.push(proposal);
    this.saveProposals(proposals);

    return proposal;
  }

  /**
   * Review a design proposal (Independent QA Lead review).
   * Invariant: Proposal author CANNOT review their own proposal.
   */
  public reviewProposal(
    proposalId: string,
    reviewerId: string,
    decision: 'approved_by_qa' | 'rejected',
    notes: string,
    reviewerName?: string
  ): DesignProposal {
    const proposals = this.getProposals();
    const proposal = proposals.find(p => p.id === proposalId);
    if (!proposal) {
      throw new Error(`Design proposal "${proposalId}" not found.`);
    }

    // Invariant: Author CANNOT review own proposal
    if (proposal.authorId === reviewerId) {
      throw new Error(`Independent QA constraint violated: Proposal author "${reviewerId}" cannot review their own proposal.`);
    }

    if (!notes || notes.trim().length === 0) {
      throw new Error('QA review notes are required.');
    }

    proposal.status = decision;
    proposal.updatedAt = new Date().toISOString();
    proposal.qaReview = {
      reviewerId,
      reviewerName: reviewerName || (reviewerId === 'lead-marcus' ? 'Marcus Brody' : reviewerId),
      decision,
      notes: notes.trim(),
      reviewedAt: new Date().toISOString()
    };

    this.saveProposals(proposals);
    return proposal;
  }

  /**
   * Final Executive/Boss Approval.
   * Invariant: Proposal must be in 'approved_by_qa' status first.
   */
  public approveProposal(proposalId: string, approverId: string, approverName?: string): DesignProposal {
    const proposals = this.getProposals();
    const proposal = proposals.find(p => p.id === proposalId);
    if (!proposal) {
      throw new Error(`Design proposal "${proposalId}" not found.`);
    }

    if (proposal.status !== 'approved_by_qa') {
      throw new Error(`Proposal cannot be approved by executive: status is "${proposal.status}". Must be "approved_by_qa" first.`);
    }

    proposal.status = 'approved';
    proposal.updatedAt = new Date().toISOString();
    proposal.bossApproval = {
      approverId,
      approverName: approverName || (approverId === 'boss-user' ? 'Human Boss' : approverId),
      approvedAt: new Date().toISOString()
    };

    this.saveProposals(proposals);

    // Record formal decision
    this.recordDecision(proposal);

    return proposal;
  }

  /**
   * Load formal design decisions.
   */
  public getDecisions(): DesignDecisionRecord[] {
    const filePath = this.getDecisionsFilePath();
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (err) {
      console.error('[DesignIntelligenceService] Failed to read design_decisions.json:', err);
    }
    return [];
  }

  /**
   * Save formal decision to data/design_decisions.json and docs/DESIGN_DECISIONS.md
   */
  private recordDecision(proposal: DesignProposal): void {
    const record: DesignDecisionRecord = {
      id: `dec-${Date.now().toString().slice(-6)}`,
      proposalId: proposal.id,
      title: proposal.title,
      objective: proposal.objective,
      styleId: proposal.styleId,
      palette: proposal.palette,
      typography: proposal.typography ? {
        headingFont: proposal.typography.headingFont,
        bodyFont: proposal.typography.bodyFont
      } : undefined,
      uxRules: proposal.uxRules,
      approvedBy: proposal.bossApproval?.approverName || 'Human Boss',
      approvedAt: proposal.bossApproval?.approvedAt || new Date().toISOString(),
      qaReviewer: proposal.qaReview?.reviewerName || 'Marcus Brody',
      designer: proposal.authorName,
      provenance: proposal.provenance
    };

    // Save to JSON store
    const decisions = this.getDecisions();
    decisions.push(record);
    const filePath = this.getDecisionsFilePath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(decisions, null, 2), 'utf-8');

    // Append to docs/DESIGN_DECISIONS.md
    try {
      this.appendDecisionToDoc(record);
    } catch (err) {
      console.error('[DesignIntelligenceService] Failed to append to docs/DESIGN_DECISIONS.md:', err);
    }
  }

  private appendDecisionToDoc(decision: DesignDecisionRecord): void {
    const docPath = this.getDesignDecisionsDocPath();
    const dir = path.dirname(docPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (!fs.existsSync(docPath)) {
      const header = `# Architecture & Design Decisions Log

This document tracks all formal Design System decisions approved by the Human Boss and verified by Independent QA.

## Invariants & Review Pipeline
- **WCAG 2.2 AA Conformance**: Minimum 4.5:1 text contrast and 3:1 focus/component contrast.
- **4 Active Theme Preservation**: Obsidian Onyx, Claude Warm Dark, Midnight Monochrome, and Executive Slate.
- **Three.js 3D Preservation**: Voxel characters, lighting, camera controls, and shaders are frozen and inviolable.
- **Independent QA Review Gate**: Finding/proposal author cannot review their own proposal.

---

`;
      fs.writeFileSync(docPath, header, 'utf-8');
    }

    const entry = `### [${decision.id}] ${decision.title}
- **Date Approved:** ${decision.approvedAt}
- **Objective:** ${decision.objective}
- **Designer (Author):** ${decision.designer}
- **QA Reviewer:** ${decision.qaReviewer}
- **Executive Signoff:** ${decision.approvedBy}
- **Style ID:** ${decision.styleId || 'N/A'}
- **Provenance:** ${decision.provenance}
${decision.typography ? `- **Typography:** Heading: \`${decision.typography.headingFont}\`, Body: \`${decision.typography.bodyFont}\`\n` : ''}${decision.palette ? `- **Palette:** \`${JSON.stringify(decision.palette)}\`\n` : ''}${decision.uxRules && decision.uxRules.length > 0 ? `- **UX Rules:**\n  - ${decision.uxRules.join('\n  - ')}\n` : ''}
---
`;

    fs.appendFileSync(docPath, entry, 'utf-8');
  }

  /**
   * Human Boss requests design research from worker-designer (Liam Rossi).
   */
  public requestDesignTask(objective: string, requestedBy: string = 'Human Boss', priority: 'low' | 'medium' | 'high' | 'urgent' = 'medium') {
    if (!objective || objective.trim().length === 0) {
      throw new Error('Design objective is required.');
    }

    if (!this.taskBoard) {
      // Create minimal task representation if TaskBoard is not attached
      return {
        id: `task-design-${Date.now().toString().slice(-6)}`,
        title: `Design Research: ${objective.trim()}`,
        description: `Investigate design intelligence and formulate structured design proposal for: ${objective.trim()}`,
        department: 'Engineering & Automation',
        assignedWorkerId: 'worker-designer',
        assignedLeadId: 'lead-alex',
        requiredSkillId: 'design:ui-ux-pro-max',
        requiredCapabilities: ['ui-design', 'design-system'],
        status: 'pending',
        priority
      };
    }

    return this.taskBoard.createTask(
      `Design Research: ${objective.trim()}`,
      `Human Boss requested design research: "${objective.trim()}". Search design intelligence, evaluate style and color palettes, verify WCAG contrast, and submit proposal for QA review.`,
      'Engineering & Automation',
      priority,
      requestedBy,
      {
        assignedWorkerId: 'worker-designer',
        assignedLeadId: 'lead-alex',
        requiredSkillId: 'design:ui-ux-pro-max',
        requiredCapabilities: ['ui-design', 'design-system']
      }
    );
  }
}
