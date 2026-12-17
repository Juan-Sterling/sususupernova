import { NextResponse } from 'next/server';

export function GET() {
  return NextResponse.json({
    ok: true,
    service: 'nova-backend',
    timestamp: new Date().toISOString(),
  });
}
