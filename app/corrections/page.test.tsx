import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import sitemap from '../sitemap';
import { pageRevisions } from '@/lib/page-revisions';
import CorrectionsPage from './page';

const html = renderToStaticMarkup(<CorrectionsPage />);
const sitemapPaths = new Set(sitemap().map((entry) => entry.url.replace('https://www.opsecforge.com', '') || '/'));

describe('corrections page', () => {
  it('prints the revision date the sitemap publishes', () => {
    expect(html).toContain(`Last updated: ${pageRevisions['/corrections']}`);
  });

  it('is dated no earlier than its newest entry', () => {
    const entryDates = [...html.matchAll(/<\/h2><p[^>]*>([^<]*)<\/p>/g)]
      .flatMap((match) => match[1].match(/\d{4}-\d{2}-\d{2}/g) ?? []);

    expect(entryDates.length).toBeGreaterThan(5);
    expect(pageRevisions['/corrections'] >= [...entryDates].sort().at(-1)!).toBe(true);
  });

  it('links only to pages that exist', () => {
    const internal = [...html.matchAll(/href="(\/[^"#]*)/g)].map((match) => match[1]);

    expect(internal.length).toBeGreaterThan(8);
    for (const href of internal) {
      expect(sitemapPaths.has(href), href).toBe(true);
    }
  });

  it('records the corrections that the affected article also states', () => {
    const fortinet = fs.readFileSync(
      path.join(process.cwd(), 'content/blog/cve-2026-35616-fortinet-api-auth-bypass-2026.md'),
      'utf8',
    );

    expect(fortinet).toContain('October 28 revision of this guide');
    expect(html).toContain('2026-10-28 revision');
  });
});
