import { NextRequest, NextResponse } from 'next/server';
import { submitPublicQrcServer } from '@/lib/workspace-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let body: {
    name?: string;
    contactNo?: string;
    serviceType?: string;
    serviceRequired?: string;
    partnerCode?: string;
  } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  const result = submitPublicQrcServer({
    name: String(body.name || ''),
    contactNo: String(body.contactNo || ''),
    serviceType: String(body.serviceType || ''),
    serviceRequired: String(body.serviceRequired || ''),
    partnerCode: String(body.partnerCode || ''),
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(
    { ticket: result.ticket },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}
