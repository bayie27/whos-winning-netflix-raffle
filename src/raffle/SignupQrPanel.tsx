import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { LiveSignup } from '../types';
import styles from './SignupQrPanel.module.css';

export interface SignupQrPanelProps {
  signup: LiveSignup;
  waitingCount: number;
  layout?: 'column' | 'row';
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export default function SignupQrPanel({ signup, waitingCount, layout = 'column' }: SignupQrPanelProps) {
  const [qrImage, setQrImage] = useState<{ url: string; image: string } | null>(null);
  const [isHidden, setIsHidden] = useState(false);
  const isLocalOnly = LOCAL_HOSTS.has(window.location.hostname);
  const { joinUrl } = signup;

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(joinUrl, { width: 480, margin: 1, errorCorrectionLevel: 'M' })
      .then((image) => {
        if (!cancelled) setQrImage({ url: joinUrl, image });
      })
      .catch(() => {
        // The join link printed under the code still works without the image.
        if (!cancelled) setQrImage(null);
      });
    return () => {
      cancelled = true;
    };
  }, [joinUrl]);

  if (isHidden) {
    return (
      <button type="button" className={styles.showButton} onClick={() => setIsHidden(false)}>
        Show sign-up QR
      </button>
    );
  }

  const qrForThisUrl = qrImage?.url === joinUrl ? qrImage.image : null;

  return (
    <aside className={`${styles.panel} ${layout === 'row' ? styles.row : ''}`} aria-label="Sign up to join">
      <div className={styles.qrTile}>
        {qrForThisUrl
          ? <img src={qrForThisUrl} alt={`QR code to join the raffle at ${joinUrl}`} />
          : <span className={styles.qrPending}>Making QR code…</span>}
      </div>
      <div className={styles.details}>
        <p className={styles.heading}>Scan to join</p>
        <p className={styles.code}>Code <strong>{signup.code}</strong></p>
        <p className={styles.count}>
          {waitingCount === 1 ? '1 person in the draw' : `${waitingCount} people in the draw`}
        </p>
        {!signup.isConnected && (
          <p className={styles.warning} role="status">Connection lost. Retrying…</p>
        )}
        {isLocalOnly && (
          <p className={styles.warning}>
            This QR points to {window.location.hostname}, which phones can't open. Use the
            deployed site.
          </p>
        )}
        <button type="button" className={styles.hideButton} onClick={() => setIsHidden(true)}>
          Hide QR
        </button>
      </div>
    </aside>
  );
}
