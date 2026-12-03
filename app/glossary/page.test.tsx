import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import GlossaryPage from './page';
import { glossary } from '../../lib/glossary';

afterEach(cleanup);

describe('Glossary page', () => {
  it('lists every term in an A-to-Z index whose links land on an entry', () => {
    const { container } = render(<GlossaryPage />);
    const index = [...container.querySelectorAll('nav[aria-label^="Glossary terms"] a')];

    expect(index).toHaveLength(glossary.length);
    for (const link of index) {
      const id = (link.getAttribute('href') ?? '').slice(1);
      expect(container.querySelector(`section[id="${id}"] h2`)?.textContent).toBe(link.textContent);
    }

    const names = index.map((link) => (link.textContent ?? '').replace(/^\W+/, '').toLowerCase());
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
  });

  it('publishes the terms as a DefinedTermSet that matches the visible entries', () => {
    const { container } = render(<GlossaryPage />);
    const script = container.querySelector('script[type="application/ld+json"]');
    const schema = JSON.parse(script?.textContent ?? '{}');

    expect(schema['@type']).toBe('DefinedTermSet');
    expect(schema.hasDefinedTerm).toHaveLength(glossary.length);
    for (const term of schema.hasDefinedTerm) {
      const id = term.url.split('#')[1];
      const section = container.querySelector(`section[id="${id}"]`);
      expect(section?.querySelector('h2')?.textContent).toBe(term.name);
      expect(section?.textContent).toContain(term.description);
    }
    // "<pid>" and "<mediatype>" appear in definitions; they must not be raw markup inside the script.
    expect(script?.innerHTML).not.toContain('<');
  });
});
