/*
 * Inputs for the guide under the Safe-to-Share Sanitizer
 * (components/tool-content/EnvSanitizerGuide.tsx).
 *
 * The guide never stores an expected output: it runs sanitizeForSharing on
 * these inputs when the page is rendered, so what it prints is what the tool
 * does. lib/sanitizer-guide-examples.test.ts pins the statements the prose
 * makes about them (which badge appears, which lines stay unchanged).
 *
 * Every value is invented. Strings that look like provider tokens are joined
 * from pieces so that no complete token-shaped literal sits in the repository.
 */

const join = (...parts: string[]) => parts.join('');

/** A pasted incident note: one log line, a request, three environment values, a cURL retry, a JSON config. */
export const SANITIZER_TICKET_EXAMPLE = [
  '2026-12-05T09:14:02Z ERROR payments: charge failed for acct_demo_4821 (jane@example.test)',
  '  request: POST https://api.example.test/v1/charges?api_key=demoQueryKey0001&amount=1200',
  '  header: Authorization: Bearer demo.bearer.token-0002',
  `  env: STRIPE_KEY=${join('sk_', 'test_', 'a1b2c3d4', 'e5f6a7b8', 'c9d0e1f2')}`,
  '  env: DATABASE_URL=postgresql://billing:demo-db-pass@db-internal.example.test:5432/billing',
  '  env: SESSION_SIGNER=demo-signer-0003',
  '  retry: curl -u svc-billing:demo-pass-0004 -H "X-Api-Key: demo-header-key-0005" https://api.example.test/v1/charges',
  '  config: {"clientSecret": "demo-client-secret-0006", "publicKey": "pk-demo-0007", "region": "ca-central-1"}',
].join('\n');

/** Text that is still in the redacted draft of the ticket example and that a reviewer has to judge. */
export const SANITIZER_TICKET_LEFTOVERS = [
  { text: 'acct_demo_4821', what: 'a customer account ID' },
  { text: 'jane@example.test', what: 'an email address' },
  { text: 'db-internal.example.test:5432', what: 'an internal host name and port' },
  { text: 'postgresql://billing:', what: 'the database user name' },
  { text: 'svc-billing', what: 'a service account name' },
  { text: 'SESSION_SIGNER=demo-signer-0003', what: 'a signing value under a name the tool does not recognize' },
] as const;

/** One small input per badge the tool can show. `kind` is the badge text. */
export const SANITIZER_BADGE_EXAMPLES = [
  { kind: 'Sensitive named field', input: 'PGPASSWORD="demo-pass"  # staging' },
  { kind: 'Sensitive named field', input: '{"name": "API_TOKEN", "value": "demo-token"}' },
  { kind: 'Authorization credential', input: 'Authorization: Token demo-token-0001' },
  { kind: 'API key header', input: 'curl -H "X-Api-Key: demo-key-0001" https://api.example.test' },
  { kind: 'Cookie header', input: 'Cookie: sid=demo-session; theme=dark' },
  { kind: 'cURL user credential', input: 'curl -u deploy:demo-pass https://ci.example.test' },
  { kind: 'Command-line credential', input: 'psql --password demo-pass --host db.example.test' },
  { kind: 'Sensitive query parameter', input: 'https://api.example.test/v1?token=demo-token&page=2' },
  { kind: 'URL credential', input: 'redis://:demo-pass@cache.example.test:6379/0' },
  { kind: 'Connection string password', input: 'Server=db.example.test;User Id=app;Password=demo-pass;Encrypt=true' },
  { kind: 'GitHub token', input: join('ghp_', 'demodemodemo', 'demodemodemo', 'demodemodemo') },
  { kind: 'JWT-like token', input: join('eyJ', 'hbGciOiJIUzI1NiJ9', '.eyJ', 'zdWIiOiJkZW1vIn0', '.', 'ZGVtby1zaWduYXR1cmU') },
] as const;

/** A Kubernetes container env list: the name and the value are separate fields on adjacent lines. */
export const SANITIZER_K8S_EXAMPLE = ['env:', '  - name: DB_PASSWORD', '    value: demo-pass', '  - name: LOG_LEVEL', '    value: debug'].join('\n');

