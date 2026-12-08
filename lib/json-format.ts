/*
 * Lossless JSON formatter.
 *
 * The text is tokenised and validated by a strict RFC 8259 scanner that is
 * written here, and the output is assembled from the original tokens: every
 * string and number is copied exactly as written, and only the white space
 * between tokens is replaced. Nothing is parsed into JavaScript values, so
 * nothing is rounded, re-escaped, reordered or de-duplicated.
 *
 * Apart from a leading byte order mark, the set of inputs accepted is the same
 * set that JSON.parse accepts (lib/json-format.test.ts checks this against a
 * hand-written corpus and a seeded mutation fuzz). The scanner uses an explicit
 * stack, so nesting depth is limited by memory, not by the call stack.
 */

export type JsonIndent = 2 | 4;

export const EMPTY_JSON_MESSAGE = 'Paste JSON into the input panel before running a transform.';

export class JsonSyntaxError extends SyntaxError {
  /** 0-based UTF-16 code unit offset into the input after a leading BOM is removed. */
  offset: number;
  /** 1-based line. A line ends at LF, CRLF or a lone CR. */
  line: number;
  /** 1-based column, counted in UTF-16 code units. */
  column: number;
  /** One sentence on how to fix it. */
  hint?: string;

  constructor(message: string, offset: number, line: number, column: number, hint?: string) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
    this.name = 'JsonSyntaxError';
    this.offset = offset;
    this.line = line;
    this.column = column;
    this.hint = hint;
  }
}

export type JsonDuplicateKey = { key: string; path: string; line: number; column: number; firstLine: number };
export type JsonInexactNumber = { literal: string; line: number; column: number; readAs: string };
export type JsonFormatResult = {
  output: string;
  duplicateKeys: JsonDuplicateKey[];
  inexactNumbers: JsonInexactNumber[];
  strippedBom: boolean;
};

type Frame = {
  isObject: boolean;
  /** Offset of the "{" or "[" that opened this container. */
  open: number;
  /** Objects only: decoded key -> offset of its first occurrence. */
  keys: Map<string, number> | null;
  /** Objects only: decoded key of the member being read. */
  key: string;
  /** Arrays only: index of the element being read. */
  index: number;
};

const NAMED_CHARACTERS = new Map<number, string>([
  [0x09, 'tab'],
  [0x0a, 'line feed'],
  [0x0d, 'carriage return'],
  [0x00a0, 'no-break space'],
  [0x2018, 'curly single quote'],
  [0x2019, 'curly single quote'],
  [0x201c, 'curly double quote'],
  [0x201d, 'curly double quote'],
  [0x2028, 'line separator'],
  [0x2029, 'paragraph separator'],
  [0x200b, 'zero-width space'],
  [0x3000, 'ideographic space'],
  [0xfeff, 'byte order mark'],
]);

