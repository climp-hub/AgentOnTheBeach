import { Department, AgentProfile } from '../core/types';
import {
  SkillDefinition,
  SkillMatchResult,
  TaskDecompositionPlan,
  TaskDecompositionSubtask
} from './types';
import { DEFAULT_SKILLS } from './defaultSkills';

export class SkillRegistry {
  private static instance: SkillRegistry;
  private skills: Map<string, SkillDefinition> = new Map();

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

    this.skills.set(skill.id, skill);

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
      unique.set(skill.id, skill);
    }
    return Array.from(unique.values());
  }

  public getSkillsByDepartment(department: Department): SkillDefinition[] {
    return this.getAllSkills().filter(s => s.department === department);
  }

  public findSkillsByCapability(capability: string): SkillDefinition[] {
    const cap = capability.toLowerCase().trim();
    return this.getAllSkills().filter(s => 
      s.requiredCapabilities.some(c => c.toLowerCase() === cap)
    );
  }

  /**
   * Matches skills for a given task title and description.
   * Uses deterministic trigger scoring, capability mapping, and department weights.
   */
  public matchSkillsForTask(
    taskTitle: string,
    taskDescription: string,
    preferredDepartment?: Department
  ): SkillMatchResult[] {
    const query = `${taskTitle} ${taskDescription}`.toLowerCase();
    const results: SkillMatchResult[] = [];

    for (const skill of this.getAllSkills()) {
      let score = 0;
      const matchedTriggers: string[] = [];

      // 1. Direct Trigger Matching
      for (const trigger of skill.triggers) {
        const lowerTrig = trigger.toLowerCase();
        if (query.includes(lowerTrig)) {
          matchedTriggers.push(trigger);
          // High weight if trigger appears in task title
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
        // Normalize confidence between 0.1 and 1.0
        const confidence = Math.min(1.0, Math.max(0.1, Number((score / 100).toFixed(2))));
        results.push({
          skill,
          confidence,
          matchedTriggers,
          recommendedDepartment: skill.department,
          recommendedRole: skill.role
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
    skill: SkillDefinition,
    taskTitle: string,
    taskDescription: string,
    availableWorkers: AgentProfile[]
  ): TaskDecompositionPlan {
    const subtasks: TaskDecompositionSubtask[] = [];

    // Find best primary specialist worker matching skill's requiredCapabilities
    const qualifiedWorkers = availableWorkers.filter(w => 
      !w.isReviewerClass &&
      (w.department === skill.department || w.skills.some(s => skill.requiredCapabilities.includes(s.toLowerCase())))
    );
    const primaryWorker = qualifiedWorkers[0] || availableWorkers.find(w => !w.isReviewerClass);
    const primaryWorkerId = primaryWorker?.id;

    // Subtask 1: Initial Analysis & Scoping
    subtasks.push({
      title: `Tactical Scoping & Setup: ${taskTitle}`,
      description: `Establish boundaries, evaluate prerequisites, and prepare methodology for ${skill.name}. Adhere to instructions: ${skill.instructions || skill.description}`,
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
      // Find independent reviewer agent (reviewer-class or different department/worker)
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
    const descMatch = frontmatter.match(/^description:\s*(.+)$/m);

    if (!nameMatch || !descMatch) {
      throw new Error('Invalid SKILL.md frontmatter: Both "name" and "description" are required.');
    }

    const id = nameMatch[1].trim();
    const description = descMatch[1].trim();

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
    const toolsMatch = frontmatter.match(/^allowedTools:\s*(.+)$/m);
    if (toolsMatch) {
      const declaredTools = toolsMatch[1].toLowerCase();
      if (declaredTools.includes('*') || declaredTools.includes('command_runner') || declaredTools.includes('port_scan')) {
        throw new Error('Skill Permission Escalation Violation: Imported Markdown skill cannot declare active testing tools, command execution, or wildcard tools.');
      }
    }

    const triggers = [id.replace(/-/g, ' ')];
    const words = id.split('-');
    if (words.length > 1) {
      triggers.push(words.join(' '));
    }

    const skill: SkillDefinition = {
      id,
      name: id.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
      description,
      department: defaultDepartment,
      role: defaultRole,
      triggers,
      requiredCapabilities: [id, 'security-analysis'],
      allowedTools: ['file_system', 'code_audit', 'web_search'],
      outputContract: {
        format: 'markdown',
        requiredSections: ['Overview', 'Findings', 'Recommendations']
      },
      requiredEvidence: 'artifact',
      riskClassification: 'medium',
      approvalRequirements: 'lead_approval',
      version: '1.0.0',
      provenance: 'Parsed from SKILL.md specification',
      license: 'MIT',
      attribution: 'Headcount compatible skill',
      instructions: body.trim(),
      neverConstraints: neverConstraints.length > 0 ? neverConstraints : undefined
    };

    this.registerSkill(skill);
    return skill;
  }
}

