import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AuthError } from './firebase-admin';
import { isRateLimitError } from './retry';

export function jsonError(
  status: number,
  code: string,
  message: string,
  details?: unknown
): NextResponse {
  return NextResponse.json(
    {
      error: code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
    { status }
  );
}

export function handleRouteError(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return jsonError(error.status, error.code, error.message);
  }

  if (error instanceof ZodError) {
    return jsonError(400, 'VALIDATION_ERROR', 'Invalid request payload', error.flatten());
  }

  if (isRateLimitError(error)) {
    return jsonError(
      429,
      'RATE_LIMIT_EXCEEDED',
      'Kuota layanan AI sementara penuh. Silakan coba beberapa saat lagi atau gunakan form + Catat Offline.'
    );
  }

  const message =
    error instanceof Error ? error.message : 'Internal server error';
  return jsonError(500, 'INTERNAL_ERROR', message);
}
