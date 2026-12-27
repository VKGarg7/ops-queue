import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agentStatuses, assignRequests } from '../lib/assignment.ts';
import type { Agent, RequestRecord } from '../lib/types.ts';

const agent = (id: string, capacityPoints: number, skills: Agent['skills'] = ['api']): Agent =>
  ({ id, name: id, capacityPoints, skills });
const request = (id: string, overrides: Partial<RequestRecord> = {}): RequestRecord => ({
  id, title: 'Example request', priority: 1, skill: 'api', effortPoints: 1,
  createdAt: '2026-01-01T00:00:00Z', assignedAgentId: null, unassignedReason: null, ...overrides,
});

test('a missing skill records no_matching_skill', () => {
  const result = assignRequests([agent('A1', 5)], [request('R1', { skill: 'security' })]);
  assert.equal(result.assignedCount, 0);
  assert.equal(result.requests[0].unassignedReason, 'no_matching_skill');
  assert.deepEqual(result.unassignedIds, ['R1']);
});

test('a matching skill without enough capacity records no_capacity', () => {
  const result = assignRequests([agent('A1', 1)], [request('R1', { effortPoints: 2 })]);
  assert.equal(result.requests[0].unassignedReason, 'no_capacity');
  assert.equal(result.requests[0].assignedAgentId, null);
});

test('choose greatest remaining capacity, then smallest agent ID regardless of input order', () => {
  const result = assignRequests([agent('A3', 5), agent('A2', 4), agent('A1', 5)], [request('R1', { effortPoints: 2 })]);
  assert.equal(result.requests[0].assignedAgentId, 'A1');
  assert.equal(assignRequests([agent('A1', 3), agent('A2', 5)], [request('R1')]).requests[0].assignedAgentId, 'A2');
});

test('priority, creation timestamp, then request ID determine processing order', () => {
  const pending = [
    request('R0', { priority: 2, createdAt: '2025-01-01T00:00:00Z' }),
    request('R1', { createdAt: '2026-02-01T00:00:00Z' }),
    request('R3'), request('R2'),
  ];
  const result = assignRequests([agent('A1', 1)], pending);
  assert.equal(result.requests.find(r => r.id === 'R2')!.assignedAgentId, 'A1');
  assert.deepEqual(result.unassignedIds, ['R3', 'R1', 'R0']);
});

test('existing assignments consume capacity, even across different skills', () => {
  const existing = request('R0', { skill: 'ui', assignedAgentId: 'A1', effortPoints: 2 });
  const agents = [agent('A1', 3, ['api', 'ui'])];
  const result = assignRequests(agents, [request('R1', { effortPoints: 2 }), existing]);
  assert.deepEqual(result.requests[1], existing);
  assert.equal(result.requests[0].unassignedReason, 'no_capacity');
  assert.equal(agentStatuses(agents, result.requests)[0].remainingCapacity, 1);
});

test('exact capacity is allowed; no capacity is consumed by failed requests', () => {
  const result = assignRequests([agent('A1', 2)], [request('R1', { effortPoints: 3 }), request('R2', { effortPoints: 2 })]);
  assert.equal(result.requests[0].unassignedReason, 'no_capacity');
  assert.equal(result.requests[1].assignedAgentId, 'A1');
});

test('rerun preserves assignments and reasons, assigns zero and does not mutate inputs', () => {
  const agents = [agent('A1', 1)];
  const original = [request('R1'), request('R2')];
  const snapshot = structuredClone(original);
  const first = assignRequests(agents, original);
  const second = assignRequests(agents, first.requests);
  assert.deepEqual(original, snapshot);
  assert.equal(second.assignedCount, 0);
  assert.deepEqual(second.requests, first.requests);
  assert.deepEqual(second.unassignedIds, first.unassignedIds);
});

test('a later request can use leftover capacity without moving previous assignments', () => {
  const agents = [agent('A1', 3)];
  const first = assignRequests(agents, [request('R1', { effortPoints: 4 }), request('R2', { effortPoints: 2 })]);
  const result = assignRequests(agents, [...first.requests, request('R3')]);
  assert.equal(result.requests[1].assignedAgentId, 'A1');
  assert.equal(result.requests[2].assignedAgentId, 'A1');
  assert.equal(result.assignedCount, 1);
});

test('supplied seed yields exact expected assignments and remaining capacities', () => {
  const seed = JSON.parse(readFileSync(new URL('../data/seed.json', import.meta.url), 'utf8'));
  const requests: RequestRecord[] = seed.requests.map((r: RequestRecord) => ({
    ...r, assignedAgentId: null, unassignedReason: null,
  }));
  const result = assignRequests(seed.agents, requests);
  assert.equal(result.assignedCount, 6);
  assert.deepEqual(Object.fromEntries(result.requests.map(r => [r.id, r.assignedAgentId ?? r.unassignedReason])), {
    R101: 'A2', R102: 'A1', R103: 'A3', R104: 'A2', R105: 'no_matching_skill',
    R106: 'no_capacity', R107: 'A1', R108: 'no_capacity', R109: 'A2',
  });
  assert.deepEqual(agentStatuses(seed.agents, result.requests).map(a => a.remainingCapacity), [0, 0, 1]);
});
