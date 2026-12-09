import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  applyLineEndings,
  computeWebhookHmac,
  diagnoseWebhookMismatch,
  verifyGenericWebhook,
  verifyGitHubWebhook,
  verifyStripeWebhook,
  webCryptoHashName,
  webhookBodyVariants,
} from './webhook-verifier';

describe('webhook verifier', () => {
  it('maps UI algorithm names to valid Web Crypto identifiers', () => {
    expect(webCryptoHashName('sha1')).toBe('SHA-1');
    expect(webCryptoHashName('sha256')).toBe('SHA-256');
    expect(webCryptoHashName('sha512')).toBe('SHA-512');
  });

  it('matches the official GitHub HMAC-SHA256 test vector', async () => {
    const matched = await verifyGitHubWebhook({
      payload: 'Hello, World!',
      secret: "It's a Secret to Everybody",
      signatureHeader: 'sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17',
    });

    expect(matched).toBe(true);
  });

  it('rejects a modified GitHub payload and a wrong header prefix', async () => {
    await expect(
      verifyGitHubWebhook({
        payload: 'Hello, World?',
        secret: "It's a Secret to Everybody",
        signatureHeader: 'sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17',
      }),
    ).resolves.toBe(false);

    await expect(
      verifyGitHubWebhook({
        payload: 'Hello, World!',
        secret: "It's a Secret to Everybody",
        signatureHeader: 'sha1=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17',
      }),
    ).rejects.toThrow('sha256=');
  });

  it('verifies generic HMAC values and rejects malformed hex', async () => {
    const payload = '{"synthetic":true}';
    const secret = 'synthetic-generic-secret';
    const signature = createHmac('sha512', secret).update(payload).digest('hex');

    await expect(
      verifyGenericWebhook({ payload, secret, signature, algorithm: 'sha512' }),
    ).resolves.toBe(true);
    await expect(
      verifyGenericWebhook({ payload, secret, signature: 'not-hex', algorithm: 'sha256' }),
    ).rejects.toThrow('64 hexadecimal');
  });

  it('verifies Stripe v1 over timestamp.rawBody within the selected tolerance', async () => {
    const timestamp = 1_700_000_000;
    const payload = '{"id":"evt_synthetic"}';
    const secret = 'synthetic-endpoint-secret';
    const signature = createHmac('sha256', secret)
      .update(`${timestamp}.${payload}`)
      .digest('hex');

    const result = await verifyStripeWebhook({
      payload,
      secret,
      signatureHeader: `t=${timestamp},v1=${signature}`,
      toleranceSeconds: 300,
      nowSeconds: timestamp + 120,
    });

    expect(result).toEqual({
      signatureMatched: true,
      timestamp,
      ageSeconds: 120,
      withinTolerance: true,
    });
  });

  it('checks every Stripe v1 value during secret rotation', async () => {
    const timestamp = 1_700_000_000;
    const payload = '{"id":"evt_rotation"}';
    const secret = 'synthetic-rotation-secret';
    const matchingSignature = createHmac('sha256', secret)
      .update(`${timestamp}.${payload}`)
      .digest('hex');

    const result = await verifyStripeWebhook({
      payload,
      secret,
      signatureHeader: `t=${timestamp},v1=${'0'.repeat(64)},v1=${matchingSignature}`,
      nowSeconds: timestamp,
    });

    expect(result.signatureMatched).toBe(true);
  });

  it('reports a matching but stale Stripe signature without treating it as accepted', async () => {
    const timestamp = 1_700_000_000;
    const payload = '{"id":"evt_stale"}';
    const secret = 'synthetic-stale-secret';
    const signature = createHmac('sha256', secret)
      .update(`${timestamp}.${payload}`)
      .digest('hex');

    const result = await verifyStripeWebhook({
      payload,
      secret,
      signatureHeader: `t=${timestamp},v1=${signature}`,
      toleranceSeconds: 300,
      nowSeconds: timestamp + 301,
    });

    expect(result.signatureMatched).toBe(true);
    expect(result.withinTolerance).toBe(false);
    expect(result.ageSeconds).toBe(301);
  });

  it('rejects incomplete Stripe headers and disabled tolerance checks', async () => {
    await expect(
      verifyStripeWebhook({
        payload: '{}',
        secret: 'synthetic-secret',
        signatureHeader: 'v1=abc',
      }),
    ).rejects.toThrow('t= Unix timestamp');

    await expect(
      verifyStripeWebhook({
        payload: '{}',
        secret: 'synthetic-secret',
        signatureHeader: `t=1700000000,v1=${'0'.repeat(64)}`,
        toleranceSeconds: 0,
      }),
    ).rejects.toThrow('greater than zero');
  });
});

