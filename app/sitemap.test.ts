import { describe, expect, it } from 'vitest';
import { getRecentlyUpdatedPosts } from '@/lib/blog';
import sitemap from './sitemap';

describe('sitemap', () => {
  it('is stable and dates every URL from frontmatter or the page revision table', () => {
    const first = sitemap();
    const second = sitemap();

    expect(second).toEqual(first);
    expect(first.length).toBeGreaterThan(0);
    expect(first.filter((entry) => !/^\d{4}-\d{2}-\d{2}$/.test(String(entry.lastModified))).map((entry) => entry.url)).toEqual([]);
    expect(first.find((entry) => entry.url.endsWith('/blog/secure-coding-practices-development-security'))?.lastModified).toBe('2026-11-20');
    expect(first.find((entry) => entry.url.endsWith('/blog/how-to-generate-uuids-in-browser'))?.lastModified).toBe('2026-11-18');
    expect(first.find((entry) => entry.url.endsWith('/tools/sql-formatter'))?.lastModified).toBe('2026-11-19');
    expect(first.find((entry) => entry.url.endsWith('/privacy'))?.lastModified).toBe('2026-12-02');
  });

  it('dates the home page and blog index no earlier than the newest article revision they list', () => {
    const entries = sitemap();
    const newestArticle = getRecentlyUpdatedPosts(1)[0];
    const newest = (newestArticle.updated ?? newestArticle.date).slice(0, 10);

    for (const url of ['https://www.opsecforge.com', 'https://www.opsecforge.com/blog']) {
      const lastModified = String(entries.find((entry) => entry.url === url)?.lastModified);
      expect(lastModified >= newest, `${url}: ${lastModified} < ${newest}`).toBe(true);
    }
  });

  it('publishes the agents landing page', () => {
    expect(sitemap().map((entry) => entry.url)).toContain('https://www.opsecforge.com/agents');
  });

  it('publishes only the canonical JSON formatter URL', () => {
    const urls = sitemap().map((entry) => entry.url);

    expect(urls).toContain('https://www.opsecforge.com/tools/json-beautifier');
    expect(urls).not.toContain('https://www.opsecforge.com/tools/json-formatter');
  });

  it('excludes unreviewed articles and thin or duplicate utility routes', () => {
    const urls = sitemap().map((entry) => entry.url);

    expect(urls).not.toContain('https://www.opsecforge.com/blog/20260321-938dbbbc');
    expect(urls).not.toContain('https://www.opsecforge.com/blog/ai-anomaly-detection-api-security-2026');
    expect(urls).not.toContain('https://www.opsecforge.com/tools/sha256-hash');
    expect(urls).not.toContain('https://www.opsecforge.com/tools/lorem-ipsum');
    expect(urls).not.toContain('https://www.opsecforge.com/tools/word-counter');
  });
});
