import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FileStore } from '../lib/store.ts';

const seedPath = fileURLToPath(new URL('../data/seed.json', import.meta.url));
const payload = { title: 'New request', priority: 3, skill: 'security', effortPoints: 1 };

test('first run seeds; new store instance retains requests and assignments', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ops-queue-'));
  try {
    const path = join(directory, 'store.json');
    const store = new FileStore(path, seedPath);
    assert.equal((await store.getQueue()).requests.length, 9);
    const { request } = await store.createRequest(payload);
    assert.match(request.id, /^R-/);
    assert.ok(Number.isFinite(Date.parse(request.createdAt)));
    assert.equal(request.assignedAgentId, null);
    const first = await store.runAssignment();
    assert.equal(first.assignedCount, 6);
    assert.ok(first.unassignedIds.includes(request.id));
    const nextStore = new FileStore(path, seedPath);
    assert.equal((await nextStore.getQueue()).requests.length, 10);
    assert.deepEqual(await nextStore.getAgents(), first.agents);
    const before = await stat(path, { bigint: true });
    const second = await nextStore.runAssignment();
    assert.equal((await stat(path, { bigint: true })).ino, before.ino);
    assert.equal(second.assignedCount, 0);
    assert.deepEqual(second.requests, first.requests);
    assert.equal(JSON.parse(await readFile(path, 'utf8')).requests.length, 10);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('concurrent create and assign operations serialize without lost records', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ops-queue-'));
  try {
    const path = join(directory, 'store.json');
    const a = new FileStore(path, seedPath);
    const b = new FileStore(path, seedPath);
    const created = await Promise.all(Array.from({ length: 8 }, (_, i) =>
      (i % 2 ? a : b).createRequest({ ...payload, title: 'Security request ' + i })));
    assert.equal(new Set(created.map(c => c.request.id)).size, 8);
    const [first, second] = await Promise.all([a.runAssignment(), b.runAssignment()]);
    assert.equal(first.assignedCount + second.assignedCount, 6);
    assert.equal((await a.getQueue()).requests.length, 17);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