const hmac = (algorithm: 'sha1' | 'sha256' | 'sha512', secret: string, payload: string) =>
  createHmac(algorithm, secret).update(payload);

describe('generic digests in hex, Base64 and Base64url', () => {
  const secret = 'synthetic-shopify-client-secret';
  const payload = '{"id":1001,"topic":"orders/create"}';

  it('accepts standard Base64 with and without padding, and Base64url', async () => {
    const digest = hmac('sha256', secret, payload).digest();
    const padded = digest.toString('base64');
    // This synthetic digest contains "+", so the URL-safe form differs from the standard form.
    expect(padded).toMatch(/[+/]/);
    const url = digest.toString('base64url');
    expect(url).not.toBe(padded);
    expect(padded.endsWith('=')).toBe(true);

    for (const signature of [padded, padded.replace(/=+$/, ''), url, `${url}=`, `  ${padded}\n`]) {
      await expect(
        verifyGenericWebhook({ payload, secret, signature, algorithm: 'sha256' }),
      ).resolves.toBe(true);
    }
  });

  it('accepts Base64 digests for SHA-1 and SHA-512 and a sha256= prefix on Base64', async () => {
    for (const [algorithm, length] of [['sha1', 28], ['sha512', 88]] as const) {
      const signature = hmac(algorithm, secret, payload).digest('base64');
      expect(signature).toHaveLength(length);
      await expect(
        verifyGenericWebhook({ payload, secret, signature, algorithm }),
      ).resolves.toBe(true);
    }

    const prefixed = `sha256=${hmac('sha256', secret, payload).digest('base64')}`;
    await expect(
      verifyGenericWebhook({ payload, secret, signature: prefixed, algorithm: 'sha256' }),
    ).resolves.toBe(true);
  });

  it('keeps the hex rules: optional prefix, any case, wrong prefix rejected', async () => {
    const hex = hmac('sha256', secret, payload).digest('hex');
    for (const signature of [hex, hex.toUpperCase(), `sha256=${hex}`]) {
      await expect(
        verifyGenericWebhook({ payload, secret, signature, algorithm: 'sha256' }),
      ).resolves.toBe(true);
    }
    await expect(
      verifyGenericWebhook({ payload, secret, signature: `sha1=${hex}`, algorithm: 'sha256' }),
    ).rejects.toThrow('sha256= signature prefix');
  });

  it('returns false for a well-formed Base64 digest of a different body', async () => {
    const signature = hmac('sha256', secret, `${payload} `).digest('base64');
    await expect(
      verifyGenericWebhook({ payload, secret, signature, algorithm: 'sha256' }),
    ).resolves.toBe(false);
  });

  it('names both accepted forms when the value is neither', async () => {
    const error = await verifyGenericWebhook({
      payload,
      secret,
      signature: 'not-a-digest!',
      algorithm: 'sha256',
    }).catch((caught: Error) => caught);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain('64 hexadecimal');
    expect((error as Error).message).toContain('44-character Base64');
  });

  it('reports the algorithm whose digest length the pasted value has', async () => {
    const sha1Hex = hmac('sha1', secret, payload).digest('hex');
    expect(sha1Hex).toHaveLength(40);
    await expect(
      verifyGenericWebhook({ payload, secret, signature: sha1Hex, algorithm: 'sha256' }),
    ).rejects.toThrow(/64 hexadecimal[\s\S]*length of an HMAC-SHA1 digest/);

    const sha512Base64 = hmac('sha512', secret, payload).digest('base64');
    await expect(
      verifyGenericWebhook({ payload, secret, signature: sha512Base64, algorithm: 'sha256' }),
    ).rejects.toThrow(/44-character Base64[\s\S]*length of an HMAC-SHA512 digest/);

    await expect(
      verifyGenericWebhook({ payload, secret, signature: 'AAAA', algorithm: 'sha1' }),
    ).rejects.toThrow('40 hexadecimal');
  });
});

