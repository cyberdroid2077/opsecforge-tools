import Link from 'next/link';
import { JSON_GUIDE_ERRORS, JSON_GUIDE_PRECISION as precision } from '@/lib/tool-guide-examples';
import { formatJson, jsonErrorExcerpt, JsonSyntaxError, minifyJson } from '@/lib/json-format';
import { Code, CodeBlock, Faq, Guide, GuideHeading, GuideTable, P, Sources } from './GuideKit';

const linkClass = 'text-emerald-400 underline hover:text-emerald-300';

/** Runs the formatter on input that is known to be invalid and returns the error it throws. */
function errorFor(input: string): JsonSyntaxError {
  try {
    formatJson(input, 0);
  } catch (error) {
    if (error instanceof JsonSyntaxError) {
      return error;
    }
    throw error;
  }
  throw new Error(`JSON guide example is valid JSON, so it has no error to show: ${input}`);
}

const where = (error: JsonSyntaxError) => `Line ${error.line}, column ${error.column}: ${error.message}`;

const UNCLOSED_INPUT = '{\n  "a": [1,\n    2';
const unclosed = errorFor(UNCLOSED_INPUT);

const LINES_INPUT = '{"a":1}\n{"b":2}';
const lines = errorFor(LINES_INPUT);

const DUPLICATE_INPUT = '{\n  "user": "ana",\n  "role": "viewer",\n  "role": "admin"\n}';
const duplicate = formatJson(DUPLICATE_INPUT, 2).duplicateKeys[0];

const NUMBER_LITERALS = ['9007199254740991', '9007199254740993', '12345678901234567890', '1e400', '1e-400', '1.0', '10.50', '1e2', '0.1'];
const numberRows = NUMBER_LITERALS.map((literal) => {
  const flagged = formatJson(`[${literal}]`, 0).inexactNumbers[0];
  return [
    <Code key={literal}>{literal}</Code>,
    flagged ? <Code key="r">{flagged.readAs}</Code> : 'same value',
    flagged ? 'Yes' : 'No',
  ];
});

