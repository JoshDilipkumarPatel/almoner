// waitlist submit. Composes base UI primitives (Card, Badge, Separator) and
// stays purely client-side (no apiFetch / DB / server-only imports).

import { ArrowRight, CheckCircle2, Clock, MailCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

const NEXT_STEPS: Array<{ icon: typeof MailCheck; title: string; body: string }> = [
  {
    icon: MailCheck,
    title: 'We confirm your email',
    body: 'Within a day we reply from  with a short note on the early-access cohort and what we are onboarding next.',
  },
  {
    icon: Clock,
    title: 'You get the API surface',
    body: 'Once we wave you in, you get keys for the budget, authorize, and ledger endpoints — sandbox first, with a one-line path to live keys.',
  },
  {
    icon: CheckCircle2,
    title: 'We co-author your policy shape',
    body: 'We schedule a 30-minute working session with your platform, security, and finance leads to map your spend rules into Almoner primitives.',
  },
];

export function WaitlistConfirmation() {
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
          <span className="text-eyebrow">You&apos;re on the early-access list</span>
          <h3 className="text-h3 font-display tracking-tight text-foreground md:text-h2">
            Thanks — we&apos;ll be in touch.
          </h3>
          <p className="max-w-md text-body text-muted-foreground">
            We&apos;re onboarding platform teams in small cohorts. Here&apos;s what happens between
            now and your first API key.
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
            In the meantime
          </Badge>
          <p className="text-small text-muted-foreground">
            Reply to our confirmation email with the agents you&apos;re letting transact and the
            policy shape you have in mind — it shortens the working session by about a week.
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
