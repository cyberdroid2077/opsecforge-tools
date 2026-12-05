import Link from 'next/link';
import { sanitizeForSharing } from '@/lib/safe-share-sanitizer';
import {
  SANITIZER_BADGE_EXAMPLES as badgeExamples,
  SANITIZER_K8S_EXAMPLE as k8sExample,
  SANITIZER_NAME_EXAMPLES as nameExamples,
  SANITIZER_PROVIDER_BADGES as providerBadges,
  SANITIZER_TICKET_EXAMPLE as ticket,
  SANITIZER_TICKET_LEFTOVERS as leftovers,
  SANITIZER_UNREAD_SHAPES as unreadShapes,
  type SanitizerNameVerdict,
} from '@/lib/sanitizer-guide-examples';
import { Code, CodeBlock, Guide, GuideHeading, GuideTable, P } from './GuideKit';

const linkClass = 'text-emerald-400 underline hover:text-emerald-300';

const verdictLabel: Record<SanitizerNameVerdict, string> = {
  masked: 'Masked',
  'masked-benign': 'Masked, though not a secret',
  'skipped-by-design': 'Left alone on purpose',
  missed: 'Left alone, may be a secret',
};

/*
 * Outputs on this page are not stored: they are computed from the same
 * function the tool above calls, so the examples cannot drift from the tool.
 */
