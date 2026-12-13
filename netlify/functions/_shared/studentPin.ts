import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';

const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS: crypto.ScryptOptions = {
  N: 16384,
  r: 8,
  p: 1,
};

const STUDENT_WINDOW_MS = 30 * 60 * 1000;
const IP_WINDOW_MS = 15 * 60 * 1000;
const IP_MAX_FAILURES = 25;
const IP_LOCKOUT_MS = 15 * 60 * 1000;

// Fixed dummy material so non-existent student checks still expend scrypt work
const DUMMY_SALT = '00112233445566778899aabbccddeeff';
const DUMMY_HASH = '00'.repeat(SCRYPT_KEYLEN);

export interface ValidatedStudentLoginInput {
  studentId: string;
  pin: string;
}

export interface PinHashRecord {
  salt: string;
  pinHash: string;
  algorithm: 'scrypt-v1';
}

export interface AttemptDoc {
  failures: number;
  firstFailureAt: number;
  lastFailureAt: number;
  lockedUntil: number;
}

export interface LockoutStatus {
  locked: boolean;
  retryAfterSec: number;
}

export function validateStudentLoginInput(
  payload: unknown
): { ok: true; data: ValidatedStudentLoginInput } | { ok: false; error: string } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'صيغة الطلب غير صالحة.' };
  }

  const record = payload as Record<string, unknown>;
  const rawStudentId = record.studentId;
  const rawPin = record.pin;

  if (typeof rawStudentId !== 'string' || typeof rawPin !== 'string') {
    return {
      ok: false,
      error: 'يجب إدخال رقم الطالب والرمز السري المكوّن من 4 أرقام.',
    };
  }

  const studentId = rawStudentId.trim();
  const pin = rawPin.trim();

  if (!/^[0-9]{4,8}$/.test(studentId)) {
    return {
      ok: false,
      error: 'رقم الطالب غير صالح.',
    };
  }

  if (!/^\d{4}$/.test(pin)) {
    return {
      ok: false,
      error: 'الرمز السري يجب أن يتكوّن من 4 أرقام فقط.',
    };
  }

  return { ok: true, data: { studentId, pin } };
}

export function hashStudentPin(pin: string, existingSalt?: string): PinHashRecord {
  if (!/^\d{4}$/.test(pin)) {
    throw new Error('PIN must be exactly 4 digits.');
  }
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS);
  return {
    salt,
    pinHash: derived.toString('hex'),
    algorithm: 'scrypt-v1',
  };
}

const WEAK_STUDENT_PINS = new Set([
  '0000',
  '1111',
  '2222',
  '3333',
  '4444',
  '5555',
  '6666',
  '7777',
  '8888',
  '9999',
  '1234',
  '4321',
  '0123',
  '3210',
]);

export function generateRandomStudentPin(): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = String(crypto.randomInt(1000, 10000));
    if (!WEAK_STUDENT_PINS.has(candidate)) {
      return candidate;
    }
  }
  return String(crypto.randomInt(1000, 10000));
}

