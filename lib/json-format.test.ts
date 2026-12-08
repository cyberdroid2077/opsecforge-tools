import { describe, expect, it } from 'vitest';
import {
  beautifyJson,
  EMPTY_JSON_MESSAGE,
  formatJson,
  JsonSyntaxError,
  jsonErrorExcerpt,
  minifyJson,
} from './json-format';

function errorOf(input: string): JsonSyntaxError {
  try {
    formatJson(input, 2);
  } catch (error) {
    if (error instanceof JsonSyntaxError) {
      return error;
    }
    throw error;
  }
  throw new Error(`expected an error for ${JSON.stringify(input)}`);
}

function jsonParses(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function formatSucceeds(text: string): boolean {
  try {
    formatJson(text, 2);
    return true;
  } catch (error) {
    if (error instanceof JsonSyntaxError) {
      return false;
    }
    throw error;
  }
}

describe('lossless output', () => {
  it('keeps numbers that JSON.parse would change', () => {
    expect(minifyJson('{"a":1e400}')).toBe('{"a":1e400}');
    expect(minifyJson('[1.0,10.50,1e2,1E+2]')).toBe('[1.0,10.50,1e2,1E+2]');
    expect(minifyJson('[1.23456789012345678901]')).toBe('[1.23456789012345678901]');
    expect(minifyJson('[12345678901234567890.5]')).toBe('[12345678901234567890.5]');
    expect(minifyJson('[-0,-0.0,0e5]')).toBe('[-0,-0.0,0e5]');
    expect(minifyJson('{"id":12345678901234567890}')).toBe('{"id":12345678901234567890}');
  });

  it('keeps duplicate keys and does not reorder integer-like keys', () => {
    expect(minifyJson('{"a":1,"a":2}')).toBe('{"a":1,"a":2}');
    expect(minifyJson('{"b":1,"2":1,"1":1}')).toBe('{"b":1,"2":1,"1":1}');
    expect(beautifyJson('{"b":1,"2":1,"1":1}', 2)).toBe('{\n  "b": 1,\n  "2": 1,\n  "1": 1\n}');
  });

  it('keeps string escapes exactly as written', () => {
    expect(minifyJson('"\\u00e9"')).toBe('"\\u00e9"');
    expect(minifyJson('"é"')).toBe('"é"');
    expect(minifyJson('"\\/"')).toBe('"\\/"');
    expect(minifyJson('["\\u0041","\\ud83d\\ude00","\\ud83d","\\b\\f\\n\\r\\t\\"\\\\"]')).toBe(
      '["\\u0041","\\ud83d\\ude00","\\ud83d","\\b\\f\\n\\r\\t\\"\\\\"]',
    );
    expect(minifyJson('{"\\u0061":"\\u00e9"}')).toBe('{"\\u0061":"\\u00e9"}');
  });

  it('only changes the white space between tokens', () => {
    const messy = ' \r\n\t{ "a" :\n[ 1 ,\t2.50 , "x y" ] ,\r\n "b" : { } , "c" : [ ] } \n';
    expect(minifyJson(messy)).toBe('{"a":[1,2.50,"x y"],"b":{},"c":[]}');
    expect(beautifyJson(messy, 2)).toBe(
      '{\n  "a": [\n    1,\n    2.50,\n    "x y"\n  ],\n  "b": {},\n  "c": []\n}',
    );
    expect(beautifyJson('{"a":[1]}', 4)).toBe('{\n    "a": [\n        1\n    ]\n}');
  });

  it('accepts every kind of top-level value', () => {
    expect(minifyJson(' 12 ')).toBe('12');
    expect(minifyJson('"s"')).toBe('"s"');
    expect(minifyJson('null')).toBe('null');
    expect(beautifyJson('true', 2)).toBe('true');
    expect(beautifyJson('[]', 2)).toBe('[]');
    expect(beautifyJson('{}', 4)).toBe('{}');
  });

  it('is idempotent: formatting the output again changes nothing', () => {
    const text = '{"a":[1e400,{"b":10.50}],"a":"\\u00e9"}';
    const once = beautifyJson(text, 2);
    expect(beautifyJson(once, 2)).toBe(once);
    expect(minifyJson(once)).toBe(minifyJson(text));
  });
});

describe('layout matches JSON.stringify for documents JavaScript keeps intact', () => {
  const values: unknown[] = [
    1,
    'text',
    null,
    [],
    {},
    [[], [[]], {}],
    { a: [], b: {}, c: [{}], d: { e: {} } },
    { name: 'x', tags: ['a', 'b'], meta: { n: [0, -1, 1.5, 1e21, 1e-7, 123456789], ok: true, no: false, none: null } },
    { text: 'é😀 \\ " \n \t / <>&', 'key with space': 1, '': 2 },
    [1, [2, [3, [4, [5, [6, [7, [8, [9, [10]]]]]]]]]],
    JSON.parse('{"deep":' + '{"x":['.repeat(30) + '1' + ']}'.repeat(30) + '}'),
  ];

  it.each(values.map((value, index) => ({ index, value })))('document $index', ({ value }) => {
    const compact = JSON.stringify(value);
    const variants = [
      compact,
      JSON.stringify(value, null, 1),
      JSON.stringify(value, null, '\t'),
      JSON.stringify(value, null, 7).replace(/\n/g, '\r\n'),
      ` \n${compact}\t `,
    ];

    for (const text of variants) {
      expect(beautifyJson(text, 2)).toBe(JSON.stringify(value, null, 2));
      expect(beautifyJson(text, 4)).toBe(JSON.stringify(value, null, 4));
      expect(minifyJson(text)).toBe(compact);
    }
  });
});

const VALID_CORPUS = [
  '0',
  '-0',
  '-0.0',
  '0.5',
  '-1.5E3',
  '1E+2',
  '1e-2',
  '0e0',
  '0E-0',
  '1E400',
  '[1e400,-1e400]',
  '123456789012345678901234567890',
  '"\\u0000"',
  '"\\ud83d"',
  '"\\ude00\\ud83d"',
  '"\\uD83D\\uDE00"',
  '""',
  '"\\/\\b\\f\\n\\r\\t"',
  '"a\\\\b"',
  '"\\"quoted\\""',
  '"\u2028\u2029"',
  '"é😀"',
  '"\u007f\u0080"',
  'true',
  'false',
  'null',
  '[]',
  '{}',
  '[ ]',
  '{ }',
  '[[]]',
  '[{}]',
  '[null,true,false]',
  '[0,-1,10,-10]',
  '{"":1}',
  '{"a":{"b":[]}}',
  '{"a":1,"a":2}',
  '{"__proto__":1}',
  '{"constructor":{"prototype":1}}',
  ' \t\n\r[1]\r\n\t ',
  '[1,\n2,\r\n3]',
  '{"a" : 1 , "b" : [ 2 , 3 ] }',
  '"\\u00e9\\u00E9"',
  '{"a\\u0062":1}',
];

const INVALID_CORPUS = [
  '',
  ' ',
  '\n\t\r ',
  '[1,]',
  '[,]',
  '[,1]',
  '[1,,2]',
  '{"a"}',
  '{"a":}',
  '{"a" 1}',
  '{"a":1,}',
  '{,}',
  '{"a":1,,"b":2}',
  '{"a":1 "b":2}',
  '[1 2]',
  '"\\v"',
  '"\t"',
  '"\n"',
  '"\u0000"',
  '"\u001f"',
  '"abc',
  '"abc\\',
  '"\\u12"',
  '"\\u12G4"',
  '"\\x41"',
  "\"\\'\"",
  "'a'",
  "{'a':1}",
  '{a:1}',
  '1.',
  '-',
  '--1',
  '+1',
  '.5',
  '1e',
  '1e+',
  '1.e1',
  '01',
  '-01',
  '00',
  '0x10',
  '0b1',
  '1_000',
  'NaN',
  'Infinity',
  '-Infinity',
  'undefined',
  'True',
  'False',
  'None',
  'nul',
  'tru',
  'fals',
  'nulll',
  'truefalse',
  ']',
  '}',
  '[',
  '{',
  '[}',
  '{]',
  '[1]]',
  '[1][2]',
  '{"a":1}{"b":2}',
  '1 2',
  '// c\n1',
  '/* c */ 1',
  '1 // c',
  '\u00a01',
  '1\u00a0',
  '\u2028 1',
  '\v1',
  '\f1',
  '\u3000{}',
  '{"a":1}\u0000',
  '[1,2',
  '{"a":[1,{"b":2}',
  '“a”',
];

describe('accepts and rejects exactly what JSON.parse does', () => {
  it('has a large enough hand-written corpus', () => {
    expect(VALID_CORPUS.length).toBeGreaterThanOrEqual(30);
    expect(INVALID_CORPUS.length).toBeGreaterThanOrEqual(30);
  });

  it.each(VALID_CORPUS.map((text) => ({ text })))('accepts $text', ({ text }) => {
    expect(jsonParses(text)).toBe(true);
    const { output } = formatJson(text, 2);
    expect(JSON.parse(output)).toEqual(JSON.parse(text));
  });

  it.each(INVALID_CORPUS.map((text) => ({ text })))('rejects $text', ({ text }) => {
    expect(jsonParses(text)).toBe(false);
    const error = errorOf(text);
    expect(error).toBeInstanceOf(SyntaxError);
    expect(error.line).toBeGreaterThanOrEqual(1);
    expect(error.column).toBeGreaterThanOrEqual(1);
    expect(error.offset).toBeGreaterThanOrEqual(0);
    expect(error.message.length).toBeGreaterThan(0);
  });

  it('agrees with JSON.parse on a seeded mutation fuzz (5000 cases)', () => {
    // mulberry32: a small deterministic PRNG, so a failure can be reproduced.
    let state = 20261208;
    const random = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const seeds = [
      '{"a":1,"b":[true,false,null],"c":{"d":"x\\ny","e":-0.5e+3}}',
      '[1,2.5,"é\\u00e9\\ud83d",{"k":[]},{},[[]],"\\/\\"\\\\"]',
      '  \n\t{ "name" : "x" ,\r\n "list" : [ 1 , 2 , 3 ] }  ',
      '"top"',
      '123',
      '-0',
      '1E+2',
      '[{"a":{"b":{"c":[1,[2,[3]]]}}}]',
      '{"a":1,"a":2,"b":{"a":3,"a":4}}',
      ...VALID_CORPUS,
    ];
    const alphabet = [
      '{', '}', '[', ']', ',', ':', '"', '\\', ' ', '\n', '\t', '\r', '0', '1', '9', '-', '+', '.', 'e', 'E',
      'u', 'n', 't', 'f', 'a', 'l', 's', 'r', "'", '/', '*', '\u00a0', '\ufeff', '\u0001', '\ud83d', 'x', 'b',
    ];

    let accepted = 0;
    let rejected = 0;
    for (let n = 0; n < 5000; n += 1) {
      let text = seeds[Math.floor(random() * seeds.length)];
      const edits = 1 + Math.floor(random() * 3);
      for (let e = 0; e < edits; e += 1) {
        const at = Math.floor(random() * (text.length + 1));
        const ch = alphabet[Math.floor(random() * alphabet.length)];
        const kind = random();
        if (kind < 0.33) {
          text = text.slice(0, at) + text.slice(at + 1);
        } else if (kind < 0.66) {
          text = text.slice(0, at) + ch + text.slice(at);
        } else {
          text = text.slice(0, at) + ch + text.slice(at + 1);
        }
      }

      // A leading BOM is the one documented difference: formatJson drops it.
      const reference = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
      const expectedOk = jsonParses(reference);
      if (formatSucceeds(text) !== expectedOk) {
        throw new Error(`disagrees with JSON.parse on ${JSON.stringify(text)}`);
      }

      if (expectedOk) {
        accepted += 1;
        const { output } = formatJson(text, 2);
        expect(JSON.parse(output)).toEqual(JSON.parse(reference));
        const minified = formatJson(text, 0).output;
        expect(JSON.parse(minified)).toEqual(JSON.parse(reference));
        expect(minifyJson(minified)).toBe(minified);
        expect(minifyJson(output)).toBe(minified);
      } else {
        rejected += 1;
      }
    }

    expect(accepted).toBeGreaterThan(500);
    expect(rejected).toBeGreaterThan(1000);
  });
});

describe('syntax errors', () => {
  const hintOf = (input: string) => errorOf(input).hint ?? '';

  const ERROR_CASES: Array<[input: string, fragment: string, line: number, column: number]> = [
    ['{"a":1,}', 'Trailing comma before "}"', 1, 7],
    ['[1,2,]', 'Trailing comma before "]"', 1, 5],
    ['{\n  "a": 1,\n}', 'Trailing comma before "}"', 2, 9],
    ['[\n  1,\n  2,\n  ]', 'Trailing comma before "]"', 3, 4],
    ["{'a':1}", 'Single-quoted string', 1, 2],
    ["[\n  'x'\n]", 'Single-quoted string', 2, 3],
    ['{a:1}', 'Object key a is not in double quotes', 1, 2],
    ['{\n  "a": 1,\n  b: 2\n}', 'Object key b is not in double quotes', 3, 3],
    ['{"a":1 // x\n}', 'Comment ("//")', 1, 8],
    ['/* c */{}', 'Comment ("/* */")', 1, 1],
    ['{"a":1,\n  /* c */ "b":2}', 'Comment ("/* */")', 2, 3],
    ['[1, // one\n2]', 'Comment ("//")', 1, 5],
    ['{"a":NaN}', '"NaN" is not valid JSON', 1, 6],
    ['{"a":Infinity}', '"Infinity" is not valid JSON', 1, 6],
    ['{"a":-Infinity}', '"-Infinity" is not valid JSON', 1, 6],
    ['{"a":undefined}', '"undefined" is not valid JSON', 1, 6],
    ['{"a":True}', '"True" must be lowercase', 1, 6],
    ['{"a":False}', '"False" must be lowercase', 1, 6],
    ['{"a":None}', '"None" is not valid JSON', 1, 6],
    ['{"a":01}', 'Number "01" has a leading zero', 1, 6],
    ['[\n  -007\n]', 'Number "007" has a leading zero', 2, 4],
    ['{"a":+1}', 'Number cannot start with "+"', 1, 6],
    ['{"a":0x1F}', 'Hexadecimal number', 1, 6],
    ['{"a":.5}', 'Number cannot start with a decimal point', 1, 6],
    ['{"a":5.}', 'Expected a digit after the decimal point', 1, 8],
    ['{"a":1e}', 'Expected a digit in the exponent', 1, 8],
    ['{"a":1e+}', 'Expected a digit in the exponent', 1, 9],
    ['{"a":-}', 'Expected a digit after "-"', 1, 7],
    ['{"a":"x\ny"}', 'Unescaped line feed (U+000A) inside a string', 1, 8],
    ['{\n  "a": "one\n  two"\n}', 'Unescaped line feed (U+000A) inside a string', 2, 12],
    ['{"a":"x\ty"}', 'Unescaped tab (U+0009) inside a string', 1, 8],
    ['{"a":"x\u0001y"}', 'Unescaped character U+0001 inside a string', 1, 8],
    ['{"a":"\\x41"}', 'Invalid escape sequence', 1, 7],
    ["{\"a\":\"\\'\"}", 'Invalid escape sequence', 1, 7],
    ['{"a":"\\u12"}', 'Incomplete \\u escape', 1, 7],
    ['{"a":"\\u12G4"}', 'Incomplete \\u escape', 1, 7],
    ['{"a":"abc', 'String is not closed', 1, 6],
    ['{\n  "a": "abc\\', 'String is not closed', 2, 8],
    ['[1 2]', 'Missing comma between elements', 1, 4],
    ['{"a":1 "b":2}', 'Missing comma between members', 1, 8],
    ['{\n  "a": 1\n  "b": 2\n}', 'Missing comma between members', 3, 3],
    ['{"a" 1}', 'Missing ":" after the key "a"', 1, 6],
    ['{"a"}', 'Missing ":" after the key "a"', 1, 5],
    ['[1,2}', 'Mismatched "}"', 1, 5],
    ['{"a":1]', 'Mismatched "]"', 1, 7],
    ['{\n  "a": [1,\n    2}', 'Mismatched "}"', 3, 6],
    ['{"a":1}}', 'Extra "}"', 1, 8],
    ['[1]]', 'Extra "]"', 1, 4],
    ['{"a":1}{"b":2}', 'Unexpected content after the end of the JSON document', 1, 8],
    ['{"a":1}\n{"b":2}', 'Unexpected content after the end of the JSON document', 2, 1],
    ['1 2', 'Unexpected content after the end of the JSON document', 1, 3],
    ['tru', 'Incomplete literal "tru"', 1, 1],
    ['hello', 'Unexpected word "hello"', 1, 1],
    ['\u00a0{}', 'U+00A0 (no-break space)', 1, 1],
    ['{“a”:1}', 'U+201C (curly double quote)', 1, 2],
    ['{"a":}', 'Expected a value, found "}"', 1, 6],
    ['[,1]', 'Expected a value, found ","', 1, 2],
    ['{"a":1,,}', 'Expected a double-quoted key, found ","', 1, 8],
  ];

  it.each(ERROR_CASES)('%j -> %s at line %i, column %i', (input, fragment, line, column) => {
    const error = errorOf(input);
    expect(error.message).toContain(fragment);
    expect([error.line, error.column]).toEqual([line, column]);
    expect(error.hint).toBeTruthy();
    expect(jsonParses(input)).toBe(false);
  });

  it('reports empty and blank input with the existing message', () => {
    for (const blank of ['', '   ', '\n\t\r\n']) {
      const error = errorOf(blank);
      expect(error.message).toBe(EMPTY_JSON_MESSAGE);
      expect([error.line, error.column, error.offset]).toEqual([1, 1, 0]);
    }
  });

  it('says which line the unclosed bracket was opened on', () => {
    const error = errorOf('{\n  "a": [1,\n    2');
    expect(error.message).toContain('the "[" at line 2, column 8 is never closed');
    expect(error.message).toContain('2 brackets are still open');
    expect(error.hint).toContain('"]"');
    expect([error.line, error.column]).toEqual([3, 6]);

    const single = errorOf('{"a":1');
    expect(single.message).toContain('the "{" at line 1, column 1 is never closed');
    expect(single.message).not.toContain('still open');
  });

  it('points at the closing bracket that does not match', () => {
    expect(errorOf('[1,2}').message).toContain('the "[" at line 1, column 1 must be closed with "]"');
    expect(hintOf('[1,2}')).toContain('"]"');
  });

  it('suggests line-by-line handling for NDJSON and concatenated documents', () => {
    expect(hintOf('{"a":1}\n{"b":2}')).toMatch(/NDJSON/);
    expect(hintOf('[1][2]')).toMatch(/NDJSON/);
    expect(hintOf('1 2')).not.toMatch(/NDJSON/);
  });

  it('gives a concrete fix in the hint', () => {
    expect(hintOf('{"a":1,}')).toContain('Delete the comma');
    expect(hintOf("{'a':1}")).toContain('double quotes');
    expect(hintOf('{a:1}')).toContain('"a"');
    expect(hintOf('{"a":01}')).toContain('Remove the leading zero (1)');
    expect(hintOf('{"a":0x1F}')).toContain('0x1F is 31');
    expect(hintOf('{"a":.5}')).toContain('0.5');
    expect(hintOf('{"a":"x\ny"}')).toContain('\\n');
    expect(hintOf('{"a":None}')).toContain('null');
    expect(hintOf('{"a":1} // x')).toContain('no comment syntax');
    expect(hintOf('{"a":"\\x41"}')).toContain('\\u0041');
  });

  it('counts lines at LF, CRLF and a lone CR, and columns in UTF-16 code units', () => {
    expect([errorOf('[1,\r\n2,\r\n?]').line, errorOf('[1,\r\n2,\r\n?]').column]).toEqual([3, 1]);
    expect([errorOf('[1,\r2,\r?]').line, errorOf('[1,\r2,\r?]').column]).toEqual([3, 1]);
    const emoji = errorOf('["😀", ?]');
    expect([emoji.line, emoji.column, emoji.offset]).toEqual([1, 8, 7]);
  });

  it('is a SyntaxError with the documented fields', () => {
    const error = errorOf('{"a":1,}');
    expect(error).toBeInstanceOf(SyntaxError);
    expect(error).toBeInstanceOf(JsonSyntaxError);
    expect(error.name).toBe('JsonSyntaxError');
    expect(error.offset).toBe(6);
    expect(() => beautifyJson('{', 2)).toThrow(JsonSyntaxError);
    expect(() => minifyJson('[1,]')).toThrow(JsonSyntaxError);
  });

  it('does not reuse the wording of the JavaScript engine', () => {
    for (const text of INVALID_CORPUS) {
      const { message } = errorOf(text);
      expect(message).not.toMatch(/in JSON at position|is not valid JSON, |Unexpected token/);
    }
  });
});

describe('error excerpt', () => {
  it('shows the offending line and a caret under the column', () => {
    const text = '{\n  "a": 1,\n  "b": ?\n}';
    const error = errorOf(text);
    expect(jsonErrorExcerpt(text, error)).toBe('  "b": ?\n       ^');
  });

  it('cuts a long line to about 40 characters on each side', () => {
    const text = `{"k":"${'x'.repeat(200)}", "bad": ?}`;
    const excerpt = jsonErrorExcerpt(text, errorOf(text));
    const [shown, caret] = excerpt.split('\n');
    expect(shown.startsWith('…')).toBe(true);
    expect(shown.endsWith('?}')).toBe(true);
    expect(shown.length).toBeLessThan(90);
    expect(shown[caret.length - 1]).toBe('?');
  });

  it('marks the end of the input and handles BOM, tabs and CRLF', () => {
    expect(jsonErrorExcerpt('{"a":1', errorOf('{"a":1'))).toBe('{"a":1\n      ^');
    expect(jsonErrorExcerpt('\ufeff{"a":?}', errorOf('\ufeff{"a":?}'))).toBe('{"a":?}\n     ^');
    expect(jsonErrorExcerpt('{\r\n\t"a": ?\r\n}', errorOf('{\r\n\t"a": ?\r\n}'))).toBe(' "a": ?\n      ^');
    expect(jsonErrorExcerpt('[1,]\r\n', errorOf('[1,]\r\n'))).toBe('[1,]\n  ^');
    expect(jsonErrorExcerpt('{"a":1\r\n', errorOf('{"a":1\r\n'))).toBe('{"a":1\n      ^');
  });
});

describe('duplicate keys', () => {
  it('reports the second and later occurrences with path and position', () => {
    const result = formatJson('{"a":1,"a":2}', 2);
    expect(result.duplicateKeys).toEqual([{ key: 'a', path: '$.a', line: 1, column: 8, firstLine: 1 }]);

    const three = formatJson('{\n  "a": 1,\n  "b": 2,\n  "a": 3,\n  "a": 4\n}', 2);
    expect(three.duplicateKeys).toEqual([
      { key: 'a', path: '$.a', line: 4, column: 3, firstLine: 2 },
      { key: 'a', path: '$.a', line: 5, column: 3, firstLine: 2 },
    ]);
  });

  it('builds JSONPath-style paths through objects and arrays', () => {
    const text = '{"user":{"roles":[{"id":1},{"id":2},{"id":3,"id":4}]}}';
    expect(formatJson(text, 0).duplicateKeys.map((d) => d.path)).toEqual(['$.user.roles[2].id']);
    expect(formatJson('{"a b":1,"a b":2}', 0).duplicateKeys[0].path).toBe('$["a b"]');
    expect(formatJson('{"1":1,"1":2}', 0).duplicateKeys[0].path).toBe('$["1"]');
    expect(formatJson('{"":1,"":2}', 0).duplicateKeys[0].path).toBe('$[""]');
    expect(formatJson('[{"x":{"y-z":1,"y-z":2}}]', 0).duplicateKeys[0].path).toBe('$[0].x["y-z"]');
  });

  it('compares decoded names, so an escaped spelling is the same key', () => {
    const result = formatJson('{"a":1,"\\u0061":2,"b\\/c":1,"b/c":2}', 0);
    expect(result.duplicateKeys.map((d) => [d.key, d.path])).toEqual([
      ['a', '$.a'],
      ['b/c', '$["b/c"]'],
    ]);
  });

  it('does not count the same name in different objects', () => {
    expect(formatJson('[{"a":1},{"a":2}]', 0).duplicateKeys).toEqual([]);
    expect(formatJson('{"a":{"a":{"a":1}}}', 0).duplicateKeys).toEqual([]);
    expect(formatJson('{"a":[{"a":1}],"b":{"a":1}}', 0).duplicateKeys).toEqual([]);
  });

  it('treats names like __proto__ and constructor as ordinary keys', () => {
    expect(formatJson('{"__proto__":1,"constructor":2,"toString":3,"hasOwnProperty":4}', 0).duplicateKeys).toEqual([]);
    const result = formatJson('{"__proto__":1,"__proto__":2,"constructor":1,"constructor":2}', 0);
    expect(result.duplicateKeys.map((d) => [d.key, d.path])).toEqual([
      ['__proto__', '$.__proto__'],
      ['constructor', '$.constructor'],
    ]);
    expect(result.output).toBe('{"__proto__":1,"__proto__":2,"constructor":1,"constructor":2}');
  });
});

describe('inexact numbers', () => {
  const INEXACT_CASES: Array<[literal: string, readAs: string]> = [
    ['1e400', 'null'],
    ['-1e400', 'null'],
    ['12345678901234567890', '12345678901234567000'],
    ['-12345678901234567890', '-12345678901234567000'],
    ['12345678901234567890.5', '12345678901234567000'],
    ['9007199254740993', '9007199254740992'],
    ['1e-400', '0'],
    ['0.1000000000000000055511151231257827', '0.1'],
    ['3.141592653589793238462643383279', '3.141592653589793'],
  ];

  it.each(INEXACT_CASES)('flags %s, which reads as %s', (literal, readAs) => {
    const result = formatJson(`[${literal}]`, 0);
    expect(result.inexactNumbers).toEqual([{ literal, line: 1, column: 2, readAs }]);
    expect(result.output).toBe(`[${literal}]`);
  });

  it.each([
    '1.0',
    '10.50',
    '1e2',
    '1E+2',
    '-0',
    '-0.0',
    '0e5',
    '0.1',
    '100',
    '1.10',
    '0.30000000000000004',
    '9007199254740991',
    '-9007199254740991',
    '123456789012345',
    '5e-324',
    '1.7976931348623157e308',
    '1e21',
    '1e+21',
    '0.000001',
    '1e-7',
  ])('does not flag %s', (literal) => {
    expect(formatJson(`[${literal}]`, 0).inexactNumbers).toEqual([]);
  });

  it('does not look inside strings and reports line and column', () => {
    const result = formatJson('{\n  "s": "99999999999999999999",\n  "n": [1, 99999999999999999999]\n}', 2);
    expect(result.inexactNumbers).toEqual([
      { literal: '99999999999999999999', line: 3, column: 12, readAs: '100000000000000000000' },
    ]);
  });

  it('reports every case in the issue', () => {
    const text = '[1e400,1.0,10.50,1e2,1.23456789012345678901,12345678901234567890.5]';
    expect(formatJson(text, 0).inexactNumbers.map((n) => [n.literal, n.readAs])).toEqual([
      ['1e400', 'null'],
      ['1.23456789012345678901', JSON.stringify(Number('1.23456789012345678901'))],
      ['12345678901234567890.5', '12345678901234567000'],
    ]);
  });
});

describe('byte order mark', () => {
  it('removes a leading U+FEFF and says so', () => {
    const result = formatJson('\ufeff{"a":1}', 2);
    expect(result.strippedBom).toBe(true);
    expect(result.output).toBe('{\n  "a": 1\n}');
    expect(formatJson('{"a":1}', 2).strippedBom).toBe(false);
    expect(minifyJson('\ufeff[1]')).toBe('[1]');
  });

  it('counts positions after the BOM', () => {
    const error = errorOf('\ufeff{"a":}');
    expect([error.line, error.column, error.offset]).toEqual([1, 6, 5]);
  });

  it('treats a BOM alone as empty input and rejects a second one', () => {
    expect(errorOf('\ufeff').message).toBe(EMPTY_JSON_MESSAGE);
    const second = errorOf('\ufeff\ufeff{}');
    expect(second.message).toContain('U+FEFF (byte order mark)');
    expect([second.line, second.column]).toEqual([1, 1]);
    expect(errorOf('{"a":1}\ufeff').message).toContain('U+FEFF');
  });
});

describe('large and deeply nested input', () => {
  it('handles 100000 levels of arrays without overflowing the stack', () => {
    const depth = 100000;
    const text = '['.repeat(depth) + ']'.repeat(depth);
    expect(minifyJson(text)).toBe(text);
    expect(formatJson(text, 0).output).toBe(text);
  });

  it('indents a document nested 2000 levels deep', () => {
    const depth = 2000;
    const text = '['.repeat(depth) + '1' + ']'.repeat(depth);
    const pretty = beautifyJson(text, 2);
    expect(pretty.startsWith('[\n  [\n    [')).toBe(true);
    expect(pretty.split('\n')).toHaveLength(2 * depth + 1);
    expect(minifyJson(pretty)).toBe(text);
  });

  it('refuses to build indented output that would be gigabytes, instead of crashing', () => {
    // Indentation is quadratic in depth: 100000 levels would need about 20 billion characters.
    const text = '['.repeat(100000) + ']'.repeat(100000);
    expect(() => beautifyJson(text, 2)).toThrow(RangeError);
  });

  it('handles 50000 levels of objects with a value at the bottom', () => {
    const depth = 50000;
    const text = '{"a":'.repeat(depth) + '1e400' + '}'.repeat(depth);
    const result = formatJson(text, 0);
    expect(result.output).toBe(text);
    expect(result.inexactNumbers).toHaveLength(1);
  });

  it('reports an unclosed deep document instead of overflowing', () => {
    expect(() => minifyJson('['.repeat(100000))).toThrow('100000 brackets are still open');
  });

  it('formats about 5 MB in one pass', { timeout: 30000 }, () => {
    const row = '{"id":1,"name":"user éé","price":10.50,"tags":["a","b"],"nested":{"x":1.0,"y":null}}';
    const text = `[${Array.from({ length: Math.ceil(5_000_000 / (row.length + 1)) }, () => row).join(',')}]`;
    expect(text.length).toBeGreaterThan(4_900_000);

    const started = Date.now();
    const pretty = formatJson(text, 2);
    const elapsed = Date.now() - started;

    expect(minifyJson(pretty.output)).toBe(text);
    expect(pretty.duplicateKeys).toEqual([]);
    expect(elapsed).toBeLessThan(15000);
  });
});
