/*
 * Date of the last substantive change to each page that is not a blog article
 * (articles carry their own `updated` frontmatter). The sitemap publishes these
 * as <lastmod>, and the corrections and editorial policy pages print theirs.
 *
 * Change a date only when the page's visible content or the tool's behavior
 * changed: a new feature, a bug fix, rewritten guide text. Do not bump it for
 * styling, refactors, footer or navigation edits. A lastmod that moves without
 * a real change teaches crawlers to ignore it.
 *
 * lib/page-revisions.test.ts checks that every sitemap page is listed here and
 * that no date lies in the future.
 */
export const pageRevisions: Record<string, string> = {
  '/': '2026-11-30',
  '/about': '2026-10-27',
  '/agents': '2026-10-14',
  '/blog': '2026-12-01',
  '/contact': '2026-10-23',
  '/corrections': '2026-12-04',
  '/editorial-policy': '2026-10-27',
  '/faq': '2026-12-02',
  '/glossary': '2026-12-03',
  '/privacy': '2026-12-02',
  '/terms-of-service': '2026-10-23',
  '/tools': '2026-11-22',
  '/tools/base64-converter': '2026-11-21',
  '/tools/env-sanitizer': '2026-12-05',
  '/tools/hash-generator': '2026-10-31',
  '/tools/json-beautifier': '2026-10-23',
  '/tools/jwt-decoder': '2026-11-22',
  '/tools/jwt-encoder': '2026-10-24',
  '/tools/password-generator': '2026-10-23',
  '/tools/sql-formatter': '2026-11-19',
  '/tools/unix-timestamp': '2026-11-06',
  '/tools/uuid-generator': '2026-11-14',
  '/tools/webhook-debugger': '2026-10-23',
};

/*
 * The home page and the blog index list articles by revision date, so their
 * content changes whenever an article is revised.
 */
export const pagesListingArticles = ['/', '/blog'] as const;

export function getPageRevision(route: string, latestArticleRevision?: string): string | undefined {
  const own = pageRevisions[route || '/'];

  if (
    own &&
    latestArticleRevision &&
    (pagesListingArticles as readonly string[]).includes(route || '/') &&
    latestArticleRevision > own
  ) {
    return latestArticleRevision;
  }

  return own;
}
