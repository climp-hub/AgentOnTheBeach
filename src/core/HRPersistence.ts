import fs from 'fs';
import path from 'path';
import { HiringRequest, CandidateProfile, OnboardingPlan } from './types';
import { PersistenceConfig } from './PersistenceConfig';

export interface PersistedHRState {
  version: string;
  requests: HiringRequest[];
  candidates: CandidateProfile[];
  onboardingPlans: OnboardingPlan[];
  updatedAt: string;
}

export class HRPersistence {
  private static customFilePath: string | null = null;

  public static getFilePath(): string {
    return this.customFilePath || PersistenceConfig.getFilePath('hiring_records.json');
  }

  public static setFilePath(customPath: string | null): void {
    this.customFilePath = customPath;
  }

  public static load(): PersistedHRState {
    const filePath = this.getFilePath();
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.requests) && Array.isArray(parsed.candidates)) {
          return {
            version: parsed.version || '1.0.0',
            requests: parsed.requests,
            candidates: parsed.candidates,
            onboardingPlans: parsed.onboardingPlans || [],
            updatedAt: parsed.updatedAt || new Date().toISOString()
          };
        }
      }
    } catch (err) {
      console.error('[HRPersistence] Failed to read hiring_records.json:', err);
    }

    const defaultState: PersistedHRState = {
      version: '1.0.0',
      requests: [],
      candidates: [],
      onboardingPlans: [],
      updatedAt: new Date().toISOString()
    };
    this.save(defaultState);
    return defaultState;
  }

  public static save(state: PersistedHRState): void {
    const filePath = this.getFilePath();
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      state.updatedAt = new Date().toISOString();
      fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[HRPersistence] Failed to write hiring_records.json:', err);
    }
  }
}
