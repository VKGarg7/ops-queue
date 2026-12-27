import { NextResponse } from 'next/server';
import { ValidationError } from './validation.ts';

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ValidationError('Malformed JSON body.');
  }
}

export function apiError(error: unknown) {
  if (error instanceof ValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  console.error(error);
  return NextResponse.json({ error: 'An unexpected storage or server error occurred.' }, { status: 500 });
}
