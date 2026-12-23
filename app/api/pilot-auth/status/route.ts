import { NextResponse } from 'next/server';
import { getPilotStatus } from '@/lib/pilot-auth-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(getPilotStatus());
}