export function verifyStudentPin(
  pin: string,
  storedSalt: unknown,
  storedPinHashHex: unknown
): boolean {
  if (
    typeof storedSalt !== 'string' ||
    typeof storedPinHashHex !== 'string' ||
    storedSalt.length < 16 ||
    !/^[0-9a-f]+$/i.test(storedPinHashHex)
  ) {
    runDummyPinWork(pin);
    return false;
  }

  const expectedBuf = Buffer.from(storedPinHashHex, 'hex');
  const derivedBuf = crypto.scryptSync(
    pin,
    storedSalt,
    SCRYPT_KEYLEN,
    SCRYPT_OPTIONS
  );

  if (derivedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

export function runDummyPinWork(pin: string): void {
  const derivedBuf = crypto.scryptSync(
    pin,
    DUMMY_SALT,
    SCRYPT_KEYLEN,
    SCRYPT_OPTIONS
  );
  const dummyBuf = Buffer.from(DUMMY_HASH, 'hex');
  crypto.timingSafeEqual(derivedBuf, dummyBuf);
}

function computeStudentLockDurationMs(failures: number): number {
  if (failures < 4) return 0;
  if (failures === 4) return 30 * 1000;
  if (failures === 5) return 5 * 60 * 1000;
  return 30 * 60 * 1000;
}

export async function checkLockout(
  db: Firestore,
  studentId: string,
  ipHash: string,
  nowMs: number = Date.now()
): Promise<LockoutStatus> {
  const stuRef = db.collection('authAttempts').doc(`stu_${studentId}`);
  const ipRef = db.collection('authAttempts').doc(`ip_${ipHash}`);

  const [stuSnap, ipSnap] = await Promise.all([stuRef.get(), ipRef.get()]);

  const stuLockedUntil =
    stuSnap.exists && typeof stuSnap.data()?.lockedUntil === 'number'
      ? (stuSnap.data()!.lockedUntil as number)
      : 0;
  const ipLockedUntil =
    ipSnap.exists && typeof ipSnap.data()?.lockedUntil === 'number'
      ? (ipSnap.data()!.lockedUntil as number)
      : 0;

  const maxLockedUntil = Math.max(stuLockedUntil, ipLockedUntil);
  if (maxLockedUntil > nowMs) {
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((maxLockedUntil - nowMs) / 1000)),
    };
  }

  return { locked: false, retryAfterSec: 0 };
}

export async function recordFailedAttempt(
  db: Firestore,
  studentId: string,
  ipHash: string,
  nowMs: number = Date.now()
): Promise<LockoutStatus> {
  const stuRef = db.collection('authAttempts').doc(`stu_${studentId}`);
  const ipRef = db.collection('authAttempts').doc(`ip_${ipHash}`);

  return db.runTransaction(async (tx) => {
    const [stuSnap, ipSnap] = await Promise.all([tx.get(stuRef), tx.get(ipRef)]);

    const prevStu = stuSnap.exists ? (stuSnap.data() as Partial<AttemptDoc>) : {};
    const stuWindowExpired =
      !prevStu.firstFailureAt || nowMs - prevStu.firstFailureAt > STUDENT_WINDOW_MS;
    const nextStuFailures = stuWindowExpired ? 1 : (prevStu.failures || 0) + 1;
    const stuLockDuration = computeStudentLockDurationMs(nextStuFailures);
    const nextStuLockedUntil =
      stuLockDuration > 0
        ? Math.max(prevStu.lockedUntil || 0, nowMs + stuLockDuration)
        : 0;

    tx.set(stuRef, {
      failures: nextStuFailures,
      firstFailureAt: stuWindowExpired ? nowMs : prevStu.firstFailureAt,
      lastFailureAt: nowMs,
      lockedUntil: nextStuLockedUntil,
    });

    const prevIp = ipSnap.exists ? (ipSnap.data() as Partial<AttemptDoc>) : {};
    const ipWindowExpired =
      !prevIp.firstFailureAt || nowMs - prevIp.firstFailureAt > IP_WINDOW_MS;
    const nextIpFailures = ipWindowExpired ? 1 : (prevIp.failures || 0) + 1;
    const nextIpLockedUntil =
      nextIpFailures >= IP_MAX_FAILURES
        ? Math.max(prevIp.lockedUntil || 0, nowMs + IP_LOCKOUT_MS)
        : 0;

    tx.set(ipRef, {
      failures: nextIpFailures,
      firstFailureAt: ipWindowExpired ? nowMs : prevIp.firstFailureAt,
      lastFailureAt: nowMs,
      lockedUntil: nextIpLockedUntil,
    });

    const maxLockedUntil = Math.max(nextStuLockedUntil, nextIpLockedUntil);
    if (maxLockedUntil > nowMs) {
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil((maxLockedUntil - nowMs) / 1000)),
      };
    }

    return { locked: false, retryAfterSec: 0 };
  });
}

export async function clearStudentFailures(
  db: Firestore,
  studentId: string
): Promise<void> {
  const stuRef = db.collection('authAttempts').doc(`stu_${studentId}`);
  await stuRef.delete();
}
