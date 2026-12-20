// Add emailAndPassword options, plugins, session, socialProviders, databaseHooks, etc.
// Framework owns db/secret/baseURL/admin() + the owner-admin grant (no-op if set here).
//
// Welcome email / signup side-effect (runs alongside the owner-admin grant — install `email`):
//   import { sendEmail } from '@/lib/email/send';
import { competitionMode } from '@/lib/business/competition';
//   databaseHooks: { user: { create: { after: async (user) => {
//     await sendEmail({ to: user.email, subject: 'Welcome', html: '<p>Welcome!</p>' }).catch(() => {});
//   } } } },
// Add a plugin: `plugins: [organization()]` (admin() is added for you).
//
// Per-user fields (a `username`, profile, prefs): don't add a column to `User` (auth.prisma
// is locked) or use `user.additionalFields` (needs that locked column). Make a user-owned
// `prisma/schema/profile.prisma` (model UserProfile { userId String @unique /* fields */ },
// scalar userId) and create the row at signup:
//   import { prisma } from '@/lib/db';
//   databaseHooks: { user: { create: { after: async (user) => {
//     await prisma.userProfile.create({ data: { userId: user.id } }).catch(() => {});
//   } } } },

import type { BetterAuthOptions } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { z } from 'zod';
import { consumePilotInvite, PILOT_INVITE_HEADER } from '@/lib/business/pilot-invites';
import { sendEmail } from '@/lib/email/send';

export const authConfig: BetterAuthOptions = {
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: !competitionMode(),
  },
  emailVerification: {
    sendOnSignUp: !competitionMode(),
    sendOnSignIn: !competitionMode(),
    autoSignInAfterVerification: false,
    async sendVerificationEmail({ user, url }) {
      const link = new URL(url);
      link.searchParams.set('callbackURL', '/login?verified=1');
      const mail = await sendEmail({
        to: user.email,
        subject: 'Verify your Almoner email address',
        html: `<p><a href="${link.href.replaceAll('&', '&amp;')}">Verify your email</a> to finish setting up your account. Then sign in to Almoner.</p>`,
        text: `Verify your email, then sign in to Almoner: ${link.href}`,
      });
      if (!mail.id)
        throw new APIError('INTERNAL_SERVER_ERROR', {
          message: 'Could not send the verification email.',
        });
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== '/sign-up/email' || competitionMode()) return;
      const entered = z
        .object({
          email: z.string().trim().email(),
          name: z.string().trim().min(1).max(120),
          password: z.string().min(8).max(128),
        })
        .safeParse(ctx.body);
      if (!entered.success)
        throw new APIError('BAD_REQUEST', { message: 'Enter a valid email, name, and password.' });
      const token = ctx.headers?.get(PILOT_INVITE_HEADER) ?? '';
      if (!(await consumePilotInvite(entered.data.email, token)))
        throw new APIError('FORBIDDEN', {
          message: 'A current invitation for this email is required.',
        });
    }),
  },
};
