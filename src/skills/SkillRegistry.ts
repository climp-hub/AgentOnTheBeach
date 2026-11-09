import fs from 'fs';
import path from 'path';
import { Department, AgentProfile } from '../core/types';
import {
  SkillDefinition,
  SkillMatchResult,
  SkillManifest,
  SkillExecutionRecord,
  SkillExecutionPolicy,
  TaskDecompositionPlan,
  TaskDecompositionSubtask
} from './types';
import { DEFAULT_SKILLS } from './defaultSkills';

export class SkillRegistry {
  private static instance: SkillRegistry;
  private skills: Map<string, SkillDefinition> = new Map();
  private disabledSkills: Map<string, string> = new Map();
  private pinnedVersions: Map<string, string> = new Map();
  private roleAssignments: Map<string, Set<string>> = new Map();
  private executionHistory: SkillExecutionRecord[] = [];
  private discoveredPaths: Set<string> = new Set();

  constructor(initialSkills: SkillDefinition[] = DEFAULT_SKILLS) {
    for (const skill of initialSkills) {
      this.registerSkill(skill);
    }
  }

  public static getInstance(): SkillRegistry {
    if (!SkillRegistry.instance) {
      SkillRegistry.instance = new SkillRegistry();
    }
    return SkillRegistry.instance;
  }

  /**
   * Validates a skill definition against organizational standards.
   */
  public validateSkill(skill: Partial<SkillDefinition>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!skill.id || typeof skill.id !== 'string') {
      errors.push('Skill id is required and must be a string.');
    } else {
      // Validate lowercase-hyphenated format, allowing optional single colon for department prefix (e.g. 'secops:threat-modeling')
      const validIdFormat = /^[a-z0-9]+(-[a-z0-9]+)*(:[a-z0-9]+(-[a-z0-9]+)*)?$/;
      if (!validIdFormat.test(skill.id)) {
        errors.push(`Skill id "${skill.id}" is not in valid lowercase-hyphenated format (e.g. 'threat-modeling' or 'secops:threat-modeling').`);
      }
    }

    if (!skill.name || skill.name.trim().length === 0) {
      errors.push('Skill name is required.');
    }

    if (!skill.description || typeof skill.description !== 'string') {
      errors.push('Skill description is required.');
    } else if (skill.description.trim().length < 80) {
      errors.push(`Skill description is too thin (${skill.description.trim().length} chars) to trigger reliably. Minimum is 80 characters.`);
    }

    if (!skill.department) {
      errors.push('Skill owning department is required.');
    }

    if (!skill.role) {
      errors.push('Skill responsible agent role is required.');
    }

    if (!Array.isArray(skill.triggers) || skill.triggers.length === 0) {
      errors.push('Skill must specify at least one trigger keyword or pattern.');
    }

    if (!Array.isArray(skill.requiredCapabilities) || skill.requiredCapabilities.length === 0) {
      errors.push('Skill must specify at least one required capability tag.');
    }

    if (!Array.isArray(skill.allowedTools)) {
      errors.push('Skill must declare an allowedTools list (can be empty, but must be an array).');
    } else {
      if (skill.allowedTools.includes('*')) {
        errors.push('Skill cannot specify wildcard "*" in allowedTools. Concrete approved tools must be declared.');
      }
      for (const t of skill.allowedTools) {
        if (typeof t !== 'string' || !/^[a-z0-9_-]+$/.test(t)) {
          errors.push(`Invalid tool identifier "${t}" in allowedTools.`);
        }
      }
    }

