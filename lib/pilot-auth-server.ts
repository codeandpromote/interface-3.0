import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { BOOTSTRAP_ADMIN_EMAIL } from './domain';
import type { UserRole } from './types';

export interface PilotUserRecord {
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  updatedAt: string;
  warehouseId?: string;
  boundDeviceId?: string;
  boundDeviceLabel?: string;
  boundAt?: string;
  tokenVersion?: number;
}

export interface PilotUserPublic {
  email: string;
  name: string;
  role: UserRole;
  updatedAt: string;
  warehouseId?: string;
  hasBoundDevice?: boolean;
  boundDeviceLabel?: string;
  boundAt?: string;
}

interface PilotStoreShape {
  claimed: boolean;
  users: Record<string, PilotUserRecord>;
}

export interface PilotSessionPayload {
  email: string;
  name: string;
  role: UserRole;
  warehouseId?: string;
  tokenVersion: number;
  exp: number;
}

const FIELD_DEVICE_BOUND_ROLES: UserRole[] = ['aso', 'cse', 'employee'];

const VALID_ROLES: UserRole[] = ['admin', 'aso', 'cse', 'warehouse', 'employee'];
const TOKEN_TTL_SECONDS = 60 * 60 * 12; // 12 hours
const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.resolve(DATA_DIR, 'pilot-auth.json');

const globalRef = globalThis as typeof globalThis & {
  __pilotSessionSecret?: string;
  __pilotAuthFallback?: PilotStoreShape;
};

function getSigningSecret(): string {
  const fromEnv = (process.env.PILOT_SESSION_SECRET || '').trim();
  if (fromEnv.length >= 16) return fromEnv;
  if (!globalRef.__pilotSessionSecret) {
    globalRef.__pilotSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalRef.__pilotSessionSecret;
}

function getEnvAdmin(): { email: string; password: string } | null {
  const password = process.env.PILOT_ADMIN_PASSWORD || '';
  if (!password) return null;
  const email = (process.env.PILOT_ADMIN_EMAIL || BOOTSTRAP_ADMIN_EMAIL).trim().toLowerCase();
  return { email, password };
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isValidRole(role: string): role is UserRole {
  return VALID_ROLES.includes(role as UserRole);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, keyBuf.length);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

function constantTimeEqualsString(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function readStore(): PilotStoreShape {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PilotStoreShape>;
      return {
        claimed: Boolean(parsed.claimed),
        users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
      };
    }
  } catch {
    // Fallback to in-memory store if filesystem is unavailable
  }
  if (!globalRef.__pilotAuthFallback) {
    globalRef.__pilotAuthFallback = { claimed: false, users: {} };
  }
  return globalRef.__pilotAuthFallback;
}

function writeStore(next: PilotStoreShape): void {
  globalRef.__pilotAuthFallback = next;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, DATA_FILE);
  } catch {
    // In-memory store remains updated when filesystem is read-only
  }
}

function toPublicUser(u: PilotUserRecord): PilotUserPublic {
  return {
    email: u.email,
    name: u.name,
    role: u.role,
    updatedAt: u.updatedAt,
    warehouseId: u.warehouseId,
    hasBoundDevice: Boolean(u.boundDeviceId),
    boundDeviceLabel: u.boundDeviceLabel,
    boundAt: u.boundAt,
  };
}

