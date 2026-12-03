import { supabase } from './supabase';
import { AVATAR_URLS } from './avatars';
import { AVATAR_COLORS, hashCode } from './parseNames';
import type { Participant } from '../types';

export interface SignupSession {
  code: string;
  hostToken: string;
}

export interface SignupEntry {
  id: string;
  name: string;
  avatarUrl: string;
}

export type SessionStatus = 'open' | 'closed' | 'missing';

export const NAME_MAX_LENGTH = 40;

const KNOWN_AVATARS = new Set(AVATAR_URLS);
const DEVICE_ID_KEY = 'whos-winning:device-id';
let fallbackDeviceId: string | null = null;

export const isSignupAvailable = supabase !== null;

export class SignupError extends Error {}

// Maps the exceptions raised in supabase/schema.sql to text a person can act on.
function toSignupError(error: { message: string }): SignupError {
  const reasons: Record<string, string> = {
    session_not_found: 'This sign-up code does not exist. Scan the QR code on the screen again.',
    session_closed: 'Sign-up for this raffle has closed.',
    session_full: 'This raffle is full (500 people).',
    invalid_name: `Enter a name between 1 and ${NAME_MAX_LENGTH} characters.`,
    not_authorized: 'This browser is no longer the host of that sign-up session.',
  };
  const key = Object.keys(reasons).find((reason) => error.message.includes(reason));
  if (key) return new SignupError(reasons[key]);
  return new SignupError('Could not reach the sign-up server. Check your connection and try again.');
}

function requireClient() {
  if (!supabase) {
    throw new SignupError('Self sign-up is not set up: the Supabase keys are missing.');
  }
  return supabase;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function createSession(): Promise<SignupSession> {
  const { data, error } = await requireClient().rpc('create_raffle_session');
  if (error) throw toSignupError(error);
  if (!isRecord(data) || typeof data.code !== 'string' || typeof data.hostToken !== 'string') {
    throw new SignupError('The sign-up server sent an unexpected reply.');
  }
  return { code: data.code, hostToken: data.hostToken };
}

export async function getSessionStatus(code: string): Promise<SessionStatus> {
  const { data, error } = await requireClient().rpc('get_raffle_session_status', { p_code: code });
  if (error) throw toSignupError(error);
  return data === 'open' || data === 'closed' ? data : 'missing';
}

export async function joinRaffle(
  code: string,
  name: string,
  avatarUrl: string,
): Promise<string> {
  const { data, error } = await requireClient().rpc('join_raffle', {
    p_code: code,
    p_device_id: getDeviceId(),
    p_name: name,
    p_avatar_url: avatarUrl,
  });
  if (error) throw toSignupError(error);
  return data;
}

export async function listEntries(session: SignupSession): Promise<SignupEntry[]> {
  const { data, error } = await requireClient().rpc('list_raffle_entries', {
    p_code: session.code,
    p_host_token: session.hostToken,
  });
  if (error) throw toSignupError(error);
  if (!Array.isArray(data)) throw new SignupError('The sign-up server sent an unexpected reply.');

  return data.flatMap((row) => {
    if (!isRecord(row) || typeof row.id !== 'string' || typeof row.name !== 'string') return [];
    // Anything outside the bundled avatar list falls back to initials on the projector.
    const avatarUrl =
      typeof row.avatarUrl === 'string' && KNOWN_AVATARS.has(row.avatarUrl) ? row.avatarUrl : '';
    return [{ id: row.id, name: row.name, avatarUrl }];
  });
}

export async function removeEntry(session: SignupSession, entryId: string): Promise<void> {
  const { error } = await requireClient().rpc('remove_raffle_entry', {
    p_code: session.code,
    p_host_token: session.hostToken,
    p_entry_id: entryId,
  });
  if (error) throw toSignupError(error);
}

export async function closeSession(session: SignupSession): Promise<void> {
  const { error } = await requireClient().rpc('close_raffle_session', {
    p_code: session.code,
    p_host_token: session.hostToken,
  });
  if (error) throw toSignupError(error);
}

export function entryToParticipant(entry: SignupEntry): Participant {
  return {
    id: entry.id,
    name: entry.name,
    avatarUrl: entry.avatarUrl,
    avatarColor: AVATAR_COLORS[hashCode(entry.id) % AVATAR_COLORS.length],
  };
}

export function buildJoinUrl(code: string): string {
  const url = new URL(window.location.href);
  url.search = `?join=${encodeURIComponent(code)}`;
  url.hash = '';
  return url.toString();
}

function randomId(): string {
  // randomUUID needs a secure context (https or localhost); a LAN http address has neither.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// One id per phone, so signing up twice updates the same entry instead of adding another.
function getDeviceId(): string {
  try {
    const stored = localStorage.getItem(DEVICE_ID_KEY);
    if (stored && stored.length >= 16) return stored;
    const created = randomId();
    localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    // Storage blocked (private mode): keep one id for this page load instead.
    fallbackDeviceId ??= randomId();
    return fallbackDeviceId;
  }
}
