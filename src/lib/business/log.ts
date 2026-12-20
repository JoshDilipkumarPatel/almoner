import type { LogEntry } from '@/lib/contracts/log';

export function policyChangeLabel(policy: LogEntry['policy']) {
  if (typeof policy.frozen === 'boolean')
    return policy.frozen ? 'Wallet frozen' : 'Wallet unfrozen';
  if (policy.caps) return 'Spend limits updated';
  if (policy.rules) return 'Tool allowances updated';
  switch (policy.action) {
    case 'vendor_added':
      return 'Vendor added';
    case 'vendor_updated':
      return 'Vendor updated';
    case 'vendor_removed':
      return 'Vendor removed';
    case 'vendors_imported':
      return 'Vendors imported';
    default:
      return 'Wallet policy updated';
  }
}

export function receiptStatus(entry: Pick<LogEntry, 'linkValid' | 'entryValid' | 'signature'>) {
  if (!entry.entryValid) return 'Entry check failed';
  if (!entry.linkValid) return 'Broken link';
  return entry.signature ? 'Signature verified' : 'Hash only';
}
