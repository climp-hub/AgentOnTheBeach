import fs from 'fs/promises';
import path from 'path';
import { ITool, ToolResult } from './ITool';
import { PersistenceConfig } from '../core/PersistenceConfig';

export interface CodeVulnerability {
  ruleId: string;
  title: string;
  cwe: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  lineNumber: number;
  snippet: string;
  recommendation: string;
}

export class CodeAuditTool implements ITool {
  public name = 'code_audit';
  public description = 'Perform static application security testing (SAST) on source code for common security vulnerabilities.';
  public isActiveTesting = false;
  private readonly explicitBaseDir?: string;

  /** Explicit base dir, else the configured workspace root (default <cwd>/workspace). */
  private get baseDir(): string {
    return this.explicitBaseDir || PersistenceConfig.getWorkspaceDir();
  }

  constructor(baseDir?: string) {
    this.explicitBaseDir = baseDir;
  }

  async execute(params: { filePath?: string; sourceCode?: string }): Promise<ToolResult> {
    let code = params.sourceCode || '';
    let targetLabel = params.filePath || 'Inline Code Sample';

    if (params.filePath) {
      try {
        const fullPath = path.resolve(this.baseDir, params.filePath);
        code = await fs.readFile(fullPath, 'utf8');
      } catch (err: any) {
        return {
          success: false,
          output: '',
          error: `Failed to read file for code audit: ${err.message}`
        };
      }
    }

    if (!code) {
      return {
        success: false,
        output: '',
        error: 'Either filePath or sourceCode must be provided for code audit.'
      };
    }

    const vulnerabilities: CodeVulnerability[] = [];
    const lines = code.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNum = i + 1;

      // 1. Hardcoded Secret / Credential (CWE-798)
      if (
        /(?:api_?key|bearer|secret_?key|password|jwt_secret)\s*[:=]\s*['"][a-zA-Z0-9_\-\.]{8,}['"]/i.test(line) &&
        !line.includes('process.env')
      ) {
        vulnerabilities.push({
          ruleId: 'HARDCODED_CREDENTIAL',
          title: 'Hardcoded Secret or API Key Detected',
          cwe: 'CWE-798',
          severity: 'high',
          lineNumber: lineNum,
          snippet: line.trim(),
          recommendation: 'Store sensitive keys in environment variables or an enterprise secret manager.'
        });
      }

      // 2. Command Injection / Arbitrary Execution (CWE-78, CWE-95)
      if (/eval\s*\(|Function\s*\(|child_process\.exec\s*\(/.test(line)) {
        vulnerabilities.push({
          ruleId: 'DANGEROUS_EXECUTION',
          title: 'Dangerous Code Execution Primitive',
          cwe: 'CWE-78',
          severity: 'critical',
          lineNumber: lineNum,
          snippet: line.trim(),
          recommendation: 'Avoid dynamic string execution. Use parameterized child_process.execFile with argument arrays.'
        });
      }

      // 3. SQL Injection pattern (CWE-89)
      if (
        /(?:SELECT|INSERT|UPDATE|DELETE)\s+.*(?:WHERE\s+.*)?\+\s*(?:req\.|params\.|[a-zA-Z0-9_]+)/i.test(line) ||
        /\$\{req\.query|\$\{req\.body/i.test(line)
      ) {
        vulnerabilities.push({
          ruleId: 'SQL_INJECTION',
          title: 'Possible SQL Injection via String Concatenation',
          cwe: 'CWE-89',
          severity: 'critical',
          lineNumber: lineNum,
          snippet: line.trim(),
          recommendation: 'Use parameterized queries or prepared statements.'
        });
      }

      // 4. Insecure Cryptography / Weak Hash (CWE-328)
      if (/createHash\s*\(\s*['"](?:md5|sha1)['"]\s*\)/i.test(line)) {
        vulnerabilities.push({
          ruleId: 'WEAK_CRYPTOGRAPHY',
          title: 'Use of Broken Cryptographic Hash Algorithm',
          cwe: 'CWE-328',
          severity: 'medium',
          lineNumber: lineNum,
          snippet: line.trim(),
          recommendation: 'Upgrade to SHA-256, SHA-512, or argon2/bcrypt for credential hashing.'
        });
      }
    }

    const outputLines = [
      `### Static Code Security Audit: ${targetLabel}`,
      `- **Total Lines Analyzed:** ${lines.length}`,
      `- **Vulnerabilities Found:** ${vulnerabilities.length}`,
      ''
    ];

    if (vulnerabilities.length === 0) {
      outputLines.push('✅ No obvious security anti-patterns identified in analyzed code.');
    } else {
      vulnerabilities.forEach(v => {
        outputLines.push(`- **[${v.severity.toUpperCase()}] ${v.title}** (${v.cwe})`);
        outputLines.push(`  - Line ${v.lineNumber}: \`${v.snippet}\``);
        outputLines.push(`  - Remediation: ${v.recommendation}`);
      });
    }

    return {
      success: true,
      output: outputLines.join('\n'),
      data: {
        target: targetLabel,
        totalLines: lines.length,
        vulnerabilities
      }
    };
  }
}
