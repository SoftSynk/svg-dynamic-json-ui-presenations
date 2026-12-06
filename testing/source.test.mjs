import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatJson, setThemeToken } from '../playground/source.mjs';

test('formatting preserves exact number and string lexemes', () => {
  const input = String.raw`{"data":[9007199254740993,1E+08,-0,"\u0061","escaped \"quote\""],"empty":{}}`;
  const expected = String.raw`{
  "data": [
    9007199254740993,
    1E+08,
    -0,
    "\u0061",
    "escaped \"quote\""
  ],
  "empty": {}
}`;
  assert.equal(formatJson(input), expected);
  assert.throws(() => formatJson('[1,]'), SyntaxError);
});

test('formatting enforces the source byte budget after indentation', () => {
  // This valid JSON is inside the input budget, but indentation expands it.
  const nested = '['.repeat(40) + '0,'.repeat(120_000) + '0' + ']'.repeat(40);
  assert.throws(() => formatJson(nested), /exceeds 256 KiB/);
  const unicode = '{"entry":"' + 'é'.repeat(131_065) + '"}';
  assert.throws(() => formatJson(unicode), /exceeds 256 KiB/);
});

test('editing a token preserves text outside the effective override', () => {
  const input = String.raw`{"tokens":{"text":"#ffffff"},"data":{"amount":9007199254740993},"tok\u0065ns":{"text":"#171717"}}`;
  const updated = setThemeToken(input, 'text', '#123456');
  assert.equal(updated, input.replace('#171717', '#123456'));
  assert.equal(JSON.parse(updated).tokens.text, '#123456');
  assert.equal(setThemeToken('{"data":1e-6}', 'text', '#123456'), '{"data":1e-6, "tokens": {"text":"#123456"}}');
  assert.deepEqual(JSON.parse(setThemeToken('{"tokens":{}}', 'text', '#123456')), { tokens: { text: '#123456' } });
  assert.throws(() => setThemeToken('{"tokens":[]}', 'text', '#123456'), /overrides must be an object/);
});

test('formatting and token editing preserve a leading UTF-8 byte order mark', () => {
  const input = '\uFEFF' + String.raw`{"data":{"amount":9007199254740993}}`;
  const formatted = formatJson(input);
  assert.equal(formatted, '\uFEFF' + formatJson(input.slice(1)));
  const updated = setThemeToken(input, 'text', '#123456');
  assert.equal(updated, '\uFEFF' + setThemeToken(input.slice(1), 'text', '#123456'));
});