describe('computeWebhookHmac', () => {
  it('computes the official GitHub vector as hex and Base64', async () => {
    const secret = "It's a Secret to Everybody";
    const computed = await computeWebhookHmac({ payload: 'Hello, World!', secret, algorithm: 'sha256' });

    expect(computed.hex).toBe('757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17');
    expect(computed.base64).toBe(hmac('sha256', secret, 'Hello, World!').digest('base64'));
  });

  it('matches node:crypto for every algorithm on a non-ASCII body', async () => {
    const payload = '{"name":"测试 Üser"}';
    for (const algorithm of ['sha1', 'sha256', 'sha512'] as const) {
      const expected = hmac(algorithm, 'synthetic-secret', payload).digest();
      await expect(
        computeWebhookHmac({ payload, secret: 'synthetic-secret', algorithm }),
      ).resolves.toEqual({ hex: expected.toString('hex'), base64: expected.toString('base64') });
    }
  });
});

describe('webhookBodyVariants', () => {
  const labels = (payload: string) => webhookBodyVariants(payload).map((variant) => variant.label);

  it('offers trailing-newline and line-ending variants', () => {
    expect(webhookBodyVariants('a\nb')).toEqual([
      { label: 'with a trailing newline added', payload: 'a\nb\n' },
      { label: 'with LF line endings converted to CRLF', payload: 'a\r\nb' },
    ]);
    expect(webhookBodyVariants('a\r\nb\r\n')).toEqual([
      { label: 'without the trailing newline', payload: 'a\r\nb' },
      { label: 'with CRLF line endings converted to LF', payload: 'a\nb\n' },
    ]);
  });

  it('removes a leading byte order mark', () => {
    expect(webhookBodyVariants('﻿plain')).toContainEqual({
      label: 'without the leading byte order mark',
      payload: 'plain',
    });
  });

  it('re-serializes JSON as compact and as 2-space indented', () => {
    expect(webhookBodyVariants('{"a": 1,\n "b": [1, 2]}')).toEqual(
      expect.arrayContaining([
        { label: 're-serialized as minified JSON', payload: '{"a":1,"b":[1,2]}' },
        {
          label: 're-serialized as 2-space pretty-printed JSON',
          payload: '{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ]\n}',
        },
      ]),
    );
    expect(labels('not json')).toEqual(['with a trailing newline added']);
  });

  it('never repeats the original body or a duplicate variant', () => {
    const variants = webhookBodyVariants('{"a":1}');
    expect(variants.map((variant) => variant.payload)).toEqual(['{"a":1}\n', '{\n  "a": 1\n}']);
  });
});

describe('applyLineEndings', () => {
  it('converts LF to CRLF without doubling existing CRLF, and leaves LF mode alone', () => {
    expect(applyLineEndings('a\nb\r\nc', 'crlf')).toBe('a\r\nb\r\nc');
    expect(applyLineEndings('a\nb', 'lf')).toBe('a\nb');
    expect(applyLineEndings('a\nb')).toBe('a\nb');
  });

  it('lets a CRLF-signed body verify after conversion', async () => {
    const secret = 'synthetic-crlf-secret';
    const pasted = 'line 1\nline 2\n';
    const signature = hmac('sha256', secret, 'line 1\r\nline 2\r\n').digest('hex');
    const verify = (payload: string) => verifyGenericWebhook({ payload, secret, signature, algorithm: 'sha256' });

    await expect(verify(pasted)).resolves.toBe(false);
    await expect(verify(applyLineEndings(pasted, 'crlf'))).resolves.toBe(true);
  });
});

