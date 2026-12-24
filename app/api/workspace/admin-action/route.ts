import { NextRequest, NextResponse } from 'next/server';
import { verifySessionHeader } from '@/lib/pilot-auth-server';
import { runAdminWorkspaceAction } from '@/lib/workspace-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const session = verifySessionHeader(req.headers.get('authorization'));
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (session.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }
  let body: { action?: string } = {};
  try {
    body = (await req.json()) as { action?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  if (body.action !== 'clear-operational' && body.action !== 'reset-seed') {
    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  }
  const snapshot = runAdminWorkspaceAction(body.action);
  return NextResponse.json(snapshot, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
