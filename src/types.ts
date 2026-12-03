export interface Participant {
  id: string;
  name: string;
  avatarUrl: string;
  avatarColor: string;
}

export type RaffleType = 'default' | 'roulette';

export type ParticipantSource = 'manual' | 'signup';

// Live QR sign-up feed handed to a raffle screen while a sign-up session is open.
export interface LiveSignup {
  participants: Participant[]; // signed up and not yet drawn
  joinUrl: string;
  code: string;
  isConnected: boolean;
  onWinnerConfirmed: (participantId: string) => void;
  onWinnerRestored: (participantId: string) => void;
}

export interface SessionConfig {
  participants: Participant[];
  suspenseDuration: number; // in seconds, typically 3-10
  raffleType: RaffleType;
  participantSource: ParticipantSource;
}

export type AnimationPhase = 'idle' | 'jitter' | 'decel' | 'zoom' | 'reveal' | 'done';

export type OverlayPhase = 'hidden' | 'zoom' | 'reveal';

export interface RaffleState {
  pool: Participant[];
  removed: Participant[];
  lastWinner: Participant | null;
  animationPhase: AnimationPhase;
  focusedId: string | null;
  cursorPos: { x: number; y: number };
  currentWinner: Participant | null;
}
