import type { Participant } from '../types';

function sameParticipant(a: Participant, b: Participant) {
  return a.id === b.id && a.name === b.name && a.avatarUrl === b.avatarUrl;
}

/**
 * Brings a raffle pool up to date with the latest sign-ups: keeps the pool's
 * current order, drops anyone no longer signed up, picks up name or avatar
 * edits, and appends newcomers. Returns `current` itself when nothing changed,
 * so callers can skip re-rendering or rebuilding.
 */
export function mergePool(current: Participant[], incoming: Participant[]): Participant[] {
  const incomingById = new Map(incoming.map((participant) => [participant.id, participant]));
  const kept = current.flatMap((participant) => {
    const latest = incomingById.get(participant.id);
    return latest ? [latest] : [];
  });
  const keptIds = new Set(kept.map((participant) => participant.id));
  const merged = [...kept, ...incoming.filter((participant) => !keptIds.has(participant.id))];

  const unchanged = merged.length === current.length &&
    merged.every((participant, index) => sameParticipant(participant, current[index]));
  return unchanged ? current : merged;
}
