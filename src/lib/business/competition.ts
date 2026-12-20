import 'server-only';

export function competitionMode(
  config: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  const setting = config.ALMONER_COMPETITION_MODE;
  if (!setting || setting === '0') return false;
  if (setting !== '1') throw new Error('Invalid competition mode setting.');

  const db = new URL(config.DATABASE_URL ?? '');
  const auth = new URL(config.BETTER_AUTH_URL ?? '');
  const client = new URL(config.NEXT_PUBLIC_APP_URL ?? '');
  if (
    !['postgresql:', 'postgres:'].includes(db.protocol) ||
    db.hostname !== '127.0.0.1' ||
    db.pathname !== '/almoner_competition' ||
    auth.protocol !== 'http:' ||
    auth.hostname !== '127.0.0.1' ||
    auth.origin !== client.origin ||
    config.ALMONER_MAIL_URL ||
    config.ALMONER_MAIL_TOKEN ||
    config.ALMONER_OWNER_EMAIL ||
    config.BETTER_AUTH_TRUSTED_ORIGINS
  ) {
    throw new Error('Competition mode requires an isolated loopback app and disposable database.');
  }

  return true;
}
