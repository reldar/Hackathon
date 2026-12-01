import { useState } from 'react';
import { MICROCOPY } from '../../brand/copy';
import type { ShareCommentResponse } from '../../shared/types';
import { Copy, MessageSquare } from './Icons';

export interface ShareButtonProps {
  readonly parkNumber: number;
  /** From `/api/daily`; when false we go straight to copy-to-clipboard. */
  readonly canPostComment: boolean;
  readonly onToast: (message: string) => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * One-tap share (R22): the server formats the two-line card from verified stats and posts it
 * as a comment. Any failure falls back to copying the same server text (N6).
 */
export function ShareButton({ parkNumber, canPostComment, onToast }: ShareButtonProps) {
  const [busy, setBusy] = useState(false);
  const label = canPostComment ? MICROCOPY.shareButton : MICROCOPY.shareFallbackButton;

  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch('/api/share-comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parkNumber }),
      });
      const data = (await response.json()) as Partial<ShareCommentResponse> & { message?: string };
      if (!response.ok || typeof data.shareText !== 'string') {
        onToast(data.message ?? MICROCOPY.genericError);
      } else if (data.posted) {
        onToast(MICROCOPY.shareSuccess);
      } else {
        onToast((await copyText(data.shareText)) ? MICROCOPY.shareFallbackSuccess : MICROCOPY.genericError);
      }
    } catch {
      onToast(MICROCOPY.genericError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" className="dd-btn-secondary dd-btn-block" onClick={share} disabled={busy} aria-busy={busy}>
      {canPostComment ? <MessageSquare size={20} /> : <Copy size={20} />}
      <span>{label}</span>
    </button>
  );
}
