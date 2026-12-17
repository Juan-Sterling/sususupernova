import { App, cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { Auth, DecodedIdToken, getAuth } from 'firebase-admin/auth';
import { Firestore, getFirestore } from 'firebase-admin/firestore';

export class AuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
    this.code = code;
  }
}

function getRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new AuthError(
      `Server configuration error: missing environment variable ${name}`,
      500,
      'SERVER_MISCONFIGURED'
    );
  }
  return value;
}

function getFirebaseAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const projectId = getRequiredEnv('FIREBASE_PROJECT_ID');
  const clientEmail = getRequiredEnv('FIREBASE_CLIENT_EMAIL');
  const privateKey = getRequiredEnv('FIREBASE_PRIVATE_KEY').replace(/\\n/g, '\n');

  return initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      privateKey,
    }),
  });
}

export function getAdminAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}

export function getAdminDb(): Firestore {
  return getFirestore(getFirebaseAdminApp());
}

export interface VerifiedUser {
  uid: string;
  email?: string;
  token: DecodedIdToken;
}

/**
 * Verifies the Firebase ID Token from `Authorization: Bearer <token>`
 * and enforces single-owner access against `ALLOWED_USER_UID`.
 */
export async function verifyUserRequest(request: Request): Promise<VerifiedUser> {
  const allowedUid = getRequiredEnv('ALLOWED_USER_UID');

  const authHeader = request.headers.get('authorization') ?? request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AuthError(
      'Missing or malformed Authorization Bearer token',
      401,
      'UNAUTHORIZED'
    );
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    throw new AuthError('Empty Bearer token', 401, 'UNAUTHORIZED');
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await getAdminAuth().verifyIdToken(idToken);
  } catch {
    throw new AuthError('Invalid or expired Firebase ID token', 401, 'INVALID_TOKEN');
  }

  if (decoded.uid !== allowedUid) {
    throw new AuthError('Forbidden: user UID is not authorized', 403, 'FORBIDDEN');
  }

  return {
    uid: decoded.uid,
    email: decoded.email,
    token: decoded,
  };
}
