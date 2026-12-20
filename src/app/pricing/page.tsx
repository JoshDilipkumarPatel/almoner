import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function PricingPage() {
  return (
    <main className="container-page mx-auto max-w-3xl py-section">
      <h1 className="font-display text-h1">Almoner early access</h1>
      <p className="my-5 text-muted-foreground">
        We’re onboarding pilot teams by invitation. Paid plans are not available yet.
      </p>
      <Button asChild>
        <Link href="/#waitlist">Join the waitlist</Link>
      </Button>
    </main>
  );
}
