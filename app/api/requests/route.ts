import { NextResponse } from 'next/server';
import { store } from '../../../lib/store.ts';
import { apiError, readJson } from '../../../lib/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Include the agent statuses so the dashboard gets one consistent snapshot.
export async function GET() {
  try {
    return NextResponse.json(await store.getQueue());
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    return NextResponse.json(await store.createRequest(await readJson(request)), { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
