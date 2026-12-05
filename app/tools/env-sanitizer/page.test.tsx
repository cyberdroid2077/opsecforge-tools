import { existsSync } from 'node:fs';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import EnvSanitizer from './page';
import { REDACTION_MARKER, sanitizeForSharing } from '../../../lib/safe-share-sanitizer';
import { SANITIZER_BADGE_EXAMPLES, SANITIZER_TICKET_EXAMPLE } from '../../../lib/sanitizer-guide-examples';

afterEach(cleanup);

describe('Safe-to-Share Sanitizer page', () => {
  it('prints the guide examples with the output the library gives for them', () => {
    const { container } = render(<EnvSanitizer />);
    const blocks = [...container.querySelectorAll('#sanitizer-guide pre')].map((pre) => pre.textContent);

    expect(blocks).toContain(SANITIZER_TICKET_EXAMPLE);
    expect(blocks).toContain(sanitizeForSharing(SANITIZER_TICKET_EXAMPLE).output);

    const cells = [...container.querySelectorAll('#sanitizer-guide td')].map((cell) => cell.textContent);
    for (const example of SANITIZER_BADGE_EXAMPLES) {
      expect(cells).toContain(example.input);
      expect(cells).toContain(sanitizeForSharing(example.input).output);
    }
    expect(container.querySelector('#sanitizer-guide')?.textContent).toContain(REDACTION_MARKER);
  });

  it('links to pages that exist, including the sharing walkthrough', () => {
    const { container } = render(<EnvSanitizer />);
    const paths = [...container.querySelectorAll('a')]
      .map((a) => a.getAttribute('href') ?? '')
      .filter((href) => href.startsWith('/') && href !== '/');

    expect(paths).toContain('/blog/how-to-sanitize-env-files-before-sharing');
    expect(paths).toContain('/agents');
    for (const path of paths) {
      const exists = path.startsWith('/blog/')
        ? existsSync(`content${path}.md`)
        : existsSync(`app${path}/page.tsx`);
      expect(exists, path).toBe(true);
    }
  });
});
