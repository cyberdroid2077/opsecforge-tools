import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Webhook Signature Verifier - GitHub, Stripe & HMAC',
  description: 'Verify GitHub, Stripe, or generic HMAC (hex or Base64) webhook signatures in your browser. On a mismatch it shows the digest it computed. No upload.',
  alternates: { canonical: '/tools/webhook-debugger' },
  keywords: ['webhook signature verifier', 'GitHub webhook signature', 'Stripe webhook signature', 'HMAC verification', 'webhook debugging'],
  openGraph: {
    title: 'Webhook Signature Verifier | OpsecForge',
    description: 'Verify supplied GitHub, Stripe, and generic HMAC values in your browser with explicit replay and authenticity boundaries.',
  },
};

export { default } from '../tool-layout';
