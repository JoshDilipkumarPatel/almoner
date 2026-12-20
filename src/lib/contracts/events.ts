// Safe to import from a 'use client' file (zod only, no server-only deps).
import { z } from 'zod';

// Write shape: a single event the client beacons in. `kind` namespaces the
// event (e.g. 'waitlist_submit'); `label` is an optional subtype tag.
export const EventCreate = z.object({
  kind: z.string().min(1).max(40),
  label: z.string().max(60).optional(),
});

export type EventCreate = z.infer<typeof EventCreate>;
