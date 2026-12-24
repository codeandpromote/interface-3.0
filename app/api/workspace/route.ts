import { NextRequest, NextResponse } from 'next/server';
import { verifySessionHeader } from '@/lib/pilot-auth-server';
import { getWorkspaceSnapshot, saveWorkspaceForUser } from '@/lib/workspace-server';
import type { AppDataState } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = verifySessionHeader(req.headers.get('authorization'));
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  const snapshot = getWorkspaceSnapshot({
    role: session.role,
    warehouseId: session.warehouseId,
  });
  return NextResponse.json(snapshot, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function PUT(req: NextRequest) {
  const session = verifySessionHeader(req.headers.get('authorization'));
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  let body: { state?: Partial<AppDataState>; baseVersion?: number } = {};
  try {
    body = (await req.json()) as { state?: Partial<AppDataState>; baseVersion?: number };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  if (!body || !body.state || typeof body.state !== 'object') {
    return NextResponse.json({ error: 'Missing workspace state object.' }, { status: 400 });
  }
  const updated = saveWorkspaceForUser({
    role: session.role,
    email: session.email,
    warehouseId: session.warehouseId,
    state: body.state,
    baseVersion: typeof body.baseVersion === 'number' ? body.baseVersion : undefined,
  });
  return NextResponse.json(updated, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
