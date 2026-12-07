---
title: "Environment Variable Leaks: How Secrets Escape and What to Do"
date: "2026-04-03"
updated: "2026-11-16"
description: "Leaked a .env file? See which values need rotating and where to revoke each one at the issuer, then find every copy and fix the leak path."
author: "OpsecForge Security Team"
category: "Application Security"
tags: ["environment-variables", "secrets-management", "credential-leaks", "devsecops", "incident-response"]
source_reviewed: "2026-11-16"
primary_source: "https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html"
---

# Environment Variable Leaks: How Secrets Escape and What to Do

<div class="mb-8 inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-bold tracking-widest text-red-400 uppercase">
  CREDENTIAL EXPOSURE
</div>

If a `.env` file with real credentials was committed, published, pasted, or built into an image, treat every value in it as leaked. Revoke or rotate each one with the service that issued it, then clean up the copies. Deleting the file or making the repository private does not make a value that was already copied stop working.

The table below shows where to revoke common values. This guide also covers how values escape and how to find every copy. For the broader design question, start with [Are Environment Variables Secure?](/blog/environment-variable-security-secrets-management).

## Exposed a `.env` file? Do these five things

If an exposed `.env` file contained real credentials, treat each one as compromised:

1. **Revoke or rotate the credentials first.** Removing the file or making a repository private does not make copied values unusable.
2. **Record the scope without copying the secrets again.** Note each credential's owner, permissions, accepted environments, and exposure window.
3. **Review provider and application audit logs.** Look for unexpected use before and after the known exposure.
4. **Remove reachable copies after containment.** Check the current repository, history, CI logs, artifacts, tickets, screenshots, backups, and deployment configuration.
5. **Fix the original leak path.** Add the appropriate ignore rule, scanner, log filter, build-secret mount, access restriction, or identity-based replacement.

The Safe-to-Share Sanitizer can help review text before it is shared, but it is heuristic and cannot prove that a file contains no secrets. If a value has already escaped, use the issuing provider's revocation control.

## Which values in a leaked .env need rotating, and where to revoke them

Not every line in a `.env` file is a secret. `NODE_ENV`, `PORT`, and a publishable key that the provider designs to be public do not need rotating. If you cannot tell whether a value is sensitive, treat it as a secret.