export function issueSessionToken(user: {
  email: string;
  name: string;
  role: UserRole;
  warehouseId?: string;
  tokenVersion?: number;
}): string {
  const payload: PilotSessionPayload = {
    email: normalizeEmail(user.email),
    name: user.name,
    role: user.role,
    warehouseId: user.warehouseId,
    tokenVersion: user.tokenVersion ?? 0,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionHeader(authHeader: string | null): PilotSessionPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  try {
    const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as PilotSessionPayload;
    if (!payload.email || !isValidRole(payload.role) || typeof payload.exp !== 'number') {
      return null;
    }
    if (payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    // Check live revocation / tokenVersion & authoritative warehouseId
    const envAdmin = getEnvAdmin();
    if (envAdmin && normalizeEmail(payload.email) === envAdmin.email) {
      return { ...payload, tokenVersion: 0 };
    }
    const store = readStore();
    const record = store.users[normalizeEmail(payload.email)];
    if (!record) return null;
    const currentVersion = record.tokenVersion ?? 0;
    if ((payload.tokenVersion ?? 0) !== currentVersion) {
      return null;
    }
    return {
      ...payload,
      role: record.role,
      warehouseId: record.warehouseId,
      tokenVersion: currentVersion,
    };
  } catch {
    return null;
  }
}

export function getPilotStatus() {
  const envAdmin = getEnvAdmin();
  const store = readStore();
  const claimed = Boolean(envAdmin) || store.claimed;
  const userCount = Object.keys(store.users).length + (envAdmin && !store.users[envAdmin.email] ? 1 : 0);
  return {
    claimed,
    envConfigured: Boolean(envAdmin),
    defaultAdminEmail: envAdmin?.email || BOOTSTRAP_ADMIN_EMAIL,
    userCount,
  };
}

export function claimInitialAdmin(
  rawEmail: string,
  password: string,
  rawName?: string
): { ok: true; token: string; user: PilotUserPublic } | { ok: false; status: number; error: string } {
  const envAdmin = getEnvAdmin();
  if (envAdmin) {
    return { ok: false, status: 409, error: 'Admin password is already configured via environment secrets.' };
  }
  const store = readStore();
  if (store.claimed) {
    return { ok: false, status: 409, error: 'Pilot Admin account has already been claimed. Please sign in.' };
  }
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    return { ok: false, status: 400, error: 'Enter a valid email address for the Admin User ID.' };
  }
  if (password.length < 8) {
    return { ok: false, status: 400, error: 'Choose a password with at least 8 characters.' };
  }
  const name = (rawName || 'Pilot Admin').trim().slice(0, 80) || 'Pilot Admin';
  const updatedAt = new Date().toISOString();
  const record: PilotUserRecord = {
    email,
    name,
    role: 'admin',
    passwordHash: hashPassword(password),
    updatedAt,
  };
  writeStore({
    claimed: true,
    users: { ...store.users, [email]: record },
  });
  const token = issueSessionToken({ email, name, role: 'admin' });
  return {
    ok: true,
    token,
    user: { email, name, role: 'admin', updatedAt },
  };
}

export function authenticatePilotUser(
  rawEmail: string,
  password: string,
  deviceInfo?: { deviceId?: string; deviceLabel?: string }
): { ok: true; token: string; user: PilotUserPublic } | { ok: false; status: number; error: string } {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email) || !password) {
    return { ok: false, status: 400, error: 'Enter both email and password.' };
  }

  const envAdmin = getEnvAdmin();
  if (envAdmin && email === envAdmin.email) {
    if (constantTimeEqualsString(password, envAdmin.password)) {
      const updatedAt = new Date().toISOString();
      const token = issueSessionToken({ email: envAdmin.email, name: 'Admin', role: 'admin', tokenVersion: 0 });
      return {
        ok: true,
        token,
        user: { email: envAdmin.email, name: 'Admin', role: 'admin', updatedAt },
      };
    }
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }

  const store = readStore();
  let record = store.users[email];
  if (!record || !verifyPassword(password, record.passwordHash)) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }

  // Enforce single-device binding for field roles (aso, cse, employee)
  if (FIELD_DEVICE_BOUND_ROLES.includes(record.role)) {
    const cleanDeviceId = (deviceInfo?.deviceId || '').trim().slice(0, 128);
    const cleanLabel = (deviceInfo?.deviceLabel || 'Mobile / Web Browser').trim().slice(0, 100);
    if (!cleanDeviceId || cleanDeviceId.length < 8) {
      return {
        ok: false,
        status: 400,
        error: 'Device identifier is required for field employee sign-in. Refresh and try again.',
      };
    }
    if (record.boundDeviceId) {
      if (!constantTimeEqualsString(record.boundDeviceId, cleanDeviceId)) {
        return {
          ok: false,
          status: 403,
          error: `This account is already bound to "${record.boundDeviceLabel || 'another device'}". Ask Admin to revoke the old device before signing in here.`,
        };
      }
    } else {
      const nowIso = new Date().toISOString();
      record = {
        ...record,
        boundDeviceId: cleanDeviceId,
        boundDeviceLabel: cleanLabel,
        boundAt: nowIso,
      };
      writeStore({
        claimed: store.claimed,
        users: { ...store.users, [email]: record },
      });
    }
  }

  const token = issueSessionToken({
    email: record.email,
    name: record.name,
    role: record.role,
    warehouseId: record.warehouseId,
    tokenVersion: record.tokenVersion ?? 0,
  });
  return {
    ok: true,
    token,
    user: toPublicUser(record),
  };
}

