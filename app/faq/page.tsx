import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ArrowLeft, ChevronRight, HelpCircle } from 'lucide-react';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'OpsecForge FAQ',
  description: 'Answers about what OpsecForge tools do with your input and files, cookies and bug reports, who runs the site, and tool limitations.',
  alternates: { canonical: '/faq' },
};

const linkClass = 'text-emerald-400 underline underline-offset-4 hover:text-emerald-300';

const faqs: { section: string; items: { q: string; a: ReactNode }[] }[] = [
  {
    section: 'Data privacy and local processing',
    items: [
      {
        q: 'Does OpsecForge receive the text I paste into a tool?',
        a: <>Core tool inputs are processed in the loaded page and are not sent to OpsecForge analytics or a tool-processing backend. The site does use aggregate page-view analytics and may load advertising resources; the <Link className={linkClass} href="/privacy">privacy policy</Link> says which of these are in use.</>,
      },
      {
        q: 'Are files I choose in a tool uploaded?',
        a: <>No. The file checksum in the <Link className={linkClass} href="/tools/hash-generator">Hash Generator</Link> and the file features in the <Link className={linkClass} href="/tools/base64-converter">Base64 Converter</Link> read the file with browser APIs and process it in the page. The file is not sent to OpsecForge.</>,
      },
      {
        q: 'Does the site use cookies or store anything in my browser?',
        a: <>OpsecForge&apos;s own code sets no cookies. It keeps one local-storage value, your light or dark theme choice, and only after you use the theme switch. Tool input and output are not saved between visits. If advertising is enabled, the advertising provider may set its own cookies; the <Link className={linkClass} href="/privacy#browser-storage">privacy policy</Link> describes the current state.</>,
      },
      {
        q: 'What does the "Report a Bug" form send?',
        a: <>Only what you type into it: your email address, a subject and a description. They are emailed to the operator&apos;s mailbox. Nothing from the tool you were using is attached, so describe the problem with made-up values and leave real secrets out. Details are under <Link className={linkClass} href="/privacy#bug-reports">bug reports and email</Link> in the privacy policy.</>,
      },
      {
        q: 'Can I inspect the implementation?',
        a: <>Yes. The <a className={linkClass} href="https://github.com/cyberdroid2077/opsecforge-tools" rel="noopener noreferrer">public repository</a> and browser developer tools let you inspect the implementation and network activity. Review the exact tool you plan to use; public source is evidence, not a substitute for your own security assessment.</>,
      },
      {
        q: 'Can I use a loaded tool while disconnected?',
        a: 'Core transformations are designed to run in the browser after the required page assets have loaded. Advertising, analytics, navigation, fonts, or a fresh page load may still require network access, so OpsecForge does not claim complete offline availability for the whole site.',
      },
    ],
  },
  {
    section: 'About the site',
    items: [
      {
        q: 'Who runs OpsecForge, and how is AI involved?',
        a: <>An independent operator who does not publish a personal identity; there is no team. Drafting, coding and publishing are carried out by AI systems under the operator&apos;s authorization, and articles are checked against primary sources. The <Link className={linkClass} href="/about">about page</Link> and the <Link className={linkClass} href="/editorial-policy">editorial policy</Link> describe the process and its limits.</>,
      },
      {
        q: 'Is it free? How is the site funded?',
        a: <>The tools and guides are free and need no account. Optional support goes through GitHub Sponsors and buys no extra features or editorial influence; see <Link className={linkClass} href="/about#support">supporting the site</Link>. Whether advertising is currently shown is stated in the <Link className={linkClass} href="/privacy">privacy policy</Link>.</>,
      },
      {
        q: 'How do I report a mistake in an article or a tool?',
        a: <>Email the page URL and, if you can, the primary source that shows the correct answer; the <Link className={linkClass} href="/contact">contact page</Link> lists what to include and what to leave out. Confirmed errors are recorded on the <Link className={linkClass} href="/corrections">corrections page</Link>.</>,
      },
    ],
  },
  {
    section: 'Assurance and compliance',
    items: [
      {
        q: 'Does browser-local processing make a workflow compliant?',
        a: 'No. It reduces one data-transfer path, but compliance depends on your organization, data, jurisdiction, controls, retention, vendors, and documented procedures. OpsecForge does not claim GDPR, ISO 27001, or SOC 2 certification.',
      },
      {
        q: 'What should I review before using a tool for sensitive work?',
        a: 'Check the tool limitations, inspect network activity, use synthetic data first, and follow your organization’s approved software and data-handling policies. Do not paste a production secret merely to test whether a redactor detects it.',
      },
    ],
  },
  {
    section: 'Tool limitations',
    items: [
      {
        q: 'Does decoding a JWT prove that it is valid?',
        a: <>No. Decoding only reveals the token structure. The <Link className={linkClass} href="/tools/jwt-decoder">JWT Decoder</Link> can also check a signature in the page when you supply the key, but a matching signature is still only one part of validity: the expected issuer and audience, the time claims, key selection, and application policy are decided by the system that accepts the token.</>,
      },
      {
        q: 'Does the Safe-to-Share Sanitizer make a file safe to share?',
        a: <>No automated redactor can prove that. The <Link className={linkClass} href="/tools/env-sanitizer">sanitizer</Link> heuristically masks common patterns and may miss unusual secrets or flag benign text. Review every line of the result and prefer synthetic placeholders.</>,
      },
      {
        q: 'Do the agent tools (opsecforge-mcp) send my files anywhere?',
        a: <>No. The MCP server runs on your machine, makes no network requests and has no telemetry; it returns redacted or derived results to the agent that called it. Its redaction is heuristic too. Install steps and limitations are on the <Link className={linkClass} href="/agents">agents page</Link>.</>,
      },
    ],
  },
];

