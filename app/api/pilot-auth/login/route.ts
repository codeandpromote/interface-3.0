import { NextRequest, NextResponse } from 'next/server';
import { authenticatePilotUser } from '@/lib/pilot-auth-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      deviceId?: string;
      deviceLabel?: string;
    };
    const result = authenticatePilotUser(String(body.email || ''), String(body.password || ''), {
      deviceId: body.deviceId ? String(body.deviceId) : undefined,
      deviceLabel: body.deviceLabel ? String(body.deviceLabel) : undefined,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ token: result.token, user: result.user });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}
