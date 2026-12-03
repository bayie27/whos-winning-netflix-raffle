import type { SignupEntry } from '../lib/signupApi';
import styles from './SignupSetupPanel.module.css';

export interface SignupSetupPanelProps {
  isAvailable: boolean;
  code: string | null;
  joinUrl: string | null;
  entries: SignupEntry[];
  drawnIds: string[];
  isStarting: boolean;
  isConnected: boolean;
  error: string;
  onOpen: () => void;
  onEnd: () => void;
  onRemove: (entryId: string) => void;
}

export default function SignupSetupPanel({
  isAvailable,
  code,
  joinUrl,
  entries,
  drawnIds,
  isStarting,
  isConnected,
  error,
  onOpen,
  onEnd,
  onRemove,
}: SignupSetupPanelProps) {
  if (!isAvailable) {
    return (
      <p className={styles.notice}>
        QR sign-up needs the Supabase keys. Add <code>VITE_SUPABASE_URL</code> and{' '}
        <code>VITE_SUPABASE_ANON_KEY</code> to <code>.env.local</code> (see the README), then
        restart the app.
      </p>
    );
  }

  if (!code) {
    return (
      <div className={styles.panel}>
        <p className={styles.notice}>
          The raffle screen shows a QR code. People scan it, type their name and pick a profile
          picture, and appear in the draw as they join.
        </p>
        <button type="button" className={styles.openButton} onClick={onOpen} disabled={isStarting}>
          {isStarting ? 'Opening…' : 'Open sign-up'}
        </button>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
    );
  }

  const drawn = new Set(drawnIds);
  const waitingCount = entries.filter((entry) => !drawn.has(entry.id)).length;

  const handleEnd = () => {
    if (window.confirm('End this sign-up? The QR code stops working and the list is cleared.')) {
      onEnd();
    }
  };

  return (
    <div className={styles.panel}>
      <div className={styles.summary}>
        <p className={styles.code}>
          Sign-up is open · code <strong>{code}</strong>
        </p>
        <p className={styles.counts} role="status" aria-live="polite">
          {entries.length} signed up · {waitingCount} still in the draw
        </p>
        {joinUrl && (
          <a className={styles.joinLink} href={joinUrl} target="_blank" rel="noreferrer">
            {joinUrl}
          </a>
        )}
        {!isConnected && <p className={styles.error}>Can't reach the sign-up server. Retrying…</p>}
        {error && isConnected && <p className={styles.error} role="alert">{error}</p>}
      </div>

      {entries.length === 0 ? (
        <p className={styles.empty}>No one has signed up yet.</p>
      ) : (
        <ul className={styles.list} aria-label="Signed-up participants">
          {entries.map((entry) => (
            <li key={entry.id} className={styles.row}>
              {entry.avatarUrl
                ? <img className={styles.avatar} src={entry.avatarUrl} alt="" />
                : <span className={styles.avatar} aria-hidden="true" />}
              <span className={styles.name}>{entry.name}</span>
              {drawn.has(entry.id) && <span className={styles.wonTag}>Won</span>}
              <button
                type="button"
                className={styles.removeButton}
                onClick={() => onRemove(entry.id)}
                aria-label={`Remove ${entry.name}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <button type="button" className={styles.endButton} onClick={handleEnd}>
        End sign-up
      </button>
    </div>
  );
}
