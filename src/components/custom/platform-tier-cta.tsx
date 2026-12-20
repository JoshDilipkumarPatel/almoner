// with the page-authored confirmation panel + a fire-and-forget conversion
// beacon on successful submit. Mirrors WaitlistCtaSection's host-shape.
// Pure client; no DB / server-only imports.

'use client';

import { useCallback } from 'react';
import { ContactForm } from '@/components/custom/contact-form';
import { PlatformTierConfirmation } from '@/components/custom/platform-tier-confirmation';
import { apiFetch } from '@/lib/api-client';

export function PlatformTierCta() {
  const onSubmit = useCallback(() => {
    // Best-effort conversion beacon — fire-and-forget. The 204 response is
    // intentionally ignored; failures must never block the user's "thanks"
    // state. Keep this client-only: it goes through /api, never the render layer.
    void apiFetch('/api/events', {
      method: 'POST',
      body: JSON.stringify({ kind: 'platform_contact_submit' }),
    }).catch(() => undefined);
  }, []);

  return <ContactForm confirmation={<PlatformTierConfirmation />} onSuccess={onSubmit} />;
}
