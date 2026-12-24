import { NextRequest, NextResponse } from 'next/server';
import { listPilotUsersPublic, upsertPilotUser, verifySessionHeader } from '@/lib/pilot-auth-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const actor = verifySessionHeader(req.headers.get('authorization'));
  if (!actor || actor.role !== 'admin') {
    return NextResponse.json({ error: 'Admin sign-in required.' }, { status: 401 });
  }
  return NextResponse.json({ users: listPilotUsersPublic() });
}

export async function POST(req: NextRequest) {
  const actor = verifySessionHeader(req.headers.get('authorization'));
  if (!actor || actor.role !== 'admin') {
    return NextResponse.json({ error: 'Admin sign-in required.' }, { status: 401 });
  }
  try {
    const body = (await req.json()) as {
      email?: string;
      name?: string;
      role?: string;
      password?: string;
      warehouseId?: string;
    };
    const result = upsertPilotUser({
      email: String(body.email || ''),
      name: String(body.name || ''),
      role: String(body.role || 'employee'),
      password: body.password ? String(body.password) : undefined,
      warehouseId: body.warehouseId ? String(body.warehouseId) : undefined,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ user: result.user, users: listPilotUsersPublic() });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}
