import { z } from 'zod';
import { AgentCaps } from '@/lib/contracts/agents';

export const WalletOverview = z.object({
  userName: z.string().nullable(),
  agentCount: z.number().int().nonnegative(),
  caps: AgentCaps,
  spend: z.object({
    spend7dUnits: z.number().int().nonnegative(),
    transactionCount: z.number().int().nonnegative(),
  }),
});

export type WalletOverview = z.infer<typeof WalletOverview>;
