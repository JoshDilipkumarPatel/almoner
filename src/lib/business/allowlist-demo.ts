// `/allowlist` demo MVP. Zero `server-only`, zero Prisma, zero network calls.

export interface DemoVendorEntry {
  id: string;
  name: string;
  maxPerChargeUsd: number;
  maxDailyUsd: number;
}

export interface DemoVendorDraft {
  name: string;
  maxPerCharge: string;
  maxDaily: string;
}

export interface DemoVendorErrors {
  name?: string;
  maxPerCharge?: string;
  maxDaily?: string;
}

export const SEED_ALLOWLIST_VENDORS: readonly DemoVendorEntry[] = [
  {
    id: 'seed-openai',
    name: 'openai.com',
    maxPerChargeUsd: 25,
    maxDailyUsd: 500,
  },
  {
    id: 'seed-anthropic',
    name: 'anthropic.com',
    maxPerChargeUsd: 25,
    maxDailyUsd: 500,
  },
  {
    id: 'seed-aws',
    name: 'aws.amazon.com',
    maxPerChargeUsd: 50,
    maxDailyUsd: 1000,
  },
  {
    id: 'seed-vercel',
    name: 'vercel.com',
    maxPerChargeUsd: 20,
    maxDailyUsd: 250,
  },
  {
    id: 'seed-stripe',
    name: 'stripe.com',
    maxPerChargeUsd: 15,
    maxDailyUsd: 300,
  },
  {
    id: 'seed-cloudflare',
    name: 'cloudflare.com',
    maxPerChargeUsd: 10,
    maxDailyUsd: 150,
  },
];

function parsePositiveUsd(raw: string): number | null {
  const cleaned = raw.trim().replace(/^\$/, '').replaceAll(',', '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  // Round to cents so currency display stays exact.
  return Math.round(num * 100) / 100;
}

export function validateAllowlistDraft(
  draft: DemoVendorDraft,
  existing: ReadonlyArray<Pick<DemoVendorEntry, 'name'>>,
): { ok: true; entry: Omit<DemoVendorEntry, 'id'> } | { ok: false; errors: DemoVendorErrors } {
  const errors: DemoVendorErrors = {};
  const trimmedName = draft.name.trim();

  if (!trimmedName) {
    errors.name = 'Enter a vendor name or domain (e.g. openai.com).';
  } else if (trimmedName.length > 80) {
    errors.name = 'Vendor name must be 80 characters or fewer.';
  } else {
    const lower = trimmedName.toLowerCase();
    if (existing.some((v) => v.name.trim().toLowerCase() === lower)) {
      errors.name = `${trimmedName} is already on this allow-list.`;
    }
  }

  const perCharge = parsePositiveUsd(draft.maxPerCharge);
  if (perCharge === null) {
    errors.maxPerCharge = 'Enter a positive dollar amount (e.g. 25).';
  } else if (perCharge > 1_000_000) {
    errors.maxPerCharge = 'Per-charge cap must be $1,000,000 or less.';
  }

  const daily = parsePositiveUsd(draft.maxDaily);
  if (daily === null) {
    errors.maxDaily = 'Enter a positive dollar amount (e.g. 500).';
  } else if (daily > 10_000_000) {
    errors.maxDaily = 'Daily cap must be $10,000,000 or less.';
  } else if (perCharge !== null && daily < perCharge) {
    errors.maxDaily = 'Daily cap must be at least the per-charge cap.';
  }

  if (Object.keys(errors).length > 0 || perCharge === null || daily === null) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    entry: {
      name: trimmedName,
      maxPerChargeUsd: perCharge,
      maxDailyUsd: daily,
    },
  };
}

export function formatUsd(amount: number): string {
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
