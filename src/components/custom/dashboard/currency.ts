export function formatUnits(units: number): string {
  return (units / 10_000).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: units % 100 ? 4 : 2,
    maximumFractionDigits: 4,
  });
}

export function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function cents(dollars: string): number {
  const [whole, fraction = ''] = dollars.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

export const dollarInput = {
  required: 'Enter a limit.',
  pattern: {
    value: /^(?:\d+\.?\d{0,2}|\.\d{1,2})$/,
    message: 'Enter a nonnegative amount with up to two decimals.',
  },
} as const;
