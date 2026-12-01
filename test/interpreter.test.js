'use strict';

// Smoke tests of the functions that depend on third-party packages (lodash, moment, uuid, object-sizeof).
// Expected values are the ones produced by 3.1.2: dependency updates must not change them.
const { test } = require('node:test');
const assert = require('node:assert');
const interpreter = require('../index.js');

const values = {
  html: '<a href="x">&\'</a>',
  escaped: '&lt;b&gt;&amp;&quot;',
  ns: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
  a: 'A'
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

test('values', async () => {
  assert.strictEqual(await interpreter('@GV(a)', values), 'A');
  assert.deepStrictEqual(await interpreter({ x: ['@GV(a)', 'b'] }, values), { x: ['A', 'b'] });
});

test('html escape/unescape (lodash)', async () => {
  assert.strictEqual(
    await interpreter('@HTMLESCAPE(@GV(html))', values),
    '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;'
  );
  assert.strictEqual(await interpreter('@HTMLUNESCAPE(@GV(escaped))', values), '<b>&"');
});

test('dates (moment)', async () => {
  assert.strictEqual(await interpreter('@DATEFORMAT(20260131,YYYYMMDD,YYYY-MM-DD)', values), '2026-01-31');
  assert.strictEqual(await interpreter('@DATEFORMAT(20260131,YYYYMMDD,YYYY-MM-DD,en,days,1)', values), '2026-02-01');
  assert.strictEqual(await interpreter('@DATEFORMAT(20260131,YYYYMMDD,YYYY-MM-DD,en,months,1)', values), '2026-02-28');
  assert.strictEqual(await interpreter('@LASTDAY(20260215,YYYYMMDD,YYYY-MM-DD)', values), '2026-02-28');
  assert.strictEqual(await interpreter('@DATEFORMAT(20260131,YYYYMMDD,MMMM,es)', values), 'enero');
  assert.strictEqual(await interpreter('@GETDATE(YYYY)', values), String(new Date().getFullYear()));
});

test('uuid', async () => {
  assert.strictEqual(await interpreter('@UUIDV5(runnerty,@GV(ns))', values), '6e91a3cc-ca5f-5b17-ace0-468babda7ab8');
  assert.strictEqual(await interpreter('@UUIDV3(runnerty,@GV(ns))', values), '1182ccde-a8a2-381e-8967-c718e3c7371d');
  assert.strictEqual(await interpreter('@UUIDVALIDATE(@GV(ns))', values), 'true');
  assert.strictEqual(await interpreter('@UUIDVERSION(@GV(ns))', values), '1');
  const v4 = await interpreter('@UUID()', values);
  const v1 = await interpreter('@UUIDV1()', values);
  assert.match(v4, UUID);
  assert.strictEqual(v4[14], '4');
  assert.match(v1, UUID);
  assert.strictEqual(v1[14], '1');
});

test('max size (object-sizeof): bigger inputs are returned as they are', async () => {
  assert.strictEqual(await interpreter('@GV(a)', values, undefined, 1000), 'A');
  assert.strictEqual(await interpreter('@GV(a)', values, undefined, 1), '@GV(a)');
});

test('arithmetic', async () => {
  const cases = {
    '@ADD(2,3)': '5',
    '@ADD(2.5,0.5)': '3',
    '@ADD(-1,1)': '0',
    '@ADD(1,2,3)': '6',
    '@ADD(1)': '1',
    '@ADD()': '0',
    '@ADD(@GV(four),1)': '5',
    '@ADD(a,1)': 'NaN',
    '@SUBTRACT(5,3)': '2',
    '@SUBTRACT(5,3,1)': '1',
    '@MULTIPLY(2,3)': '6',
    '@DIVIDE(7,2)': '3.5',
    '@MODULUS(7,3)': '1',
    '@POW(2,3)': '8',
    '@MAX(2,10)': '10',
    '@MIN(2,10)': '2',
    '@ROUND(1.5)': '2'
  };
  for (const [expression, expected] of Object.entries(cases)) {
    assert.strictEqual(await interpreter(expression, { four: '4' }), expected, expression);
  }
});

test('function names without parentheses are plain text', async () => {
  for (const text of ['mail bob@uuid today', '@UUID', 'x @max y', 'bob@gmail.com']) {
    assert.strictEqual(await interpreter(text, values), text, text);
  }
  assert.strictEqual(await interpreter('@CONCAT(@uuid, x)', values), '@uuidx');
});

test('an invalid expression rejects instead of never settling', async () => {
  const withTimeout = promise =>
    Promise.race([
      promise,
      new Promise((resolve, reject) => setTimeout(() => reject(new Error('never settled')), 1000))
    ]);
  for (const input of ['@GV(', { bad: '@GV(' }, ['ok', '@GV(']]) {
    await assert.rejects(withTimeout(interpreter(input, { CHAIN_ID: 'C' })), /Interpreter:CHAIN: C/);
  }
});

test('values that reference other values', async () => {
  const params = () => ({
    ENV: 'prod',
    FILE: '/data/@GV(ENV)/out.csv',
    LABEL: '@GV(FILE) (@GV(ENV))',
    SELF: 'x@GV(SELF)',
    A: '@GV(B)',
    B: '@GV(A)'
  });
  assert.strictEqual(await interpreter('@GV(FILE)', params()), '/data/prod/out.csv');
  assert.strictEqual(await interpreter('@GV(LABEL)', params()), '/data/prod/out.csv (prod)');
  // Self and circular references end (with a limited depth):
  assert.match(await interpreter('@GV(SELF)', params()), /^x+$/);
  assert.strictEqual(typeof (await interpreter('@GV(A)', params())), 'string');
  // A value with a function and no reference is evaluated once (all the references see the same one):
  const ids = await interpreter('@GV(ID) @GV(COPY)', { ID: '@UUID()', COPY: '@GV(ID)' });
  const [id, copy] = ids.split(' ');
  assert.strictEqual(copy, id);
});
