// comparison brief (no DB, no auth). Server-only because it lives under
// /api; the payload is `parse`d through the shared zod contract so a typo
// in the static source surfaces here at request time.
import 'server-only';
import { NextResponse } from 'next/server';
import { compareBrief } from '@/lib/business/compare-brief';
import { CompareBrief } from '@/lib/contracts/compare-brief';

export const dynamic = 'force-dynamic';

export async function GET() {
  const payload = CompareBrief.parse(compareBrief);
  return NextResponse.json(payload, { status: 200 });
}
