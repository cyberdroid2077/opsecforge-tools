import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createHmac, webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WebhookDebugger from './page';

const SECRET = 'synthetic-ui-secret';

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const bodyBox = () => screen.getByPlaceholderText(/Paste the unmodified raw request body/);
const secretBox = () => screen.getByPlaceholderText(/Paste locally/);
const verifyButton = () => screen.getByRole('button', { name: /Verify supplied values/ });

const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });

const fillGeneric = (body: string, signature: string) => {
  render(<WebhookDebugger />);
  type(bodyBox(), body);
  type(secretBox(), SECRET);
  type(screen.getByPlaceholderText(/Hex or Base64 digest/), signature);
};

describe('webhook verifier page', () => {
  it('passes the GitHub test vector', async () => {
    render(<WebhookDebugger />);
    fireEvent.click(screen.getByRole('button', { name: 'Load GitHub test vector' }));
    fireEvent.click(verifyButton());

    expect(await screen.findByText('Supplied GitHub values match')).toBeInTheDocument();
  });

  it('shows the signature it computed when one character of the body changes', async () => {
    render(<WebhookDebugger />);
    fireEvent.click(screen.getByRole('button', { name: 'Load GitHub test vector' }));
    type(bodyBox(), 'Hello, World?');
    fireEvent.click(verifyButton());

    expect(await screen.findByText('Signature mismatch')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Computed from the pasted body and secret' })).toBeInTheDocument();
    const expected = createHmac('sha256', "It's a Secret to Everybody").update('Hello, World?').digest('hex');
    expect(screen.getByText(`sha256=${expected}`)).toBeInTheDocument();
    expect(screen.getByText(/valid signature for exactly this body and secret/)).toBeInTheDocument();
  });

  it('accepts a Base64 digest under Generic HMAC', async () => {
    const body = '{"id":1001,"topic":"orders/create"}';
    fillGeneric(body, createHmac('sha256', SECRET).update(body).digest('base64'));
    fireEvent.click(verifyButton());

    expect(await screen.findByText('Supplied HMAC values match')).toBeInTheDocument();
  });

  it('shows hex and Base64 for a generic mismatch', async () => {
    const digest = createHmac('sha256', SECRET).update('actual body').digest();
    fillGeneric('actual body', createHmac('sha256', SECRET).update('other body').digest('base64'));
    fireEvent.click(verifyButton());

    expect(await screen.findByText('Signature mismatch')).toBeInTheDocument();
    expect(screen.getByText(digest.toString('hex'))).toBeInTheDocument();
    expect(screen.getByText(digest.toString('base64'))).toBeInTheDocument();
  });

  it('keeps a malformed digest on the plain error path', async () => {
    fillGeneric('body', 'not a digest');
    fireEvent.click(verifyButton());

    expect(await screen.findByText('Could not verify')).toBeInTheDocument();
    expect(screen.getByText(/64 hexadecimal characters or a 44-character Base64/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Computed from the pasted body and secret' })).not.toBeInTheDocument();
  });

  describe('a body that the provider signed with CRLF line endings', () => {
    const lfBody = 'first line\nsecond line\n';
    const crlfDigest = () => createHmac('sha256', SECRET).update('first line\r\nsecond line\r\n').digest('hex');

    it('passes once CRLF is selected', async () => {
      fillGeneric(lfBody, crlfDigest());
      fireEvent.click(screen.getByRole('button', { name: 'CRLF' }));
      fireEvent.click(verifyButton());

      expect(await screen.findByText('Supplied HMAC values match')).toBeInTheDocument();
    });

    it('fails in LF mode and says the CRLF version matches', async () => {
      fillGeneric(lfBody, crlfDigest());
      fireEvent.click(verifyButton());

      expect(await screen.findByText('Signature mismatch')).toBeInTheDocument();
      expect(screen.getByText('The signature matches if the body is:')).toBeInTheDocument();
      expect(screen.getByText('with LF line endings converted to CRLF')).toBeInTheDocument();
      expect(screen.getByText(/select CRLF under the body box/)).toBeInTheDocument();
    });
  });

  it('counts UTF-8 bytes and line breaks, and counts CRLF as two bytes per break', () => {
    render(<WebhookDebugger />);
    type(bodyBox(), 'é\nb');

    const stats = screen.getByTestId('body-stats');
    expect(stats).toHaveTextContent('4 bytes (UTF-8), 1 line break');

    fireEvent.click(screen.getByRole('button', { name: 'CRLF' }));
    expect(stats).toHaveTextContent('5 bytes (UTF-8), 1 line break');
  });
});
