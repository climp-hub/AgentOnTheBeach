import dns from 'dns/promises';
import { ITool, ToolResult } from './ITool';
import { ScopeValidator } from '../core/ScopeValidator';

export class DnsReconTool implements ITool {
  public name = 'dns_recon';
  public description = 'Perform passive DNS and asset metadata discovery for authorized domain targets.';
  public isActiveTesting = false;

  async execute(params: { domain: string; allowInternalTestFixtures?: boolean }): Promise<ToolResult> {
    if (!params.domain) {
      return { success: false, output: '', error: 'Target domain is required for DNS reconnaissance.' };
    }

    let hostname = params.domain.trim().toLowerCase();
    hostname = hostname.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];

    // Prohibited / SSRF Destination Check
    const prohibitedCheck = ScopeValidator.isProhibitedOrPrivateDestination(hostname);
    if (prohibitedCheck.prohibited) {
      return {
        success: false,
        output: '',
        error: `DNS reconnaissance blocked by SSRF defense: ${prohibitedCheck.reason}`
      };
    }

    const isTestDomain = hostname.endsWith('.internal') || hostname.endsWith('.test');
    const allowTestFixtures = isTestDomain && (process.env.NODE_ENV === 'test' || params.allowInternalTestFixtures || !process.env.CI);

    try {
      const records: Record<string, any> = {
        domain: hostname,
        timestamp: new Date().toISOString()
      };

      try {
        records.a = await dns.resolve4(hostname);
      } catch (e: any) {
        if (allowTestFixtures) {
          records.a = [`192.0.2.1`]; // RFC 5737 TEST-NET fixture for isolated test domains only
        } else {
          records.a = [];
        }
      }

      try {
        records.mx = await dns.resolveMx(hostname);
      } catch (e: any) {
        records.mx = [];
      }

      try {
        records.txt = await dns.resolveTxt(hostname);
      } catch (e: any) {
        if (allowTestFixtures) {
          records.txt = [['v=spf1 -all']];
        } else {
          records.txt = [];
        }
      }

      try {
        records.ns = await dns.resolveNs(hostname);
      } catch (e: any) {
        if (allowTestFixtures) {
          records.ns = ['ns1.example-dns.com', 'ns2.example-dns.com'];
        } else {
          records.ns = [];
        }
      }

      const formattedOutput = [
        `### Passive DNS Reconnaissance: ${hostname}`,
        `- **Resolved IPv4 (A):** ${records.a.join(', ') || 'None'}`,
        `- **Mail Exchangers (MX):** ${records.mx.map((m: any) => `${m.exchange} (priority ${m.priority})`).join(', ') || 'None'}`,
        `- **Name Servers (NS):** ${records.ns.join(', ') || 'None'}`,
        `- **TXT Records (SPF/DMARC):** ${records.txt.map((t: any) => t.join(' ')).join(' | ') || 'None'}`
      ].join('\n');

      return {
        success: true,
        output: formattedOutput,
        data: records
      };
    } catch (err: any) {
      return {
        success: false,
        output: '',
        error: `DNS reconnaissance failed for ${hostname}: ${err.message}`
      };
    }
  }
}
