import test from 'node:test';
import assert from 'node:assert/strict';
import { validateNewRequest, ValidationError } from '../lib/validation.ts';

const valid = { title: 'Fix issue', priority: 1, skill: 'api', effortPoints: 1 };

test('valid data is normalized and server-owned fields are ignored', () => {
  assert.deepEqual(validateNewRequest({ ...valid, title: '  Fix issue  ', id: 'fake', assignedAgentId: 'A1' }), valid);
  assert.equal(validateNewRequest({ ...valid, title: 'x'.repeat(120), priority: 3, skill: 'security', effortPoints: 5 }).effortPoints, 5);
});

test('reject non-object malformed values', () => {
  for (const value of [null, undefined, [], 'a', 2, {}]) assert.throws(() => validateNewRequest(value), ValidationError);
});

test('reject titles outside the allowed range after trim', () => {
  for (const title of ['  a ', 'ab', 'x'.repeat(121), 12, null]) assert.throws(() => validateNewRequest({ ...valid, title }), ValidationError);
});

test('reject invalid priorities, skills, and fractional/out of range effort', () => {
  for (const priority of [0, 4, '1', 1.5, null]) assert.throws(() => validateNewRequest({ ...valid, priority }), ValidationError);
  for (const skill of ['fake', 'API', null, 1]) assert.throws(() => validateNewRequest({ ...valid, skill }), ValidationError);
  for (const effortPoints of [0, 6, '2', 1.5, null, NaN]) assert.throws(() => validateNewRequest({ ...valid, effortPoints }), ValidationError);
});
