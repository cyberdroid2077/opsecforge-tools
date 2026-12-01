import React from 'react';
import type { Metadata } from 'next';
import { ArrowRight, CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { formatPostDate, getRecentlyUpdatedPosts } from '@/lib/blog';

export const metadata: Metadata = {
  title: 'Developer Security Articles',
  description: 'Sourced guidance for browser-local tools, developer security, and privacy-first workflows.',
  alternates: { canonical: '/blog' },
};

export default function BlogIndex() {
  const posts = getRecentlyUpdatedPosts();

  return (
    <main className="flex min-h-screen flex-col items-center justify-start p-6 lg:p-24 bg-slate-950 text-slate-300">
      <div className="z-10 w-full max-w-5xl">
        <div className="mb-12 text-slate-500 text-xs font-bold uppercase tracking-widest flex items-center gap-2">
          <Link href="/" className="hover:text-emerald-400 transition-colors">OpsecForge Hub</Link>
          <span>/</span>
          <span className="text-slate-300">Blog</span>
        </div>

        <header className="mb-16">
          <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-100 mb-6">
            Security Briefings
          </h1>
          <p className="text-slate-400 max-w-2xl text-lg mb-8 leading-relaxed">
            Source-reviewed guidance for security tooling, browser-local workflows, and practical engineering decisions.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-8">
          {posts.map((post) => (
            <Link key={post.slug} href={`/blog/${post.slug}`} className="group">
              <div className="p-8 bg-slate-900/40 border border-slate-800 rounded-3xl hover:border-slate-600 transition-all hover:bg-slate-900/60 relative overflow-hidden">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-4 text-xs text-slate-500">
                    <CalendarDays size={14} />
                    {post.updated && post.updated !== post.date ? (
                      <>
                        <span className="text-slate-400">
                          Updated <time dateTime={post.updated}>{formatPostDate(post.updated)}</time>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Published {formatPostDate(post.date)}</span>
                      </>
                    ) : (
                      <span>
                        Published <time dateTime={post.date}>{formatPostDate(post.date)}</time>
                      </span>
                    )}
                  </div>
                  <h2 className="text-2xl font-bold text-slate-100 group-hover:text-emerald-400 transition-colors mb-4">
                    {post.title}
                  </h2>
                  <p className="text-slate-400 leading-relaxed mb-6">
                    {post.description}
                  </p>
                  <div className="inline-flex items-center gap-2 text-emerald-500 font-bold text-sm">
                    Read Article <ArrowRight size={16} />
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>

      </div>
    </main>
  );
}
