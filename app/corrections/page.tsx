import React from 'react';
import type { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { pageRevisions } from '@/lib/page-revisions';

export const metadata: Metadata = {
  title: 'Corrections and revision history',
  description:
    'A dated record of corrections, removals and fixes to OpsecForge content and tools, including what was wrong and what changed.',
  alternates: { canonical: '/corrections' },
};

const linkClass = 'text-emerald-400 underline underline-offset-4 hover:text-emerald-300';

type Entry = {
  date: string;
  title: string;
  body: React.ReactNode;
};

const entries: Entry[] = [
  {
    date: '2026-12-09',
    title: 'Webhook Signature Verifier: pasted CRLF bodies were changed to LF without saying so',
    body: (
      <>
        <p>
          Until 2026-12-09 the <Link className={linkClass} href="/tools/webhook-debugger">Webhook Signature Verifier</Link> checked whatever the browser returned from the body box. A browser textarea converts pasted CRLF line breaks to LF, so a body that a provider had signed with CRLF line endings was checked as a different body. A signature that was in fact valid was reported as a mismatch, and the page gave no hint of why. The page did say that line endings change the signed bytes, but not that the box itself rewrites them.
        </p>
        <p>
          The page now has a switch for the line endings the provider sent, shows the byte and line-break count of the body that is checked, and, on a mismatch, shows the signature it computed and says if the signature matches a variant of the body, such as the same text with CRLF line endings. If you saw a mismatch here for a body with more than one line, try again with CRLF selected. The tool also accepts Base64 digests for generic HMAC now, which is the form Shopify sends; before that, such a digest was rejected as malformed.
        </p>
      </>
    ),
  },
  {
    date: '2026-12-08',
    title: 'JSON Beautifier: output that changed values without saying so',
    body: (
      <>
        <p>
          Until 2026-12-08 the <Link className={linkClass} href="/tools/json-beautifier">JSON Beautifier</Link> parsed the input with <code>JSON.parse</code> and wrote it back with <code>JSON.stringify</code>. The output was therefore what JavaScript made of the document, not the document itself. The guide on the page described the rounding of large integers and the reordering of integer-like keys, and the tool warned about integers above 2<sup>53</sup> − 1. Three changes happened with no warning:
        </p>
        <ul>
          <li>A number too large for a double, such as <code>1e400</code>, was written back as <code>null</code>.</li>
          <li>When an object repeated a key, only the last member was kept.</li>
          <li>Decimals with more digits than a double holds, such as <code>12345678901234567890.5</code>, were rounded.</li>
        </ul>
        <p>
          The formatter now checks the syntax itself and copies every string and number as written, so only the whitespace between tokens changes. Repeated keys and numbers that JavaScript cannot hold exactly are listed under the toolbar. If you used the tool before this date on a document with repeated keys or very large numbers, compare the result with your original.
        </p>
      </>
    ),
  },
  {
    date: '2026-11-15 and 2026-11-26',
    title: 'Articles that still described the JWT Decoder as it used to be',
    body: (
      <>
        <p>
          The <Link className={linkClass} href="/tools/jwt-decoder">JWT Decoder</Link> gained an optional local signature check on 2026-11-01 and local decryption of encrypted tokens (JWE) on 2026-11-22. Two articles went on saying it could not do these things:
        </p>
        <ul>
          <li>The <Link className={linkClass} href="/blog/secure-coding-practices-development-security">secure coding hub</Link> said the decoder &quot;parses but does not verify signatures&quot; until 2026-11-15.</li>
          <li>The <Link className={linkClass} href="/blog/cve-2026-29000-pac4j-jwt-authentication-bypass-2026">CVE-2026-29000 article</Link> listed JWE decryption as outside the decoder&apos;s capabilities until 2026-11-26.</li>
        </ul>
        <p>
          The underlying point in both has not changed: a signature that matches a key you paste into a browser tool is a debugging aid and does not show that a server validates tokens correctly.
        </p>
      </>
    ),
  },
  {
    date: '2026-11-25',
    title: 'CVE-2026-35616 guide: wrong statement about the CVE record',
    body: (
      <p>
        The 2026-10-28 revision of the{' '}
        <Link className={linkClass} href="/blog/cve-2026-35616-fortinet-api-auth-bypass-2026">CVE-2026-35616 guide</Link> said the CVE record lists no fixed versions at all. That was wrong. The record&apos;s affected-version list covers only 7.4.5 through 7.4.6, but its <code>solutions</code> field names the versions to upgrade to. The guide now quotes that field, and the mistake is noted in the article itself. It was found when the guide was re-checked against the CVE record and Fortinet&apos;s release notes.
      </p>
    ),
  },
  {
    date: '2026-11-12 and 2026-11-19',
    title: 'SQL Formatter: output that changed the meaning of a query',
    body: (
      <>
        <p>
          Four bugs in the <Link className={linkClass} href="/tools/sql-formatter">SQL Formatter</Link> produced output that was not equivalent to the input. All four were fixed on 2026-11-19, each with a test:
        </p>
        <ul>
          <li>The MySQL NULL-safe equality operator <code>&lt;=&gt;</code> was split in two.</li>
          <li>A comma or semicolon that followed a line comment was pulled into the comment.</li>
          <li>In PostgreSQL mode, a plain string that ended in a backslash swallowed the text after it.</li>
          <li>Minify wrote a space between a function name and its parenthesis, as in <code>count (*)</code>, which MySQL does not accept for built-in functions in its default mode.</li>
        </ul>
        <p>
          On 2026-11-12 the PostgreSQL layout was fixed: <code>ON CONFLICT</code> clauses ran on in one line, <code>::</code> casts were written with spaces around them, and function calls after an <code>INSERT</code> column list came out as <code>now ()</code>. If you formatted a query with this tool before 2026-11-19 and it contained any of the four cases above, compare the result with your original.
        </p>
      </>
    ),
  },
  {
    date: '2026-10-30',
    title: 'Base64 vs Base64URL: wrong reason given for URL breakage',
    body: (
      <p>
        The <Link className={linkClass} href="/blog/base64-vs-base64url">Base64 vs Base64URL article</Link> said that <code>+</code> and <code>/</code> in standard Base64 are &quot;interpreted differently by URL parsers, breaking the data&quot;, and used a value containing <code>/</code> as its broken example. A <code>/</code> is not what breaks a query parameter. The failure that can be reproduced is narrower: form parsers read <code>+</code> as a space. The article now shows that case with real output, and the decoder behavior that hides the damage, run in Node.js and Python.
      </p>
    ),
  },
  {
    date: '2026-10-24',
    title: 'Unix timestamp page, glossary labels, a code sample that did not run',
    body: (
      <>
        <p>
          The <Link className={linkClass} href="/tools/unix-timestamp">Unix Timestamp Converter</Link> page was built with the time of the build written into its HTML, so until the script loaded (and for anything that reads the page without running scripts) the &quot;current&quot; epoch was stale. The server-rendered page now carries no timestamp; the value is filled in by the browser.
        </p>
        <p>
          The <Link className={linkClass} href="/glossary">glossary</Link> gave each term a &quot;Risk&quot; label and an analogy that had no source. Both were removed, and the list was cut from 50 entries to the 21 that had a primary source and a matching article or tool on this site. It has grown again since, on the same terms.
        </p>
        <p>
          The webhook signature sample in the secure coding hub compared two variables that the sample never defined. It now reads the received signature from the request header, so it runs as written.
        </p>
      </>
    ),
  },
  {
    date: '2026-10-23',
    title: 'Tool fixes: Password Generator bias, SQL Formatter joins, article tables',
    body: (
      <>
        <p>
          The Password Generator picked characters with a plain modulo of a 32-bit random value, so with 70 characters, 46 of them were slightly more likely than the other 24 (by about 1.6 in 100 million). It now uses rejection sampling, which makes every character equally likely, and its strength display shows the entropy formula it uses instead of an unexplained label.
        </p>
        <p>
          The SQL Formatter split multi-word clauses such as <code>LEFT JOIN</code> across two lines. Multi-word keywords are now kept together, with tests covering the join types, <code>GROUP BY</code>, <code>ORDER BY</code> and <code>UNION ALL</code>.
        </p>
        <p>
          Tables in nine articles were displayed as raw Markdown text because the article renderer did not support table syntax. They now render as tables.
        </p>
      </>
    ),
  },
  {
    date: '2026-10-23',
    title: 'Overlapping and thin articles merged',
    body: (
      <p>
        Five short articles that overlapped with longer ones were merged into them, and their URLs now redirect to the article that covers the topic. One off-topic article, the Hex/RGB color converter and a two-item case-studies page were removed and return 410 Gone. The shadow-API article was rewritten as a longer guide to API inventory and gateway boundaries. Three old redirects that pointed at unrelated pages now return 410 Gone instead.
      </p>
    ),
  },
  {
    date: '2026-10-22',
    title: '40 legacy URLs retired',
    body: (
      <>
        <p>
          Forty old URLs (33 articles and 7 small tools) had been hidden from search results and the sitemap but were still reachable. They were taken down: 34 now return 410 Gone and 6 redirect to a retained page on the same topic. Some of the removed articles contained incident narratives that could not be traced to a primary source, which this site does not publish. The complete list is in{' '}
          <a className={linkClass} href="https://github.com/cyberdroid2077/opsecforge-tools/blob/main/config/retired-urls.json" rel="noopener noreferrer"><code>config/retired-urls.json</code></a> in the repository.
        </p>
      </>
    ),
  },
  {
    date: '2026-10-13',
    title: 'JWT Decoder: time claims were misjudged',
    body: (
      <>
        <p>
          The JWT Decoder treated <code>iat</code> and <code>nbf</code> like <code>exp</code>, so a normal token whose <code>iat</code> or <code>nbf</code> lay in the past could be reported as expired. Now only an <code>exp</code> in the past marks a token as expired; an <code>nbf</code> in the future is shown as not yet valid; <code>iat</code> and <code>auth_time</code> are shown as times only, with a possible-clock-skew note if they lie in the future. Out-of-range timestamp values no longer cause an error and are shown as-is. The decoder still does not verify signatures. (Update, 2026-11-01: an optional local signature check with a key you paste has since been added.)
        </p>
        <p>
          The same change fixed several gaps in the Safe-to-Share Sanitizer: partially masked values were treated as already redacted, multi-line YAML block values and quoted values were only partly redacted, and some key formats (including OpenAI, Anthropic, Slack and GitLab tokens and private key blocks) were not recognized. The sanitizer remains a heuristic that can miss data.
        </p>
      </>
    ),
  },
  {
    date: '2026-07 to 2026-08',
    title: 'Unsupported and invented claims replaced',
    body: (
      <>
        <p>
          A review of existing articles found claims without sources. The affected articles were rewritten around primary sources:
        </p>
        <ul>
          <li>2026-07-15: an article on OAuth token revocation contained invented security claims; replaced.</li>
          <li>2026-08-08: unsupported claims in an article on broken object-level authorization; replaced.</li>
          <li>2026-08-10: invented CI/CD token incidents in an article on token leakage; replaced.</li>
          <li>Between 2026-07-13 and 2026-08-20: further articles on CVEs, request smuggling, mass assignment, OAuth redirects, GraphQL and API rate limiting were corrected.</li>
        </ul>
        <p>
          On 2026-07-24 a repository check was added that blocks CVE articles without review metadata and an official source (see the <Link className={linkClass} href="/editorial-policy">editorial policy</Link>).
        </p>
      </>
    ),
  },
  {
    date: '2026-07 to 2026-09',
    title: 'Tool fixes',
    body: (
      <p>
        Fixes to tool behavior, as recorded in the repository history: webhook signature verification semantics and sanitizer hardening (2026-07-24), Unix timestamp unit handling (2026-08-02), browser-side UUID generation (2026-08-03), and SQL formatter dialect syntax (2026-09-07).
      </p>
    ),
  },
  {
    date: '2026-03',
    title: 'Launch and early cleanup',
    body: (
      <p>
        The site launched on 2026-03-11 and published a large number of articles in a short time. Within two weeks, on 2026-03-21 and 2026-03-22, duplicate articles were consolidated with redirects and 14 placeholder or very short articles were removed. Later entries on this page cover the content that still fell short of the standards in the editorial policy.
      </p>
    ),
  },
];

export default function CorrectionsPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-start p-6 lg:p-24 bg-slate-950 text-slate-300">
      <div className="w-full max-w-3xl">
        <Link href="/" className="inline-flex items-center gap-2 text-slate-500 hover:text-emerald-400 mb-12 transition-colors">
          <ArrowLeft size={16} /> Back to Hub
        </Link>
        <h1 className="text-4xl font-bold text-slate-100 mb-4">Corrections and revision history</h1>
        <p className="text-sm text-slate-500 mb-8">Last updated: {pageRevisions['/corrections']}</p>
        <div className="prose prose-invert prose-slate lg:prose-lg max-w-none">
          <p className="text-xl text-slate-400">
            This is a dated record of material errors found in OpsecForge content and tools and what was done about them. Entries are taken from the site&apos;s public{' '}
            <a className={linkClass} href="https://github.com/cyberdroid2077/opsecforge-tools/commits/main" rel="noopener noreferrer">commit history</a>. The newest entry is first.
          </p>
          <p>
            To report an error, use the <Link className={linkClass} href="/contact">contact page</Link>. How content is produced and checked is described in the <Link className={linkClass} href="/editorial-policy">editorial policy</Link>.
          </p>
          {entries.map((entry) => (
            <section key={`${entry.date}-${entry.title}`} className="mt-10">
              <h2 className="text-slate-100 mb-1">{entry.title}</h2>
              <p className="text-sm text-slate-500 mt-0">{entry.date}</p>
              {entry.body}
            </section>
          ))}
          <p className="mt-12 text-sm text-slate-500">
            See <Link className={linkClass} href="/about">About</Link> for how the site is run.
          </p>
        </div>
      </div>
    </main>
  );
}