| Variable name you might see | What it is | What to do |
| --- | --- | --- |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | An IAM user access key pair | Create a new access key, switch your workloads to it, then deactivate and delete the old one. See [Update access keys](https://docs.aws.amazon.com/IAM/latest/UserGuide/id-credentials-access-keys-update.html). |
| `GITHUB_TOKEN`, `GH_TOKEN` | In a `.env` file, usually a GitHub personal access token | Delete the token in your GitHub settings and create a replacement with the narrowest scopes that work. See [Managing your personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens). |
| `STRIPE_SECRET_KEY` | A Stripe secret API key (`sk_live_…`) | Expire the key in the Stripe Dashboard, create a new one, and update the code that uses it. An expired key can no longer make API calls. See [API keys](https://docs.stripe.com/keys). |
| `STRIPE_PUBLISHABLE_KEY` | A Stripe publishable key (`pk_live_…`) | Usually no rotation needed. Stripe documents publishable keys as safe to expose outside your back end. Check that the secret key was not in the same file. See [API keys](https://docs.stripe.com/keys). |
| `STRIPE_WEBHOOK_SECRET` | A webhook endpoint signing secret (`whsec_…`) | Roll the endpoint's signing secret in Stripe, then update your webhook handler. See [Webhooks](https://docs.stripe.com/webhooks#roll-endpoint-secrets). |
| `SENDGRID_API_KEY` | A SendGrid API key | Delete the key in SendGrid's API key settings and create a new one. SendGrid rejects later calls that use a deleted key. See [API keys](https://www.twilio.com/docs/sendgrid/ui/account-and-settings/api-keys#delete-your-api-key). |
| `ANTHROPIC_API_KEY` | An Anthropic API key | Create a new key and deactivate the exposed one. Anthropic says it automatically deactivates a key that GitHub reports from a public repository, but a leak anywhere else is yours to revoke. See [API key best practices](https://support.claude.com/en/articles/9767949-api-key-best-practices-keeping-your-keys-safe-and-secure). |
| `NPM_TOKEN` | An npm access token | Delete the token on the npm website, or run `npm token delete <token-id>`, then issue a new one. See [Revoking access tokens](https://docs.npmjs.com/revoking-access-tokens). |
| `GOOGLE_APPLICATION_CREDENTIALS` | A path to a Google Cloud service account key file | Treat the key file's contents as leaked. Delete that service account key in Google Cloud and create a new one only if you need it. See [Create and delete service account keys](https://cloud.google.com/iam/docs/keys-create-delete#deleting). |
| `DATABASE_URL` | A connection string that usually embeds a database user and password | Change the password of that database role, for example with PostgreSQL's `ALTER ROLE … WITH PASSWORD '…'`, then update the connection string. See [ALTER ROLE](https://www.postgresql.org/docs/current/sql-alterrole.html). |
| `JWT_SECRET`, `SESSION_SECRET` | A signing key you generated yourself | Generate a new random value and deploy it. There is no issuer to contact. Tokens or sessions signed with the old value will stop validating, so users will have to sign in again. |
| `NEXT_PUBLIC_*`, `VITE_*` | Variables that the build inlines into the JavaScript sent to browsers | If a real secret was ever stored under one of these names, it was delivered to every visitor. Revoke it at its issuer. See [Next.js environment variables](https://nextjs.org/docs/app/guides/environment-variables#bundling-environment-variables-for-the-browser) and [Vite env variables](https://vite.dev/guide/env-and-mode). |

A few notes on using the table:

- Variable names are only a convention. What matters is who issued the value, so check the service the value belongs to, not just the name.
- After you rotate, confirm that the old value is rejected and the new one works. See [Verify the replacement](#5-verify-the-replacement) below.
- GitHub's [secret scanning partner program](https://docs.github.com/en/code-security/tutorials/secret-scanning-partner-program) describes how matches found in public repositories and public npm packages can be sent to the service provider. Treat that as a possible extra safeguard, not a reason to wait: revoke the value yourself.

## How environment variables leak

### 1. `.env` files enter version control

A local `.env` file is plaintext. It can be committed directly, copied into an example file, included in a backup, or captured in repository history before `.gitignore` is corrected.

Use placeholders in `.env.example` and ignore local variants:

```gitignore
.env
.env.*
!.env.example
```

GitHub's [push protection documentation](https://docs.github.com/en/code-security/concepts/secret-security/push-protection) explains that supported secrets can be blocked before they reach a repository. This is an important guardrail, but it is not proof that a file contains no secrets: custom formats and unsupported credential types can still require custom detection or review.

### 2. Builds preserve values in artifacts

Secrets passed through Dockerfile `ARG` or `ENV` can persist in an image or its metadata. Docker's [build check documentation](https://docs.docker.com/reference/build-checks/secrets-used-in-arg-or-env/) recommends secret mounts for build-time access instead.

Use a BuildKit secret mount:

```dockerfile
# syntax=docker/dockerfile:1
RUN --mount=type=secret,id=npm_token \
    NPM_TOKEN="$(cat /run/secrets/npm_token)" npm ci
```

Then provide the value at build time:

```bash
docker build --secret id=npm_token,env=NPM_TOKEN .
```

Runtime injection is a separate decision. A platform may deliver a secret as an environment variable, mounted file, or identity-based credential. Whatever the mechanism, do not bake the value into the image.

### 3. Logs and diagnostics copy the environment

Common exposure paths include:

- startup code that prints the application's configuration;
- CI jobs with shell tracing or verbose debug output;
- exception handlers and observability tools that capture process state;
- support bundles, screenshots, pasted terminal output, and issue reports;
- deployment dashboards that reveal runtime configuration.

Redact secrets before data leaves the process. Do not log complete headers, cookies, connection strings, tokens, or configuration objects. Test redaction with synthetic examples for every credential format your organization uses.

### 4. A privileged or compromised workload reads the value

Process isolation and operating-system permissions matter; it is inaccurate to assume that every process can read every other process's environment. It is also unsafe to treat the environment as a secret boundary. A sufficiently privileged user, debugger, platform administrator, same-user process, or compromised application may be able to access the value.

The same holds one level up, at the platform that stores the variables. In its [April 2026 security bulletin](https://vercel.com/kb/bulletin/vercel-april-2026-security-incident), Vercel reported that an attacker who reached its environment through an employee's account enumerated and decrypted environment variables that were not marked sensitive. [Vercel Context.ai incident: OAuth app governance lessons](/blog/oauth-apps-supply-chain-breach-vercel-2026) covers what Vercel confirmed and how the access began.

The [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html) recommends centralized lifecycle controls, access restrictions, auditing, rotation, and revocation. Environment variables provide none of those controls by themselves.

### 5. Long-lived credentials spread across systems

A credential becomes harder to contain each time it is copied to a developer laptop, CI setting, deployment platform, container definition, or support channel. Reuse also makes it difficult to identify which system was compromised.

Prefer a distinct, least-privilege credential per environment and workload. Where supported, use workload identity or OIDC federation so the workload obtains short-lived credentials instead of storing a long-lived key. Google Cloud's [deployment-pipeline guidance](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines) documents this pattern for external CI systems.

## How to look for an environment-variable leak

Search the places where a secret could have been copied, without printing real secret values into new logs:

1. Review secret-scanning and push-protection alerts.
2. Inspect recent commits and repository history for the variable name and file path.
3. Review CI and deployment logs for configuration dumps or shell tracing.
4. Inspect container build definitions and image metadata.
5. Check support tickets, chat exports, screenshots, and diagnostic bundles.
6. Review the credential provider's audit logs for unexpected use.

Detection tools are best used in layers. Provider-specific scanners recognize known token formats; custom rules cover internal formats; code review catches unsafe data flow; audit logs show how a valid credential was used.

## Find every copy of a leaked `.env` file

Revoke the credentials first. Then use these commands to find where the file was copied. They list file names, commit IDs, and rules, not file contents, so the values stay out of your terminal scrollback and shell history. The file names below are synthetic.

### Git history

A file deleted from the current tree can still exist in older commits. The `--full-history` option of [git log](https://git-scm.com/docs/git-log) is documented as "Same as the default mode, but does not prune some history", and `--all` treats every ref under `refs/` plus `HEAD` as a starting point. In a [pathspec](https://git-scm.com/docs/gitglossary), `*` can match directory separators, so one pattern covers nested files:

```bash
git log --all --full-history --format='%h %ad %an' --date=short --name-only -- '*.env*'
```

The pattern is deliberately broad and also matches names such as `.env.example`. For each suspicious commit ID, list the branches and tags that contain it ([git branch](https://git-scm.com/docs/git-branch), [git tag](https://git-scm.com/docs/git-tag)):

```bash
git branch -a --contains abc1234
git tag --contains abc1234
```

Avoid `git log -p` and `git show` for these paths: they print the file's lines, which puts the secret into your terminal and scrollback.

### Tracked despite `.gitignore`

The [gitignore documentation](https://git-scm.com/docs/gitignore) states that "Files already tracked by Git are not affected" by ignore rules. Check whether the file is tracked, and which rule matches it:

```bash
git ls-files -- '*.env*'
git check-ignore -v --no-index .env
```

`git ls-files` shows tracked files by default; any `.env` it prints is tracked even if an ignore rule matches it. Without `--no-index`, `git check-ignore` prints nothing for a tracked file, which can look as if no rule matches, per its [documentation](https://git-scm.com/docs/git-check-ignore). To stop tracking a file but keep it on disk, `git rm --cached` removes it from the index only ([git rm](https://git-scm.com/docs/git-rm)):

```bash
git rm --cached .env
```

This does not remove the file from earlier commits and does not replace revoking the credential.

### npm packages

The npm [developer guide](https://docs.npmjs.com/cli/v11/using-npm/developers#keeping-files-out-of-your-package) says: "If there's no .npmignore file, but there is a .gitignore file, then npm will ignore the stuff matched by the .gitignore file." The reverse case matters here: if a `.npmignore` file exists, a `.env` listed only in `.gitignore` is not covered by that fallback. The same page suggests the `files` array in `package.json` as an allow-list alternative. Preview what would be packaged without creating a tarball ([`dry-run`](https://docs.npmjs.com/cli/v11/commands/npm-pack) reports what npm would do):

```bash
npm pack --dry-run
```

Look for `.env` or similar names in the file list. If a package containing one was already published, treat the credentials as exposed and revoke them.

### Docker build context

In the [Docker build context documentation](https://docs.docker.com/build/concepts/context/), instructions such as `COPY` and `ADD` "can refer to any of the files and directories in the context". A `.dockerignore` file removes matching files from the context "before it's sent to the builder". So `COPY . .` can copy a local `.env` into an image unless the file is excluded:

```text
# .dockerignore
.env
.env.*
!.env.example
```

Docker's [build check documentation](https://docs.docker.com/reference/build-checks/secrets-used-in-arg-or-env/) says values set with `ARG` or `ENV` persist in the final image, so check build definitions for those too. If an image was pushed to a registry, treat the credentials in it as exposed.

<div class="my-12 rounded-2xl border border-slate-800 bg-slate-900/50 p-8 text-center sm:p-10 shadow-xl">
  <h3 class="mb-3 text-2xl font-bold text-slate-100">Review a draft before you share it</h3>
  <p class="mb-8 text-slate-400 text-lg">OpsecForge's Safe-to-Share Sanitizer makes a local heuristic pass over .env, JSON, YAML, logs, headers, URLs, and cURL commands. It can miss custom secrets, so review the output before sharing.</p>
  <a href="/tools/env-sanitizer" class="inline-flex items-center justify-center rounded-full bg-emerald-500 px-8 py-3.5 text-sm font-bold !text-slate-950 !no-underline transition-colors hover:bg-emerald-400">
    Open Safe-to-Share Sanitizer →
  </a>
</div>

## What to do after a secret leaks

Treat the credential as compromised. Removing the visible text is not containment.

### 1. Revoke or rotate first

Disable the exposed credential or rotate it through the provider. If immediate revocation would break production, use the provider's incident procedure to replace it safely and shorten the overlap window.

A credential stays usable until its issuer rejects it. Until you have revoked it, the repository, file, or log that exposed it is only one of the places where a copy may exist. Before you replace it, also check what the old credential was allowed to do; if it was broader than the workload needed, issue the replacement with narrower permissions rather than copying the old ones.

GitHub's [leaked-secret remediation guide](https://docs.github.com/en/code-security/tutorials/remediate-leaked-secrets/remediating-a-leaked-secret) explicitly notes that deleting the current file, adding a new commit, or recreating a repository does not prevent use of a credential that has already escaped.

### 2. Determine scope

Record:

- the secret type, owner, permissions, and expiration;
- the systems and environments where it was accepted;
- when and where it became visible;
- who or what could access that location;
- relevant provider and application audit events;
- who owns the credential and each system that accepted it, so they can be told through your normal incident process.

Do not paste the secret itself into the incident record.

### 3. Remove reachable copies

After revocation, remove the value from the current code, logs, artifacts, tickets, and dashboards that your retention controls allow you to change. Repository-history rewriting may reduce continued exposure, but it does not replace revocation and can disrupt collaborators. Follow the repository host's documented procedure.

### 4. Fix the leak path

The durable fix depends on the original path:

- add ignore rules and push protection for committed files;
- use build-secret mounts instead of Dockerfile `ARG` or `ENV`;
- disable shell tracing around secret-handling steps;
- redact configuration before logging or exporting diagnostics;
- restrict which workloads and administrators can retrieve the secret;
- replace long-lived keys with workload identity or short-lived credentials.

### 5. Verify the replacement

Confirm that the old credential no longer works, the replacement has only the permissions it needs, applications have adopted it, and monitoring is in place for attempted reuse.

## Prevention checklist

- [ ] Ignore local `.env` variants and keep fake values in `.env.example`.
- [ ] Use separate, least-privilege credentials for development, CI, staging, and production.
- [ ] Enable secret scanning and push protection; add custom rules for internal formats.
- [ ] Keep secrets out of Dockerfile `ARG` and `ENV`.
- [ ] Prevent untrusted CI jobs from receiving privileged credentials.
- [ ] Redact configuration, headers, cookies, and tokens before logging.
- [ ] Prefer workload identity or short-lived credentials.
- [ ] Test rotation and revocation before an incident.
- [ ] Maintain an owner and response path for every production credential.

Environment variables can be reasonable configuration transport inside a controlled runtime. They are not encrypted storage, a secret manager, or a complete security boundary. Limit how far each value can travel, make it short-lived and narrowly scoped, and plan for revocation before a leak occurs.

For the design decision before an incident, read [Are Environment Variables Secure?](/blog/environment-variable-security-secrets-management). For a provider-neutral credential response, use [API Key Leaks: Detection, Response, and Prevention](/blog/api-key-leaks-credential-security).
