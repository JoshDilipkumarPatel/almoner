import { z } from 'zod';

const cents = z
  .number({ invalid_type_error: 'Enter an amount in whole cents.' })
  .int('Enter an amount in whole cents.')
  .min(0, 'The cap cannot be negative.')
  .max(2_147_483_647, 'The cap exceeds the supported amount.');

export const VendorPolicy = z.object({
  name: z.string().trim().toLowerCase().min(1, 'Enter a vendor name.').max(120),
  dailyCap: cents,
  perCallCap: cents,
});

// Preserve legacy CSV metadata. Only the vendor name and caps participate in policy.
const tags = z.array(z.string().trim().min(1).max(40)).max(100);
const vendorFields = VendorPolicy.extend({
  paymentEndpoint: z.string().trim().max(2048),
  allowTags: tags,
  denyTags: tags,
});

export const VendorCreate = vendorFields
  .extend({
    paymentEndpoint: vendorFields.shape.paymentEndpoint.default(''),
    allowTags: tags.default([]),
    denyTags: tags.default([]),
  })
  .strict();

export const VendorPatch = vendorFields
  .partial()
  .strict()
  .refine((fields) => Object.keys(fields).length > 0, 'Provide at least one field to update.');

export const VendorItem = vendorFields.extend({
  id: z.string(),
  createdAt: z.string().datetime(),
});

export const VendorList = z.object({ items: z.array(VendorItem) });

export const VendorImport = z
  .object({
    rows: z.array(VendorCreate).min(1).max(500),
  })
  .strict()
  .superRefine(({ rows }, ctx) => {
    const names = new Set<string>();
    rows.forEach(({ name }, i) => {
      if (names.has(name)) {
        ctx.addIssue({
          code: 'custom',
          path: ['rows', i, 'name'],
          message: 'Duplicate vendor in CSV.',
        });
      }
      names.add(name);
    });
  });

export const VendorImportResult = VendorList.extend({
  inserted: z.number().int().nonnegative(),
  errors: z.array(z.never()),
});

export type VendorPolicy = z.infer<typeof VendorPolicy>;
export type VendorCreate = z.infer<typeof VendorCreate>;
export type VendorItem = z.infer<typeof VendorItem>;
export type VendorList = z.infer<typeof VendorList>;
export type VendorImport = z.infer<typeof VendorImport>;
