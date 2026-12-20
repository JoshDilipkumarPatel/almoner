// Client-importable: zod only, no server-only imports. Mirrors the example
// contract shape (`ExampleItem`-style read schema).
import { z } from 'zod';

// Server returns the hosted Stripe Checkout URL; the client side redirects
// via `window.location.href = url`.
export const TeamCheckoutResult = z.object({ url: z.string().url() });
export type TeamCheckoutResult = z.infer<typeof TeamCheckoutResult>;
