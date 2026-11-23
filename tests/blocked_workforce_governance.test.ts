import './helpers/testEnvironment';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TEST_DATA_DIR } from './helpers/testEnvironment';
import { BlockedWorkforceRecovery } from '../src/core/BlockedWorkforceRecovery';
import { Task } from '../src/core/types';
import { TaskBoard } from '../src/core/TaskBoard';
import { EventEmitter } from 'node:events';

const makeTask = (overrides: Partial<Task>): Task => ({
  id: 'task-default', title: 'Default task', description: 'test',
  department: 'Engineering & Automation', priority: 'medium', status: 'blocked',
  createdBy: 'mgr-ava', delegationPath: [], subtasks: [], reviews: [],
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides
});

test('TaskBoard escalates overdue blockers during the bounded recovery lifecycle', () => {
  const bus = new EventEmitter();
  const board = new TaskBoard(bus);
  (board as any).tasks.clear();
  const task = board.createTask('Bounded blocker', 'test', 'Engineering & Automation', 'high', 'mgr-ava', {
    assignedWorkerId: 'dev-devon', assignedLeadId: 'lead-alex'
  });
  board.updateStatus(task.id, 'blocked', 'Provider unavailable');
  const deadline = Date.parse(task.escalationDeadline!);
  assert.equal(board.escalateOverdueBlockedTasks(deadline - 1).length, 0);
  assert.deepEqual(board.escalateOverdueBlockedTasks(deadline).map(item => item.id), [task.id]);
  assert.equal(task.escalationStatus, 'escalated');
  assert.equal(task.recoveryOwnerId, 'lead-alex');
  assert.equal(task.escalationTrigger, 'deadline');
  assert.equal(board.escalateOverdueBlockedTasks(deadline + 1).length, 0);

  board.unblockTask(task.id, 'backlog');
  assert.equal(task.escalationStatus, 'resolved');
  assert.equal(task.executionStatus, undefined);
  assert.equal(task.blockReason, undefined);
  board.blockTask(task.id, 'Provider unavailable again');
  assert.equal(task.escalationStatus, 'pending');
  assert.equal(task.escalatedAt, undefined);
  assert.equal(task.escalationTrigger, undefined);
});

test('TaskBoard immediately escalates an ownership exception with time left on the deadline', () => {
  const board = new TaskBoard(new EventEmitter());
  const task = board.createTask('Missing lead or manager', 'test', 'Engineering & Automation', 'high', 'mgr-ava', {
    assignedWorkerId: 'ops-mira'
  });
  board.blockTask(task.id, 'Provider unavailable');
  const beforeDeadline = Date.parse(task.escalationDeadline!) - 1;
  assert.ok(board.escalateOverdueBlockedTasks(beforeDeadline).includes(task));
  assert.equal(task.escalationTrigger, 'immediate');
  assert.equal(task.recoveryOwnerId, 'mgr-ava');
});

test('blocked task governance validates dependencies, ownership, recovery, and escalation', () => {
  const tasksFile = path.join(TEST_DATA_DIR, 'blocked-governance.json');
  const tasks: Task[] = [
    makeTask({ id: 'dep-open', title: 'Open prerequisite', status: 'in_progress' }),
    makeTask({
      id: 'provider-blocked', title: 'Provider work',
      assignedWorkerId: 'dev-devon', assignedLeadId: 'lead-alex', dependsOn: ['dep-open'],
      blockReason: 'Provider unavailability: Neither configured provider is healthy'
    }),
    makeTask({ id: 'metadata-blocked', title: 'Unowned work', blockReason: undefined, dependsOn: ['missing-dep'] })
  ];
  fs.writeFileSync(tasksFile, JSON.stringify({ version: '1.0.0', tasks }, null, 2));

  const recovery = new BlockedWorkforceRecovery(tasksFile);
  const audit = recovery.auditAllBlockedTasks();
  const provider = audit.find(item => item.taskId === 'provider-blocked')!;
  const metadata = audit.find(item => item.taskId === 'metadata-blocked')!;

  assert.equal(provider.category, 'PROVIDER_UNAVAILABLE');
  assert.deepEqual(provider.unresolvedDependencyIds, ['dep-open']);
  assert.equal(provider.hasValidOwner, true);
  assert.equal(provider.hasRecoveryPath, true);
  assert.equal(metadata.category, 'MISSING_BLOCKER_METADATA');
  assert.deepEqual(metadata.missingDependencyIds, ['missing-dep']);
  assert.equal(metadata.hasValidOwner, false);
  assert.equal(metadata.escalationRequired, true);

  const summary = recovery.executeRecovery();
  assert.equal(summary.categorization.PROVIDER_UNAVAILABLE, 1);
  assert.equal(summary.categorization.MISSING_BLOCKER_METADATA, 1);
  const persisted = JSON.parse(fs.readFileSync(tasksFile, 'utf8')).tasks as Task[];
  for (const task of persisted.filter(item => item.status === 'blocked')) {
    assert.ok(task.blockedAt);
    assert.ok(task.recoveryOwnerId);
    assert.ok(task.recoveryAction);
    assert.ok(task.escalationDeadline);
    assert.equal(task.escalationStatus, 'escalated');
    assert.ok(task.escalatedAt);
  }
});