/** Provider formats matched by their fixed prefix, as the page lists them. The test checks the list against the badges. */
export const SANITIZER_PROVIDER_BADGES = [
  'AWS access key ID',
  'Stripe secret key',
  'Stripe restricted key or webhook secret',
  'GitHub token',
  'GitHub fine-grained token',
  'GitLab token',
  'Slack token',
  'Slack webhook URL',
  'Discord webhook URL',
  'OpenAI API key',
  'Anthropic API key',
  'Google API key',
  'SendGrid API key',
  'npm access token',
  'Hugging Face token',
  'PyPI API token',
] as const;

export type SanitizerNameVerdict = 'masked' | 'masked-benign' | 'skipped-by-design' | 'missed';

/** Lines that show how the name of a field decides the outcome. */
export const SANITIZER_NAME_EXAMPLES: ReadonlyArray<{ input: string; verdict: SanitizerNameVerdict; note: string }> = [
  { input: 'DB_PASSWORD=demo-pass', verdict: 'masked', note: 'The name contains "password".' },
  { input: 'SMTP_PASS=demo-pass', verdict: 'masked', note: 'The name ends in "_pass".' },
  { input: 'clientSecret: demo-secret', verdict: 'masked', note: 'camelCase is split first, so this reads as client_secret.' },
  { input: 'SIGNING_KEY=demo-key', verdict: 'masked', note: 'Any name that ends in "key".' },
  { input: 'PRIMARY_KEY=order_id', verdict: 'masked-benign', note: 'Also ends in "key". A column name is not a secret, but the tool cannot tell.' },
  { input: 'PASSWORD_MIN_LENGTH=12', verdict: 'masked-benign', note: 'A policy setting that happens to contain "password".' },
  { input: 'API_KEY=${API_KEY}', verdict: 'masked-benign', note: 'A reference to a variable, not a value. It is masked all the same.' },
  { input: 'PUBLIC_KEY=demo-public-value', verdict: 'skipped-by-design', note: 'Public keys are meant to be shared.' },
  { input: 'KEY_ID=demo-key-id', verdict: 'skipped-by-design', note: 'Key IDs, names and types identify a key without being one.' },
  { input: 'TOKEN_URL=https://auth.example.test/token', verdict: 'skipped-by-design', note: 'Token endpoints, types, lifetimes and limits.' },
  { input: 'MAX_TOKENS=4096', verdict: 'skipped-by-design', note: 'The plural "tokens" is a count, not a credential.' },
  { input: 'SESSION_SIGNER=demo-signer', verdict: 'missed', note: 'None of the listed words appear in the name.' },
  { input: 'AUTH=demo-user:demo-pass', verdict: 'missed', note: '"auth" and "credentials" on their own are not in the list.' },
  { input: 'SENTRY_DSN=https://demo0public0key@o0.ingest.example.test/42', verdict: 'missed', note: 'The key sits where a URL user name goes, with no colon and password after it.' },
];

/** Shapes the tool does not read at all: each of these comes back unchanged. */
export const SANITIZER_UNREAD_SHAPES: ReadonlyArray<{ input: string; why: string }> = [
  { input: '# DB_PASSWORD=old-demo-pass', why: 'A commented-out assignment. The line starts with #, not with a name.' },
  { input: 'docker login -u demo -p demo-pass', why: 'A short option. -p means password here, port in ssh and publish in docker run.' },
  { input: '<password>demo-pass</password>', why: 'XML or HTML elements. Only name=value, name: value and JSON pairs are read.' },
  { input: 'The staging password is demo-pass, same as before.', why: 'A secret mentioned in a sentence.' },
  { input: 'curl -H "Private-Token: demo-token" https://git.example.test', why: 'A header the tool has no rule for, in the middle of a line. At the start of a line the same header is masked as a named field.' },
  { input: 'DB_HOST: ZGVtby1wYXNz', why: 'An encoded value under an ordinary name. Base64 is not decoded and inspected.' },
  { input: '10.20.30.40 jane@example.test +1 555 0100', why: 'Personal and network data. The tool looks for credentials only.' },
];