function hex4(codePoint: number): string {
  return `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

/** Names the character at `offset` for an error message. */
function describeAt(text: string, offset: number): string {
  const cp = text.codePointAt(offset) as number;
  if (cp > 0x20 && cp < 0x7f) {
    return `"${String.fromCodePoint(cp)}"`;
  }
  const name = NAMED_CHARACTERS.get(cp);
  if (name) {
    return `${hex4(cp)} (${name})`;
  }
  if (cp < 0x20 || (cp >= 0x7f && cp < 0xa0) || (cp >= 0xd800 && cp <= 0xdfff)) {
    return hex4(cp);
  }
  return `"${String.fromCodePoint(cp)}" (${hex4(cp)})`;
}

function isIdentifierChar(c: number): boolean {
  return (c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || c === 0x5f || c === 0x24;
}

function isDigit(c: number): boolean {
  return c >= 0x30 && c <= 0x39;
}

function isHexDigit(c: number): boolean {
  return isDigit(c) || (c >= 0x41 && c <= 0x46) || (c >= 0x61 && c <= 0x66);
}

const NUMBER_PARTS = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;

/** Sign, significant digits and power of ten, so that 1e2, 100 and 1.00E+2 compare equal. */
function canonicalNumber(text: string): string {
  const match = NUMBER_PARTS.exec(text);
  if (!match) {
    return text;
  }
  const fraction = match[3] ?? '';
  let digits = (match[2] + fraction).replace(/^0+/, '');
  let exponent = Number(match[4] ?? 0) - fraction.length;
  const trimmed = digits.replace(/0+$/, '');
  exponent += digits.length - trimmed.length;
  digits = trimmed;
  return digits === '' ? '0' : `${match[1]}${digits}e${exponent}`;
}

function simpleKey(key: string): boolean {
  if (key === '') {
    return false;
  }
  const first = key.charCodeAt(0);
  if (isDigit(first)) {
    return false;
  }
  for (let k = 0; k < key.length; k += 1) {
    if (!isIdentifierChar(key.charCodeAt(k))) {
      return false;
    }
  }
  return true;
}

/** Upper bound on the indentation characters written into one formatted document. */
const MAX_INDENT_CHARACTERS = 64_000_000;

const VALUE = 0;
const AFTER = 1;
const KEY = 2;

/**
 * Re-indents `input` (2 or 4 spaces) or minifies it (0) without changing any
 * string or number token. Throws JsonSyntaxError for anything JSON.parse would
 * reject. A leading U+FEFF is removed and reported in `strippedBom`; offsets,
 * lines and columns refer to the text after it.
 */
export function formatJson(input: string, indent: JsonIndent | 0): JsonFormatResult {
  const strippedBom = input.charCodeAt(0) === 0xfeff;
  const s = strippedBom ? input.slice(1) : input;
  const n = s.length;

  let lineStarts: number[] | null = null;
  const locate = (offset: number): { line: number; column: number } => {
    if (lineStarts === null) {
      const starts = [0];
      for (let k = 0; k < n; k += 1) {
        const c = s.charCodeAt(k);
        if (c === 10 || (c === 13 && s.charCodeAt(k + 1) !== 10)) {
          starts.push(k + 1);
        }
      }
      lineStarts = starts;
    }
    let low = 0;
    let high = lineStarts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (lineStarts[mid] <= offset) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    return { line: low + 1, column: offset - lineStarts[low] + 1 };
  };

  const fail = (offset: number, message: string, hint?: string): never => {
    const { line, column } = locate(offset);
    throw new JsonSyntaxError(message, offset, line, column, hint);
  };

  if (s.trim() === '') {
    fail(0, EMPTY_JSON_MESSAGE, 'Paste or type a JSON document, for example {"status":"ok"}.');
  }

  const stack: Frame[] = [];
  let i = 0;

  const where = (offset: number): string => {
    const { line, column } = locate(offset);
    return `line ${line}, column ${column}`;
  };

  const unclosed = (): never => {
    // Report the end of the last real token, not trailing blank lines.
    let end = n;
    while (end > 0) {
      const c = s.charCodeAt(end - 1);
      if (c === 32 || c === 10 || c === 13 || c === 9) {
        end -= 1;
      } else {
        break;
      }
    }
    const top = stack[stack.length - 1];
    if (!top) {
      return fail(end, 'Unexpected end of input', 'Add the missing value.');
    }
    const opener = top.isObject ? '{' : '[';
    const closer = top.isObject ? '}' : ']';
    const more = stack.length > 1 ? ` (${stack.length} brackets are still open)` : '';
    return fail(
      end,
      `Unexpected end of input: the "${opener}" at ${where(top.open)} is never closed${more}`,
      `Add the missing "${closer}", or check whether the text was cut off when it was copied.`,
    );
  };

  /** Raises the most specific error for a character that cannot appear at `offset`. */
  const unexpected = (offset: number, expected: string): never => {
    if (offset >= n) {
      return unclosed();
    }
    const c = s.charCodeAt(offset);
    if (c === 0x2f) {
      const next = s.charCodeAt(offset + 1);
      if (next === 0x2f || next === 0x2a) {
        return fail(
          offset,
          next === 0x2f ? 'Comment ("//") is not allowed in JSON' : 'Comment ("/* */") is not allowed in JSON',
          'Delete the comment. Standard JSON has no comment syntax (JSONC and JSON5 do); keep notes in a separate field or file.',
        );
      }
    }
    if (c === 0x27) {
      return fail(
        offset,
        'Single-quoted string is not allowed in JSON',
        'Use double quotes around strings and keys: replace \' with ".',
      );
    }
    if (c === 0x201c || c === 0x201d || c === 0x2018 || c === 0x2019) {
      return fail(
        offset,
        `Unexpected ${describeAt(s, offset)}`,
        'Replace curly quotes with straight double quotes ("). Word processors and chat apps often insert them.',
      );
    }
    if (c > 0x7e && NAMED_CHARACTERS.has(c)) {
      return fail(
        offset,
        `Unexpected ${describeAt(s, offset)}`,
        'JSON white space is only space, tab, line feed and carriage return. Delete or replace this character.',
      );
    }
    return fail(
      offset,
      `Expected ${expected}, found ${describeAt(s, offset)}`,
      c === 0x2c
        ? 'Delete the extra comma, or add the value that is missing before it.'
        : `Put ${expected} here, or delete this character.`,
    );
  };

  const skipWhitespace = (): void => {
    while (i < n) {
      const c = s.charCodeAt(i);
      if (c === 32 || c === 10 || c === 13 || c === 9) {
        i += 1;
      } else {
        break;
      }
    }
  };

  /** Reads a string token starting at the opening quote and leaves `i` after the closing quote. */
  const scanString = (): void => {
    const start = i;
    i += 1;
    for (;;) {
      if (i >= n) {
        fail(
          start,
          'String is not closed',
          'Add the closing double quote. The string that starts here runs to the end of the input.',
        );
      }
      const c = s.charCodeAt(i);
      if (c === 0x22) {
        i += 1;
        return;
      }
      if (c === 0x5c) {
        if (i + 1 >= n) {
          fail(
            start,
            'String is not closed',
            'Add the closing double quote. The string that starts here runs to the end of the input.',
          );
        }
        const e = s.charCodeAt(i + 1);
        if (e === 0x22 || e === 0x5c || e === 0x2f || e === 0x62 || e === 0x66 || e === 0x6e || e === 0x72 || e === 0x74) {
          i += 2;
        } else if (e === 0x75) {
          for (let k = 2; k <= 5; k += 1) {
            if (i + k >= n || !isHexDigit(s.charCodeAt(i + k))) {
              fail(
                i,
                'Incomplete \\u escape: it needs exactly four hex digits',
                'Write \\u followed by four hex digits, for example \\u00e9. For a literal backslash, write \\\\.',
              );
            }
          }
          i += 6;
        } else {
          const shown = describeAt(s, i + 1);
          let hint = 'Valid escapes are \\" \\\\ \\/ \\b \\f \\n \\r \\t and \\uXXXX. For a literal backslash, write \\\\.';
          if (e === 0x78) {
            hint = 'JSON has no \\x escape. Write the character as \\u00XX (for example \\u0041), or as itself.';
          } else if (e === 0x27) {
            hint = 'A single quote needs no escape inside a JSON string: write \' without the backslash.';
          }
          fail(i, `Invalid escape sequence "\\" followed by ${shown}`, hint);
        }
      } else if (c < 0x20) {
        const name = NAMED_CHARACTERS.get(c);
        const label = name ? `${name} (${hex4(c)})` : `character ${hex4(c)}`;
        let hint = `Write it as the escape \\u${c.toString(16).padStart(4, '0')}.`;
        if (c === 0x0a) {
          hint =
            'Write a line break inside a string as \\n. If the string was meant to end earlier, a closing quote is missing.';
        } else if (c === 0x0d) {
          hint = 'Write a carriage return inside a string as \\r, or check for a missing closing quote.';
        } else if (c === 0x09) {
          hint = 'Write a tab inside a string as \\t.';
        }
        fail(i, `Unescaped ${label} inside a string`, hint);
      } else {
        i += 1;
      }
    }
  };

  /** Reads a number token. Returns true for a plain integer (no fraction, no exponent). */
  const scanNumber = (): boolean => {
    const start = i;
    let k = i;
    if (s.charCodeAt(k) === 0x2d) {
      k += 1;
      if (!isDigit(s.charCodeAt(k))) {
        if (s.startsWith('Infinity', k)) {
          fail(
            start,
            '"-Infinity" is not valid JSON',
            'JSON has no infinity. Use null, or a string such as "-Infinity" if the reader expects text.',
          );
        }
        fail(k, 'Expected a digit after "-"', 'A negative number needs digits after the minus sign, for example -1 or -0.5.');
      }
    }
    if (s.charCodeAt(k) === 0x30) {
      const zero = k;
      k += 1;
      const next = s.charCodeAt(k);
      if (isDigit(next)) {
        let end = k;
        while (isDigit(s.charCodeAt(end))) {
          end += 1;
        }
        const token = s.slice(zero, end);
        fail(
          zero,
          `Number "${token}" has a leading zero`,
          `Remove the leading zero (${token.replace(/^0+(?=\d)/, '')}), or write "${token}" as a string if the zeros are part of the data, such as a zip code.`,
        );
      }
      if (next === 0x78 || next === 0x58) {
        const match = /^0[xX][0-9a-fA-F]+/.exec(s.slice(zero, zero + 32));
        fail(
          zero,
          'Hexadecimal number is not allowed in JSON',
          match
            ? `Write the decimal value (${match[0]} is ${Number(match[0])}), or keep "${match[0]}" as a string.`
            : 'JSON numbers are decimal. Write the decimal value, or keep the hex text as a string.',
        );
      }
    } else {
      while (isDigit(s.charCodeAt(k))) {
        k += 1;
      }
    }
    let simple = true;
    if (s.charCodeAt(k) === 0x2e) {
      simple = false;
      k += 1;
      if (!isDigit(s.charCodeAt(k))) {
        fail(k, 'Expected a digit after the decimal point', 'Write 5. as 5 or 5.0; a decimal point must be followed by digits.');
      }
      while (isDigit(s.charCodeAt(k))) {
        k += 1;
      }
    }
    const marker = s.charCodeAt(k);
    if (marker === 0x65 || marker === 0x45) {
      simple = false;
      k += 1;
      const sign = s.charCodeAt(k);
      if (sign === 0x2b || sign === 0x2d) {
        k += 1;
      }
      if (!isDigit(s.charCodeAt(k))) {
        fail(k, 'Expected a digit in the exponent', 'An exponent needs digits, for example 1e5 or 2.5E-3.');
      }
      while (isDigit(s.charCodeAt(k))) {
        k += 1;
      }
    }
    i = k;
    return simple;
  };

  const readWord = (): string => {
    let k = i;
    while (k < n) {
      const c = s.charCodeAt(k);
      if ((c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a)) {
        k += 1;
      } else {
        break;
      }
    }
    return s.slice(i, k);
  };

  const bareWordError = (word: string): never => {
    const lower = word.toLowerCase();
    if (word === 'NaN' || word === 'Infinity') {
      return fail(
        i,
        `"${word}" is not valid JSON`,
        'JSON has no NaN or Infinity. Use null, or a string such as "NaN" if the reader expects text.',
      );
    }
    if (word === 'undefined') {
      return fail(i, '"undefined" is not valid JSON', 'Leave the key out, or use null.');
    }
    if (word === 'None') {
      return fail(i, '"None" is not valid JSON', 'This looks like Python output. JSON writes None as null.');
    }
    if (lower === 'true' || lower === 'false' || lower === 'null') {
      return fail(
        i,
        `"${word}" must be lowercase in JSON`,
        `Write ${lower}. This looks like Python output; JSON literals are lowercase true, false and null.`,
      );
    }
    for (const literal of ['true', 'false', 'null']) {
      if (word.length < literal.length && literal.startsWith(word)) {
        return fail(i, `Incomplete literal "${word}"`, `Did you mean ${literal}?`);
      }
    }
    return fail(
      i,
      `Unexpected word "${word}"`,
      `Put strings in double quotes ("${word}"). The only bare words JSON allows are true, false and null.`,
    );
  };

  const pretty = indent > 0;
  const colon = pretty ? ': ' : ':';
  const indentCache: string[] = [];
  let whitespaceWritten = 0;
  const newline = (depth: number): string => {
    if (!pretty) {
      return '';
    }
    // Indentation grows with depth, so a very deep document has a quadratic-size
    // pretty-printed form. Stop before the string gets too big to build.
    if (whitespaceWritten > MAX_INDENT_CHARACTERS) {
      throw new RangeError(
        'The indented output would be too large because the document is nested too deeply. Minify it instead.',
      );
    }
    let text = indentCache[depth];
    if (text === undefined) {
      text = `\n${' '.repeat(indent * depth)}`;
      indentCache[depth] = text;
    }
    whitespaceWritten += text.length;
    return text;
  };

  const out: string[] = [];
  const duplicates: Array<{ key: string; path: string; offset: number; firstOffset: number }> = [];
  const inexact: Array<{ literal: string; offset: number; readAs: string }> = [];

  const currentPath = (): string => {
    let path = '$';
    for (const frame of stack) {
      if (frame.isObject) {
        path += simpleKey(frame.key) ? `.${frame.key}` : `[${JSON.stringify(frame.key)}]`;
      } else {
        path += `[${frame.index}]`;
      }
    }
    return path;
  };

  const noteNumber = (literal: string, offset: number, plainInteger: boolean): void => {
    // Up to 15 digits is always exact, and a plain integer reads back as itself.
    if (plainInteger && literal.length <= 15) {
      return;
    }
    const value = Number(literal);
    if (!Number.isFinite(value)) {
      inexact.push({ literal, offset, readAs: JSON.stringify(value) });
      return;
    }
    const written = String(value);
    if (written !== literal && canonicalNumber(literal) !== canonicalNumber(written)) {
      inexact.push({ literal, offset, readAs: JSON.stringify(value) });
    }
  };

  let state = VALUE;

  for (;;) {
    skipWhitespace();

    if (state === VALUE) {
      if (i >= n) {
        unclosed();
      }
      const c = s.charCodeAt(i);
      if (c === 0x22) {
        const start = i;
        scanString();
        out.push(s.slice(start, i));
        state = AFTER;
      } else if (c === 0x7b) {
        const open = i;
        i += 1;
        skipWhitespace();
        if (s.charCodeAt(i) === 0x7d) {
          i += 1;
          out.push('{}');
          state = AFTER;
        } else {
          stack.push({ isObject: true, open, keys: new Map(), key: '', index: 0 });
          out.push('{');
          state = KEY;
        }
      } else if (c === 0x5b) {
        const open = i;
        i += 1;
        skipWhitespace();
        if (s.charCodeAt(i) === 0x5d) {
          i += 1;
          out.push('[]');
          state = AFTER;
        } else {
          stack.push({ isObject: false, open, keys: null, key: '', index: 0 });
          out.push(`[${newline(stack.length)}`);
        }
      } else if (c === 0x2d || isDigit(c)) {
        const start = i;
        const plainInteger = scanNumber();
        const literal = s.slice(start, i);
        noteNumber(literal, start, plainInteger);
        out.push(literal);
        state = AFTER;
      } else if ((c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a)) {
        const word = readWord();
        if (word !== 'true' && word !== 'false' && word !== 'null') {
          bareWordError(word);
        }
        i += word.length;
        out.push(word);
        state = AFTER;
      } else if (c === 0x2b) {
        fail(i, 'Number cannot start with "+"', 'Remove the plus sign: write +1 as 1.');
      } else if (c === 0x2e) {
        let end = i + 1;
        while (isDigit(s.charCodeAt(end))) {
          end += 1;
        }
        const digits = s.slice(i, end);
        fail(
          i,
          'Number cannot start with a decimal point',
          digits.length > 1 ? `Write ${digits} as 0${digits}.` : 'Write a digit before the decimal point, for example 0.5.',
        );
      } else {
        unexpected(i, 'a value');
      }
      continue;
    }

    if (state === KEY) {
      if (i >= n) {
        unclosed();
      }
      const c = s.charCodeAt(i);
      if (c !== 0x22) {
        const frame = stack[stack.length - 1];
        if (c === 0x5d) {
          fail(i, `Mismatched "]": the "{" at ${where(frame.open)} must be closed with "}"`, 'Change "]" to "}", or check for a missing bracket earlier.');
        }
        if (isIdentifierChar(c)) {
          let end = i;
          while (end < n && isIdentifierChar(s.charCodeAt(end))) {
            end += 1;
          }
          const name = s.slice(i, end);
          fail(i, `Object key ${name} is not in double quotes`, `Write the key as "${name}".`);
        }
        unexpected(i, 'a double-quoted key');
      }
      const start = i;
      scanString();
      const token = s.slice(start, i);
      const frame = stack[stack.length - 1];
      const key = token.indexOf('\\') < 0 ? token.slice(1, -1) : (JSON.parse(token) as string);
      frame.key = key;
      const keys = frame.keys as Map<string, number>;
      const first = keys.get(key);
      if (first === undefined) {
        keys.set(key, start);
      } else {
        duplicates.push({ key, path: currentPath(), offset: start, firstOffset: first });
      }
      skipWhitespace();
      if (s.charCodeAt(i) !== 0x3a) {
        const c2 = s.charCodeAt(i);
        if (i >= n || c2 === 0x2f || c2 === 0x27) {
          unexpected(i, '":"');
        }
        fail(i, `Missing ":" after the key ${token}`, 'Add ":" and then the value after the key.');
      }
      i += 1;
      out.push(`${newline(stack.length)}${token}${colon}`);
      state = VALUE;
      continue;
    }

    // state === AFTER: a value has just been completed.
    const frame = stack[stack.length - 1];
    if (frame === undefined) {
      if (i < n) {
        const c = s.charCodeAt(i);
        if (c === 0x2f && (s.charCodeAt(i + 1) === 0x2f || s.charCodeAt(i + 1) === 0x2a)) {
          unexpected(i, 'the end of the document');
        }
        if (c === 0x7d || c === 0x5d) {
          fail(
            i,
            `Extra "${String.fromCharCode(c)}" after the end of the document`,
            'Delete it, or add the matching opening bracket where it belongs.',
          );
        }
        fail(
          i,
          `Unexpected content after the end of the JSON document: ${describeAt(s, i)}`,
          c === 0x7b || c === 0x5b
            ? 'This looks like several JSON documents back to back (NDJSON / JSON Lines, or pasted objects without a wrapper). This tool formats one document at a time: format each line separately, or put the documents in one array separated by commas.'
            : 'A JSON text holds a single value. Delete the extra text, or put it inside a string if it is data.',
        );
      }
      break;
    }
    if (i >= n) {
      unclosed();
    }
    const c = s.charCodeAt(i);
    if (c === 0x2c) {
      const comma = i;
      i += 1;
      skipWhitespace();
      const next = s.charCodeAt(i);
      if (frame.isObject) {
        if (next === 0x7d) {
          fail(comma, 'Trailing comma before "}"', 'Delete the comma after the last member.');
        }
        out.push(',');
        state = KEY;
      } else {
        if (next === 0x5d) {
          fail(comma, 'Trailing comma before "]"', 'Delete the comma after the last element.');
        }
        frame.index += 1;
        out.push(`,${newline(stack.length)}`);
        state = VALUE;
      }
      continue;
    }
    if (c === (frame.isObject ? 0x7d : 0x5d)) {
      stack.pop();
      i += 1;
      out.push(`${newline(stack.length)}${frame.isObject ? '}' : ']'}`);
      continue;
    }
    if (c === 0x7d || c === 0x5d) {
      const found = String.fromCharCode(c);
      const opener = frame.isObject ? '{' : '[';
      const closer = frame.isObject ? '}' : ']';
      fail(
        i,
        `Mismatched "${found}": the "${opener}" at ${where(frame.open)} must be closed with "${closer}"`,
        `Change "${found}" to "${closer}", or check for a missing bracket earlier.`,
      );
    }
    if (c === 0x22 || c === 0x7b || c === 0x5b || c === 0x2d || isDigit(c) || (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a)) {
      fail(
        i,
        `Missing comma between ${frame.isObject ? 'members' : 'elements'}`,
        `Add "," after the previous ${frame.isObject ? 'member' : 'element'}.`,
      );
    }
    unexpected(i, frame.isObject ? '"," or "}"' : '"," or "]"');
  }

  const duplicateKeys: JsonDuplicateKey[] = duplicates.map((d) => {
    const at = locate(d.offset);
    return { key: d.key, path: d.path, line: at.line, column: at.column, firstLine: locate(d.firstOffset).line };
  });
  const inexactNumbers: JsonInexactNumber[] = inexact.map((d) => {
    const at = locate(d.offset);
    return { literal: d.literal, line: at.line, column: at.column, readAs: d.readAs };
  });

  return { output: out.join(''), duplicateKeys, inexactNumbers, strippedBom };
}

/** Re-indents the document without changing any string or number. Throws JsonSyntaxError. */
export function beautifyJson(input: string, indent: JsonIndent): string {
  return formatJson(input, indent).output;
}

/** Removes all white space between tokens. Throws JsonSyntaxError. */
export function minifyJson(input: string): string {
  return formatJson(input, 0).output;
}

/**
 * The source line of a JsonSyntaxError followed by a line with "^" under the
 * offending character. Long lines are cut to about 40 characters on each side.
 */
export function jsonErrorExcerpt(input: string, error: Pick<JsonSyntaxError, 'offset'>): string {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const n = text.length;
  const offset = Math.max(0, Math.min(error.offset, n));

  let lineStart = offset;
  while (lineStart > 0) {
    const previous = text.charCodeAt(lineStart - 1);
    if (previous === 10 || (previous === 13 && text.charCodeAt(lineStart) !== 10)) {
      break;
    }
    lineStart -= 1;
  }
  let lineEnd = offset;
  while (lineEnd < n && text.charCodeAt(lineEnd) !== 10 && text.charCodeAt(lineEnd) !== 13) {
    lineEnd += 1;
  }

  const line = text.slice(lineStart, lineEnd);
  const column = offset - lineStart;
  const from = Math.max(0, column - 40);
  const to = Math.min(line.length, column + 40);
  const shown =
    (from > 0 ? '…' : '') +
    line.slice(from, to).replace(/[\u0000-\u001f]/g, (ch) => (ch === '\t' ? ' ' : '·')) +
    (to < line.length ? '…' : '');
  const caret = (from > 0 ? 1 : 0) + (column - from);
  return `${shown}\n${' '.repeat(caret)}^`;
}
