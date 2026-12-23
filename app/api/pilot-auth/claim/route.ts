import { NextRequest, NextResponse } from 'next/server';
import { claimInitialAdmin } from '@/lib/pilot-auth-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { email?: string; password?: string; name?: string };
    const result = claimInitialAdmin(
      String(body.email || ''),
      String(body.password || ''),
      body.name ? String(body.name) : undefined
    );
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ token: result.token, user: result.user });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}
