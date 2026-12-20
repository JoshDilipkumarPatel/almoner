//
// Renders a Markdown post from `content/blog/<slug>.md` using the same
// marketing typography as `/` and `/changelog`. Static params are derived
// directly from `content/blog/` so dropping another `.md` file into that
// folder adds a new route automatically.

import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Fragment } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  formatBlogDate,
  getAllPosts,
  getPostBySlug,
  type InlineToken,
  type MarkdownBlock,
} from '@/lib/blog/posts';
import { OG_CARD_PATH } from '@/lib/brand';
import { siteName, siteUrl } from '@/lib/site';

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return getAllPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) {
    return { title: 'Post not found' };
  }

  const canonicalPath = `/blog/${post.slug}`;
  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.excerpt,
    datePublished: post.date,
    author: [{ '@type': 'Organization', name: post.author }],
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
      '@id': `${siteUrl}${canonicalPath}`,
    },
    url: `${siteUrl}${canonicalPath}`,
    image: `${siteUrl}${OG_CARD_PATH}`,
  };

  return {
    title: post.title,
    description: post.excerpt,
    openGraph: {
      type: 'article',
      publishedTime: post.date,
      title: `${post.title} · ${siteName}`,
      description: post.excerpt,
      images: [{ url: OG_CARD_PATH, width: 1200, height: 630, alt: post.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${post.title} · ${siteName}`,
      description: post.excerpt,
      images: [OG_CARD_PATH],
    },
    alternates: { canonical: canonicalPath },
    other: {
      'script:ld+json': JSON.stringify(articleJsonLd),
    },
  };
}

function renderInlineToken(token: InlineToken) {
  switch (token.type) {
    case 'text':
      return <Fragment key={token.id}>{token.text}</Fragment>;
    case 'strong':
      return (
        <strong key={token.id} className="font-semibold text-foreground">
          {token.text}
        </strong>
      );
    case 'em':
      return (
        <em key={token.id} className="italic text-foreground">
          {token.text}
        </em>
      );
    case 'code':
      return (
        <code
          key={token.id}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.875em] text-foreground"
        >
          {token.text}
        </code>
      );
    case 'link':
      return token.href.startsWith('/') ? (
        <Link
          key={token.id}
          href={token.href}
          className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
        >
          {token.text}
        </Link>
      ) : (
        <a
          key={token.id}
          href={token.href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
        >
          {token.text}
        </a>
      );
  }
}

function renderInline(tokens: InlineToken[]) {
  return tokens.map(renderInlineToken);
}

function renderBlock(block: MarkdownBlock) {
  switch (block.type) {
    case 'h2':
      return (
        <h2
          key={block.key}
          id={block.id}
          className="mt-10 scroll-mt-24 text-h2 font-display tracking-tight text-foreground first:mt-0"
        >
          {block.text}
        </h2>
      );
    case 'h3':
      return (
        <h3
          key={block.key}
          id={block.id}
          className="mt-8 scroll-mt-24 text-h3 font-display tracking-tight text-foreground"
        >
          {block.text}
        </h3>
      );
    case 'p':
      return (
        <p key={block.key} className="text-body leading-relaxed text-muted-foreground">
          {renderInline(block.tokens)}
        </p>
      );
    case 'blockquote':
      return (
        <blockquote
          key={block.key}
          className="my-2 border-l-2 border-primary pl-5 font-display text-body-lg italic leading-relaxed text-foreground"
        >
          {renderInline(block.tokens)}
        </blockquote>
      );
    case 'ul':
      return (
        <ul
          key={block.key}
          className="flex list-disc flex-col gap-3 pl-6 text-body leading-relaxed text-muted-foreground"
        >
          {block.items.map((item) => (
            <li key={item.id}>{renderInline(item.tokens)}</li>
          ))}
        </ul>
      );
    case 'ol':
      return (
        <ol
          key={block.key}
          className="flex list-decimal flex-col gap-3 pl-6 text-body leading-relaxed text-muted-foreground"
        >
          {block.items.map((item) => (
            <li key={item.id}>{renderInline(item.tokens)}</li>
          ))}
        </ol>
      );
    case 'code':
      return (
        <div
          key={block.key}
          className="my-2 overflow-x-auto rounded-xl border border-border bg-muted/50 p-5"
        >
          <pre className="m-0 font-mono text-small leading-relaxed text-foreground">
            <code>{block.code}</code>
          </pre>
        </div>
      );
    case 'hr':
      return <Separator key={block.key} className="my-6 bg-border" />;
  }
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  return (
    <main className="container-page mx-auto max-w-3xl px-6 py-16">
      <Link
        href="/blog"
        className="inline-flex items-center gap-1.5 text-small font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft aria-hidden className="size-3.5" />
        All essays
      </Link>

      <article className="mt-8">
        <header className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-3 text-caption">
            <Badge variant="outline" className="text-foreground">
              {post.category}
            </Badge>
            <time dateTime={post.date} className="font-mono tabular-nums text-muted-foreground">
              {formatBlogDate(post.date)}
            </time>
            <span aria-hidden className="inline-block size-1 rounded-full bg-border" />
            <span className="text-muted-foreground">{post.readingTime}</span>
            <span aria-hidden className="inline-block size-1 rounded-full bg-border" />
            <span className="text-muted-foreground">{post.author}</span>
          </div>

          <h1 className="text-h1 font-display tracking-tight text-foreground">{post.title}</h1>

          {post.excerpt ? (
            <p className="text-body-lg text-muted-foreground">{post.excerpt}</p>
          ) : null}
        </header>

        <Separator className="my-10 bg-border" />

        <div className="flex flex-col gap-6">{post.blocks.map(renderBlock)}</div>
      </article>

      <Separator className="my-12 bg-border" />

      <footer className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <p className="text-body-lg font-semibold tracking-tight text-foreground">
            Give every agent a wallet with rules.
          </p>
          <p className="text-small text-muted-foreground">
            Run the three-call MCP quickstart or request early access.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/docs/quickstart">Quickstart</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/#waitlist">
              Get early access
              <ArrowRight aria-hidden className="ml-1.5 size-3.5" />
            </Link>
          </Button>
        </div>
      </footer>
    </main>
  );
}
