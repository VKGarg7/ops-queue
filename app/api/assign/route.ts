import { NextResponse } from 'next/server';
import { store } from '../../../lib/store.ts';
import { apiError } from '../../../lib/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    return NextResponse.json(await store.runAssignment());
  } catch (error) {
    return apiError(error);
  }
}
