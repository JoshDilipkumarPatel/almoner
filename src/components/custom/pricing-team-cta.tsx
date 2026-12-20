// Posts to /api/checkout/team, then redirects the visitor to the returned
// hosted Stripe Checkout URL. Pure client; no DB / server-only imports.

'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api-client';
import { TeamCheckoutResult } from '@/lib/contracts/team-checkout';

export function PricingTeamCta({ label = 'Buy Team' }: { label?: string }) {
  const [pending, setPending] = useState(false);

  const onClick = useCallback(async () => {
    setPending(true);
    try {
      const { url } = await apiFetch('/api/checkout/team', {
        method: 'POST',
        schema: TeamCheckoutResult,
      });
      // Fire-and-forget conversion beacon — never blocks the redirect, and a
      // rejection is silently swallowed (mirrors platform-tier-cta).
      void apiFetch('/api/events', {
        method: 'POST',
        body: JSON.stringify({ kind: 'team_checkout_start' }),
      }).catch(() => undefined);
      window.location.href = url;
    } catch {
      toast.error('Could not start checkout. Please try again.');
      setPending(false);
    }
  }, []);

  return (
    <Button type="button" size="lg" className="w-full" disabled={pending} onClick={onClick}>
      {pending ? 'Opening checkout…' : label}
    </Button>
  );
}
