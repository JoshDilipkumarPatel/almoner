// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatBlogDate,
  getAllPosts,
  getPostBySlug,
  parseFrontmatter,
  parseInlineTokens,
  parseMarkdownBlocks,
} from '@/lib/blog/posts';

describe('content/blog founding essay', () => {
  it('loads the seeded founding essay from content/blog/', () => {
    const posts = getAllPosts();
    expect(posts.length).toBeGreaterThanOrEqual(1);

    const founding = posts.find((p) => p.slug === 'the-post-incumbent-layer-of-software');
    expect(founding).toBeDefined();
    expect(founding?.title).toBe('The post-incumbent layer of software');
    expect(founding?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(founding?.excerpt.length).toBeGreaterThan(20);
  });

  it('renders structured blocks for the founding essay and rejects invalid slugs', () => {
    const post = getPostBySlug('the-post-incumbent-layer-of-software');
    expect(post).not.toBeNull();
    expect(post?.blocks.some((b) => b.type === 'h2')).toBe(true);
    expect(post?.blocks.some((b) => b.type === 'blockquote')).toBe(true);
    expect(post?.blocks.some((b) => b.type === 'code')).toBe(true);

    expect(getPostBySlug('does-not-exist')).toBeNull();
    expect(getPostBySlug('../package.json')).toBeNull();
    expect(getPostBySlug('UPPERCASE')).toBeNull();
  });

  it('auto-discovers newly dropped markdown files and sorts reverse-chronologically', () => {
    const dir = mkdtempSync(join(tmpdir(), 'almoner-blog-'));
    try {
      writeFileSync(
        join(dir, 'older-post.md'),
        [
          '---',
          'title: Older Post',
          'date: 2026-07-01',
          'excerpt: First.',
          '---',
          '',
          'Hello.',
        ].join('\n'),
      );
      writeFileSync(
        join(dir, 'newer-post.md'),
        [
          '---',
          'title: Newer Post',
          'date: 2026-09-10',
          'excerpt: Second.',
          '---',
          '',
          'World.',
        ].join('\n'),
      );

      const posts = getAllPosts(dir);
      expect(posts.map((p) => p.slug)).toEqual(['newer-post', 'older-post']);
      expect(posts[0]?.title).toBe('Newer Post');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('markdown parser helpers', () => {
  it('parses frontmatter, blocks, inline tokens, and dates', () => {
    const fm = parseFrontmatter('---\ntitle: "Test Title"\ndate: 2026-08-18\n---\n\nBody text.');
    expect(fm.data.title).toBe('Test Title');
    expect(fm.body).toBe('Body text.');

    const blocks = parseMarkdownBlocks(
      '## Heading\n\nA **bold** `code` *em* [link](/docs).\n\n> A quote.\n\n- One\n- Two\n\n```bash\necho hi\n```',
    );
    expect(blocks.map((b) => b.type)).toEqual(['h2', 'p', 'blockquote', 'ul', 'code']);

    const tokens = parseInlineTokens('See **Almoner** `agt_1` at [Docs](/docs).');
    expect(tokens.some((t) => t.type === 'strong' && t.text === 'Almoner')).toBe(true);
    expect(tokens.some((t) => t.type === 'code' && t.text === 'agt_1')).toBe(true);
    expect(tokens.some((t) => t.type === 'link' && t.href === '/docs')).toBe(true);

    expect(formatBlogDate('2026-08-18')).toBe('August 18, 2026');
  });
});
