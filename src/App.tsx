import { useState } from 'react';
import type {
  SessionConfig,
  RaffleType,
  Participant,
  ParticipantSource,
  LiveSignup,
} from './types';
import SetupScreen from './setup/SetupScreen';
import SignupSetupPanel from './setup/SignupSetupPanel';
import RaffleScreen from './raffle/RaffleScreen';
import RouletteScreen from './raffle/RouletteScreen';
import useSignupSession, { loadStoredSession } from './hooks/useSignupSession';
import { buildJoinUrl, isSignupAvailable } from './lib/signupApi';
import styles from './App.module.css';

function App() {
  const [view, setView] = useState<'setup' | 'raffle'>('setup');
  const [rawText, setRawText] = useState('');
  const [suspenseDuration, setSuspenseDuration] = useState(5.0);
  const [raffleType, setRaffleType] = useState<RaffleType>('default');
  const [participantSource, setParticipantSource] = useState<ParticipantSource>(
    () => (loadStoredSession() ? 'signup' : 'manual'),
  );
  const [sessionConfig, setSessionConfig] = useState<SessionConfig | null>(null);
  const signup = useSignupSession();

  const joinUrl = signup.session ? buildJoinUrl(signup.session.code) : null;

  const handleStartRaffle = (config: SessionConfig) => {
    setSessionConfig(config);
    setView('raffle');
  };

  const handleBack = (remaining: Participant[]) => {
    // Drop drawn winners from the names box so the next session only has who's left.
    // Sign-up winners are already tracked as drawn by the sign-up session.
    if (sessionConfig && sessionConfig.participantSource === 'manual') {
      const remainingIds = new Set(remaining.map((p) => p.id));
      setRawText(
        sessionConfig.participants
          .filter((p) => remainingIds.has(p.id))
          .map((p) => p.name)
          .join('\n'),
      );
    }
    setView('setup');
  };

  const liveSignup: LiveSignup | undefined =
    sessionConfig?.participantSource === 'signup' && signup.session && joinUrl
      ? {
          participants: signup.participants,
          joinUrl,
          code: signup.session.code,
          isConnected: signup.isConnected,
          onWinnerConfirmed: signup.markDrawn,
          onWinnerRestored: signup.unmarkDrawn,
        }
      : undefined;

  if (view === 'raffle' && sessionConfig) {
    return (
      <div className={styles.container}>
        {sessionConfig.raffleType === 'roulette' ? (
          <RouletteScreen config={sessionConfig} onBack={handleBack} signup={liveSignup} />
        ) : (
          <RaffleScreen config={sessionConfig} onBack={handleBack} signup={liveSignup} />
        )}
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <SetupScreen
        initialRawText={rawText}
        initialSuspenseDuration={suspenseDuration}
        initialRaffleType={raffleType}
        onChangeRawText={setRawText}
        onChangeSuspenseDuration={setSuspenseDuration}
        onChangeRaffleType={setRaffleType}
        onStart={handleStartRaffle}
        participantSource={participantSource}
        onChangeParticipantSource={setParticipantSource}
        signupParticipants={signup.participants}
        isSignupOpen={signup.session !== null}
        signupPanel={
          <SignupSetupPanel
            isAvailable={isSignupAvailable}
            code={signup.session?.code ?? null}
            joinUrl={joinUrl}
            entries={signup.entries}
            drawnIds={signup.session?.drawnIds ?? []}
            isStarting={signup.isStarting}
            isConnected={signup.isConnected}
            error={signup.error}
            onOpen={() => void signup.open()}
            onEnd={() => void signup.end()}
            onRemove={(entryId) => void signup.remove(entryId)}
          />
        }
      />
    </div>
  );
}

export default App;
