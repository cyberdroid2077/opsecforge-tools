import {
  WEBHOOK_BASE64_EXAMPLE as base64,
  WEBHOOK_GITHUB_VECTOR as github,
  WEBHOOK_LINE_ENDINGS_EXAMPLE as lines,
  WEBHOOK_REFORMAT_EXAMPLE as reformat,
  WEBHOOK_STRIPE_EXAMPLE as stripe,
} from '@/lib/tool-guide-examples';
import { applyLineEndings } from '@/lib/webhook-verifier';
import { Code, CodeBlock, Guide, GuideHeading, GuideTable, P, Sources } from './GuideKit';

export default function WebhookDebuggerGuide() {
  return (
    <Guide id="webhook-guide">
      <GuideHeading>Reproduce GitHub&apos;s official test vector</GuideHeading>
      <P>
        GitHub publishes a secret, a payload and the signature that HMAC-SHA256 must produce for them. Click{' '}
        <strong className="text-slate-200">Load GitHub test vector</strong>{' '}
        above, or enter the values yourself with the
        GitHub provider selected, then press Verify. The result should read &quot;Supplied GitHub values match&quot;.
      </P>
      <GuideTable
        caption="GitHub test vector"
        head={['Field', 'Value']}
        rows={[
          ['Signing secret', <Code key="s">{github.secret}</Code>],
          ['Raw body (13 bytes, no newline)', <Code key="p">{github.payload}</Code>],
          ['X-Hub-Signature-256', <Code key="h"><span className="break-all">{github.header}</span></Code>],
        ]}
      />
      <P>
        Now change one thing. Make the body <Code>Hello, World?</Code>, add a newline after the exclamation mark, or change a
        letter of the secret, and the check reports a mismatch. HMAC offers no partial match: one different byte gives an
        unrelated digest.
      </P>

      <GuideHeading>Why the right secret still fails</GuideHeading>
      <P>
        The most common cause is that the bytes you verify are not the bytes the sender signed. Take the body{' '}
        <Code>{reformat.original}</Code> signed with the synthetic secret <Code>{reformat.secret}</Code>. Choose Generic
        HMAC, HMAC-SHA256, and paste the first digest below as the expected value. Only the original body matches:
      </P>
      <GuideTable
        caption="HMAC-SHA256 of three versions of the same body"
        head={['Body', 'Digest']}
        rows={[
          [<Code key="a">{reformat.original}</Code>, <Code key="ad"><span className="break-all">{reformat.originalDigest}</span></Code>],
          [<span key="b">After <Code>JSON.stringify(JSON.parse(body))</Code>: <Code>{reformat.reserialized}</Code></span>, <Code key="bd"><span className="break-all">{reformat.reserializedDigest}</span></Code>],
          ['Original plus a trailing newline', <Code key="cd"><span className="break-all">{reformat.trailingNewlineDigest}</span></Code>],
        ]}
      />
      <GuideTable
        caption="Troubleshooting checklist"
        head={['Symptom', 'Likely cause', 'What to check']}
        rows={[
          ['Mismatch on every request', 'Body was parsed and re-serialized, or decoded by middleware', 'Capture the raw bytes before any JSON parser runs. Stripe states that any manipulation of the raw body makes verification fail.'],
          ['Mismatch on some requests', 'Non-ASCII characters or line endings changed', 'Treat the payload as UTF-8 bytes end to end; GitHub notes payloads can contain Unicode.'],
          ['GitHub header rejected', 'Missing prefix or legacy header', 'Use the full sha256=… value from X-Hub-Signature-256, not the older SHA-1 X-Hub-Signature.'],
          ['Stripe signature matches but is flagged', 'Timestamp outside tolerance', 'Stripe libraries default to 5 minutes; check the server clock with NTP and never set the tolerance to 0.'],
          ['Stripe never matches', 'Wrong secret', 'Use the signing secret (starts with whsec_) of the endpoint that received the event; Stripe generates a different one for each endpoint. It is not an API key.'],
          ['The signature header is Base64, not hex', 'The provider sends the digest as Base64 (Shopify does)', 'Choose Generic HMAC and paste the Base64 value as it is. The tool accepts hex, Base64 and Base64url, with or without padding, and the digest length must fit the selected algorithm.'],
          ['Multi-line body never matches, the signature is valid', 'The provider signed CRLF line endings and the body box turned them into LF', 'Select CRLF under the body box. The byte count under the box shows what is checked. The mismatch output also names the CRLF variant when it is the one that matches.'],
        ]}
      />

      <GuideHeading>Reading the output when the signature does not match</GuideHeading>
      <P>
        On a mismatch the result box shows <strong className="text-slate-200">Computed from the pasted body and secret</strong>:
        the digest the tool calculated from the body in the box and the secret you entered (hex and Base64 for Generic
        HMAC, the full <Code>sha256=…</Code> header for GitHub, the <Code>v1</Code> value for the header&apos;s{' '}
        <Code>t=</Code> timestamp for Stripe). If the secret is right and this value differs from the one the provider
        sent, the bytes differ. The tool then tries the common changes to a body and lists the ones that would make the
        signature match: a trailing newline removed or added, LF and CRLF swapped, a leading byte order mark removed, and
        the JSON re-serialized as compact or 2-space indented. It reports whitespace or quotes around the secret and, for
        Stripe, a secret that looks like an API key or does not start with <Code>whsec_</Code>.
      </P>
      <P>
        Using the example above, paste the original body followed by one newline, choose Generic HMAC and HMAC-SHA256, and
        use the first digest as the expected value:
      </P>
      <GuideTable
        caption="What the mismatch output shows for two pasted bodies"
        head={['Pasted body', 'Computed value', 'Variant that matches the expected digest']}
        rows={[
          [<span key="a">Original plus a trailing newline</span>, <Code key="ad"><span className="break-all">{reformat.trailingNewlineDigest}</span></Code>, 'without the trailing newline'],
          [<span key="b"><Code>{reformat.reserialized}</Code></span>, <Code key="bd"><span className="break-all">{reformat.reserializedDigest}</span></Code>, 'None listed'],
        ]}
      />
      <P>
        The first case names the change to undo. The second lists nothing, because the original body has spaces after the
        colon and the comma, and the tool only tries compact and 2-space JSON. When no variant matches, the usual cause is
        still a body that was parsed and re-serialized before it reached you; capture the raw bytes at the receiver. A
        listed variant tells you which bytes were signed. It does not tell you anything about who sent them.
      </P>
      <P>
        The computed value is a valid signature for that body and secret. Do not paste it into a ticket or chat if the
        secret is still in use.
      </P>

      <GuideHeading>Base64 digests, as Shopify sends them</GuideHeading>
      <P>
        Shopify&apos;s documentation says each HTTPS delivery includes &quot;a base64-encoded HMAC signature in the
        X-Shopify-Hmac-SHA256 header&quot;, generated using the app&apos;s client secret and the raw request body, and that
        manual verification computes HMAC-SHA256 of the raw request body with the client secret as the key. The header is
        therefore the same 32-byte digest that GitHub writes in hex, only encoded differently. The synthetic values below
        show both spellings of one digest:
      </P>
      <GuideTable
        caption="One HMAC-SHA256 digest written as hex and as Base64"
        head={['Field', 'Value']}
        rows={[
          ['Client secret (synthetic)', <Code key="s">{base64.secret}</Code>],
          ['Raw body', <Code key="p">{base64.payload}</Code>],
          ['Digest, hex (64 characters)', <Code key="h"><span className="break-all">{base64.hexDigest}</span></Code>],
          ['Digest, Base64 (44 characters)', <Code key="b"><span className="break-all">{base64.base64Digest}</span></Code>],
        ]}
      />
      <P>
        Select Generic HMAC and HMAC-SHA256, paste the Base64 value as the expected digest, and the check matches. So does
        the hex value. Base64url (<Code>-</Code> and <Code>_</Code> in place of <Code>+</Code> and <Code>/</Code>) and a
        value without the trailing <Code>=</Code> are accepted too. A value that is neither is rejected with the lengths
        the selected algorithm expects. If its length belongs to another algorithm, for example 40 hexadecimal characters
        with HMAC-SHA256 selected, the message says it is the length of an HMAC-SHA1 digest.
      </P>

      <GuideHeading>Line endings in the body box</GuideHeading>
      <P>
        A body signed with CRLF (<Code>\r\n</Code>) line endings cannot be pasted into a browser textarea unchanged. The
        HTML standard defines the textarea&apos;s API value, the one returned by its <Code>value</Code> property, as
        &quot;normalized so that line breaks use U+000A LINE FEED (LF) characters&quot;. The tool reads that value, so the
        CRLF bytes the provider signed are not what it would check. The synthetic body below has two lines. Its digest
        depends on the line ending:
      </P>
      <CodeBlock label="Body (two lines)" code={lines.payload} />
      <GuideTable
        caption="HMAC-SHA256 of the two-line body with LF and with CRLF"
        head={['Line ending', 'Bytes', 'Digest']}
        rows={[
          ['LF', String(lines.payload.length), <Code key="lf"><span className="break-all">{lines.lfDigest}</span></Code>],
          ['CRLF', String(applyLineEndings(lines.payload, 'crlf').length), <Code key="crlf"><span className="break-all">{lines.crlfDigest}</span></Code>],
        ]}
      />
      <P>
        To try it, enter the secret <Code>{lines.secret}</Code>, paste the two lines, choose Generic HMAC and HMAC-SHA256,
        and paste the CRLF digest as the expected value. With the default <strong className="text-slate-200">LF (as shown)</strong>{' '}
        the result is a mismatch, and the output lists &quot;with LF line endings converted to CRLF&quot; as a variant that
        matches. Select <strong className="text-slate-200">CRLF</strong> and verify again: every line break is converted
        back to CRLF before the check, and the result matches. The byte count under the box changes accordingly. Choose
        CRLF only when the provider actually sent CRLF; if the signature still fails, set it back to LF.
      </P>

      <GuideHeading>A Stripe-style header to try</GuideHeading>
      <P>
        Stripe signs <Code>timestamp.rawBody</Code> with HMAC-SHA256 and sends it in{' '}
        <Code>Stripe-Signature</Code> as <Code>t=…,v1=…</Code>. This synthetic example uses the secret{' '}
        <Code>{stripe.secret}</Code> and the body <Code>{stripe.payload}</Code>. Select Stripe and paste:
      </P>
      <CodeBlock label="Stripe-Signature (synthetic)" code={stripe.header} />
      <P>
        Because the timestamp is from November 2023 and the check uses your device clock, the tool answers
        &quot;Signature matches, timestamp outside tolerance&quot;. That confirms the HMAC while still rejecting a stale
        request. The tool also checks every <Code>v1</Code> value, which matters while a secret is being rotated.
      </P>

      <GuideHeading>Verify in your own code</GuideHeading>
      <CodeBlock
        label="Node.js"
        code={`const crypto = require('node:crypto');

function verifyGitHub(rawBody, signatureHeader, secret) {
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
// verifyGitHub(Buffer.from('Hello, World!'), header, "It's a Secret to Everybody") -> true`}
      />
      <CodeBlock
        label="Python"
        code={`import hmac, hashlib

def verify_github(raw_body: bytes, signature_header: str, secret: str) -> bool:
    expected = "sha256=" + hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_header)
# verify_github(b"Hello, World!", header, "It's a Secret to Everybody") -> True`}
      />
      <P>
        Both functions return false for the body with a trailing newline. They use constant-time comparison, as GitHub
        recommends, rather than <Code>==</Code>. For Stripe in production, prefer its official libraries, which also handle
        the timestamp tolerance.
      </P>

      <Sources
        links={[
          { href: 'https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries', label: 'GitHub Docs: Validating webhook deliveries (includes the test vector)' },
          { href: 'https://docs.stripe.com/webhooks#verify-manually', label: 'Stripe Docs: Verify webhook signatures' },
          { href: 'https://shopify.dev/docs/apps/build/webhooks/verify-deliveries', label: 'Shopify Docs: Verify webhook deliveries (Base64 HMAC in X-Shopify-Hmac-SHA256)' },
          { href: 'https://html.spec.whatwg.org/multipage/form-elements.html#the-textarea-element', label: 'HTML Standard: the textarea element (API value normalization)' },
        ]}
      />
    </Guide>
  );
}
