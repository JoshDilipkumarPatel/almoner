//
// Accepts pasted CSV text OR a selected .csv file. Parses client-side: the
// header row is REQUIRED (mapped by name to `name`, `paymentEndpoint`,
// `dailyCap`, `perCallCap`, `allowTags`, `denyTags`). `allowTags`/`denyTags`
// cells are split on `|` (pipe) — comma is reserved as the cell separator.
//
// The bulk path POSTs `VendorImport`'s shape, so the route handler's
// `VendorImport.safeParse` re-validates each row before it lands in the DB.
// On success the parent re-fetches the list (no optimistic insert needed).
'use client';

import { Download, FileUp, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { apiFetch } from '@/lib/api-client';
import { VendorImport, VendorImportResult, type VendorItem } from '@/lib/contracts/allowlist';
import { applyServerErrors } from '@/lib/forms';

// ---- CSV parsing ----------------------------------------------------------

const REQUIRED_FIELDS = ['name', 'dailyCap', 'perCallCap'] as const;

interface ParsedCsv {
  rows: Array<Record<string, string>>;
  errors: string[];
}

/** Split a CSV cell on `|` and trim/dedupe. Treats empty cell as no tags. */
function splitTags(cell: string | undefined): string[] {
  if (!cell) return [];
  return Array.from(
    new Set(
      cell
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
}

/** Parse a single CSV line, honouring RFC4180 double-quoted fields with `""` escapes. */
function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ',') {
      cells.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current);
  return cells.map((c) => c.trim());
}

/**
 * Parse a CSV document into header-keyed records.
 * - First non-empty line is treated as the header row.
 * - Cells may be quoted (RFC4180 style); quoted cells can contain commas.
 * - Empty lines are skipped.
 */
export function parseCsv(text: string): ParsedCsv {
  const errors: string[] = [];
  const rows: Array<Record<string, string>> = [];

  // Normalise line endings and split. The textarea may have CRLF or LF and we
  // want to handle both without losing quoted fields that legitimately span
  // (we don't expect newlines inside a quoted cell for this dataset).
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { rows: [], errors: ['Paste is empty.'] };
  }

  const headerCells = parseCsvLine(lines[0] ?? '');
  if (new Set(headerCells).size !== headerCells.length) {
    return { rows: [], errors: ['Each header field must appear only once.'] };
  }
  const missing = REQUIRED_FIELDS.filter((f) => !headerCells.includes(f));
  if (missing.length > 0) {
    return {
      rows: [],
      errors: [`Header row is missing required fields: ${missing.join(', ')}.`],
    };
  }

  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i] ?? '');
    if (cells.length !== headerCells.length) {
      errors.push(`Row ${i} has the wrong number of fields.`);
      continue;
    }
    const record: Record<string, string> = {};
    for (let j = 0; j < headerCells.length; j++) {
      record[headerCells[j] ?? ''] = cells[j] ?? '';
    }
    rows.push(record);
  }
  return { rows, errors };
}

// ---- Component ------------------------------------------------------------

interface CsvImportProps {
  /** Called after a successful import with the inserted items. */
  onImported: (items: VendorItem[]) => void;
}

const SAMPLE_PLACEHOLDER = `name,paymentEndpoint,dailyCap,perCallCap,allowTags,denyTags
Stripe Billing,https://api.stripe.com/v1/charges,50000,5000,billing|crypto,
OpenAI,https://api.openai.com/v1/usage,20000,1000,llm|gpt-4,
`;

export function CsvImport({ onImported }: CsvImportProps) {
  const [text, setText] = useState<string>('');
  const [pending, setPending] = useState<boolean>(false);
  const [parsedCount, setParsedCount] = useState<number | null>(null);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handlePasteSample = () => {
    setText(SAMPLE_PLACEHOLDER);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const body = await file.text();
      setText(body);
      toast.success(`Loaded ${file.name}`);
    } catch {
      toast.error('Could not read file.');
    } finally {
      // Reset so selecting the same file twice in a row still triggers onChange.
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleImport = async () => {
    const { rows, errors } = parseCsv(text);
    if (errors.length > 0) {
      setParseErrors(errors);
      setParsedCount(null);
      return;
    }
    if (rows.length === 0) {
      setParsedCount(0);
      setParseErrors(['No data rows found.']);
      return;
    }
    setParseErrors([]);
    setParsedCount(rows.length);

    const parseCents = (value: string | undefined) =>
      value && /^\d+$/.test(value) ? Number(value) : NaN;
    const payload = VendorImport.safeParse({
      rows: rows.map((row) => ({
        name: row.name,
        paymentEndpoint: row.paymentEndpoint,
        dailyCap: parseCents(row.dailyCap),
        perCallCap: parseCents(row.perCallCap),
        allowTags: splitTags(row.allowTags),
        denyTags: splitTags(row.denyTags),
      })),
    });
    if (!payload.success) {
      setParsedCount(null);
      setParseErrors(
        payload.error.issues.slice(0, 5).map((issue) => {
          const [, index, field] = issue.path;
          return typeof index === 'number'
            ? `Row ${index + 1} (${field}) — ${issue.message}`
            : issue.message;
        }),
      );
      return;
    }

    setPending(true);
    try {
      const { items: inserted } = await apiFetch('/api/allowlist/import', {
        method: 'POST',
        body: JSON.stringify(payload.data),
        schema: VendorImportResult,
      });
      onImported(inserted);
      toast.success(`Imported ${inserted.length} vendor${inserted.length === 1 ? '' : 's'}.`);
      setText('');
      setParsedCount(null);
    } catch (err) {
      const applied =
        err instanceof Error &&
        applyServerErrors<{ rows: string }>(err.cause, (_, error) => {
          setParseErrors([error.message ?? 'Check your CSV.']);
        });
      if (!applied) toast.error('Could not import CSV.');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="ghost" size="sm" type="button">
            <a
              href="/allowlist-sample.csv"
              download="allowlist-sample.csv"
              aria-label="Download sample CSV"
            >
              <Download className="size-3.5" aria-hidden />
              Download sample CSV
            </a>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handlePasteSample}
            aria-label="Paste sample CSV into the editor"
          >
            <FileUp className="size-3.5" aria-hidden />
            Paste sample
          </Button>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-small font-medium text-foreground shadow-sm hover:bg-accent hover:text-accent-foreground">
          <Upload className="size-3.5" aria-hidden />
          Choose .csv file
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
      </div>

      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        placeholder={SAMPLE_PLACEHOLDER}
        spellCheck={false}
        aria-label="Paste CSV text"
        className="resize-y font-mono text-small leading-relaxed"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-muted-foreground">
        <span>
          Required headers include <span className="font-mono">name, dailyCap, perCallCap</span>.
          Optional headers include{' '}
          <span className="font-mono">paymentEndpoint, allowTags, denyTags</span>.
        </span>
        {parsedCount !== null ? (
          <span className="font-mono text-foreground">{parsedCount} row(s) ready</span>
        ) : null}
      </div>

      {parseErrors.length > 0 ? (
        <ul
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-small text-destructive"
        >
          {parseErrors.map((err) => (
            <li key={err}>• {err}</li>
          ))}
        </ul>
      ) : null}

      <div className="flex justify-end">
        <Button
          type="button"
          onClick={handleImport}
          disabled={pending || text.trim().length === 0}
          aria-label="Import CSV"
        >
          {pending ? 'Importing…' : 'Import CSV'}
        </Button>
      </div>
    </div>
  );
}
