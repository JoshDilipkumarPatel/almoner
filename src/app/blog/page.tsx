// in reverse-chronological order. Dropping a new `<slug>.md` file into
// `content/blog/` publishes it here and at `/blog/<slug>` automatically.

import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { type BlogPostMeta, formatBlogDate, getAllPosts } from '@/lib/blog/posts';
import { OG_CARD_PATH } from '@/lib/brand';
import { siteName, siteUrl } from '@/lib/site';

function buildArticleJsonLd(post: BlogPostMeta) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.excerpt,
    datePublished: post.date,
    author: [
      {
        '@type': 'Organization',
        name: post.author,
      },
    ],
    publisher: {
      '@type': 'Organization',
      name: siteName,
      logo: {
        '@type': 'ImageObject',
        url: `${siteUrl}${OG_CARD_PATH}`,
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${siteUrl}/blog/${post.slug}`,
    },
    url: `${siteUrl}/blog/${post.slug}`,
    image: `${siteUrl}${OG_CARD_PATH}`,
  };
}

export function generateMetadata(): Metadata {
  const posts = getAllPosts();
  return {
    title: 'Blog',
    description: `${siteName} blog — essays on autonomous agent commerce, spending policy, deterministic payment identity, and the post-incumbent layer of software.`,
    openGraph: {
      title: `Blog · ${siteName}`,
      description: `${siteName} blog — essays on autonomous agent commerce, spending policy, deterministic payment identity, and the post-incumbent layer of software.`,
      images: [{ url: OG_CARD_PATH, width: 1200, height: 630, alt: siteName }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `Blog · ${siteName}`,
      description: `${siteName} blog — essays on autonomous agent commerce, spending policy, deterministic payment identity, and the post-incumbent layer of software.`,
      images: [OG_CARD_PATH],
    },
    alternates: { canonical: '/blog' },
    other: {
      'script:ld+json': posts.map((post) => JSON.stringify(buildArticleJsonLd(post))),
    },
  };
}

const RELATED: ReadonlyArray<{ title: string; href: string; body: string; badge: string }> = [
  {
    title: 'Changelog',
    href: '/changelog',
    body: 'The shipped-surface side of the same story — every release with semver, date, and category tag.',
    badge: 'Releases',
  },
  {
    title: 'Docs',
    href: '/docs',
    body: 'The four primitives every Almoner wallet enforces, in order.',
    badge: 'Primitives',
  },
  {
    title: 'Sim',
    href: '/sim',
    body: 'Skim the narrative, then paste a workload and watch the policy block drop out.',
    badge: 'Hands-on',
  },
  {
    title: 'MCP',
    href: '/mcp',
    body: 'The shape Almoner exposes to MCP servers — discover, authorize, settle.',
    badge: 'Integrations',
  },
];

export default function BlogIndexPage() {
  const posts = getAllPosts();

  return (
    <main className="container-page mx-auto max-w-3xl px-6 py-16">
      <header className="flex flex-col gap-5">
        <span className="text-eyebrow">Blog</span>
        <h1 className="text-h1 font-display tracking-tight text-foreground">
          Notes on agent commerce and policy.
        </h1>
        <p className="text-body-lg text-muted-foreground">
          Long-form essays from {siteName} on deterministic payment identity, enforced spend rules,
          and building the financial rails underneath autonomous software.
        </p>
      </header>

      <Separator className="my-10 bg-border" />

      {/* === POSTS =========================================================== */}
      <section aria-label="Essays" className="flex flex-col divide-y divide-border">
        {posts.length === 0 ? (
          <p className="text-body text-muted-foreground">No essays published yet.</p>
        ) : (
          posts.map((post) => (
            <article key={post.slug} className="flex flex-col gap-4 py-8 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-3 text-caption">
                <Badge variant="outline" className="text-foreground">
                  {post.category}
                </Badge>
                <time dateTime={post.date} className="font-mono tabular-nums text-muted-foreground">
                  {formatBlogDate(post.date)}
                </time>
                <span aria-hidden className="inline-block size-1 rounded-full bg-border" />
                <span className="text-muted-foreground">{post.readingTime}</span>
              </div>

              <h2 className="text-h2 font-display tracking-tight text-foreground">
                <Link
                  href={`/blog/${post.slug}`}
                  className="underline-offset-4 transition-colors hover:text-brand-700 hover:underline dark:hover:text-brand-300"
                >
                  {post.title}
                </Link>
              </h2>

              <p className="text-body text-muted-foreground">{post.excerpt}</p>

              <Link
                href={`/blog/${post.slug}`}
                className="group inline-flex w-fit items-center gap-1.5 text-small font-medium text-foreground underline-offset-4 hover:underline"
              >
                Read essay
                <ArrowRight
                  aria-hidden
                  className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                />
              </Link>
            </article>
          ))
        )}
      </section>

      <Separator className="my-12 bg-border" />

      {/* === RELATED ========================================================= */}
      <section className="grid gap-4 sm:grid-cols-2">
        {RELATED.map((tile) => (
          <Link
            key={tile.href}
            href={tile.href}
            className="group flex flex-col gap-3 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm transition-shadow duration-200 ease-out-expo hover:shadow-md"
          >
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="text-foreground">
                {tile.badge}
              </Badge>
              <h3 className="text-body-lg font-semibold tracking-tight text-foreground">
                {tile.title}
              </h3>
            </div>
            <p className="text-small leading-relaxed text-muted-foreground">{tile.body}</p>
            <span className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 group-hover:underline">
              Open {tile.title.toLowerCase()}
              <ArrowRight className="size-3.5" aria-hidden />
            </span>
          </Link>
        ))}
      </section>
    </main>
  );
}
