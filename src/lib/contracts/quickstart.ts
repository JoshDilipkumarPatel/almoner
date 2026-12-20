// Safe to import from a `'use client'` file (zod only, no server-only deps).

import { z } from 'zod';

export const QuickstartStepName = z.enum(['discover', 'authorize', 'settle']);

export const QuickstartStepRecordRequest = z.object({
  step: QuickstartStepName,
  agentId: z.string().trim().min(1).max(120).optional(),
  detail: z.string().trim().max(240).optional(),
});

export const QuickstartStepRecordResponse = z.object({
  id: z.string().min(1),
  agentId: z.string().min(1),
  step: QuickstartStepName,
  createdAtIso: z.string().min(1),
});

export type QuickstartStepName = z.infer<typeof QuickstartStepName>;
export type QuickstartStepRecordRequest = z.infer<typeof QuickstartStepRecordRequest>;
export type QuickstartStepRecordResponse = z.infer<typeof QuickstartStepRecordResponse>;