describe('diagnoseWebhookMismatch', () => {
  const secret = 'synthetic-diagnose-secret';

  it('gives hex and Base64 for a generic mismatch and finds the CRLF variant', async () => {
    const pasted = 'one\ntwo';
    const signature = hmac('sha256', secret, 'one\r\ntwo').digest('hex');
    const diagnosis = await diagnoseWebhookMismatch({
      provider: 'generic',
      payload: pasted,
      secret,
      signature,
      algorithm: 'sha256',
    });

    expect(diagnosis.matched).toBe(false);
    expect(diagnosis.signatureError).toBeUndefined();
    expect(diagnosis.computed).toEqual({
      hex: hmac('sha256', secret, pasted).digest('hex'),
      base64: hmac('sha256', secret, pasted).digest('base64'),
    });
    expect(diagnosis.matchingVariants).toEqual(['with LF line endings converted to CRLF']);
  });

  it('finds the trailing-newline, BOM and re-serialization variants', async () => {
    const find = async (signedBody: string, pastedBody: string) =>
      (
        await diagnoseWebhookMismatch({
          provider: 'github',
          payload: pastedBody,
          secret,
          signature: `sha256=${hmac('sha256', secret, signedBody).digest('hex')}`,
        })
      ).matchingVariants;

    await expect(find('{"a":1}', '{"a":1}\n')).resolves.toContain('without the trailing newline');
    await expect(find('{"a":1}\n', '{"a":1}')).resolves.toContain('with a trailing newline added');
    await expect(find('{"a":1}', '﻿{"a":1}')).resolves.toContain('without the leading byte order mark');
    await expect(find('{"a":1}', '{ "a": 1 }')).resolves.toContain('re-serialized as minified JSON');
    await expect(find('{\n  "a": 1\n}', '{"a":1}')).resolves.toContain('re-serialized as 2-space pretty-printed JSON');
    await expect(find('{"a":1}\r\n', '{"a":1}\n')).resolves.toContain('with LF line endings converted to CRLF');
    await expect(find('x\ny', 'x\r\ny')).resolves.toContain('with CRLF line endings converted to LF');
  });

  it('reports no variant when none matches', async () => {
    const diagnosis = await diagnoseWebhookMismatch({
      provider: 'generic',
      payload: '{"a":1}',
      secret,
      signature: '0'.repeat(64),
      algorithm: 'sha256',
    });
    expect(diagnosis.matchingVariants).toEqual([]);
    expect(diagnosis.notes).toEqual([]);
  });

  it('returns the GitHub header it computes', async () => {
    const diagnosis = await diagnoseWebhookMismatch({
      provider: 'github',
      payload: 'Hello, World?',
      secret: "It's a Secret to Everybody",
      signature: 'sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17',
    });
    expect(diagnosis.computed).toEqual({
      header: `sha256=${hmac('sha256', "It's a Secret to Everybody", 'Hello, World?').digest('hex')}`,
    });
  });

  it('reports a match without notes', async () => {
    const diagnosis = await diagnoseWebhookMismatch({
      provider: 'github',
      payload: 'Hello, World!',
      secret: "It's a Secret to Everybody",
      signature: 'sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17',
    });
    expect(diagnosis).toMatchObject({ matched: true, matchingVariants: [], notes: [] });
  });

  it('notes whitespace around the secret and says whether trimming fixes it', async () => {
    const payload = '{"a":1}';
    const signature = hmac('sha256', secret, payload).digest('hex');
    const fixable = await diagnoseWebhookMismatch({
      provider: 'generic',
      payload,
      secret: `${secret}\n`,
      signature,
      algorithm: 'sha256',
    });
    expect(fixable.notes).toEqual([expect.stringContaining('matches once it is trimmed')]);

    const unfixable = await diagnoseWebhookMismatch({
      provider: 'generic',
      payload: '{"a":2}',
      secret: ` ${secret}`,
      signature,
      algorithm: 'sha256',
    });
    expect(unfixable.notes).toEqual([expect.stringContaining('Trimming it does not make this signature match')]);
  });

  it('notes a secret wrapped in quotes', async () => {
    const payload = '{"a":1}';
    const signature = hmac('sha256', secret, payload).digest('hex');
    for (const quote of ['"', "'"]) {
      const diagnosis = await diagnoseWebhookMismatch({
        provider: 'generic',
        payload,
        secret: `${quote}${secret}${quote}`,
        signature,
        algorithm: 'sha256',
      });
      expect(diagnosis.notes).toEqual([expect.stringContaining('wrapped in quote characters, and the signature matches without them')]);
    }

    const other = await diagnoseWebhookMismatch({
      provider: 'generic',
      payload: '{"a":2}',
      secret: `"${secret}"`,
      signature,
      algorithm: 'sha256',
    });
    expect(other.notes).toEqual([expect.stringContaining('wrapped in quote characters. Check')]);
  });

  it('points out when a different algorithm of the same digest length matches', async () => {
    const payload = '{"a":1}';
    const signature = hmac('sha1', secret, payload).digest('hex');
    const diagnosis = await diagnoseWebhookMismatch({
      provider: 'generic',
      payload,
      secret,
      signature,
      algorithm: 'sha256',
    });

    expect(diagnosis.signatureError).toContain('length of an HMAC-SHA1 digest');
    expect(diagnosis.otherAlgorithm).toBe('sha1');
    expect(diagnosis.notes).toEqual([
      'The digest matches when HMAC-SHA1 is selected instead of HMAC-SHA256.',
    ]);
    expect(diagnosis.computed?.hex).toBe(hmac('sha256', secret, payload).digest('hex'));
  });

  it('does not throw for a malformed signature and still computes', async () => {
    const diagnosis = await diagnoseWebhookMismatch({
      provider: 'generic',
      payload: 'x',
      secret,
      signature: 'nonsense!',
      algorithm: 'sha256',
    });
    expect(diagnosis.signatureError).toContain('64 hexadecimal');
    expect(diagnosis.computed?.hex).toBe(hmac('sha256', secret, 'x').digest('hex'));
    expect(diagnosis.matchingVariants).toEqual([]);

    await expect(
      diagnoseWebhookMismatch({ provider: 'github', payload: 'x', secret, signature: 'abc' }),
    ).resolves.toMatchObject({ signatureError: expect.stringContaining('sha256=') });
  });

  it('computes the Stripe v1 over timestamp.payload and finds variants on the signed string', async () => {
    const timestamp = 1_700_000_000;
    const signedBody = 'a\r\nb';
    const header = `t=${timestamp},v1=${hmac('sha256', 'whsec_synthetic', `${timestamp}.${signedBody}`).digest('hex')}`;
    const diagnosis = await diagnoseWebhookMismatch({
      provider: 'stripe',
      payload: 'a\nb',
      secret: 'whsec_synthetic',
      signature: header,
    });

    expect(diagnosis.computed).toEqual({
      v1: hmac('sha256', 'whsec_synthetic', `${timestamp}.a\nb`).digest('hex'),
      timestamp,
    });
    expect(diagnosis.matchingVariants).toEqual(['with LF line endings converted to CRLF']);
    expect(diagnosis.notes).toEqual([]);
  });

  it('notes Stripe secrets that look like API keys or lack the whsec_ prefix', async () => {
    const header = `t=1700000000,v1=${'0'.repeat(64)}`;
    for (const apiKey of ['sk_test_synthetic', 'rk_live_synthetic', 'pk_test_synthetic']) {
      const diagnosis = await diagnoseWebhookMismatch({ provider: 'stripe', payload: '{}', secret: apiKey, signature: header });
      expect(diagnosis.notes).toEqual([expect.stringContaining('looks like a Stripe API key')]);
    }

    const other = await diagnoseWebhookMismatch({ provider: 'stripe', payload: '{}', secret: 'synthetic', signature: header });
    expect(other.notes).toEqual([expect.stringContaining('does not start with whsec_')]);

    const fine = await diagnoseWebhookMismatch({ provider: 'stripe', payload: '{}', secret: 'whsec_synthetic', signature: header });
    expect(fine.notes).toEqual([]);
  });

  it('reports an unreadable Stripe header without throwing or computing', async () => {
    const diagnosis = await diagnoseWebhookMismatch({
      provider: 'stripe',
      payload: '{}',
      secret: 'whsec_synthetic',
      signature: 'v1=abc',
    });
    expect(diagnosis.signatureError).toContain('t= Unix timestamp');
    expect(diagnosis.computed).toBeUndefined();
  });
});
