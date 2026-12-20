// parser. Dropping a new `<slug>.md` file into `content/blog/` automatically
// publishes it to `/blog`, `/blog/<slug>`, and `/sitemap.xml`.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface BlogPostMeta {
  slug: string;
  title: string;
  date: string;
  excerpt: string;
  author: string;
  category: string;
  readingTime: string;
}

export type InlineToken =
  | { id: string; type: 'text'; text: string }
  | { id: string; type: 'strong'; text: string }
  | { id: string; type: 'em'; text: string }
  | { id: string; type: 'code'; text: string }
  | { id: string; type: 'link'; text: string; href: string };

export interface MarkdownListItem {
  id: string;
  tokens: InlineToken[];
}

export type MarkdownBlock =
  | { key: string; type: 'h2'; id: string; text: string }
  | { key: string; type: 'h3'; id: string; text: string }
  | { key: string; type: 'p'; tokens: InlineToken[] }
  | { key: string; type: 'blockquote'; tokens: InlineToken[] }
  | { key: string; type: 'ul'; items: MarkdownListItem[] }
  | { key: string; type: 'ol'; items: MarkdownListItem[] }
  | { key: string; type: 'code'; lang: string; code: string }
  | { key: string; type: 'hr' };

export interface BlogPost extends BlogPostMeta {
  body: string;
  blocks: MarkdownBlock[];
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DEFAULT_BLOG_DIR = join(process.cwd(), 'content', 'blog');

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function estimateReadingTime(body: string): string {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 220));
  return `${minutes} min read`;
}

/**
 * Parses `---` delimited key: value frontmatter at the top of a Markdown file.
 * Pure and deterministic so tests can exercise it directly.
 */
export function parseFrontmatter(raw: string): {
  data: Record<string, string>;
  body: string;
} {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { data: {}, body: normalized.trim() };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    return { data: {}, body: normalized.trim() };
  }

  const header = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 5).trim();
  const data: Record<string, string> = {};

  for (const line of header.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    let value = trimmed.slice(colonIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) data[key] = value;
  }

  return { data, body };
}

/** Parses inline `**bold**`, `*italic*`, `` `code` ``, and `[label](href)`. */
export function parseInlineTokens(input: string, scope = 't'): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\((?:https?:\/\/|\/)[^)\s]+\))/g;
  let lastIndex = 0;
  let seq = 0;
  const nextId = (kind: string) => `${scope}-${kind}-${seq++}`;

  for (const match of input.matchAll(pattern)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ id: nextId('text'), type: 'text', text: input.slice(lastIndex, idx) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push({ id: nextId('strong'), type: 'strong', text: token.slice(2, -2) });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push({ id: nextId('code'), type: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push({ id: nextId('em'), type: 'em', text: token.slice(1, -1) });
    } else if (token.startsWith('[')) {
      const sep = token.indexOf('](');
      if (sep !== -1) {
        const text = token.slice(1, sep);
        const href = token.slice(sep + 2, -1);
        tokens.push({ id: nextId('link'), type: 'link', text, href });
      } else {
        tokens.push({ id: nextId('text'), type: 'text', text: token });
      }
    }
    lastIndex = idx + token.length;
  }

  if (lastIndex < input.length) {
    tokens.push({ id: nextId('text'), type: 'text', text: input.slice(lastIndex) });
  }

  return tokens.length > 0 ? tokens : [{ id: nextId('text'), type: 'text', text: input }];
}

