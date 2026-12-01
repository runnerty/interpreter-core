'use strict';

// Smoke tests of the built package (index.cjs) for the functions that depend on third-party packages
// (lodash, moment, uuid, object-sizeof). In 4.x functions return raw values (numbers, booleans).
const { test } = require('node:test');
const assert = require('node:assert');
const interpreter = require('../index.cjs');

const values = {
  html: '<a href="x">&\'</a>',
  escaped: '&lt;b&gt;&amp;&quot;',
  ns: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
  a: 'A'
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const interpret = (input, params = values, options) => interpreter.interpret(input, params, options);

test('values', async () => {
  assert.strictEqual(await interpret('@GV(a)'), 'A');
  assert.deepStrictEqual(await interpret({ x: ['@GV(a)', 'b'] }), { x: ['A', 'b'] });
});

test('html escape/unescape (lodash)', async () => {
  assert.strictEqual(await interpret('@HTMLESCAPE(@GV(html))'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.strictEqual(await interpret('@HTMLUNESCAPE(@GV(escaped))'), '<b>&"');
});

test('dates (moment)', async () => {
  assert.strictEqual(await interpret('@DATEFORMAT(20260131,YYYYMMDD,YYYY-MM-DD)'), '2026-01-31');
  assert.strictEqual(await interpret('@DATEFORMAT(20260131,YYYYMMDD,YYYY-MM-DD,en,months,1)'), '2026-02-28');
  assert.strictEqual(await interpret('@LASTDAY(20260215,YYYYMMDD,YYYY-MM-DD)'), '2026-02-28');
  assert.strictEqual(await interpret('@DATEFORMAT(20260131,YYYYMMDD,MMMM,es)'), 'enero');
});

test('uuid', async () => {
  assert.strictEqual(await interpret('@UUIDVALIDATE(@GV(ns))'), true);
  assert.strictEqual(await interpret('@UUIDVERSION(@GV(ns))'), 1);
  const v4 = await interpret('@UUID()');
  assert.match(v4, UUID);
  assert.strictEqual(v4[14], '4');
});

test('max size (object-sizeof): bigger inputs are returned as they are', async () => {
  assert.strictEqual(await interpret('@GV(a)', values, { maxSize: 1000 }), 'A');
  assert.strictEqual(await interpret('@GV(a)', values, { maxSize: 1 }), '@GV(a)');
});

test('arithmetic', async () => {
  const cases = {
    '@ADD(2,3)': 5,
    '@ADD(2.5,0.5)': 3,
    '@ADD(1,2,3)': 6,
    '@ADD()': 0,
    '@ADD(@GV(four),1)': 5,
    '@SUBTRACT(5,3)': 2,
    '@MULTIPLY(2,3)': 6,
    '@DIVIDE(7,2)': 3.5,
    '@MODULUS(7,3)': 1,
    '@ROUND(1.5)': 2,
    'Total: @ADD(2,3)': 'Total: 5'
  };
  for (const [expression, expected] of Object.entries(cases)) {
    assert.strictEqual(await interpret(expression, { four: '4' }), expected, expression);
  }
  assert.ok(Number.isNaN(await interpret('@ADD(a,1)', {})));
});