export default function JsonBeautifierGuide() {
  return (
    <Guide id="json-guide">
      <GuideHeading>Errors this tool reports, and the fix</GuideHeading>
      <P>
        The tool checks the text against RFC 8259 with its own parser instead of handing it to the browser. Apart from a
        leading byte order mark, it accepts the same documents as JavaScript&apos;s <Code>JSON.parse</Code>; the
        repository&apos;s tests compare the two on a hand-written corpus and on 5,000 seeded random mutations. What
        differs is the wording: every message below says what is wrong and where, and the same text appears in every
        browser. Each row is an input you can paste to see it.
      </P>
      <GuideTable
        caption="Common JSON mistakes, with the message and fix this tool shows"
        head={['Mistake', 'Input', 'Message', 'Fix']}
        rows={JSON_GUIDE_ERRORS.map((row) => {
          const error = errorFor(row.input);
          return [row.mistake, <Code key={row.input}>{row.input}</Code>, where(error), error.hint ?? ''];
        })}
      />
      <P>
        Lines and columns start at 1. A line ends at a line feed, a carriage return plus line feed, or a lone carriage
        return. The column counts UTF-16 code units from the start of the line, so a tab is one column and an emoji is
        two. A leading byte order mark is removed before counting. For input that ends early, the message names the
        line of the bracket that was never closed:
      </P>
      <CodeBlock label="Input" code={UNCLOSED_INPUT} />
      <CodeBlock
        label="What the tool shows"
        code={`${where(unclosed)}\n${unclosed.hint ?? ''}\n\n${jsonErrorExcerpt(UNCLOSED_INPUT, unclosed)}`}
      />

      <GuideHeading>What formatting changes, and what it leaves alone</GuideHeading>
      <P>
        Beautify and Minify change only the white space between tokens. Every string and number is copied exactly as it
        was written, members stay in their original order, and a repeated key stays repeated. The common shortcut,{' '}
        <Code>JSON.stringify(JSON.parse(text))</Code>, does none of that, because it turns the document into
        JavaScript values first. Here is one input run both ways:
      </P>
      <CodeBlock label="Input" code={precision.input} />
      <CodeBlock label="This tool, Minify" code={minifyJson(precision.input)} />
      <CodeBlock label="JSON.stringify(JSON.parse(input))" code={JSON.stringify(JSON.parse(precision.input))} />
      <GuideTable
        caption="What JSON.parse then JSON.stringify changes in that input"
        head={['Part of the input', 'This tool writes', 'JSON.parse + JSON.stringify writes', 'Why']}
        rows={[
          [<Code key="a">1e400</Code>, <Code key="b">1e400</Code>, <Code key="c">null</Code>, 'JSON.parse reads it as Infinity, and JSON.stringify writes Infinity as null. The value is gone and nothing says so.'],
          [<Code key="d">12345678901234567890</Code>, <Code key="e">12345678901234567890</Code>, <Code key="f">12345678901234567000</Code>, 'Not representable as a double; the nearest double prints with different digits.'],
          [<Code key="g">10.50</Code>, <Code key="h">10.50</Code>, <Code key="i">10.5</Code>, 'Same value, different text. It matters if you diff, hash or sign the text.'],
          [<Code key="j">&quot;b&quot;, &quot;2&quot;, &quot;1&quot;</Code>, 'order kept', <Code key="k">&quot;1&quot;, &quot;2&quot;, &quot;b&quot;</Code>, 'JavaScript objects list integer-like keys first, in ascending order.'],
          [<Code key="l">&quot;n&quot;: 1, &quot;n&quot;: 2</Code>, 'both kept, second one flagged', <Code key="m">&quot;n&quot;: 2</Code>, 'The first member is dropped.'],
          [<Code key="n">{'"\\u00e9"'}</Code>, <Code key="o">{'"\\u00e9"'}</Code>, <Code key="p">&quot;é&quot;</Code>, 'Same character, different bytes.'],
        ]}
      />
      <P>
        Formatting a document does not make it safe to read as numbers. If you load the output with{' '}
        <Code>JSON.parse</Code>, the rounding happens at that point; the tool&apos;s job is to show you which numbers
        that affects.
      </P>

      <GuideHeading>Numbers JavaScript cannot hold exactly</GuideHeading>
      <P>
        JavaScript reads every JSON number as an IEEE 754 double. Integers are exact up to 2<sup>53</sup> − 1,
        which is <Code>9007199254740991</Code> (<Code>Number.MAX_SAFE_INTEGER</Code>); past it, neighbouring integers
        share a double. RFC 8259 section 6 says the same thing from the format&apos;s side: software that handles
        doubles can interoperate, and &ldquo;numbers that are integers and are in the range [-(2**53)+1, (2**53)-1] are
        interoperable in the sense that implementations will agree exactly on their numeric values.&rdquo; It also
        warns that a number such as <Code>1E400</Code> or <Code>3.141592653589793238462643383279</Code> &ldquo;may
        indicate potential interoperability problems.&rdquo;
      </P>
      <P>
        After formatting, the amber &ldquo;Number precision&rdquo; box lists numbers whose value would change if
        JavaScript read the literal and wrote it back (the digits differ, or the value is infinite). Numbers that only
        look different, such as <Code>1.0</Code>, <Code>10.50</Code> and <Code>1e2</Code>, are not listed. Digits inside
        strings are never listed.
      </P>
      <GuideTable
        caption="Which number literals are flagged"
        head={['Literal', 'JavaScript reads it as', 'Flagged']}
        rows={numberRows}
      />
      <P>
        MDN makes the same point about <Code>JSON.parse</Code>: numbers have already been converted to JavaScript numbers
        and may lose precision, and one way around it is to transfer large numbers as strings. If an id must keep every
        digit (database ids, snowflake ids), ask the producer to send it as a string.
      </P>

      <GuideHeading>Duplicate keys</GuideHeading>
      <P>
        RFC 8259 section 4 says: &ldquo;The names within an object SHOULD be unique.&rdquo; It continues: &ldquo;When the
        names within an object are not unique, the behavior of software that receives such an object is
        unpredictable. Many implementations report the last name/value pair only. Other implementations report an error
        or fail to parse the object, and some implementations report all of the name/value pairs, including
        duplicates.&rdquo; The tool keeps every member and lists the second and later occurrences, with a path, the line
        of the repeat and the line of the first use:
      </P>
      <CodeBlock label="Input" code={DUPLICATE_INPUT} />
      <CodeBlock
        label="Notice shown after formatting"
        code={`${duplicate.path} on line ${duplicate.line} (first on line ${duplicate.firstLine})`}
      />
      <P>
        In Node.js 22, <Code>JSON.parse</Code> of that document gives{' '}
        <Code>{`role: "${JSON.parse(DUPLICATE_INPUT).role}"`}</Code>, and the Python documentation says{' '}
        <Code>json.loads</Code> ignores all but the last pair as well. A consumer that stops at the first pair, or
        rejects the document, would see something else. Whether that matters depends on who reads the payload, but a
        repeated key is worth a look before you trust either reading.
      </P>

      <GuideHeading>Formatted JSON is not the signed bytes</GuideHeading>
      <P>
        Reformatting produces different text from what was sent, even when no value changed. A webhook signature is
        computed over the bytes the sender transmitted, so verify the signature against the raw request body, not
        against a pretty-printed copy; Stripe&apos;s documentation, for one, says that any manipulation of the raw body
        causes verification to fail. The <Link href="/tools/webhook-debugger" className={linkClass}>Webhook Signature Verifier</Link>{' '}
        shows this with a worked example.
      </P>

      <GuideHeading>The same job on the command line</GuideHeading>
      <CodeBlock
        label="jq and Python"
        code={`echo '{"a":1,"b":[2,3]}' | jq .                 # 2-space indent
echo '{"a":1,"b":[2,3]}' | python3 -m json.tool  # 4-space indent by default
python3 -m json.tool --indent 2 data.json`}
      />
      <CodeBlock
        label="JavaScript (rewrites numbers, order and duplicates as described above)"
        code={`JSON.stringify(JSON.parse(text), null, 2)   // beautify
JSON.stringify(JSON.parse(text))            // minify`}
      />
      <P>
        The command-line tools also differ from each other. These are measurements from one machine on 2026-12-08, run
        with Python 3.12.3 and jq 1.7 on the same file:
      </P>
      <CodeBlock label="Input file" code={'{"a":1,"a":2,"b":1.0,"c":10.50,"d":1e400,"e":12345678901234567890,"f":1e2}'} />
      <CodeBlock
        label="python3 -m json.tool (Python 3.12.3)"
        code={`{
    "a": 2,
    "b": 1.0,
    "c": 10.5,
    "d": Infinity,
    "e": 12345678901234567890,
    "f": 100.0
}`}
      />
      <CodeBlock
        label="jq . (jq 1.7)"
        code={`{
  "a": 2,
  "b": 1.0,
  "c": 10.50,
  "d": 1E+400,
  "e": 12345678901234567890,
  "f": 1E+2
}`}
      />
      <P>
        Both dropped the first <Code>a</Code>. Python rewrote <Code>10.50</Code> and <Code>1e2</Code> and printed{' '}
        <Code>Infinity</Code> for <Code>1e400</Code>, which is not valid JSON. jq printed the literals it had not
        modified as written (its manual says a number that is never mutated is printed in its original literal form,
        even when a double would lose digits) but spelled <Code>1e2</Code> as <Code>1E+2</Code>. Neither is a lossless
        formatter for every input; use the tool above when the original text matters.
      </P>

      <Faq
        items={[
          {
            q: 'Is my JSON uploaded?',
            a: 'No. The text is parsed and formatted by JavaScript running in this tab, and the tool does not send it to a processing backend. The page still loads site resources and aggregate analytics, which do not receive what you paste.',
          },
          {
            q: 'Does key order change?',
            a: 'No. Members are written in the order they appear, including integer-like keys such as "1" and "2" that a JavaScript object would move to the front. Duplicate keys are kept as well and reported.',
          },
          {
            q: 'Why is my file rejected when it works in my editor?',
            a: (
              <>
                Editors often accept supersets. VS Code&apos;s JSON with Comments mode allows <Code>//</Code> and{' '}
                <Code>/* */</Code> comments and trailing commas, and JSON5 also allows single-quoted strings and
                unquoted keys. RFC 8259 JSON allows none of these, so the tool reports them with the line, the column and
                what to delete or quote.
              </>
            ),
          },
          {
            q: 'Can it format NDJSON or JSON Lines?',
            a: (
              <>
                Not as one document. JSON Lines puts one complete JSON value on each line, so the whole file is not a
                single JSON text. Pasting{' '}
                <Code>{LINES_INPUT.replace('\n', '⏎')}</Code> gives <Code>{where(lines)}</Code>. Paste one line at a
                time, or join the lines with commas inside <Code>[ ]</Code>.
              </>
            ),
          },
          {
            q: 'What happens to a byte order mark?',
            a: 'A leading U+FEFF is removed and the tool says so. RFC 8259 section 8.1 forbids adding one when sending JSON but allows parsers to ignore it, and JSON.parse in Node.js 22 rejects it. A U+FEFF anywhere else in the text is reported as an error.',
          },
        ]}
      />

      <Sources
        links={[
          { href: 'https://www.rfc-editor.org/rfc/rfc8259.html', label: 'RFC 8259: The JavaScript Object Notation (JSON) Data Interchange Format' },
          { href: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse', label: 'MDN: JSON.parse()' },
          { href: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify', label: 'MDN: JSON.stringify()' },
          { href: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/MAX_SAFE_INTEGER', label: 'MDN: Number.MAX_SAFE_INTEGER' },
          { href: 'https://tc39.es/ecma262/#sec-ordinaryownpropertykeys', label: 'ECMAScript: OrdinaryOwnPropertyKeys (property order of objects)' },
          { href: 'https://docs.python.org/3/library/json.html', label: 'Python documentation: json (repeated names within an object)' },
          { href: 'https://jqlang.org/manual/', label: 'jq manual: number literals' },
          { href: 'https://docs.stripe.com/webhooks', label: 'Stripe Docs: Webhooks (do not manipulate the raw body)' },
          { href: 'https://jsonlines.org/', label: 'JSON Lines format' },
          { href: 'https://json5.org/', label: 'JSON5' },
          { href: 'https://code.visualstudio.com/docs/languages/json', label: 'VS Code: JSON with Comments' },
        ]}
      />
    </Guide>
  );
}
