import fs from 'fs';
import path from 'path';
import { AgentProfile, DepartmentDefinition, CompanyPolicy } from './types';
import { DEFAULT_OFFICE_AGENTS, DEFAULT_DEPARTMENTS, DEFAULT_COMPANY_POLICY } from '../presets/defaultOffice';

export interface PersistedOrgState {
  version: string;
  departments: DepartmentDefinition[];
  agents: AgentProfile[];
  policies: CompanyPolicy;
  updatedAt: string;
}

export class OrgPersistence {
  private static filePath = path.resolve(process.cwd(), 'data', 'company_org.json');

  public static load(): PersistedOrgState {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.departments) && Array.isArray(parsed.agents)) {
          return {
            version: parsed.version || '2.0.0',
            departments: parsed.departments,
            agents: parsed.agents,
            policies: parsed.policies || DEFAULT_COMPANY_POLICY,
            updatedAt: parsed.updatedAt || new Date().toISOString()
          };
        }
      }
    } catch (err) {
      console.error('[OrgPersistence] Failed to read company_org.json, falling back to defaults:', err);
    }

    // Default initialization
    const defaultState: PersistedOrgState = {
      version: '2.0.0',
      departments: DEFAULT_DEPARTMENTS,
      agents: DEFAULT_OFFICE_AGENTS,
      policies: DEFAULT_COMPANY_POLICY,
      updatedAt: new Date().toISOString()
    };
    this.save(defaultState);
    return defaultState;
  }

  public static save(state: PersistedOrgState): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      state.updatedAt = new Date().toISOString();
      fs.writeFileSync(this.filePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[OrgPersistence] Failed to write company_org.json:', err);
    }
  }

  public static getFilePath(): string {
    return this.filePath;
  }
}
