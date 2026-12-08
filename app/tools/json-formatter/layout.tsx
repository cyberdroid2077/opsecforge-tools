import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'JSON Formatter - Validate and Format JSON',
  description: 'Validate, format and minify JSON in your browser. Numbers, key order and duplicate keys stay as written; errors give the line, column and a fix.',
  alternates: { canonical: '/tools/json-beautifier' },
  keywords: ['JSON formatter', 'JSON validator', 'format JSON', 'minify JSON', 'JSON syntax checker'],
  openGraph: {
    title: 'JSON Formatter - Validate and Format JSON | OpsecForge',
    description: 'Validate, format and minify JSON in your browser. Numbers and key order stay as written.',
  },
};

export { default } from '../tool-layout';
