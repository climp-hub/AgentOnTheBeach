import net from 'net';
import { ITool, ToolResult } from './ITool';
import { ScopeValidator } from '../core/ScopeValidator';

export class PortScanTool implements ITool {
  public name = 'port_scan';
  public description = 'Perform controlled TCP port scanning against authorized network targets.';
  public isActiveTesting = true; // Actively probes external target ports
  public requiredPermission = 'canRunActiveTesting';

  async execute(params: {
    host: string;
    ports?: number[];
    timeoutMs?: number;
    allowPrivateDestinations?: boolean;
  }): Promise<ToolResult> {
    if (!params.host) {
      return { success: false, output: '', error: 'Target host is required for port scanning.' };
    }

    let host = params.host.trim().toLowerCase();
    host = host.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];

    // Prohibited / SSRF Destination Check
    const prohibitedCheck = ScopeValidator.isProhibitedOrPrivateDestination(host);
    const allowLocal = Boolean(params.allowPrivateDestinations || process.env.NODE_ENV !== 'production');
    if (prohibitedCheck.prohibited && !allowLocal) {
      return {
        success: false,
        output: '',
        error: `Port scan blocked by SSRF defense: ${prohibitedCheck.reason}`
      };
    }

    const portsToScan = params.ports && params.ports.length > 0 
      ? params.ports.slice(0, 10) // Limit to max 10 ports per request for resource safety
      : [80, 443, 8080, 8443, 22];

    const timeout = params.timeoutMs || 800;
    const results: Array<{ port: number; state: 'open' | 'closed' | 'timeout' }> = [];

    for (const port of portsToScan) {
      const state = await this.checkPort(host, port, timeout);
      results.push({ port, state });
    }

    const openPorts = results.filter(r => r.state === 'open');
    const outputLines = [
      `### Active TCP Port Scan: ${host}`,
      `- **Ports Probed:** ${portsToScan.join(', ')}`,
      `- **Open Services:** ${openPorts.length > 0 ? openPorts.map(p => `Port ${p.port}`).join(', ') : 'None detected'}`,
      ''
    ];

    results.forEach(r => {
      outputLines.push(`- Port ${r.port}: ${r.state.toUpperCase()}`);
    });

    return {
      success: true,
      output: outputLines.join('\n'),
      data: {
        host,
        results,
        openPortCount: openPorts.length
      }
    };
  }

  private checkPort(host: string, port: number, timeout: number): Promise<'open' | 'closed' | 'timeout'> {
    return new Promise((resolve) => {
      const socket = new net.Socket();
      let status: 'open' | 'closed' | 'timeout' = 'closed';

      socket.setTimeout(timeout);

      socket.on('connect', () => {
        status = 'open';
        socket.destroy();
      });

      socket.on('timeout', () => {
        status = 'timeout';
        socket.destroy();
      });

      socket.on('error', () => {
        status = 'closed';
      });

      socket.on('close', () => {
        resolve(status);
      });

      try {
        socket.connect(port, host);
      } catch (e) {
        resolve('closed');
      }
    });
  }
}
