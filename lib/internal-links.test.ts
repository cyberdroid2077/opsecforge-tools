import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import sitemap from '../app/sitemap';

/*
 * Internal links between articles and pages. Crawlers reach an article through
 * links in the body of pages they already visit, so every article needs at
 * least one such link besides the blog index, the home page's recent list and
 * the glossary, and no article may link to a page that is not in the sitemap.
 */

const root = path.resolve(__dirname, '..');
const blogDir = path.join(root, 'content/blog');

const sitemapPaths = new Set(
  sitemap().map((entry) => entry.url.replace('https://www.opsecforge.com', '') || '/'),
);
const articlePaths = [...sitemapPaths].filter((p) => p.startsWith('/blog/'));

function internalLinks(text: string): string[] {
  const hrefs = [
    ...[...text.matchAll(/\]\((\/[^)\s]*)\)/g)].map((m) => m[1]),
    ...[...text.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]),
  ];
  return hrefs.map((href) => href.split('#')[0].replace(/(.)\/$/, '$1'));
}

const articles = readdirSync(blogDir)
  .filter((file) => file.endsWith('.md'))
  .map((file) => ({
    path: `/blog/${file.replace(/\.md$/, '')}`,
    body: readFileSync(path.join(blogDir, file), 'utf8'),
  }));

function pageSources(dir: string): string[] {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const relative = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      return pageSources(relative);
    }
    // The glossary links every article with a term; it does not count here.
    if (!/\.tsx?$/.test(entry.name) || /\.test\./.test(entry.name) || relative === 'lib/glossary.ts') {
      return [];
    }
    return [readFileSync(path.join(root, relative), 'utf8')];
  });
}

describe('internal links', () => {
  it('article bodies link only to pages that are in the sitemap', () => {
    const broken = articles.flatMap((article) =>
      internalLinks(article.body)
        .filter((href) => !sitemapPaths.has(href))
        .map((href) => `${article.path} -> ${href}`),
    );

    expect(broken).toEqual([]);
  });

  it('every article is linked from another article or from a page', () => {
    const linked = new Set<string>();

    for (const article of articles) {
      for (const href of internalLinks(article.body)) {
        if (href !== article.path) {
          linked.add(href);
        }
      }
    }
    for (const source of ['app', 'components', 'lib'].flatMap(pageSources)) {
      for (const match of source.matchAll(/['"`](\/blog\/[a-z0-9-]+)['"`]/g)) {
        linked.add(match[1]);
      }
    }

    expect(articlePaths.length).toBeGreaterThan(0);
    expect(articlePaths.filter((p) => !linked.has(p))).toEqual([]);
  });
});
