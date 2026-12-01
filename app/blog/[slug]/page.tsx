import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CalendarDays, UserRound } from 'lucide-react';
import { formatPostDate, getAllPosts, getPostBySlug } from '@/lib/blog';
import SocialShare from '@/components/ui/SocialShare';
import AdSlot from '@/components/AdSlot';
import { countWordsInHtml } from '@/lib/ads';

type BlogPostPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export async function generateStaticParams() {
  return getAllPosts().map((post) => ({
    slug: post.slug,
  }));
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) {
    return {
      title: 'Post Not Found | OpsecForge Blog',
    };
  }

  const reviewedForIndexing = Boolean(post.sourceReviewed || post.qualityReviewed);

  return {
    title: post.title,
    description: post.description,
    robots: reviewedForIndexing ? undefined : { index: false, follow: true },
    alternates: {
      canonical: `/blog/${post.slug}`,
    },
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.description,
      url: `/blog/${post.slug}`,
      publishedTime: post.date,
      modifiedTime: post.updated,
      authors: [post.author],
    },
  };
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const tocHeadings = post.headings.filter((heading) => heading.level === 2);

  const faqSchema = post.faqs && post.faqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: post.faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  } : null;
  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    ...(post.updated ? { dateModified: post.updated } : {}),
    mainEntityOfPage: `https://www.opsecforge.com/blog/${post.slug}`,
    author: {
      '@type': 'Organization',
      name: post.author,
      url: `https://www.opsecforge.com${post.authorUrl}`,
    },
    publisher: {
      '@type': 'Organization',
      name: 'OpsecForge',
      url: 'https://www.opsecforge.com',
    },
  };
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: 'https://www.opsecforge.com/',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Blog',
        item: 'https://www.opsecforge.com/blog',
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: post.title,
        item: `https://www.opsecforge.com/blog/${post.slug}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      {faqSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />
      )}
      <main className="min-h-screen bg-slate-950 px-6 py-12 text-slate-300 lg:px-24">
        <article className="mx-auto max-w-3xl">
        <Link
          href="/blog"
          className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-slate-400 transition-colors hover:text-emerald-400"
        >
          <ArrowLeft size={16} />
          Back to Blog
        </Link>

        <header className="mb-10 border-b border-slate-800 pb-8">
          <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-500">
            <span className="flex items-center gap-2">
              <CalendarDays size={16} />
              <span>
                Published <time dateTime={post.date}>{formatPostDate(post.date)}</time>
              </span>
            </span>
            {post.updated && post.updated !== post.date && (
              <span className="text-slate-400">
                Updated <time dateTime={post.updated}>{formatPostDate(post.updated)}</time>
              </span>
            )}
            <span className="flex items-center gap-2">
              <UserRound size={16} />
              <Link href={post.authorUrl} className="underline underline-offset-4 hover:text-emerald-400">
                {post.author}
              </Link>
            </span>
            <span>{post.category}</span>
            {post.sourceReviewed && (
              <span>Sources reviewed {post.sourceReviewed}</span>
            )}
          </div>
          <h1 className="mb-4 text-4xl font-extrabold tracking-tight text-slate-100 lg:text-5xl">
            {post.title}
          </h1>
          <p className="max-w-2xl text-lg leading-relaxed text-slate-400">
            {post.description}
          </p>
          {post.primarySource && (
            <p className="mt-4 text-sm text-slate-500">
              Primary source:{' '}
              <a
                href={post.primarySource}
                rel="noopener noreferrer"
                className="text-emerald-400 underline underline-offset-4"
              >
                authoritative reference
              </a>
            </p>
          )}
        </header>

        {tocHeadings.length >= 3 && (
          <nav
            aria-label="On this page"
            className="mb-10 rounded-lg border border-slate-800 bg-slate-900/40 px-5 py-4 text-sm"
          >
            <p className="mb-2 font-semibold text-slate-100">On this page</p>
            <ul className="space-y-1.5">
              {tocHeadings.map((heading) => (
                <li key={heading.id}>
                  <a
                    href={`#${heading.id}`}
                    className="text-slate-400 transition-colors hover:text-emerald-400"
                  >
                    {heading.text}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div
          className="space-y-6 leading-8 text-slate-300 [&_h2]:scroll-mt-24 [&_h3]:scroll-mt-24 [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_a]:text-emerald-400 [&_a]:underline [&_a]:underline-offset-4 [&_h1]:mt-10 [&_h1]:text-3xl [&_h1]:font-bold [&_h1]:text-slate-100 [&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-slate-100 [&_h3]:mt-8 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-slate-100 [&_li]:ml-6 [&_ul>li]:list-disc [&_ol>li]:list-decimal [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:border-collapse [&_table]:text-sm [&_th]:border [&_th]:border-slate-700 [&_th]:bg-slate-800/60 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-slate-100 [&_td]:border [&_td]:border-slate-700 [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_p]:text-slate-300 [&_strong]:text-slate-100 [&_blockquote]:border-l-4 [&_blockquote]:border-emerald-500 [&_blockquote]:bg-slate-800/50 [&_blockquote]:p-6 [&_blockquote]:rounded-r-lg [&_blockquote_p]:m-0 [&_blockquote_strong]:text-emerald-400"
          dangerouslySetInnerHTML={{ __html: post.contentHtml }}
        />

        <AdSlot wordCount={countWordsInHtml(post.contentHtml)} />

        <div className="mt-12 border-t border-slate-800 pt-8">
          <SocialShare />
        </div>
      </article>
    </main>
    </>
  );
}
