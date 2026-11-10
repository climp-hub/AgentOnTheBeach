import { AsyncLocalStorage } from 'node:async_hooks';

export interface ExecutionPrincipal {
  principalId: string;
  principalName: string;
  taskId?: string;
  engagementId?: string;
  recursionDepth: number;
  principalToken?: string;
}

export class ExecutionPrincipalStore {
  private static asyncLocalStorage = new AsyncLocalStorage<ExecutionPrincipal>();

  public static get(): ExecutionPrincipal | undefined {
    return this.asyncLocalStorage.getStore();
  }

  public static getPrincipalId(): string | undefined {
    return this.asyncLocalStorage.getStore()?.principalId;
  }

  public static getRecursionDepth(): number {
    return this.asyncLocalStorage.getStore()?.recursionDepth ?? 0;
  }

  public static run<T>(principal: ExecutionPrincipal, callback: () => T): T {
    return this.asyncLocalStorage.run(principal, callback);
  }

  public static runWithDepth<T>(depth: number, callback: () => T): T {
    const current = this.get();
    const updated: ExecutionPrincipal = current
      ? { ...current, recursionDepth: depth }
      : { principalId: 'anonymous', principalName: 'Anonymous', recursionDepth: depth };
    return this.asyncLocalStorage.run(updated, callback);
  }
}
