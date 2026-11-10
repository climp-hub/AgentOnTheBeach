import { spawn, spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { PersistenceConfig } from './PersistenceConfig';

export interface ExecutionPolicy {
  allowNetwork?: boolean;
  maxCpu?: string; // default "1.0"
  maxMemory?: string; // default "512m"
  pidsLimit?: number; // default 64
  timeoutMs?: number; // default 30000
  image?: string; // default "alpine:latest"
  readOnlyRootfs?: boolean; // default true
  networkMode?: 'none' | 'bridge'; // default "none"
  engagementId?: string;
  taskId?: string;
  employeeId?: string;
  isAuthorizedActiveTesting?: boolean;
  abortSignal?: AbortSignal;
}

export interface ExecutionResult {
  success: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
  output: string;
  error?: string;
  durationMs: number;
  containerId?: string;
  artifacts: string[];
  isolated: boolean;
  cancellationRequested?: boolean;
  cancellationConfirmed?: boolean;
  policy: {
    networkAllowed: boolean;
    nonRootUser: string;
    capabilitiesDropped: boolean;
    noNewPrivileges: boolean;
    readOnlyRootfs: boolean;
    resourceLimits: {
      cpu: string;
      memory: string;
      pidsLimit: number;
      timeoutMs: number;
    };
  };
}

export class SecureExecutionRuntime {
  private static instance: SecureExecutionRuntime;
  private readonly explicitWorkspaceRoot?: string;
  private dockerAvailable: boolean | null = null;

  constructor(workspaceRoot?: string) {
    this.explicitWorkspaceRoot = workspaceRoot;
    // The root is created on first use (see defaultWorkspaceRoot), so constructing the runtime
    // never writes into a directory that a later configuration change would not use.
  }

  /** Explicit root, else the configured workspace root (default <cwd>/workspace); created if missing. */
  private get defaultWorkspaceRoot(): string {
    const root = this.explicitWorkspaceRoot || PersistenceConfig.getWorkspaceDir();
    if (!fs.existsSync(root)) {
      try {
        fs.mkdirSync(root, { recursive: true });
      } catch {}
    }
    return root;
  }

  public static getInstance(): SecureExecutionRuntime {
    if (!SecureExecutionRuntime.instance) {
      SecureExecutionRuntime.instance = new SecureExecutionRuntime();
    }
    return SecureExecutionRuntime.instance;
  }

  /**
   * Checks whether the local Docker daemon is reachable.
   */
  public isDockerAvailable(): boolean {
    if (this.dockerAvailable !== null) {
      return this.dockerAvailable;
    }

    try {
      const res = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], {
        timeout: 3000,
        encoding: 'utf8'
      });
      this.dockerAvailable = res.status === 0;
    } catch {
      this.dockerAvailable = false;
    }

    return this.dockerAvailable;
  }

  /**
   * Validates and prepares the restricted task workspace path.
   * Enforces strict containment and blocks escapes to host root, home directories,
   * repository root, or Docker socket.
   */
  public validateAndPrepareWorkspace(workspacePath?: string, taskId?: string): string {
    const targetDir = workspacePath 
      ? path.resolve(this.defaultWorkspaceRoot, workspacePath)
      : path.join(this.defaultWorkspaceRoot, taskId ? `task-${taskId}` : `exec-${Date.now()}`);

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const canonicalPath = fs.realpathSync(targetDir);

    // 1. Prohibit Host Root, System and Daemon Dirs
    const prohibitedRoots = ['/', '/etc', '/var', '/var/run', '/home', '/root', '/proc', '/sys', '/dev'];
    if (prohibitedRoots.includes(canonicalPath)) {
      throw new Error(`Sandbox Security Violation: Workspace path "${targetDir}" maps to prohibited host root "${canonicalPath}".`);
    }

    // 2. Prohibit Mounting Repo Root directly (protects .git and source code)
    const repoRoot = fs.realpathSync(process.cwd());
    if (canonicalPath === repoRoot) {
      throw new Error(`Sandbox Security Violation: Workspace path cannot be the project repository root. Task-specific workspace required.`);
    }

    // 3. Prohibit Docker Socket Exposure
    if (canonicalPath.includes('docker.sock') || targetDir.includes('docker.sock')) {
      throw new Error(`Sandbox Security Violation: Direct access to Docker socket (/var/run/docker.sock) is strictly prohibited.`);
    }

    // 4. Verify Approved Storage Boundary
    const approvedRoots = [
      fs.realpathSync(this.defaultWorkspaceRoot),
      fs.realpathSync(os.tmpdir())
    ];

    const isContained = approvedRoots.some(root => canonicalPath.startsWith(root));
    if (!isContained) {
      throw new Error(`Sandbox Security Violation: Workspace path "${canonicalPath}" escapes approved workspace storage boundaries.`);
    }

    return canonicalPath;
  }

  /**
   * Executes a command inside an ephemeral, non-root, capability-dropped,
   * resource-limited Docker container sandbox.
   */
  public async executeCommand(
    command: string,
    options?: ExecutionPolicy & { cwd?: string }
  ): Promise<ExecutionResult> {
    const startTime = Date.now();

    if (!command || typeof command !== 'string' || command.trim().length === 0) {
      throw new Error('Command execution requires a non-empty command string.');
    }

    // Pre-flight command injection / escape check
    if (command.includes('/var/run/docker.sock')) {
      throw new Error('Sandbox Security Violation: Access or reference to Docker socket (/var/run/docker.sock) is prohibited.');
    }

    // 1. Workspace Validation & Preparation
    const workspaceDir = this.validateAndPrepareWorkspace(options?.cwd, options?.taskId);

    // Snapshot existing artifacts before execution
    const initialFiles = new Set(this.listArtifacts(workspaceDir));

    // 2. Policy & Network Enforcement
    const allowNetwork = Boolean(options?.allowNetwork && options?.isAuthorizedActiveTesting);
    if (options?.allowNetwork && !options?.isAuthorizedActiveTesting) {
      throw new Error('Sandbox Security Violation: Network access is disabled by default and requires explicit authorized engagement policy.');
    }

    const networkMode = allowNetwork ? 'bridge' : 'none';
    const cpuLimit = options?.maxCpu || '1.0';
    const memoryLimit = options?.maxMemory || '512m';
    const pidsLimit = options?.pidsLimit !== undefined ? options.pidsLimit : 64;
    const timeoutMs = options?.timeoutMs || 30000;
    const defaultImage = command.includes('node') ? 'node:20-alpine' : 'alpine:latest';
    const image = options?.image || defaultImage;
    const nonRootUser = '1000:1000';

    const containerName = `agent-sandbox-${options?.taskId || 'run'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    const dockerArgs = [
      'run',
      '--rm',
      '--name', containerName,
      '--stop-timeout=1',
      '--user', nonRootUser,
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges',
      `--cpus=${cpuLimit}`,
      `--memory=${memoryLimit}`,
      `--memory-swap=${memoryLimit}`,
      `--pids-limit=${pidsLimit}`,
      `--network=${networkMode}`,
      '-v', `${workspaceDir}:/workspace:rw`,
      '--workdir', '/workspace',
      '--read-only',
      '--tmpfs', '/tmp:rw,noexec,nosuid,size=64m',
      image,
      '/bin/sh', '-c', command
    ];

    // Pre-flight cancellation check
    if (options?.abortSignal?.aborted) {
      return {
        success: false,
        exitCode: 130,
        stdout: '',
        stderr: 'Execution was cancelled prior to container start.',
        output: 'Execution was cancelled prior to container start.',
        error: 'Execution was cancelled prior to container start.',
        durationMs: 0,
        containerId: containerName,
        artifacts: [],
        isolated: true,
        cancellationRequested: true,
        cancellationConfirmed: true,
        policy: {
          networkAllowed: allowNetwork,
          nonRootUser,
          capabilitiesDropped: true,
          noNewPrivileges: true,
          readOnlyRootfs: true,
          resourceLimits: {
            cpu: cpuLimit,
            memory: memoryLimit,
            pidsLimit,
            timeoutMs
          }
        }
      };
    }

    let stdout = '';
    let stderr = '';
    let exitCode = 1;
    let timedOut = false;
    let cancelled = false;
    let oomKilled = false;

    try {
      const child = spawn('docker', dockerArgs, {
        signal: options?.abortSignal
      });

      let timeoutTimer: NodeJS.Timeout | undefined;
      const timeoutPromise = new Promise<void>((resolve) => {
        timeoutTimer = setTimeout(() => {
          timedOut = true;
          try {
            child.kill('SIGKILL');
          } catch {}
          spawnSync('docker', ['rm', '-f', containerName]);
          resolve();
        }, timeoutMs);
      });

      const execPromise = new Promise<{ code: number | null; signal: string | null }>((resolve) => {
        child.stdout.on('data', (chunk) => {
          stdout += chunk.toString();
        });
        child.stderr.on('data', (chunk) => {
          stderr += chunk.toString();
        });
        child.on('error', (err: any) => {
          if (err.name === 'AbortError' || err.code === 'ABORT_ERR') {
            cancelled = true;
          }
        });
        child.on('close', (code, signal) => {
          if (timeoutTimer) clearTimeout(timeoutTimer);
          resolve({ code, signal });
        });
      });

      await Promise.race([execPromise, timeoutPromise]);
      if (timeoutTimer) clearTimeout(timeoutTimer);

      if (options?.abortSignal?.aborted) {
        cancelled = true;
      }

      exitCode = timedOut ? 124 : cancelled ? 130 : 0;
      // If child finished, check stderr for failure or OOM
      if (!timedOut && !cancelled) {
        // Retrieve status from execPromise if resolved
        const res = await execPromise;
        exitCode = res.code !== null ? res.code : 1;
      }

      // Check for Linux Out-Of-Memory (OOM) kill or kill signal
      if (exitCode === 137 || stderr.includes('Killed') || stderr.includes('Out of memory')) {
        oomKilled = true;
      }
    } catch (err: any) {
      if (err.name === 'AbortError' || err.code === 'ABORT_ERR' || options?.abortSignal?.aborted) {
        cancelled = true;
        exitCode = 130;
      } else {
        stderr = err.message || 'Container execution failure';
        exitCode = 1;
      }
    } finally {
      // Safety cleanup: Ensure container is never left running
      spawnSync('docker', ['rm', '-f', containerName]);
    }

    const durationMs = Date.now() - startTime;
    const combinedOutput = `${stdout}${stderr ? `\n[STDERR]\n${stderr}` : ''}`.trim();

    // Discover newly generated artifacts
    const postFiles = this.listArtifacts(workspaceDir);
    const newArtifacts = postFiles.filter(f => !initialFiles.has(f));

    let errorMessage: string | undefined;
    if (timedOut) {
      errorMessage = `Container execution timed out after ${timeoutMs}ms. Process terminated and container cleaned up.`;
    } else if (cancelled) {
      errorMessage = 'Container execution was cancelled by caller. Container cleaned up.';
    } else if (oomKilled) {
      errorMessage = `Container terminated: Resource limit exceeded (Memory limit: ${memoryLimit}, OOMKilled).`;
    } else if (exitCode !== 0) {
      errorMessage = `Command failed with exit code ${exitCode}: ${stderr || stdout}`.trim();
    }

    return {
      success: exitCode === 0 && !timedOut && !oomKilled && !cancelled,
      exitCode,
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      output: combinedOutput || (exitCode === 0 ? '(Command completed with no output)' : errorMessage || 'Execution failed'),
      error: errorMessage,
      durationMs,
      containerId: containerName,
      artifacts: newArtifacts,
      isolated: true,
      cancellationRequested: cancelled || Boolean(options?.abortSignal?.aborted),
      cancellationConfirmed: cancelled || Boolean(options?.abortSignal?.aborted),
      policy: {
        networkAllowed: allowNetwork,
        nonRootUser,
        capabilitiesDropped: true,
        noNewPrivileges: true,
        readOnlyRootfs: true,
        resourceLimits: {
          cpu: cpuLimit,
          memory: memoryLimit,
          pidsLimit,
          timeoutMs
        }
      }
    };
  }

  /**
   * Recursively enumerates artifacts inside the task workspace.
   */
  private listArtifacts(dir: string, base: string = dir): string[] {
    const results: string[] = [];
    if (!fs.existsSync(dir)) return results;

    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...this.listArtifacts(fullPath, base));
      } else {
        results.push(path.relative(base, fullPath));
      }
    }
    return results;
  }
}