export default function EnvSanitizerGuide() {
  const ticketResult = sanitizeForSharing(ticket);
  const ticketBadges = ticketResult.findings.map((finding) => finding.kind);

  return (
    <Guide id="sanitizer-guide">
      <GuideHeading>A pasted incident note, before and after</GuideHeading>
      <P>
        The usual input is not a tidy <Code>.env</Code> file. It is a few log lines, a request, some environment
        values and a command someone ran, copied together into a ticket. Paste the block below into the tool. Every
        value in it is invented.
      </P>
      <CodeBlock label="Input (synthetic)" code={ticket} />
      <CodeBlock label="Redacted draft" code={ticketResult.output} />
      <P>
        The tool reports {ticketBadges.length} badges for this input, one value each:{' '}
        {ticketBadges.join(', ')}. The line count is the same and the text around each value is kept, so the person
        reading the ticket can still see which request failed and how it was retried.
      </P>
      <P>Now read the draft for what is still there. None of these were touched:</P>
      <ul className="mb-4 list-disc space-y-1 pl-6 text-base leading-7">
        {leftovers.map((leftover) => (
          <li key={leftover.text}>
            <Code>{leftover.text}</Code>: {leftover.what}
          </li>
        ))}
      </ul>
      <P>
        Whether an account ID, an internal host name or an email address may leave your organization is a decision
        the tool cannot make. The last item is different: it is a credential the tool missed, because nothing in the
        name <Code>SESSION_SIGNER</Code> or in the value marks it as one. Replace such values by hand before you copy
        the draft.
      </P>

      <GuideHeading>What each badge means</GuideHeading>
      <P>
        The red badges above the draft name the rules that fired and how many values each one replaced. One example
        per rule, with the output the tool gives for it:
      </P>
      <GuideTable
        caption="Sanitizer badges with an example input and its output"
        head={['Badge', 'Example input', 'Output']}
        rows={badgeExamples.map((example) => [
          example.kind,
          <Code key="in">
            <span className="break-all">{example.input}</span>
          </Code>,
          <Code key="out">
            <span className="break-all">{sanitizeForSharing(example.input).output}</span>
          </Code>,
        ])}
      />
      <P>
        What stays visible is deliberate: the field name, the scheme word of an <Code>Authorization</Code> header, the
        user name in <Code>curl -u</Code> and in a URL, the host, the option name. A <Code>Cookie</Code> header and a
        webhook URL are replaced whole, because every part of them can be the credential.
      </P>
      <P>
        Provider formats are matched by their fixed prefix, wherever they appear in the text, and each has
        its own badge: {providerBadges.join(', ')}. A private key block (PEM, OpenSSH or PGP) is replaced from its BEGIN
        line to its END line, and to the end of the text if the END line is missing.
      </P>

      <GuideHeading>How the field name decides</GuideHeading>
      <P>
        For <Code>NAME=value</Code>, <Code>name: value</Code> and JSON pairs, the tool looks at the name, not the value.
        A name is treated as sensitive when one of its parts is <Code>password</Code>, <Code>passwd</Code>,{' '}
        <Code>pwd</Code>, <Code>passphrase</Code>, <Code>secret</Code>, <Code>token</Code>, <Code>api key</Code>,{' '}
        <Code>access key</Code>, <Code>private key</Code> or <Code>client secret</Code>, or when it ends in{' '}
        <Code>key</Code>, <Code>password</Code> or <Code>_pass</Code>. That rule is simple enough to predict, and it is
        wrong in both directions:
      </P>
      <GuideTable
        caption="Field names and what the sanitizer does with them"
        head={['Line', 'Result', 'Why']}
        rows={nameExamples.map((example) => [
          <Code key="in">
            <span className="break-all">{example.input}</span>
          </Code>,
          verdictLabel[example.verdict],
          example.note,
        ])}
      />
      <P>
        The same name rule applies behind <Code>export</Code>, a Dockerfile <Code>ENV</Code> or <Code>ARG</Code>,{' '}
        <Code>set</Code> in a Windows batch file and <Code>$env:</Code> in PowerShell. It also applies to the two-line
        form used by Kubernetes manifests, where the name and the value are separate fields:
      </P>
      <CodeBlock
        label="Kubernetes env entry, before and after"
        code={`${k8sExample}\n\n${sanitizeForSharing(k8sExample).output}`}
      />
      <P>
        Only a <Code>value:</Code> line directly under the <Code>name:</Code> line is read this way. A manifest that
        uses <Code>valueFrom</Code> with a <Code>secretKeyRef</Code> holds no secret to begin with, although its{' '}
        <Code>key: password</Code> line will be masked because the field is called <Code>key</Code>.
      </P>

      <GuideHeading>Shapes the tool does not read</GuideHeading>
      <P>Each of these lines comes back exactly as it went in, with no badge:</P>
      <GuideTable
        caption="Inputs the sanitizer returns unchanged"
        head={['Input', 'Why it is not masked']}
        rows={unreadShapes.map((shape) => [
          <Code key="in">
            <span className="break-all">{shape.input}</span>
          </Code>,
          shape.why,
        ])}
      />
      <P>
        Screenshots, attachments and the text around the snippet in your message are outside the tool altogether. So
        is anything already sent: if a live credential reached a ticket, a chat or a commit, masking a later copy
        changes nothing, and the credential has to be{' '}
        <Link className={linkClass} href="/blog/environment-variable-leaks-security-risks">
          revoked and replaced
        </Link>
        .
      </P>

      <GuideHeading>Reviewing the draft</GuideHeading>
      <ol className="mb-4 list-decimal space-y-2 pl-6 text-base leading-7">
        <li>
          Count before you read. If you pasted a file with five credentials and the badges add up to three, find the
          other two first.
        </li>
        <li>
          Start with the lines that have no <Code>[REDACTED]</Code> in them. That is where most missed values are:
          custom names, commented-out assignments, short options such as <Code>-p</Code>, secrets written in a
          sentence.
        </li>
        <li>
          Look at what sits next to each marker. User names, host names, paths, account IDs and comments are kept on
          purpose. Replace the ones the recipient does not need with invented values.
        </li>
        <li>
          Check that the draft still shows the problem. If a masked value was harmless and the reader needs it, such as
          a column name under <Code>PRIMARY_KEY</Code>, type it back in by hand.
        </li>
        <li>
          Paste the finished draft into the tool once more. The tool is built to report nothing on its own output,
          so a badge on the second pass usually means a real value came back in while you were editing.
        </li>
      </ol>
      <P>
        For a longer walkthrough that ends with a committed <Code>.env.example</Code> file, see{' '}
        <Link className={linkClass} href="/blog/how-to-sanitize-env-files-before-sharing">
          How to sanitize .env files before sharing
        </Link>
        . To run redaction on files before a coding agent reads them, the{' '}
        <Link className={linkClass} href="/agents">
          local MCP server
        </Link>{' '}
        is built from the same library; a published release contains the rules that existed when it was cut.
      </P>
    </Guide>
  );
}
