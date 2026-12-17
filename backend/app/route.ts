import { NextResponse } from 'next/server';

export function GET() {
  return NextResponse.json({
    service: 'nova-backend',
    status: 'ok',
    endpoints: ['/api/health', '/api/chat', '/api/parse-notification'],
  });
}
