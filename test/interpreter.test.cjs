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

test('function names ending with digits (@UUIDV1...@UUIDV5)', async () => {
  assert.strictEqual(await interpret('@UUIDV5(runnerty,@GV(ns))'), '6e91a3cc-ca5f-5b17-ace0-468babda7ab8');
  assert.strictEqual(await interpret('@UUIDV3(runnerty,@GV(ns))'), '1182ccde-a8a2-381e-8967-c718e3c7371d');
  const v4 = await interpret('@UUIDV4()');
  const v1 = await interpret('@UUIDV1()');
  assert.match(v4, UUID);
  assert.strictEqual(v4[14], '4');
  assert.match(v1, UUID);
  assert.strictEqual(v1[14], '1');
  // Text with @ and digits that is not a function call is kept as it is:
  assert.strictEqual(await interpret('user@host1 @GV(a)'), 'user@host1 A');
  for (const text of [
    'bob@uuidv4.io',
    'id-@UUIDV4.json',
    '@UUIDV4_x',
    'bob@uuid.io',
    'mail bob@uuidv4 today',
    'bob@uuidv4'
  ]) {
    assert.strictEqual(await interpret(text), text, text);
  }
  for (const text of ['@UUIDV4x()', '@UUIDV4 ()', '@unknown(1)']) {
    assert.strictEqual(await interpret(text), text, text);
  }
  // Calls inside a text:
  assert.match(await interpret('id @UUIDV4() x'), /^id [0-9a-f-]{36} x$/);
});

test('negative numbers as arguments', async () => {
  assert.strictEqual(await interpret('@ABS(-3)'), 3);
  assert.strictEqual(await interpret('@ROUND(-1.6)'), -2);
  assert.strictEqual(await interpret('@ADD(-1,1)'), 0);
  assert.strictEqual(await interpret('@SUBTRACT(5, -3)'), 8);
  assert.strictEqual(await interpret('@MULTIPLY(-2,3)'), -6);
  // A minus sign outside an argument is text:
  assert.strictEqual(await interpret('a-b'), 'a-b');
  assert.strictEqual(await interpret('range 1-5'), 'range 1-5');
  assert.strictEqual(await interpret('@GV(x) - 1', { x: '7' }), '7 - 1');
});

test('parentheses and commas outside a function call are plain text', async () => {
  const texts = [
    'a, b',
    'x,y',
    'a (b) c',
    '(a)',
    'f(x)',
    '[1,2,3]',
    '{"k": 1, "j": [1,2]}',
    'tar -czf a.tgz b,c',
    'SELECT a, b FROM t WHERE c IN (1,2)',
    'a,,b',
    ',a',
    'a,',
    '(',
    ')',
    '()',
    '(-5)'
  ];
  for (const text of texts) {
    assert.strictEqual(await interpret(text), text, text);
  }
  // Around function calls:
  assert.strictEqual(await interpret('(@GV(a))'), '(A)');
  assert.strictEqual(await interpret('@GV(a), @GV(a)'), 'A, A');
  assert.strictEqual(await interpret('@UPPER(x) (y)'), 'X (y)');
  assert.strictEqual(await interpret('@CONCAT(a,b), c'), 'ab, c');
  // In the values of an object and in the parameters:
  assert.deepStrictEqual(await interpret({ sql: 'IN (1,2)', list: ['x, y'] }), { sql: 'IN (1,2)', list: ['x, y'] });
  assert.strictEqual(await interpret('@GV(csv)', { csv: '1,2,3' }), '1,2,3');
  // Arguments are still separated by commas:
  assert.strictEqual(await interpret('@CONCAT(a, b, c)'), 'abc');
  assert.strictEqual(await interpret('@MAX(1, 2, 3)'), 3);
});

test('function names without parentheses are plain text', async () => {
  for (const text of ['mail bob@uuid today', '@UUID', 'x @max y', 'bob@gmail.com']) {
    assert.strictEqual(await interpret(text), text, text);
  }
});

test('several results are joined as text, never added', async () => {
  assert.strictEqual(await interpret('@ADD(1,2)@ADD(3,4)'), '37');
  assert.strictEqual(await interpret('@EQ(1,1)@EQ(1,1)'), 'truetrue');
  assert.strictEqual(await interpret('@ADD(1,2) units'), '3 units');
  assert.strictEqual(await interpret('x @GV(o)', { o: { k: 1 } }), 'x {"k":1}');
  // A single result keeps its type:
  assert.strictEqual(await interpret('@ADD(1,2)'), 3);
  assert.deepStrictEqual(await interpret('@GV(o)', { o: { k: 1 } }), { k: 1 });
});

test('@FOROF applies a quoted template to every item', async () => {
  const items = { items: [{ n: 1, t: 'x' }, { n: 2, t: 'y' }] };
  assert.deepStrictEqual(await interpret(`@FOROF(@GV(items), '{"id":"@GV(n)","t":"@GV(t)"}')`, items), [
    { id: 1, t: 'x' },
    { id: 2, t: 'y' }
  ]);
  assert.deepStrictEqual(await interpret(`@FOROF(@GV(items), 'item @GV(n), type (@GV(t))')`, items), [
    'item 1, type (x)',
    'item 2, type (y)'
  ]);
});

test('values that reference other values', async () => {
  const params = () => ({
    ENV: 'prod',
    FILE: '/data/@GV(ENV)/out.csv',
    LABEL: '@GV(FILE) [@GV(ENV)]',
    SELF: 'x@GV(SELF)',
    A: '@GV(B)',
    B: '@GV(A)'
  });
  assert.strictEqual(await interpret('@GV(FILE)', params()), '/data/prod/out.csv');
  assert.strictEqual(await interpret('@GV(LABEL)', params()), '/data/prod/out.csv [prod]');
  assert.match(await interpret('@GV(SELF)', params()), /^x+$/);
  assert.ok((await interpret('@GV(A)', params())) !== undefined);
  const ids = await interpret('@GV(ID) @GV(COPY)', { ID: '@UUID()', COPY: '@GV(ID)' });
  const [id, copy] = ids.split(' ');
  assert.strictEqual(copy, id);
});
