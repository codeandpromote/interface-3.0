import { NextRequest, NextResponse } from 'next/server';
import { lookupPublicPartnerServer } from '@/lib/workspace-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const partner = lookupPublicPartnerServer(decodeURIComponent(code || ''));
  if (!partner) {
    return NextResponse.json({ error: 'Channel partner not found.' }, { status: 404 });
  }
  return NextResponse.json(
    { partner },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
