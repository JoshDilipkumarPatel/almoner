'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { apiFetch } from '@/lib/api-client';

// Composes the template's base shadcn primitives (Button/Input/Label/Textarea)
// styled through the theme tokens. Restyle via the brand_tokens slot + cva
// variants, or pull more primitives with `npx shadcn add` and compose them.
//
// `useCase` is the message-field rename that fits the Platform-tier intake —
// the route handler still persists to the governed `message` column.
interface ContactFormProps {
  confirmation?: React.ReactNode;
  onSuccess?: () => void;
}

export function ContactForm({ confirmation, onSuccess }: ContactFormProps = {}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [useCase, setUseCase] = useState('');
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; email?: string; useCase?: string }>({});
  const [ok, setOk] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setErrors({});
    try {
      await apiFetch('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, message: useCase }),
      });
      setOk(true);
      onSuccess?.();
    } catch (err) {
      const cause = (
        err as {
          cause?: {
            errors?: { name?: string; email?: string; message?: string; useCase?: string };
          };
        }
      ).cause;
      const serverErrors = cause?.errors ?? {};
      setErrors({
        name: serverErrors.name,
        email: serverErrors.email,
        useCase: serverErrors.useCase ?? serverErrors.message,
      });
      if (
        !serverErrors.name &&
        !serverErrors.email &&
        !serverErrors.useCase &&
        !serverErrors.message
      ) {
        setErrors({ useCase: 'Something went wrong. Please try again.' });
      }
    } finally {
      setPending(false);
    }
  }

  if (ok) {
    if (confirmation) {
      return <>{confirmation}</>;
    }
    return (
      <p className="py-4 text-center text-sm font-medium text-foreground">
        Thanks — we&apos;ll be in touch.
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
      <Label htmlFor="contact-name">Name</Label>
      <Input
        id="contact-name"
        name="name"
        type="text"
        placeholder="Your name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        aria-invalid={errors.name ? true : undefined}
      />
      {errors.name ? <p className="text-sm text-destructive">{errors.name}</p> : null}
      <Label htmlFor="contact-email">Work email</Label>
      <Input
        id="contact-email"
        name="email"
        type="email"
        placeholder="you@company.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        aria-invalid={errors.email ? true : undefined}
      />
      {errors.email ? <p className="text-sm text-destructive">{errors.email}</p> : null}
      <Label htmlFor="contact-use-case">Use case</Label>
      <Textarea
        id="contact-use-case"
        name="useCase"
        placeholder="What are you building? Rough scale (agents, monthly spend) is enough."
        value={useCase}
        onChange={(e) => setUseCase(e.target.value)}
        required
        rows={4}
        aria-invalid={errors.useCase ? true : undefined}
      />
      {errors.useCase ? <p className="text-sm text-destructive">{errors.useCase}</p> : null}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? 'Sending…' : 'Request Platform access'}
      </Button>
    </form>
  );
}
