# @runnerty/interpreter-core changelog

## 4.0.2

### Bug fixes

- **`@ADD` adds its arguments.** It concatenated them as text, because the arguments arrive as strings.

  | Expression         | 4.0.1          | 4.0.2        |
  | ------------------ | -------------- | ------------ |
  | `@ADD(2,3)`        | `"023"`        | `5`          |
  | `@ADD(2.5,0.5)`    | `"02.50.5"`    | `3`          |
  | `Total: @ADD(2,3)` | `"Total: 023"` | `"Total: 5"` |
  | `@ADD(a,1)`        | `"0a1"`        | `NaN`        |

  If a plan relied on the old result (for example to join texts), use `@CONCAT` instead.

- **Parentheses and commas outside a function call are kept.** Since 4.0.0 they were removed from any text, and from the values received as parameters.

  | Text                                  | 4.0.1                             | 4.0.2                                 |
  | ------------------------------------- | --------------------------------- | ------------------------------------- |
  | `a, b`                                | `a b`                             | `a, b`                                |
  | `SELECT a, b FROM t WHERE c IN (1,2)` | `SELECT a b FROM t WHERE c IN 12` | `SELECT a, b FROM t WHERE c IN (1,2)` |
  | `[1,2,3]`                             | `[123]`                           | `[1,2,3]`                             |
  | `(@GV(a))` with `a = A`               | `A`                               | `(A)`                                 |

- **Values can reference other values.** In `{ ENV: 'prod', FILE: '/data/@GV(ENV)/out.csv' }`, `@GV(FILE)` gave `/data//out.csv`: each value was resolved without the others. Values with references are now resolved again with the result of the previous pass until they do not change (at most 5 passes, which also ends circular references). Values without references are evaluated once, as before.
- **Several results in one text are joined, never added.** Since 4.0.0 two numbers or booleans next to each other were added: `@EQ(1,1)@EQ(1,1)` gave `2`. They are now joined as text (`truetrue`), as in 3.x. An object inside a text is written as JSON instead of `[object Object]`. A single result keeps its type.
- **A function name without parentheses is plain text.** `mail bob@uuid today` or `x @max y` threw an error; they are now kept as they are.
- **`@UUIDV1()`, `@UUIDV3()`, `@UUIDV4()` and `@UUIDV5()` work again.** Since 4.0.0 they were returned as text. A name ending in digits is a call only when it is followed by `(`; other text (`bob@uuidv4.io`, `mail bob@uuidv4 today`) is unchanged.
- **Negative numbers as arguments.** `@ABS(-3)`, `@ROUND(-1.5)` or `@SUBTRACT(5,-3)` returned `null`. A minus sign is part of a number only at the start of an argument; elsewhere (`a-b`, `1-5`) it is still text.

### Dependencies

Security updates: lodash 4.18.1, moment 2.31.0, uuid 11.1.1, object-sizeof 2.7.1.

- **moment 2.31** changes the text of some dates in a few locales: Catalan (typographic apostrophe, `1 d’abril`), Indonesian, Swedish, Ukrainian, Georgian and Dutch (Belgium). Spanish, English, French and German are unchanged.

### Maintenance

- Tests (`npm test`) and a `files` list: only `index.cjs`, `index.js` and `lib/` are published.
