import { NextResponse } from 'next/server';
import { getPublicBranding } from '@/lib/workspace-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    { branding: getPublicBranding() },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