    if (!skill.outputContract || typeof skill.outputContract !== 'object') {
      errors.push('Skill must specify an outputContract object.');
    } else {
      const validFormats = ['markdown', 'json', 'code', 'raw'];
      if (!validFormats.includes(skill.outputContract.format)) {
        errors.push(`Invalid outputContract format "${skill.outputContract.format}". Must be one of: ${validFormats.join(', ')}.`);
      }
      if (!Array.isArray(skill.outputContract.requiredSections) || skill.outputContract.requiredSections.length === 0) {
        errors.push('Skill outputContract must specify at least one requiredSection.');
      } else {
        for (const s of skill.outputContract.requiredSections) {
          if (typeof s !== 'string' || s.trim().length === 0) {
            errors.push('Each requiredSection in outputContract must be a non-empty string.');
          }
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Registers a skill in the registry after contract validation.
   */
  public registerSkill(skill: SkillDefinition): void {
    const validation = this.validateSkill(skill);
    if (!validation.valid) {
      throw new Error(`Skill registration failed for "${skill.id || 'unknown'}": ${validation.errors.join('; ')}`);
    }

    // Check version pinning if established
    const pinned = this.pinnedVersions.get(skill.id);
    if (pinned && skill.version && skill.version !== pinned) {
      throw new Error(`Skill version pinning violation for "${skill.id}": Expected version ${pinned}, but received ${skill.version}`);
    }

    skill.enabled = skill.enabled !== false && !this.disabledSkills.has(skill.id);
    skill.isHydrated = skill.isHydrated ?? true;

    this.skills.set(skill.id, skill);

    // Track default role assignment
    if (skill.role) {
      this.assignSkillToRole(skill.id, skill.role);
    }

    // Also register alias without department prefix if present (e.g. 'threat-modeling' for 'secops:threat-modeling')
    if (skill.id.includes(':')) {
      const bareName = skill.id.split(':')[1];
      if (!this.skills.has(bareName)) {
        this.skills.set(bareName, skill);
      }
    }
  }

  public getSkill(id: string): SkillDefinition | undefined {
    return this.skills.get(id);
  }

  public getAllSkills(): SkillDefinition[] {
    const unique = new Map<string, SkillDefinition>();
    for (const [id, skill] of this.skills.entries()) {
      if (id === skill.id) {
        unique.set(id, skill);
      }
    }
    return Array.from(unique.values());
  }

  public getSkillsByDepartment(department: Department): SkillDefinition[] {
    return this.getAllSkills().filter(s => s.department === department);
  }

  public findSkillsByCapability(capability: string): SkillDefinition[] {
    const needle = capability.toLowerCase().trim();
    return this.getAllSkills().filter(s => 
      s.requiredCapabilities.some(c => c.toLowerCase() === needle)
    );
  }

  // =========================================================================
  // Manifest & On-Demand Hydration
  // =========================================================================

  /**
   * Returns a compact capability manifest (~43 tokens) for prompt injection.
   */
  public getSkillManifest(id: string): SkillManifest | undefined {
    const skill = this.getSkill(id);
    if (!skill) return undefined;

    return {
      id: skill.id,
      name: skill.name,
      role: skill.role,
      department: skill.department,
      summary: skill.description.split('.')[0] + '.',
      version: skill.version || '1.0.0',
      provenance: skill.provenance || 'Native',
      license: skill.license || 'MIT',
      enabled: this.isSkillEnabled(skill.id),
      isHydrated: Boolean(skill.isHydrated && skill.instructions)
    };
  }

  /**
   * Returns all manifests for zero-bloat system prompt injection.
   */
  public getAllSkillManifests(): SkillManifest[] {
    return this.getAllSkills().map(s => this.getSkillManifest(s.id)!);
  }

  /**
   * Hydrates detailed skill instructions from disk on demand.
   */
  public hydrateSkill(id: string): SkillDefinition | undefined {
    const skill = this.getSkill(id);
    if (!skill) return undefined;

    if (skill.instructions && skill.isHydrated) {
      return skill;
    }

    if (skill.filePath && fs.existsSync(skill.filePath)) {
      try {
        const content = fs.readFileSync(skill.filePath, 'utf8');
        const reloaded = this.loadFromMarkdown(content, skill.department, skill.role);
        skill.instructions = reloaded.instructions;
        skill.neverConstraints = reloaded.neverConstraints;
        skill.isHydrated = true;
      } catch (err) {
        console.warn(`[SkillRegistry] Failed to hydrate skill ${id} from ${skill.filePath}:`, err);
      }
    }

    skill.isHydrated = true;
    return skill;
  }

  // =========================================================================
  // Local Discovery
  // =========================================================================

  /**
   * Discovers locally available SKILL.md files in a target directory.
   */
  public discoverLocalSkills(directoryPath?: string): number {
    const baseDir = directoryPath || path.resolve(process.cwd(), 'skills');
    if (!fs.existsSync(baseDir)) {
      return 0;
    }

    let count = 0;
    const findSkillFiles = (dir: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          findSkillFiles(fullPath);
        } else if (entry.isFile() && (entry.name === 'SKILL.md' || entry.name.endsWith('.skill.md'))) {
          if (!this.discoveredPaths.has(fullPath)) {
            try {
              const content = fs.readFileSync(fullPath, 'utf8');
              const skill = this.loadFromMarkdown(content);
              skill.filePath = fullPath;
              this.discoveredPaths.add(fullPath);
              count++;
            } catch (err: any) {
              console.warn(`[SkillRegistry] Failed to load discovered skill at ${fullPath}:`, err.message);
            }
          }
        }
      }
    };

    findSkillFiles(baseDir);
    return count;
  }

  // =========================================================================
  // Version Pinning & Lifecycle (Enable / Disable)
  // =========================================================================

  public pinVersion(skillId: string, version: string): void {
    const skill = this.getSkill(skillId);
    if (skill && skill.version && skill.version !== version) {
      throw new Error(`Cannot pin version ${version} on skill ${skillId} (currently at ${skill.version})`);
    }
    this.pinnedVersions.set(skillId, version);
    if (skill) {
      skill.pinnedVersion = version;
    }
  }

  public getSkillVersion(skillId: string): string | undefined {
    return this.getSkill(skillId)?.version;
  }

  public enableSkill(skillId: string): boolean {
    const skill = this.getSkill(skillId);
    if (!skill) return false;
    this.disabledSkills.delete(skillId);
    skill.enabled = true;
    return true;
  }

  public disableSkill(skillId: string, reason = 'Administrative disable'): boolean {
    const skill = this.getSkill(skillId);
    if (!skill) return false;
    this.disabledSkills.set(skillId, reason);
    skill.enabled = false;
    return true;
  }

  public isSkillEnabled(skillId: string): boolean {
    const skill = this.getSkill(skillId);
    if (!skill) return false;
    return !this.disabledSkills.has(skillId) && skill.enabled !== false;
  }

  public getDisabledSkills(): { id: string; reason: string }[] {
    const list: { id: string; reason: string }[] = [];
    for (const [id, reason] of this.disabledSkills.entries()) {
      list.push({ id, reason });
    }
    return list;
  }

  // =========================================================================
  // Role Assignments & Permissions
  // =========================================================================

  public assignSkillToRole(skillId: string, role: string): void {
    const cleanRole = role.toLowerCase().trim();
    if (!this.roleAssignments.has(cleanRole)) {
      this.roleAssignments.set(cleanRole, new Set());
    }
    this.roleAssignments.get(cleanRole)!.add(skillId);
  }

  public getSkillsForRole(role: string): SkillDefinition[] {
    const cleanRole = role.toLowerCase().trim();
    const assignedIds = this.roleAssignments.get(cleanRole);
    if (!assignedIds) {
      return this.getAllSkills().filter(s => s.role.toLowerCase() === cleanRole);
    }
    return Array.from(assignedIds).map(id => this.getSkill(id)!).filter(Boolean);
  }

  public canAgentExecuteSkill(
    agent: { id: string; role: string; department: Department; capabilities?: string[] },
    skillId: string,
    context?: { targetFiles?: string[]; hasActiveScanAuth?: boolean }
  ): SkillExecutionPolicy {
    const skill = this.getSkill(skillId);
    if (!skill) {
      return { canExecute: false, reason: `Skill "${skillId}" not found in registry.` };
    }

    if (!this.isSkillEnabled(skillId)) {
      const reason = this.disabledSkills.get(skillId) || 'Skill is disabled';
      return { canExecute: false, reason: `Skill "${skillId}" is currently disabled: ${reason}` };
    }

    // Role check: agent must match the skill's assigned role or department lead authority
    const cleanRole = agent.role.toLowerCase().trim();
    const isAssigned = (this.roleAssignments.get(cleanRole)?.has(skillId) ||
      skill.role.toLowerCase() === cleanRole ||
      agent.role.toLowerCase().includes('lead') ||
      agent.id === 'mgr-ava' ||
      agent.role.toLowerCase().includes('ceo'));

    if (!isAssigned && skill.department !== agent.department) {
      return {
        canExecute: false,
        reason: `Role mismatch: Agent with role "${agent.role}" in "${agent.department}" is not authorized for skill "${skillId}" (assigned to "${skill.role}" in "${skill.department}").`
      };
    }

    // Strict Security Invariant: Humanizer prose constraint
    if (skill.id === 'comm:humanizer-prose' || skillId === 'comm:humanizer-prose') {
      const files = context?.targetFiles || [];
      const codeExtensions = ['.ts', '.js', '.py', '.json', '.sh', '.css', '.html', '.sql', '.yaml', '.yml'];
      const violatesProseConstraint = files.some(f => codeExtensions.some(ext => f.toLowerCase().endsWith(ext)));

      if (violatesProseConstraint) {
        return {
          canExecute: false,
          reason: 'Prose Protection Invariant: humanizer-prose is strictly restricted to narrative prose and cannot mutate source code, configuration files, or logs.'
        };
      }
    }

    return {
      canExecute: true,
      requiresLeadApproval: skill.approvalRequirements === 'lead_approval' || skill.riskClassification === 'high',
      requiresExecutiveApproval: skill.approvalRequirements === 'executive_approval' || skill.riskClassification === 'critical',
      requiresIndependentQa: skill.approvalRequirements === 'independent_qa'
    };
  }

  // =========================================================================
  // Execution History & Telemetry
  // =========================================================================

  public recordExecution(record: SkillExecutionRecord): void {
    if (!record.id) {
      record.id = `exec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    }
    if (!record.timestamp) {
      record.timestamp = new Date().toISOString();
    }
    this.executionHistory.push(record);
    if (this.executionHistory.length > 500) {
      this.executionHistory.shift();
    }
  }

  public getExecutionHistory(skillId?: string, employeeId?: string): SkillExecutionRecord[] {
    return this.executionHistory.filter(r => {
      if (skillId && r.skillId !== skillId) return false;
      if (employeeId && r.employeeId !== employeeId) return false;
      return true;
    });
  }

  // =========================================================================
  // Intent Matching & Task Decomposition
  // =========================================================================

  /**
   * Matches skills for a given task title and description.
   * Uses deterministic trigger scoring, capability mapping, and department weights.
   */
  public matchSkillsForTask(
    taskTitle: string,
    taskDescription: string,
    preferredDepartmentOrWorkers?: Department | AgentProfile[],
    availableWorkersList?: AgentProfile[]
  ): SkillMatchResult[] {
    const query = `${taskTitle} ${taskDescription}`.toLowerCase();
    const results: SkillMatchResult[] = [];

    let preferredDepartment: Department | undefined;
    let availableWorkers: AgentProfile[] = [];

    if (typeof preferredDepartmentOrWorkers === 'string') {
      preferredDepartment = preferredDepartmentOrWorkers as Department;
      if (Array.isArray(availableWorkersList)) {
        availableWorkers = availableWorkersList;
      }
    } else if (Array.isArray(preferredDepartmentOrWorkers)) {
      availableWorkers = preferredDepartmentOrWorkers;
    }

    for (const skill of this.getAllSkills()) {
      if (!this.isSkillEnabled(skill.id)) continue;

      let score = 0;
      const matchedTriggers: string[] = [];

      // 1. Direct Trigger Matching
      for (const trigger of skill.triggers) {
        const lowerTrig = trigger.toLowerCase();
        if (query.includes(lowerTrig)) {
          matchedTriggers.push(trigger);
          if (taskTitle.toLowerCase().includes(lowerTrig)) {
            score += 45;
          } else {
            score += 25;
          }
        }
      }

      // 2. Capability Tag Matching
      for (const cap of skill.requiredCapabilities) {
        const lowerCap = cap.toLowerCase();
        if (query.includes(lowerCap)) {
          score += 15;
        }
      }

      // 3. Preferred Department Bonus
      if (preferredDepartment && skill.department === preferredDepartment) {
        score += 10;
      }

      // 4. Exact skill ID or name match in title or description
      const idPart = skill.id.includes(':') ? skill.id.split(':')[1] : skill.id;
      if (query.includes(idPart.replace(/-/g, ' '))) {
        score += 30;
      }

      if (score > 0 && matchedTriggers.length > 0) {
        const confidence = Math.min(1.0, Math.max(0.1, Number((score / 100).toFixed(2))));

        let recommendedWorkerId: string | undefined;
        if (availableWorkers.length > 0) {
          const deptWorkers = availableWorkers.filter(w => w.department === skill.department);
          if (deptWorkers.length > 0) {
            const best = deptWorkers.find(w => 
              skill.requiredCapabilities.every(c => (w.capabilities || []).includes(c))
            );
            recommendedWorkerId = best ? best.id : deptWorkers[0].id;
          }
        }

        results.push({
          skill,
          confidence,
          matchedTriggers,
          recommendedDepartment: skill.department,
          recommendedRole: skill.role,
          recommendedWorkerId
        });
      }
    }

    // Sort descending by confidence
    return results.sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Decomposes a task into structured subtasks based on the matched skill contract.
   * If the skill mandates independent review, attaches an independent reviewer subtask.
   */
  public decomposeTask(
    skillOrId: SkillDefinition | string,
    taskTitle: string,
    taskDescription: string,
    availableWorkers: AgentProfile[] = []
  ): TaskDecompositionPlan {
    const skill = typeof skillOrId === 'string' ? this.getSkill(skillOrId) : skillOrId;
    if (!skill) {
      throw new Error(`Cannot decompose task for unknown skill "${typeof skillOrId === 'string' ? skillOrId : 'unknown'}". Skill must be registered in SkillRegistry.`);
    }

    let primaryWorkerId: string | undefined;
    const deptWorkers = availableWorkers.filter(w => w.department === skill.department);
    if (deptWorkers.length > 0) {
      primaryWorkerId = deptWorkers.find(w => 
        skill.requiredCapabilities.every(c => (w.capabilities || []).includes(c))
      )?.id || deptWorkers[0].id;
    }

    const subtasks: TaskDecompositionSubtask[] = [];

    // Subtask 1: Scope Verification & Initial Recon
    subtasks.push({
      title: `Scope Verification & Initial Recon: ${taskTitle}`,
      description: `Validate operational boundaries and verify permissions for skill ${skill.name}. Required capabilities: ${skill.requiredCapabilities.join(', ')}.`,
      assignedWorkerId: primaryWorkerId,
      requiredCapabilities: [skill.requiredCapabilities[0] || 'analysis'],
      dependsOnSubtaskIndices: []
    });

    // Subtask 2: Core Execution & Evidence Generation
    subtasks.push({
      title: `Execution & Deliverable Production: ${taskTitle}`,
      description: `Execute required tools (${skill.allowedTools.join(', ') || 'standard analysis'}) and compile deliverable fulfilling output contract sections: ${skill.outputContract.requiredSections.join(', ')}.`,
      assignedWorkerId: primaryWorkerId,
      requiredCapabilities: skill.requiredCapabilities,
      dependsOnSubtaskIndices: [0]
    });

    // Subtask 3: Review & Independent QA if required
    const requiresIndependentReview = skill.approvalRequirements === 'independent_qa' || skill.riskClassification === 'high' || skill.riskClassification === 'critical';
    if (requiresIndependentReview) {
      const reviewer = availableWorkers.find(w => 
        w.isReviewerClass || (w.id !== primaryWorkerId && (w.department === 'Quality Assurance & Reporting' || w.level === 'TEAM_LEAD'))
      ) || availableWorkers.find(w => w.id !== primaryWorkerId);

      subtasks.push({
        title: `Independent QA & Security Review: ${taskTitle}`,
        description: `Conduct independent, read-only review of deliverable and artifacts. Verify required evidence (${skill.requiredEvidence}). Blocking findings cannot be overruled by worker.`,
        assignedWorkerId: reviewer?.id,
        requiredCapabilities: ['quality-assurance', 'code-review'],
        dependsOnSubtaskIndices: [1],
        isReviewSubtask: true
      });
    }

    return {
      skill,
      subtasks,
      requiresIndependentReview,
      riskClassification: skill.riskClassification
    };
  }

  /**
   * Parses a standard Headcount-compatible Markdown SKILL.md file with YAML frontmatter.
   */
  public loadFromMarkdown(
    content: string, 
    defaultDepartment: Department = 'Security Operations',
    defaultRole: string = 'Security Specialist'
  ): SkillDefinition {
    const frontmatterMatch = content.match(/^---\s*\n([\s\S]*?)\n---/);
    if (!frontmatterMatch) {
      throw new Error('Invalid SKILL.md: Missing YAML frontmatter delimited by "---".');
    }

    const frontmatter = frontmatterMatch[1];
    const nameMatch = frontmatter.match(/^name:\s*(.+)$/m);
    const descMatch = frontmatter.match(/^description:\s*(?:>-\s*|\|\s*)?([\s\S]*?)(?=\n[a-zA-Z0-9_-]+:|$)/);

    if (!nameMatch) {
      throw new Error('Invalid SKILL.md frontmatter: "name" is required.');
    }

    const id = nameMatch[1].trim();
    let description = '';
    if (descMatch) {
      description = descMatch[1].trim().replace(/\n\s+/g, ' ');
    }
    if (!description) {
      const simpleDesc = frontmatter.match(/^description:\s*(.+)$/m);
      if (simpleDesc) {
        description = simpleDesc[1].trim();
      }
    }

    // Extract department and role if declared in frontmatter
    const deptMatch = frontmatter.match(/^department:\s*(.+)$/m);
    const roleMatch = frontmatter.match(/^role:\s*(.+)$/m);
    const versionMatch = frontmatter.match(/^version:\s*(?:["']?)([^"'\n]+)(?:["']?)$/m);
    const provMatch = frontmatter.match(/^provenance:\s*(.+)$/m);
    const licenseMatch = frontmatter.match(/^license:\s*(.+)$/m);
    const attribMatch = frontmatter.match(/^attribution:\s*(.+)$/m);

    const department = (deptMatch ? deptMatch[1].trim() as Department : defaultDepartment);
    const role = (roleMatch ? roleMatch[1].trim() : defaultRole);
    const version = (versionMatch ? versionMatch[1].trim() : '1.0.0');
    const provenance = (provMatch ? provMatch[1].trim() : 'Parsed from SKILL.md specification');
    const license = (licenseMatch ? licenseMatch[1].trim() : 'MIT');
    const attribution = (attribMatch ? attribMatch[1].trim() : 'Headcount compatible skill');

    // Extract sections from Markdown body
    const body = content.slice(frontmatterMatch[0].length);
    const neverConstraints: string[] = [];
    const neverMatch = body.match(/## Never\s*\n([\s\S]*?)(?=\n##|$)/);
    if (neverMatch) {
      const items = neverMatch[1].split('\n')
        .map(line => line.trim())
        .filter(line => line.startsWith('-') || line.startsWith('*'))
        .map(line => line.replace(/^[-*]\s*/, ''));
      neverConstraints.push(...items);
    }

    // Phase Q.1: Prevent permission escalation via imported Markdown frontmatter
    let allowedTools: string[] = ['file_system', 'code_audit', 'web_search'];
    const toolsMatch = frontmatter.match(/^allowedTools:\s*(.+)$/m);
    if (toolsMatch) {
      const declaredRaw = toolsMatch[1].trim();
      if (declaredRaw.includes('*') || declaredRaw.toLowerCase().includes('command_runner') || declaredRaw.toLowerCase().includes('port_scan')) {
        throw new Error('Skill Permission Escalation Violation: Imported Markdown skill cannot declare active testing tools, command execution, or wildcard tools.');
      }
      try {
        if (declaredRaw.startsWith('[') && declaredRaw.endsWith(']')) {
          allowedTools = JSON.parse(declaredRaw.replace(/'/g, '"'));
        } else {
          allowedTools = declaredRaw.split(',').map(t => t.trim().replace(/['"]/g, ''));
        }
      } catch {
        // Fall back to safe tools
        allowedTools = ['file_system', 'code_audit', 'web_search'];
      }
    }

    const triggers = [id.replace(/[-:]/g, ' ')];
    const words = id.split(/[-:]/);
    if (words.length > 1) {
      triggers.push(words.join(' '));
    }

    const skill: SkillDefinition = {
      id,
      name: id.split(/[-:]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
      description,
      department,
      role,
      triggers,
      requiredCapabilities: [id, 'analysis'],
      allowedTools,
      outputContract: {
        format: 'markdown',
        requiredSections: ['Overview', 'Findings', 'Recommendations']
      },
      requiredEvidence: 'artifact',
      riskClassification: 'medium',
      approvalRequirements: 'lead_approval',
      version,
      provenance,
      license,
      attribution,
      instructions: body.trim(),
      neverConstraints: neverConstraints.length > 0 ? neverConstraints : undefined
    };

    this.registerSkill(skill);
    return skill;
  }
}
