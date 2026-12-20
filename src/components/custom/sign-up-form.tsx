'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signUp } from '@/lib/auth-client';

// Email + password sign-up. Composes the template's base shadcn primitives
// (Button/Input/Label) styled through the theme tokens. Restyle freely — this
// file is user-owned. Calls better-auth's authClient.signUp.email; better-auth
// requires a name field, so we collect one. On success the session cookie is
// set by the catch-all route handler and the page reloads.
export function SignUpForm({ competition = false }: { competition?: boolean }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [invite, setInvite] = useState<string | null | undefined>(undefined);
  const [created, setCreated] = useState(false);
  const readInvite = useRef(false);
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (readInvite.current) return;
    readInvite.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get('invite');
    setInvite(token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null);
    if (window.location.hash)
      window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(undefined);
    if (!competition && !invite) return;
    const { error: signUpError } = await signUp
      .email(
        { name, email, password, callbackURL: '/login?verified=1' },
        { headers: invite ? { 'x-almoner-invite': invite } : undefined },
      )
      .catch(() => ({ error: { message: 'Could not reach Almoner. Try again.' } }));
    setPending(false);
    if (signUpError) {
      setError(signUpError.message ?? 'Could not create your account. Try again.');
      return;
    }
    if (competition) {
      window.location.assign('/dashboard');
      return;
    }
    setCreated(true);
  }

  if (created)
    return (
      <output>
        Check your email for the verification link. After verifying, sign in to continue.
      </output>
    );
  if (!competition && invite === undefined) return <output>Checking invitation.</output>;
  if (!competition && !invite)
    return (
      <p>
        Account creation is invite-only. <Link href="/#waitlist">Join the waitlist</Link> or reopen
        your invitation email.
      </p>
    );
  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
      <Label htmlFor="sign-up-name">Name</Label>
      <Input
        id="sign-up-name"
        name="name"
        type="text"
        autoComplete="name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        aria-invalid={error ? true : undefined}
      />
      <Label htmlFor="sign-up-email">Email address</Label>
      <Input
        id="sign-up-email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        aria-invalid={error ? true : undefined}
      />
      <Label htmlFor="sign-up-password">Password</Label>
      <Input
        id="sign-up-password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={128}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        aria-invalid={error ? true : undefined}
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? 'Creating account…' : 'Create account'}
      </Button>
    </form>
  );
}
