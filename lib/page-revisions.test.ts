import { describe, expect, it } from 'vitest';
import sitemap from '../app/sitemap';
import { getPageRevision, pageRevisions, pagesListingArticles } from './page-revisions';

const SITE = 'https://www.opsecforge.com';
const sitemapPages = sitemap()
  .map((entry) => entry.url.replace(SITE, '') || '/')
  .filter((route) => !route.startsWith('/blog/'));

function isRealDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

describe('page revisions', () => {
  it('lists exactly the non-article pages in the sitemap', () => {
    expect(Object.keys(pageRevisions).sort()).toEqual([...sitemapPages].sort());
  });

  it('uses real calendar dates that are not in the future', () => {
    // One day of slack: the build may run in a time zone behind the author's.
    const latestAllowed = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    for (const [route, date] of Object.entries(pageRevisions)) {
      expect(isRealDate(date), `${route}: ${date}`).toBe(true);
      expect(date <= latestAllowed, `${route}: ${date} is in the future`).toBe(true);
    }
  });

  it('moves only the pages that list articles when an article is revised', () => {
    for (const route of pagesListingArticles) {
      expect(getPageRevision(route, '2099-01-01')).toBe('2099-01-01');
      expect(getPageRevision(route, '2000-01-01')).toBe(pageRevisions[route]);
    }

    expect(getPageRevision('', '2099-01-01')).toBe('2099-01-01');
    expect(getPageRevision('/tools/sql-formatter', '2099-01-01')).toBe(pageRevisions['/tools/sql-formatter']);
    expect(getPageRevision('/not-a-page')).toBeUndefined();
  });
});
