import { NextResponse } from 'next/server';
import { store } from '../../../lib/store.ts';
import { apiError } from '../../../lib/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json({ agents: await store.getAgents() });
  } catch (error) {
    return apiError(error);
  }
}
