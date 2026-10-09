import fs from 'fs';
import path from 'path';
import { HiringRequest, CandidateProfile, OnboardingPlan } from './types';

export interface PersistedHRState {
  version: string;
  requests: HiringRequest[];
  candidates: CandidateProfile[];
  onboardingPlans: OnboardingPlan[];
  updatedAt: string;
}

export class HRPersistence {
  private static filePath = path.resolve(process.cwd(), 'data', 'hiring_records.json');

  public static load(): PersistedHRState {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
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
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      state.updatedAt = new Date().toISOString();
      fs.writeFileSync(this.filePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[HRPersistence] Failed to write hiring_records.json:', err);
    }
  }

  public static getFilePath(): string {
    return this.filePath;
  }
}