/** Parses Markdown body text into structured blocks for safe React rendering. */
export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;
  let blockSeq = 0;
  const nextKey = (kind: string) => `b-${kind}-${blockSeq++}`;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      if (i < lines.length) i += 1; // consume closing ```
      blocks.push({ key: nextKey('code'), type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (trimmed === '---' || trimmed === '***') {
      blocks.push({ key: nextKey('hr'), type: 'hr' });
      i += 1;
      continue;
    }

    // Headings
    if (trimmed.startsWith('## ')) {
      const text = trimmed.slice(3).trim();
      blocks.push({ key: nextKey('h2'), type: 'h2', id: slugifyHeading(text), text });
      i += 1;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      const text = trimmed.slice(4).trim();
      blocks.push({ key: nextKey('h3'), type: 'h3', id: slugifyHeading(text), text });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('> ')) {
        quoteLines.push((lines[i] ?? '').trim().slice(2).trim());
        i += 1;
      }
      const key = nextKey('bq');
      blocks.push({
        key,
        type: 'blockquote',
        tokens: parseInlineTokens(quoteLines.join(' '), key),
      });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const key = nextKey('ul');
      const items: MarkdownListItem[] = [];
      let itemSeq = 0;
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? '').trim())) {
        const itemText = (lines[i] ?? '').trim().replace(/^[-*]\s+/, '');
        const itemId = `${key}-li-${itemSeq++}`;
        items.push({ id: itemId, tokens: parseInlineTokens(itemText, itemId) });
        i += 1;
      }
      blocks.push({ key, type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const key = nextKey('ol');
      const items: MarkdownListItem[] = [];
      let itemSeq = 0;
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? '').trim())) {
        const itemText = (lines[i] ?? '').trim().replace(/^\d+\.\s+/, '');
        const itemId = `${key}-li-${itemSeq++}`;
        items.push({ id: itemId, tokens: parseInlineTokens(itemText, itemId) });
        i += 1;
      }
      blocks.push({ key, type: 'ol', items });
      continue;
    }

    // Paragraph (collect consecutive non-blank, non-block lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = (lines[i] ?? '').trim();
      if (
        !cur ||
        cur.startsWith('```') ||
        cur.startsWith('## ') ||
        cur.startsWith('### ') ||
        cur.startsWith('> ') ||
        cur === '---' ||
        cur === '***' ||
        /^[-*]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur)
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    if (paraLines.length > 0) {
      const key = nextKey('p');
      blocks.push({
        key,
        type: 'p',
        tokens: parseInlineTokens(paraLines.join(' '), key),
      });
    }
  }

  return blocks;
}

function parsePostFile(slug: string, raw: string): BlogPost {
  const { data, body } = parseFrontmatter(raw);
  const title = data.title || slug.replaceAll('-', ' ');
  const date = data.date || '2026-01-01';
  const excerpt = data.excerpt || '';
  const author = data.author || 'Almoner';
  const category = data.category || 'essay';
  const readingTime = data.readingTime || estimateReadingTime(body);

  return {
    slug,
    title,
    date,
    excerpt,
    author,
    category,
    readingTime,
    body,
    blocks: parseMarkdownBlocks(body),
  };
}

/**
 * Reads all `.md` files from `content/blog/` (or a custom directory for tests)
 * and returns them sorted reverse-chronologically by `date`.
 */
export function getAllPosts(blogDir: string = DEFAULT_BLOG_DIR): BlogPostMeta[] {
  if (!existsSync(blogDir)) return [];

  const entries = readdirSync(blogDir, { withFileTypes: true });
  const posts: BlogPostMeta[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const slug = entry.name.slice(0, -3);
    if (!SLUG_RE.test(slug)) continue;

    const raw = readFileSync(join(blogDir, entry.name), 'utf-8');
    const post = parsePostFile(slug, raw);
    posts.push({
      slug: post.slug,
      title: post.title,
      date: post.date,
      excerpt: post.excerpt,
      author: post.author,
      category: post.category,
      readingTime: post.readingTime,
    });
  }

  return posts.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return a.slug.localeCompare(b.slug);
  });
}

/** Loads a single post by slug from `content/blog/`, or `null` if not found. */
export function getPostBySlug(slug: string, blogDir: string = DEFAULT_BLOG_DIR): BlogPost | null {
  if (!SLUG_RE.test(slug)) return null;
  const fullPath = join(blogDir, `${slug}.md`);
  if (!existsSync(fullPath)) return null;

  const raw = readFileSync(fullPath, 'utf-8');
  return parsePostFile(slug, raw);
}

/** Formats an ISO `YYYY-MM-DD` date string cleanly for display. */
export function formatBlogDate(isoDate: string): string {
  const parts = isoDate.split('-').map((p) => Number.parseInt(p, 10));
  const [year, month, day] = parts;
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
