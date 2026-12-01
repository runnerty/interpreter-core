# @runnerty/interpreter-core changelog

## 3.1.3

### Bug fixes

- **`@ADD` adds its arguments.** It concatenated them as text, because the arguments arrive as strings.

  | Expression         | 3.1.2          | 3.1.3        |
  | ------------------ | -------------- | ------------ |
  | `@ADD(2,3)`        | `"023"`        | `"5"`        |
  | `@ADD(2.5,0.5)`    | `"02.50.5"`    | `"3"`        |
  | `Total: @ADD(2,3)` | `"Total: 023"` | `"Total: 5"` |
  | `@ADD(a,1)`        | `"0a1"`        | `"NaN"`      |

  If a plan relied on the old result (for example to join texts), use `@CONCAT` instead.

- **Values can reference other values.** In `{ ENV: 'prod', FILE: '/data/@GV(ENV)/out.csv' }`, `@GV(FILE)` gave `/data//out.csv`: each value was resolved without the others. Values with references are now resolved again with the result of the previous pass until they do not change (at most 5 passes, which also ends circular references). Values without references are evaluated once, as before.
- **An invalid expression rejects.** The promise was never settled (the error was thrown inside it), so a chain or process using it could stay waiting for ever. Now it rejects with the error message.
- **A function name without parentheses is plain text.** `mail bob@uuid today` or `x @max y` threw an error inside the interpreter (and never settled). They are now kept as they are.

### Dependencies

Security updates: lodash 4.18.1, moment 2.31.0, uuid 11.1.1, object-sizeof 2.7.1.

- **moment 2.31** changes the text of some dates in a few locales: Catalan (typographic apostrophe, `1 d’abril`), Czech, Indonesian, Swedish, Ukrainian, Georgian and Dutch (Belgium). Spanish, English, French and German are unchanged.
- **uuid 11**: `@UUIDVALIDATE` also accepts version 6, 7 and 8 UUIDs and the "max" UUID (`ffffffff-ffff-ffff-ffff-ffffffffffff`), and `@UUIDVERSION` returns their version.

### Maintenance

- Tests (`npm test`) and a `files` list: only `index.js` and `lib/` are published.