export default function FAQPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-start bg-slate-950 p-6 text-slate-300 lg:p-24">
      <div className="w-full max-w-4xl">
        <Link href="/" className="mb-12 inline-flex items-center gap-2 text-slate-500 transition-colors hover:text-emerald-400">
          <ArrowLeft size={16} /> Back to Hub
        </Link>

        <header className="mb-16">
          <div className="mb-4 flex items-center gap-4">
            <div className="rounded-2xl bg-emerald-500/10 p-3 text-emerald-500">
              <HelpCircle size={32} />
            </div>
            <h1 className="text-4xl font-bold tracking-tight text-slate-100">OpsecForge FAQ</h1>
          </div>
          <p className="max-w-2xl text-xl leading-relaxed text-slate-400">
            What happens to your input, who runs the site, and what the tools do not prove.
          </p>
        </header>

        <div className="space-y-16">
          {faqs.map((section) => (
            <section key={section.section}>
              <h2 className="mb-8 flex items-center gap-2 text-sm font-bold uppercase tracking-[0.2em] text-emerald-500">
                <span className="h-px w-8 bg-emerald-500/30" /> {section.section}
              </h2>
              <div className="grid gap-6">
                {section.items.map((item) => (
                  <div key={item.q} className="rounded-3xl border border-slate-800 bg-slate-900/40 p-8">
                    <h3 className="mb-4 flex gap-3 text-lg font-bold text-slate-100">
                      <ChevronRight className="mt-1 shrink-0 text-emerald-500" size={18} />
                      {item.q}
                    </h3>
                    <p className="pl-7 leading-relaxed text-slate-400">{item.a}</p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-24 rounded-3xl border border-emerald-500/20 bg-emerald-500/5 p-12 text-center">
          <h2 className="mb-4 text-xl font-bold text-slate-100">Still have questions?</h2>
          <p className="mb-8 text-slate-400">Send the exact tool and boundary you want clarified.</p>
          <Link href="/contact" className="inline-flex rounded-full bg-emerald-600 px-8 py-3 font-bold text-white transition-colors hover:bg-emerald-500">
            Contact Support
          </Link>
        </div>
      </div>
    </main>
  );
}
