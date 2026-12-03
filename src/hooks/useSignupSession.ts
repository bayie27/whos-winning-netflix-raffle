import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SignupError,
  closeSession,
  createSession,
  entryToParticipant,
  listEntries,
  removeEntry,
  type SignupEntry,
  type SignupSession,
} from '../lib/signupApi';

const STORAGE_KEY = 'whos-winning:host-signup-session';
const POLL_INTERVAL_MS = 2000;

interface StoredSession extends SignupSession {
  drawnIds: string[];
}

// Kept until "End sign-up" so a refresh, closed tab or crash mid-event keeps the code
// and keeps drawn winners out of the pool.
export function loadStoredSession(): StoredSession | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    if (
      typeof parsed === 'object' && parsed !== null &&
      'code' in parsed && typeof parsed.code === 'string' &&
      'hostToken' in parsed && typeof parsed.hostToken === 'string'
    ) {
      const drawnIds = 'drawnIds' in parsed && Array.isArray(parsed.drawnIds)
        ? parsed.drawnIds.filter((id): id is string => typeof id === 'string')
        : [];
      return { code: parsed.code, hostToken: parsed.hostToken, drawnIds };
    }
    return null;
  } catch {
    // Unreadable storage just means starting without a session.
    return null;
  }
}

function storeSession(session: StoredSession | null) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Without storage the session still works until the tab reloads.
  }
}

function sameEntries(a: SignupEntry[], b: SignupEntry[]) {
  return a.length === b.length && a.every((entry, index) =>
    entry.id === b[index].id &&
    entry.name === b[index].name &&
    entry.avatarUrl === b[index].avatarUrl);
}

export function useSignupSession() {
  const [session, setSession] = useState<StoredSession | null>(loadStoredSession);
  const [entries, setEntries] = useState<SignupEntry[]>([]);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState('');
  const [isConnected, setIsConnected] = useState(true);
  // Bumped whenever local changes make an in-flight poll response stale.
  const requestGenerationRef = useRef(0);

  const code = session?.code;
  const hostToken = session?.hostToken;

  useEffect(() => {
    if (!code || !hostToken) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      const generation = ++requestGenerationRef.current;
      try {
        const latest = await listEntries({ code, hostToken });
        if (stopped || generation !== requestGenerationRef.current) return;
        setEntries((previous) => (sameEntries(previous, latest) ? previous : latest));
        setIsConnected(true);
        setError('');
      } catch (caught) {
        if (stopped || generation !== requestGenerationRef.current) return;
        setIsConnected(false);
        setError(caught instanceof SignupError ? caught.message : 'Could not load sign-ups.');
      } finally {
        if (!stopped) timer = setTimeout(poll, POLL_INTERVAL_MS);
      }
    };

    void poll();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [code, hostToken]);

  useEffect(() => {
    storeSession(session);
  }, [session]);

  const open = async () => {
    if (isStarting || session) return;
    setIsStarting(true);
    setError('');
    try {
      const created = await createSession();
      setEntries([]);
      setSession({ ...created, drawnIds: [] });
    } catch (caught) {
      setError(caught instanceof SignupError ? caught.message : 'Could not start sign-up.');
    } finally {
      setIsStarting(false);
    }
  };

  const end = async () => {
    if (!session) return;
    try {
      await closeSession(session);
    } catch {
      // The session is abandoned locally either way; an unclosed one only
      // keeps accepting names nobody will see.
    }
    requestGenerationRef.current++;
    setEntries([]);
    setError('');
    setSession(null);
  };

  const remove = async (entryId: string) => {
    if (!session) return;
    try {
      await removeEntry(session, entryId);
      requestGenerationRef.current++;
      setEntries((previous) => previous.filter((entry) => entry.id !== entryId));
    } catch (caught) {
      setError(caught instanceof SignupError ? caught.message : 'Could not remove that person.');
    }
  };

  const setDrawn = (entryId: string, isDrawn: boolean) => {
    setSession((previous) => {
      if (!previous) return previous;
      const others = previous.drawnIds.filter((id) => id !== entryId);
      return { ...previous, drawnIds: isDrawn ? [...others, entryId] : others };
    });
  };

  const drawnIds = session?.drawnIds;
  // Everyone signed up who hasn't won yet, as raffle participants.
  const participants = useMemo(() => {
    const drawn = new Set(drawnIds);
    return entries.filter((entry) => !drawn.has(entry.id)).map(entryToParticipant);
  }, [entries, drawnIds]);

  return {
    session,
    entries,
    participants,
    drawnCount: drawnIds?.length ?? 0,
    isStarting,
    isConnected,
    error,
    open,
    end,
    remove,
    markDrawn: (entryId: string) => setDrawn(entryId, true),
    unmarkDrawn: (entryId: string) => setDrawn(entryId, false),
  };
}

export default useSignupSession;
