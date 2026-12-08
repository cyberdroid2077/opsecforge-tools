'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Check, Copy, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  PASSWORD_CHARSETS,
  classifyEntropy,
  estimateEntropyBits,
  generatePassword,
} from '@/lib/password';

type PasswordOptions = Record<keyof typeof PASSWORD_CHARSETS, boolean>;

const poolsFor = (options: PasswordOptions) =>
  Object.entries(options).filter(([, enabled]) => enabled).map(([key]) => PASSWORD_CHARSETS[key as keyof typeof PASSWORD_CHARSETS]);

export default function PasswordGeneratorTool({ children }: { children?: ReactNode }) {
  const [length, setLength] = useState(16);
  const [options, setOptions] = useState({
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
  });
  const [password, setPassword] = useState('');
  const [copied, setCopied] = useState(false);

  const activePools = useMemo(() => poolsFor(options), [options]);

  const poolSize = useMemo(() => activePools.reduce((sum, pool) => sum + pool.length, 0), [activePools]);
  const entropyBits = useMemo(() => estimateEntropyBits(length, poolSize), [length, poolSize]);
  const strength = useMemo(() => classifyEntropy(entropyBits), [entropyBits]);

  const buildPassword = () => {
    setPassword(generatePassword(length, activePools));
    setCopied(false);
  };

  // The strength panel describes the current settings. Once a password is on
  // screen, a settings change replaces it, so the two never disagree.
  const changeSettings = (nextLength: number, nextOptions: PasswordOptions) => {
    setLength(nextLength);
    setOptions(nextOptions);

    if (password) {
      setPassword(generatePassword(nextLength, poolsFor(nextOptions)));
      setCopied(false);
    }
  };

  const copyPassword = async () => {
    if (!password) {
      return;
    }

    await navigator.clipboard.writeText(password);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 selection:bg-emerald-500/30">
      <div className="mx-auto max-w-6xl px-6 py-12 lg:px-24">
        <div className="mb-12 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-500">
          <Link href="/" className="transition-colors hover:text-emerald-400">OpsecForge Hub</Link>
          <span>/</span>
          <span className="text-slate-300">Password Generator</span>
        </div>

        <section className="mb-16">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-emerald-400 shadow-sm">
            <Lock size={14} />
            <span className="text-xs font-bold uppercase tracking-wider">Web Crypto Randomness</span>
          </div>
          <h1 className="mb-6 text-4xl font-extrabold tracking-tight text-slate-100 lg:text-5xl">
            Secure Password Generator
            <span className="mt-3 block text-3xl font-medium text-slate-400">
              Random passwords generated in your browser with Web Crypto
            </span>
          </h1>
        </section>

        <section className="mb-24 rounded-[2rem] border border-slate-800 bg-slate-900/40 p-6 shadow-2xl shadow-slate-950/30 backdrop-blur-sm lg:p-8">
          <div className="mb-8 rounded-3xl border border-slate-800 bg-slate-950 p-6">
            <div className="mb-3 flex items-center justify-between gap-4">
              <span className="text-xs font-bold uppercase tracking-[0.22em] text-slate-500">Generated Password</span>
              <button
                onClick={copyPassword}
                disabled={!password}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-bold text-slate-200 transition-all hover:border-emerald-500/30 hover:text-emerald-300 disabled:opacity-50"
              >
                {copied ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div data-testid="generated-password" className="break-all font-mono text-2xl leading-10 text-emerald-300 min-h-10">
              {password || (poolSize ? 'Press Generate Password to create one.' : 'Select at least one character set.')}
            </div>
          </div>

          <div className="mb-8 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
              <div className="mb-3 flex items-center justify-between gap-4">
                <label className="text-xs font-bold uppercase tracking-[0.22em] text-slate-500">Length</label>
                <span className="font-mono text-lg text-emerald-400">{length}</span>
              </div>
              <input
                type="range"
                min={8}
                max={128}
                value={length}
                aria-label="Password length"
                onChange={(event) => changeSettings(Number(event.target.value), options)}
                className="w-full accent-emerald-500"
              />
              <div className="mt-2 flex justify-between text-[11px] font-bold uppercase tracking-[0.18em] text-slate-600">
                <span>8</span>
                <span>128</span>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
              <div className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-slate-500">Password Strength</div>
              <div className={`mb-1 text-2xl font-bold ${strength.tone}`}>{strength.label}</div>
              <div className="mb-3 font-mono text-xs text-slate-500">
                ≈ {Math.floor(entropyBits)} bits = {length} × log2({poolSize || 0})
              </div>
              <div className="h-3 rounded-full bg-slate-800">
                <div className={`h-3 rounded-full ${strength.bar}`} style={{ width: `${strength.percent}%` }} />
              </div>
            </div>
          </div>

          <div className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {Object.entries(options).map(([key, enabled]) => (
              <label key={key} className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-950/60 px-5 py-4 text-sm text-slate-300">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(event) => changeSettings(length, { ...options, [key]: event.target.checked })}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500/30"
                />
                {key === 'uppercase' && 'Uppercase Letters'}
                {key === 'lowercase' && 'Lowercase Letters'}
                {key === 'numbers' && 'Numbers'}
                {key === 'symbols' && 'Symbols'}
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              onClick={buildPassword}
              disabled={!poolSize}
              className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-4 text-sm font-bold text-white transition-all hover:bg-emerald-500 hover:shadow-[0_0_24px_rgba(16,185,129,0.25)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw size={16} />
              Generate Password
            </button>
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-600 flex items-center gap-2">
              <ShieldCheck size={14} className="text-emerald-500" /> Browser-only entropy via `crypto.getRandomValues`
            </div>
          </div>
        </section>

        {children}
      </div>
    </main>
  );
}
