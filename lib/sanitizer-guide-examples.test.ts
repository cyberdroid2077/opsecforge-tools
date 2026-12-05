import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REDACTION_MARKER, sanitizeForSharing } from './safe-share-sanitizer';
import {
  SANITIZER_BADGE_EXAMPLES,
  SANITIZER_K8S_EXAMPLE,
  SANITIZER_NAME_EXAMPLES,
  SANITIZER_PROVIDER_BADGES,
  SANITIZER_TICKET_EXAMPLE,
  SANITIZER_TICKET_LEFTOVERS,
  SANITIZER_UNREAD_SHAPES,
} from './sanitizer-guide-examples';

describe('Safe-to-Share Sanitizer guide examples', () => {
  it('ticket example: seven values are masked and the badges are the ones the guide lists', () => {
    const result = sanitizeForSharing(SANITIZER_TICKET_EXAMPLE);

    expect(result.findings).toEqual([
      { kind: 'Sensitive named field', count: 1 },
      { kind: 'Authorization credential', count: 1 },
      { kind: 'API key header', count: 1 },
      { kind: 'cURL user credential', count: 1 },
      { kind: 'Sensitive query parameter', count: 1 },
      { kind: 'URL credential', count: 1 },
      { kind: 'Stripe secret key', count: 1 },
    ]);
    expect(result.output.split(REDACTION_MARKER)).toHaveLength(8);
    expect(result.output.split('\n')).toHaveLength(SANITIZER_TICKET_EXAMPLE.split('\n').length);
    // Every synthetic secret in the input carries "demo" plus a four-digit serial or is the Stripe-shaped key.
    for (const secret of ['demoQueryKey0001', 'token-0002', 'sk_test_', 'demo-db-pass', 'demo-pass-0004', 'key-0005', 'secret-0006']) {
      expect(SANITIZER_TICKET_EXAMPLE).toContain(secret);
      expect(result.output).not.toContain(secret);
    }
  });

  it('ticket example: everything the guide says is left for the reviewer is still in the draft', () => {
    const { output } = sanitizeForSharing(SANITIZER_TICKET_EXAMPLE);
    for (const leftover of SANITIZER_TICKET_LEFTOVERS) {
      expect(output, leftover.what).toContain(leftover.text);
    }
    expect(output).toContain('"publicKey": "pk-demo-0007"');
  });

  it('badge table: each example produces exactly the badge shown next to it', () => {
    for (const example of SANITIZER_BADGE_EXAMPLES) {
      const result = sanitizeForSharing(example.input);
      expect(result.findings, example.input).toEqual([{ kind: example.kind, count: 1 }]);
      expect(result.output, example.input).toContain(REDACTION_MARKER);
    }
  });

  it('badge table: together with the provider list it names every badge the library can emit', () => {
    const source = readFileSync(join(process.cwd(), 'lib/safe-share-sanitizer.ts'), 'utf8');
    const listed = new Set<string>([
      ...SANITIZER_BADGE_EXAMPLES.map((example) => example.kind),
      ...SANITIZER_PROVIDER_BADGES,
      'Private key block',
    ]);
    // Badge texts are the only multi-word string literals in the library.
    const emitted = new Set(Array.from(source.matchAll(/'([A-Za-z][A-Za-z-]+(?: [A-Za-z-]+)+)'/g), (match) => match[1]));
    expect([...emitted].sort()).toEqual([...listed].sort());
  });

  it('name table: each line behaves the way its verdict says', () => {
    for (const example of SANITIZER_NAME_EXAMPLES) {
      const result = sanitizeForSharing(example.input);
      if (example.verdict === 'masked' || example.verdict === 'masked-benign') {
        expect(result.findings, example.input).toEqual([{ kind: 'Sensitive named field', count: 1 }]);
      } else {
        expect(result, example.input).toEqual({ output: example.input, findings: [] });
      }
    }
  });

  it('unread shapes: each one comes back unchanged', () => {
    for (const shape of SANITIZER_UNREAD_SHAPES) {
      expect(sanitizeForSharing(shape.input), shape.input).toEqual({ output: shape.input, findings: [] });
    }
  });

  it('the header missed mid-line is masked at the start of a line, as the guide says', () => {
    expect(sanitizeForSharing('Private-Token: demo-token').output).toBe(`Private-Token: ${REDACTION_MARKER}`);
  });

  it('Kubernetes example: only the value under the sensitive name is masked, and key: password is masked by name', () => {
    expect(sanitizeForSharing(SANITIZER_K8S_EXAMPLE).output).toBe(
      ['env:', '  - name: DB_PASSWORD', `    value: ${REDACTION_MARKER}`, '  - name: LOG_LEVEL', '    value: debug'].join('\n'),
    );
    expect(sanitizeForSharing('        key: password').output).toBe(`        key: ${REDACTION_MARKER}`);
  });

  it('running the tool on its own draft finds nothing new', () => {
    const first = sanitizeForSharing(SANITIZER_TICKET_EXAMPLE);
    expect(sanitizeForSharing(first.output)).toEqual({ output: first.output, findings: [] });
  });
});
