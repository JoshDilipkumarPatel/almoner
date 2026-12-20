// with the agent-authored confirmation panel + a fire-and-forget conversion
// event on successful submit. Pure client; no DB / server-only imports.

'use client';

import { useCallback } from 'react';
import { WaitlistConfirmation } from '@/components/custom/waitlist-confirmation';
import { WaitlistForm } from '@/components/custom/waitlist-form';
import { apiFetch } from '@/lib/api-client';

export function WaitlistCtaSection() {
  const onSubmit = useCallback(() => {
    // Best-effort conversion beacon — fire-and-forget. The 204 response is
    // intentionally ignored; failures must never block the user's "thanks"
    // state. Keep this client-only: it goes through /api, never the render layer.
    void apiFetch('/api/events', {
      method: 'POST',
      body: JSON.stringify({ kind: 'waitlist_submit' }),
    }).catch(() => undefined);
  }, []);

  return <WaitlistForm confirmation={<WaitlistConfirmation />} onSuccess={onSubmit} />;
}
