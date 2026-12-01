import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { formatPostDate, getReviewedPosts } from '../../lib/blog';
import BlogIndex from './page';

afterEach(cleanup);

describe('blog index', () => {
  it('lists every published article once, most recently updated first', () => {
    const { container } = render(<BlogIndex />);
    const hrefs = [...container.querySelectorAll('a[href^="/blog/"]')].map((anchor) => anchor.getAttribute('href'));
    const published = getReviewedPosts();

    expect(published.length).toBeGreaterThan(0);
    expect([...hrefs].sort()).toEqual(published.map((post) => `/blog/${post.slug}`).sort());

    const lastRevised = new Map(published.map((post) => [`/blog/${post.slug}`, post.updated ?? post.date]));
    const dates = hrefs.map((href) => lastRevised.get(String(href)) ?? '');
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('shows the updated date next to the published date for revised articles', () => {
    const { container } = render(<BlogIndex />);

    for (const post of getReviewedPosts()) {
      const card = container.querySelector(`a[href="/blog/${post.slug}"]`);
      const revised = Boolean(post.updated && post.updated !== post.date);

      expect(card?.querySelector('time')?.getAttribute('dateTime')).toBe(revised ? post.updated : post.date);
      expect(card?.textContent).toContain(`Published ${formatPostDate(post.date)}`);
      if (revised) {
        expect(card?.textContent).toContain(`Updated ${formatPostDate(String(post.updated))}`);
      } else {
        expect(card?.textContent).not.toContain('Updated ');
      }
    }
  });
});
