import 'server-only';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/require-auth';

export async function requireWorkspaceUser() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  return user;
}
