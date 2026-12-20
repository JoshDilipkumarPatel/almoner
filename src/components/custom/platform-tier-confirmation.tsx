// Platform-tier contact submission. Pure client-side: no apiFetch / DB /
// server-only imports. Mirrors waitlist-confirmation.tsx in shape but is
// framed for an enterprise intake ("we'll reach out within one business day")
// rather than a cohort onboarding list.

import { ArrowRight, CheckCircle2, Clock, FileSignature, MailCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

const NEXT_STEPS: Array<{ icon: typeof MailCheck; title: string; body: string }> = [
  {
    icon: MailCheck,
    title: 'We confirm receipt',
    body: 'Within one business day we reply from  with a short note naming the platform lead who picked up your note and the next checkpoint on the calendar.',
  },
  {
    icon: FileSignature,
    title: 'You send the spec sheet',
    body: 'We follow up with a one-page spec sheet — agent count, monthly spend profile, vendor surface, and the policy primitives you want keyed in day one. Cheaper than a working session.',
  },
  {
    icon: Clock,
    title: 'We pencil a working session',
    body: 'Once the spec sheet is back, we pencil a 30-minute mapping session with your platform, security, and finance leads — sizing the per-stipend cap and vendor allow-list against your cohort.',
  },
];

export function PlatformTierConfirmation() {
  return (
    <Card className="overflow-hidden border-brand-300 bg-card shadow-md dark:border-brand-700">
      <CardContent className="space-y-6 p-6 sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <span
            aria-hidden
            className="inline-flex size-12 items-center justify-center rounded-full bg-brand-100 text-brand-700 dark:bg-brand-800 dark:text-brand-200"
          >
            <CheckCircle2 className="size-6" />
          </span>
          <span className="text-eyebrow">Platform access request</span>
          <h3 className="text-h3 font-display tracking-tight text-foreground md:text-h2">
            Thanks — we&apos;ll reach out within one business day.
          </h3>
          <p className="max-w-md text-body text-muted-foreground">
            We onboard org-sized cohorts by hand, not via the early-access list. Here&apos;s what
            happens between now and the first working session.
          </p>
        </div>

        <Separator className="bg-border" />

        <ol className="flex flex-col gap-5">
          {NEXT_STEPS.map((step, i) => (
            <li key={step.title} className="grid grid-cols-[auto_1fr] items-start gap-4">
              <span
                aria-hidden
                className="inline-flex size-9 items-center justify-center rounded-md border border-border bg-muted/40 text-brand-700 dark:text-brand-300"
              >
                <step.icon className="size-4" />
              </span>
              <div className="flex flex-col gap-1">
                <p className="text-small font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  Step {(i + 1).toString().padStart(2, '0')}
                </p>
                <p className="text-body-lg font-semibold tracking-tight text-foreground">
                  {step.title}
                </p>
                <p className="text-small leading-relaxed text-muted-foreground">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <Separator className="bg-border" />

        <div className="flex flex-col items-center gap-3 text-center">
          <Badge variant="outline" className="w-fit text-foreground">
            Single-tenant note
          </Badge>
          <p className="text-small text-muted-foreground">
            If your spend profile lands above $5k / month, we&apos;ll surface single-tenant and
            on-prem-key options at the working session — they are not on the public tier list.
          </p>
          <Button asChild variant="ghost" size="sm" type="button">
            <a href="/#how">
              Re-read how it works
              <ArrowRight className="size-4" aria-hidden />
            </a>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
