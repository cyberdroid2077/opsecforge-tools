import { existsSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import FAQPage from './page';
import PrivacyPage from '../privacy/page';
import TicketModal from '../../components/TicketModal';

afterEach(cleanup);

const internalPaths = (container: HTMLElement) =>
  [...container.querySelectorAll('a')]
    .map((a) => a.getAttribute('href') ?? '')
    .filter((href) => href.startsWith('/'))
    .map((href) => href.split('#')[0]);

describe('FAQ page', () => {
  it('links from its answers to pages that exist', () => {
    const { container } = render(<FAQPage />);
    const paths = new Set(internalPaths(container));

    for (const expected of ['/privacy', '/about', '/contact', '/corrections', '/editorial-policy', '/agents', '/tools/jwt-decoder', '/tools/env-sanitizer', '/tools/hash-generator', '/tools/base64-converter']) {
      expect(paths).toContain(expected);
    }
    for (const path of paths) {
      if (path !== '/') expect(existsSync(`app${path}/page.tsx`), path).toBe(true);
    }
  });

  it('no longer says the JWT decoder cannot check signatures', () => {
    render(<FAQPage />);
    expect(screen.getByText(/can also check a signature in the page when you supply the key/)).toBeTruthy();
  });

  it('points anchored links at sections the privacy page has', () => {
    const faq = render(<FAQPage />);
    const anchors = [...faq.container.querySelectorAll('a')]
      .map((a) => a.getAttribute('href') ?? '')
      .filter((href) => href.startsWith('/privacy#'))
      .map((href) => href.split('#')[1]);
    cleanup();
    const privacy = render(<PrivacyPage />);

    expect(anchors.length).toBeGreaterThan(0);
    for (const id of anchors) expect(privacy.container.querySelector(`#${id}`), id).not.toBeNull();
  });
});

describe('privacy page data inventory', () => {
  it('names the only local-storage key the site code writes', () => {
    const { container } = render(<PrivacyPage />);
    expect(container.querySelector('#browser-storage')).not.toBeNull();
    expect(container.textContent).toContain('opsecforge-theme');
  });

  it('describes what the bug-report form sends and where it goes', () => {
    const { container } = render(<PrivacyPage />);
    expect(container.querySelector('#bug-reports')).not.toBeNull();
    expect(container.textContent).toContain('email address, subject and description');
    expect(container.textContent).toContain('Zoho Mail');
  });
});

describe('bug-report form', () => {
  it('tells the reader what is sent and links to the privacy section', () => {
    const { container } = render(<TicketModal isOpen onClose={() => {}} />);
    expect(container.textContent).toContain('Do not paste real secrets');
    expect(container.querySelector('a[href="/privacy#bug-reports"]')).not.toBeNull();
  });
});
