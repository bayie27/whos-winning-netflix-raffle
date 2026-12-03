import { useEffect, useState } from 'react';
import { AVATAR_URLS } from '../lib/avatars';
import {
  NAME_MAX_LENGTH,
  SignupError,
  getSessionStatus,
  isSignupAvailable,
  joinRaffle,
  type SessionStatus,
} from '../lib/signupApi';
import styles from './JoinScreen.module.css';

const AVATARS_PER_PAGE = 12;

interface JoinedProfile {
  name: string;
  avatarUrl: string;
}

type CodeStatus = SessionStatus | 'checking' | 'unreachable';

function joinedKey(code: string) {
  return `whos-winning:joined:${code}`;
}

function loadJoinedProfile(code: string): JoinedProfile | null {
  try {
    const stored = localStorage.getItem(joinedKey(code));
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    if (
      typeof parsed === 'object' && parsed !== null &&
      'name' in parsed && typeof parsed.name === 'string' &&
      'avatarUrl' in parsed && typeof parsed.avatarUrl === 'string'
    ) {
      return { name: parsed.name, avatarUrl: parsed.avatarUrl };
    }
    return null;
  } catch {
    // Unreadable or blocked storage only means the phone forgets it already joined.
    return null;
  }
}

function saveJoinedProfile(code: string, profile: JoinedProfile) {
  try {
    localStorage.setItem(joinedKey(code), JSON.stringify(profile));
  } catch {
    // Same as above: the entry is saved on the server either way.
  }
}

export default function JoinScreen({ code }: { code: string }) {
  const [codeStatus, setCodeStatus] = useState<CodeStatus>('checking');
  const [statusCheck, setStatusCheck] = useState(0);
  const [joined, setJoined] = useState<JoinedProfile | null>(() => loadJoinedProfile(code));
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(() => joined?.name ?? '');
  const [avatarUrl, setAvatarUrl] = useState(() => joined?.avatarUrl ?? '');
  const [avatarPage, setAvatarPage] = useState(0);
  const [failedAvatars, setFailedAvatars] = useState<Set<string>>(() => new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isSignupAvailable) return;
    let cancelled = false;
    getSessionStatus(code)
      .then((status) => {
        if (!cancelled) setCodeStatus(status);
      })
      .catch(() => {
        if (!cancelled) setCodeStatus('unreachable');
      });
    return () => {
      cancelled = true;
    };
  }, [code, statusCheck]);

  const pageCount = Math.ceil(AVATAR_URLS.length / AVATARS_PER_PAGE);
  const start = (avatarPage % pageCount) * AVATARS_PER_PAGE;
  const avatarChoices = AVATAR_URLS.slice(start, start + AVATARS_PER_PAGE)
    .filter((url) => !failedAvatars.has(url));
  // Keep the chosen avatar visible even after browsing other pages.
  if (avatarUrl && !avatarChoices.includes(avatarUrl)) avatarChoices.unshift(avatarUrl);

  const trimmedName = name.trim();
  const canSubmit = trimmedName.length > 0 && avatarUrl !== '' && !isSubmitting;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setIsSubmitting(true);
    setError('');
    try {
      await joinRaffle(code, trimmedName, avatarUrl);
      const profile = { name: trimmedName, avatarUrl };
      saveJoinedProfile(code, profile);
      setJoined(profile);
      setIsEditing(false);
    } catch (caught) {
      setError(caught instanceof SignupError ? caught.message : 'Something went wrong. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const markAvatarFailed = (url: string) => {
    setFailedAvatars((previous) => new Set(previous).add(url));
    if (url === avatarUrl) setAvatarUrl('');
  };

  let body: React.ReactNode;

  if (!isSignupAvailable) {
    body = (
      <Message title="Sign-up isn't available">
        This raffle site isn't connected to its sign-up server. Ask the host to add the
        Supabase keys.
      </Message>
    );
  } else if (codeStatus === 'checking') {
    body = <p className={styles.checking} role="status">Checking the raffle code…</p>;
  } else if (codeStatus === 'unreachable') {
    body = (
      <Message title="Can't reach the raffle">
        Check your internet connection, then try again.
        <button type="button" className={styles.secondaryButton} onClick={() => {
          setCodeStatus('checking');
          setStatusCheck((count) => count + 1);
        }}>
          Try again
        </button>
      </Message>
    );
  } else if (codeStatus === 'missing') {
    body = (
      <Message title="Raffle not found">
        The code <strong>{code}</strong> doesn't match a raffle. Scan the QR code on the screen
        again.
      </Message>
    );
  } else if (codeStatus === 'closed' && !joined) {
    body = (
      <Message title="Sign-up has closed">
        This raffle isn't taking new names anymore.
      </Message>
    );
  } else if (joined && !isEditing) {
    body = (
      <section className={styles.joined} aria-live="polite">
        <img className={styles.joinedAvatar} src={joined.avatarUrl} alt="" />
        <h1 className={styles.title}>You're in, {joined.name}!</h1>
        <p className={styles.lead}>Keep an eye on the big screen. Your profile is in the draw.</p>
        {codeStatus === 'open' && (
          <button type="button" className={styles.secondaryButton} onClick={() => setIsEditing(true)}>
            Change name or avatar
          </button>
        )}
      </section>
    );
  } else {
    body = (
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <h1 className={styles.title}>{joined ? 'Edit your profile' : 'Join the raffle'}</h1>
        <p className={styles.lead}>Your name and profile picture will appear on the big screen.</p>

        <label className={styles.label} htmlFor="join-name">Your name</label>
        <input
          id="join-name"
          className={styles.nameInput}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="name"
          enterKeyHint="done"
          placeholder="e.g. Juan Dela Cruz"
        />

        <fieldset className={styles.avatarFieldset}>
          <legend className={styles.label}>Choose your profile</legend>
          <div className={styles.avatarGrid}>
            {avatarChoices.map((url) => (
              <label
                key={url}
                className={`${styles.avatarOption} ${url === avatarUrl ? styles.avatarSelected : ''}`}
              >
                <input
                  type="radio"
                  name="avatar"
                  value={url}
                  checked={url === avatarUrl}
                  onChange={() => setAvatarUrl(url)}
                  className={styles.visuallyHidden}
                />
                <img src={url} alt="" loading="lazy" onError={() => markAvatarFailed(url)} />
                <span className={styles.visuallyHidden}>Profile picture option</span>
              </label>
            ))}
          </div>
          <button
            type="button"
            className={styles.textButton}
            onClick={() => setAvatarPage((page) => page + 1)}
          >
            Show other pictures
          </button>
        </fieldset>

        {error && <p className={styles.error} role="alert">{error}</p>}

        <button type="submit" className={styles.joinButton} disabled={!canSubmit}>
          {isSubmitting ? 'Joining…' : joined ? 'Save changes' : 'Join raffle'}
        </button>
        {!avatarUrl && trimmedName && (
          <p className={styles.hint}>Pick a profile picture to continue.</p>
        )}
      </form>
    );
  }

  return (
    <main className={styles.page}>
      <img src="/assets/logo/JPCS_Netflix Logo.png" alt="JPCS-DLSL" className={styles.logo} />
      {body}
    </main>
  );
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={styles.message} role="alert">
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.lead}>{children}</p>
    </section>
  );
}