export function listPilotUsersPublic(): PilotUserPublic[] {
  const envAdmin = getEnvAdmin();
  const store = readStore();
  const list: PilotUserPublic[] = Object.values(store.users).map(toPublicUser);
  if (envAdmin && !store.users[envAdmin.email]) {
    list.unshift({
      email: envAdmin.email,
      name: 'Admin (Env Secret)',
      role: 'admin',
      updatedAt: new Date().toISOString(),
    });
  }
  return list;
}

export function upsertPilotUser(input: {
  email: string;
  name: string;
  role: string;
  password?: string;
  warehouseId?: string;
}): { ok: true; user: PilotUserPublic } | { ok: false; status: number; error: string } {
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) {
    return { ok: false, status: 400, error: 'Enter a valid email address.' };
  }
  if (!isValidRole(input.role)) {
    return { ok: false, status: 400, error: 'Invalid role selected.' };
  }
  const envAdmin = getEnvAdmin();
  if (envAdmin && email === envAdmin.email) {
    return {
      ok: false,
      status: 409,
      error: 'The primary Admin password is managed via environment secret PILOT_ADMIN_PASSWORD.',
    };
  }
  const store = readStore();
  const existing = store.users[email];
  const pwd = input.password || '';
  if (!existing && pwd.length < 8) {
    return { ok: false, status: 400, error: 'Password must be at least 8 characters.' };
  }
  if (pwd && pwd.length < 8) {
    return { ok: false, status: 400, error: 'Password must be at least 8 characters.' };
  }
  const warehouseId =
    input.role === 'warehouse'
      ? (input.warehouseId || existing?.warehouseId || '').trim().slice(0, 64)
      : undefined;
  if (input.role === 'warehouse' && !warehouseId) {
    return { ok: false, status: 400, error: 'Assign a warehouse for warehouse login accounts.' };
  }

  const updatedAt = new Date().toISOString();
  const name = input.name.trim().slice(0, 80) || existing?.name || email.split('@')[0];
  const record: PilotUserRecord = {
    email,
    name,
    role: input.role,
    passwordHash: pwd ? hashPassword(pwd) : existing.passwordHash,
    updatedAt,
    warehouseId,
    boundDeviceId: existing?.boundDeviceId,
    boundDeviceLabel: existing?.boundDeviceLabel,
    boundAt: existing?.boundAt,
    tokenVersion: existing?.tokenVersion ?? 0,
  };
  writeStore({
    claimed: true,
    users: { ...store.users, [email]: record },
  });
  return {
    ok: true,
    user: toPublicUser(record),
  };
}

export function revokeUserDevice(
  rawEmail: string
): { ok: true; user: PilotUserPublic } | { ok: false; status: number; error: string } {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    return { ok: false, status: 400, error: 'Enter a valid email address.' };
  }
  const store = readStore();
  const existing = store.users[email];
  if (!existing) {
    return { ok: false, status: 404, error: 'User account not found.' };
  }
  const updated: PilotUserRecord = {
    ...existing,
    boundDeviceId: undefined,
    boundDeviceLabel: undefined,
    boundAt: undefined,
    tokenVersion: (existing.tokenVersion ?? 0) + 1,
    updatedAt: new Date().toISOString(),
  };
  writeStore({
    claimed: store.claimed,
    users: { ...store.users, [email]: updated },
  });
  return {
    ok: true,
    user: toPublicUser(updated),
  };
}
