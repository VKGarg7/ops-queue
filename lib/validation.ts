import { SKILLS } from './types.ts';
import type { NewRequest, Priority, Skill } from './types.ts';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function validateNewRequest(input: unknown): NewRequest {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ValidationError('Expected a JSON object.');
  }
  const { title, priority, skill, effortPoints } = input as Record<string, unknown>;
  const trimmed = typeof title === 'string' ? title.trim() : '';
  if (trimmed.length < 3 || trimmed.length > 120) {
    throw new ValidationError('Title must contain 3–120 characters.');
  }
  if (priority !== 1 && priority !== 2 && priority !== 3) {
    throw new ValidationError('Priority must be 1, 2, or 3.');
  }
  if (typeof skill !== 'string' || !SKILLS.includes(skill as Skill)) {
    throw new ValidationError('Skill must be api, ui, data, or security.');
  }
  if (typeof effortPoints !== 'number' || !Number.isInteger(effortPoints) ||
      effortPoints < 1 || effortPoints > 5) {
    throw new ValidationError('Effort must be an integer from 1 to 5.');
  }
  return { title: trimmed, priority: priority as Priority, skill: skill as Skill, effortPoints };
}
