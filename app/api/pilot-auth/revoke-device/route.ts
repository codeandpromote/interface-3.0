import { NextRequest, NextResponse } from 'next/server';
import { listPilotUsersPublic, revokeUserDevice, verifySessionHeader } from '@/lib/pilot-auth-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const actor = verifySessionHeader(req.headers.get('authorization'));
  if (!actor || actor.role !== 'admin') {
    return NextResponse.json({ error: 'Admin sign-in required.' }, { status: 401 });
  }
  try {
    const body = (await req.json()) as { email?: string };
    const result = revokeUserDevice(String(body.email || ''));
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ user: result.user, users: listPilotUsersPublic() });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}
