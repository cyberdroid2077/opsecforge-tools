import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'JSON Beautifier - Format and Indent JSON',
  description: 'Format and minify JSON without changing numbers, key order or duplicate keys. Syntax errors show line, column and a fix. Runs in your browser tab.',
  alternates: { canonical: '/tools/json-beautifier' },
  keywords: ['JSON beautifier', 'format JSON', 'JSON formatter', 'indent JSON', 'JSON validator'],
  openGraph: {
    title: 'JSON Beautifier - Format and Indent JSON | OpsecForge',
    description: 'Format JSON in your browser without changing numbers, key order or duplicate keys.',
  },
};

export { default } from '../tool-layout';
