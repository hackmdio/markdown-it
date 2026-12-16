# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).


## [14.2.1] - Unreleased
### Fixed
- Positions of table cells (`th_open`/`td_open`, `inline`, `th_close`/`td_close`)
  in rows without a leading or trailing `|`. Without a leading `|`, every
  cell was one character too far right (`a | b` put the second `th_open` on
  the space after `|`); the first open token now sits at the start of its
  cell with `size` 0. Without a trailing `|`, the last close token had
  `size` 1 and covered the newline; it now sits at the end of the cell with
  `size` 0. Autocompleted cells (missing from a row) sit at the end of the
  line with `size` 0 instead of past it. Unicode whitespace before a row
  (e.g. U+00A0, removed by `trim()` but not counted by `tShift`) no longer
  moves its cells to the left. Header `inline` tokens have
  `map` set to the header line instead of the delimiter line. Rendered HTML
  is unchanged.
- Positions of inline tokens whose lines a rule reads again with
  `StateBlock#getLines` after they were pushed (e.g. a plugin probing earlier
  lines): each call overwrote `lineOffsets` and `linePads` for its lines, and
  inline parsing used the overwritten values. They are now saved before a
  call overwrites them and written back before the token is parsed, so during
  inline parsing the arrays (and `utils.getLineOffset` / `utils.getLinePad`)
  hold the values of the token being parsed. Built-in rules never did this,
  so positions without such plugins are unchanged. Values a rule writes
  before a token is pushed still apply to tokens built without `getLines`
  (tables): probe lines with `getLine`, `bMarks` and `eMarks`. Rendered HTML
  is unchanged.
- `paragraph_close.position` of multi-line paragraphs in containers is the
  source position right after the last content character. It was short by
  the container markers dropped before later lines (`> a\n> b` gave 5
  instead of 7). Rendered HTML is unchanged.
- The `size` of a `fence` token without a closing marker (closed by the end
  of the document or of its container) ends at the end of the last line in
  its `map`, without the newline, like a closed fence. It used to end
  wherever the closing marker search stopped: short of the last line
  (`` ```\nx\ny `` gave 6 instead of 7) or past its newline. `position`,
  `content`, `map`, `meta` and rendered HTML are unchanged.
- The `positionOffset` of the core `inline` rule (e.g.
  `md.core.ruler.at('inline', state => inline(state, 18))` to account for a
  stripped front matter) also shifts `meta.srcLineStarts` of `fence` and
  `code_block` tokens, which are absolute offsets like `token.position`. It
  shifted only `position` (`` > ```\n> code\n> ``` `` with an offset of 18 gave
  `[8]` instead of `[26]`). Without an offset, nothing changes.
- Positions of the inline children of table cells containing `\|`. The table
  rule drops the backslash before parsing the cell, so children after a `\|`
  started one character too early per `\|`, and children spanning one were
  one character too short (`| a | b *c* \| *d* |` put the second `em_open` on
  the space before `*d*`, and the text `' | '` had `size` 3). The backslash
  now belongs to the token that contains its `|` (that text starts on the
  space before the backslash, `size` 4); a 0-length token right before a `\|`
  stays before the backslash. Only cells made by the built-in table rule are
  mapped; the `inline` token itself keeps `size` equal to `content.length`.
  Children spanning a `\|` now have a `size` larger than their
  `content.length` (as escapes and entities do), and `text_join` keeps them
  separate. Rendered HTML is unchanged. Known limitation: inside a token spanning a
  `\|` (text, single line `code_inline`), `position + index` is still one
  character short per `\|` before the index: the text `a | x` of `a \| x`
  covers `a \| x` (`size` 6), but `position + 4` is the space before `x`.
  This is no worse than in 14.2.0; mapping it needs a new field. Also with
  `linkify`: links found without a protocol (`www.x.com` in
  `| a \| www.x.com b |`) and the text after them still start one character
  early per `\|` before them, as in 14.2.0, since the core `linkify` rule
  splits the text after the mapping. Links with a protocol are mapped.

### Performance
- `StateInline` defines the `pending` getter and setter once on its
  prototype instead of on every instance. Each instance had its own
  accessor functions, which slowed down every access to `state.pending`.
  Rendering the benchmark samples takes about half the time (geometric
  mean -54%; inline samples -29% to -79%, block samples unchanged to
  -76%). The per-instance accessor dates from fork PR #8 (2023), so
  rendering is also about twice as fast as before the source positions of
  #22. Reading and writing `state.pending` (including from plugins)
  behaves as before; it is no longer an own property of the instance.
  HTML and every token field are unchanged.

### Documentation
- The `size` of the `inline` token of paragraphs and setext headings is the
  length of its `content`, not of its source (unchanged).
- A custom core `block` rule must store the return value of
  `md.block.parse` as `state.blockState`, as the built-in rule does:
  `utils.getLineOffset` and `utils.getLinePad` read the line offsets from
  it. Without it (e.g. a rule written for upstream markdown-it) they return
  0 without an error, and inline positions after the first line of a
  container are off (`em_open` of `> a\n> b *c*` at 6 instead of 8).
  Behavior is unchanged.
- `zwspIndent`: the U+200B prepended to a code line stand for every source
  character stripped before the line text within its container, not only
  the indent. On the first line of a list item that starts with an indented
  code block, they include the list marker and the spaces after it, for
  each list item opened on that line: `-\t  s` and `-     s` give 4 and 6
  U+200B, the first one standing for `-`. Blockquote markers (`>`) are
  never included. The 14.1.3 and 14.2.0 notes said container markers were
  not included. The number of U+200B, `meta.srcLineStarts` and the mapping
  rule are unchanged.


## [14.2.0] - 2026-11-18
### Changed
- `meta.srcLineStarts` of `fence` and `code_block` tokens is the source offset
  of the first character of each line, also on lines with a partially
  consumed tab (`meta.srcLinePads`). In 14.1.3 it was a base that could lie
  in the previous line or before the source (`>\t\tfoo` gave `[-1]`). The
  mapping of characters on those lines changes accordingly, see the
  `zwspIndent` option; other lines are unchanged.


## [14.1.3] - 2026-10-21
### Added
- `zwspIndent` option (`true` by default, the output of earlier versions):
  `false` keeps the content of fenced and indented code blocks without the
  U+200B prepended for each stripped indent character.
- Source mapping of code: `meta.srcLineStarts`, `meta.indentZwsp` and
  `meta.srcLinePads` on `fence` and `code_block` tokens (absolute offsets),
  and `meta.contentLineStarts`, `meta.srcLineOffsets` and `meta.srcLinePads`
  on `code_inline` tokens spanning lines (offsets relative to
  `token.position`). See the `zwspIndent` option for the mapping rule.
- `utils.getLinePad`, `utils.sourceGap` and `utils.trimmedContentStart`.
- `ParserBlock#parse` returns its block state, also kept on the core state
  as `state.blockState`.

### Changed
- `text_join` no longer merges text with escapes and entities (or with text
  apart from it in the source), so that `position + index` maps to the
  source: `a &amp; b` is now 3 `text` children. Rendered HTML is unchanged,
  but rules that run after `text_join` and match a pattern in one `text`
  token may need to look at adjacent `text` tokens.
- `fence` and `code_block` tokens always have a `meta` object: plugins should
  add to it rather than replace it.
- The inline `map[0]` of paragraphs and setext headings moves to the first
  line with content when leading lines are only Unicode whitespace.
- `size` of autolink, entity, emphasis, code span and backslash hardbreak
  tokens covers their source markup.
- `parse` and `parseInline` default `env` to `{}`, as `render` does.
- `StateBlock#getLines` records the line offsets of the lines it returns,
  overwriting those of earlier calls.
- Adjacent `text` tokens are joined only when each one's `content` length
  equals its `size` and they are contiguous in the source, so text tokens
  pushed by plugins without a matching `size` are no longer joined.
- `utils.getLineOffset(state, line)` takes an optional line
  (`state.currentLine` by default) and applies in every container, not only
  in blockquotes and alerts. It returns 0 in nested inline parses whose
  source is not the content of the parent token.
- `StateInline#currentLine` is derived from `pos` by the inline parser
  (`syncCurrentLine`) instead of being counted by the `newline` rule. New
  `StateInline#startLine`, `lineAt(pos)` and `syncCurrentLine()`.

### Fixed
- Positions of inline tokens in containers (blockquotes, lists), after lines
  whose prefix or indent was stripped, and with partially consumed tabs.
- Positions after escaped pipes in tables, of nested strong emphasis markers
  and of multi-line images.
- Line offsets lost for the whole document when a block rule parses a nested
  document with the same `env`.
- Quadratic time of line offset lookups in nested containers.


## [14.1.2] - 2026-09-15
### Fixed
- Missing `position` and `size` of `text` tokens in linkified URLs.


## [14.1.1] - 2025-08-28
### Fixed
- `position` and `size` of text joined with escapes and other `text_special`
  tokens; the `size` of an escape covers its backslash.
- `StateBlock#getLines` with `keepLastLF` ends the last line with a newline
  even when the source does not.


## [14.1.0] - 2024-03-19
### Changed
- Updated CM spec compatibility to 0.31.2, #1009.

### Fixed
- Fixed quadratic complexity when parsing references, #996.
- Fixed quadratic output size with pathological user input in tables, #1000.


## [14.0.0] - 2023-12-08
### Changed
- Drop ancient browsers support (use `.fromCodePoint` and other features).
- Rewrite to ESM (including all plugins/deps). CJS fallback still available.
  No signatures changed, except `markdown-it-emoji` plugin.
- Dropped `dist/` folder from repo, build on package publish.
- Set `punicode.js` as external dependency.

### Fixed
- Html tokens inside img alt are now rendered as their original text, #896.
- Hardbreaks inside img alt are now rendered as newlines.


## [13.0.2] - 2023-09-26
### Security
- Fixed crash/infinite loop caused by linkify inline rule, #957.

### Fixed
- Throw an error if 3rd party plugin doesn't increment `line` or `pos` counters
  (previously, markdown-it would likely go into infinite loop instead), #847.


## [13.0.1] - 2022-05-03
### Fixed
- Bumped `linkify-it` to 4.0.1. That should fix some hangs, caused by wrong
  data, returned from `linkify-it`.


## [13.0.0] - 2022-04-22
### Added
- Added a new token type `text_special` to store escaped characters, same as `text` but
  unaffected by replacement plugins (smartquotes, typographer, linkifier, etc.).
- Added a new rule `text_join` in `core` ruler. Text replacement plugins may choose to
  insert themselves before it.

### Changed
- `(p)` is no longer replaced with § by typographer (conflicts with ℗), #763.
- `text_collapse` rule is renamed to `fragments_join`.

### Fixed
- Smartquotes, typographic replacements and plain text links can now be escaped
  with backslash (e.g. `\(c)` or `google\.com` are no longer replaced).
- Fixed collision of emphasis and linkifier (so `http://example.org/foo._bar_-_baz`
  is now a single link, not emphasized). Emails and fuzzy links are not affected by this.


## [12.3.2] - 2022-01-08
### Security
- Fix possible ReDOS in newline rule. Thanks to @MakeNowJust.


## [12.3.1] - 2022-01-07
### Fixed
- Fix corner case when tab prevents paragraph continuation in lists, #830.


## [12.3.0] - 2021-12-09
### Changed
- `StateInline.delimiters[].jump` is removed.

### Fixed
- Fixed quadratic complexity in pathological `***<10k stars>***a***<10k stars>***` case.


## [12.2.0] - 2021-08-02
### Added
- Ordered lists: add order value to token info.

### Fixed
- Always suffix indented code block with a newline, #799.


## [12.1.0] - 2021-07-01
### Changed
- Updated CM spec compatibility to 0.30.


## [12.0.6] - 2021-04-16
### Fixed
- Newline in `alt` should be rendered, #775.


## [12.0.5] - 2021-04-15
### Fixed
- HTML block tags with `===` inside are no longer incorrectly interpreted as headers, #772.
- Fix table/list parsing ambiguity, #767.


## [12.0.4] - 2020-12-20
### Fixed
- Fix crash introduced in `12.0.3` when processing strikethrough (`~~`) and similar plugins, #742.
- Avoid fenced token mutation, #745.


## [12.0.3] - 2020-12-07
### Fixed
- `[](<foo<bar>)` is no longer a valid link.
- `[](url (xxx())` is no longer a valid link.
- `[](url\ xxx)` is no longer a valid link.
- Fix performance issues when parsing links (#732, #734), backticks, (#733, #736),
  emphases (#735), and autolinks (#737).
- Allow newline in `<? ... ?>` in an inline context.
- Allow `<meta>` html tag to appear in an inline context.


## [12.0.2] - 2020-10-23
### Fixed
- Three pipes (`|\n|\n|`) are no longer rendered as a table with no columns, #724.


## [12.0.1] - 2020-10-19
### Fixed
- Fix tables inside lists indented with tabs, #721.


## [12.0.0] - 2020-10-14
### Added
- `.gitattributes`, force unix eol under windows, for development.

### Changed
- Added 3rd argument to `highlight(code, lang, attrs)`, #626.
- Rewrite tables according to latest GFM spec, #697.
- Use `rollup.js` to browserify sources.
- Drop `bower.json` (bower reached EOL).
- Deps bump.
- Tune `specsplit.js` options.
- Drop `Makefile` in favour of npm scrips.

### Fixed
- Fix mappings for table rows (amended fix made in 11.0.1), #705.
- `%25` is no longer decoded in beautified urls, #720.


## [11.0.1] - 2020-09-14
### Fixed
- Fix blockquote lazy newlines, #696.
- Fix missed mappings for table rows, #705.


## [11.0.0] - 2020-05-20
### Changed
- Bumped `linkify-it` to 3.0.0, #661 + allow unlimited `.` inside links.
- Dev deps bump.
- Switch to `nyc` for coverage reports.
- Partially moved tasks from Makefile to npm scripts.
- Automate web update on npm publish.

### Fixed
- Fix em- and en-dashes not being typographed when separated by 1 char, #624.
- Allow opening quote after another punctuation char in typographer, #641.
- Assorted wording & typo fixes.


## [10.0.0] - 2019-09-11
### Security
- Fix quadratic parse time for some combinations of pairs, #583. Algorithm is
  now similar to one in reference implementation.

### Changed
- Minor internal structs change, to make pairs parse more effective (cost is
  linear now). If you use external "pairs" extensions, you need sync those with
  "official ones". Without update, old code will work, but can cause invalid
  result in rare case. This is the only reason of major version bump. With high probability you don't need to change your code, only update version dependency.
- Updated changelog format.
- Deps bump.


## [9.1.0] - 2019-08-11
### Changed
- Remove extra characters from line break check. Leave only 0x0A & 0x0D, as in
  CommonMark spec, #581.


## [9.0.1] - 2019-07-12
### Fixed
- Fix possible corruption of open/close tag levels, #466


## [9.0.0] - 2019-07-09
### Changed
- Updated CM spec compatibility to 0.29.
- Update Travis-CI node version to actual (8 & latest).
- Deps bump.


## [8.4.2] - 2018-02-15
### Fixed
- Fix `--no-html` CLI option, #476.


## [8.4.1] - 2018-02-15
### Fixed
- Fix smartquotes around softbreaks, #430.


## [8.4.0] - 2017-08-24
### Changed
- Updated CM spec compatibility to 0.28.


## [8.3.2] - 2017-08-03
### Fixed
- Fix blockquote termination inside lists, #386.


## [8.3.1] - 2017-03-06
### Fixed
- Fix blockquote termination by list item, #338.


## [8.3.0] - 2017-02-16
### Changed
- Remove tabs at the beginning of the line in paragraphs.
- Better error message for bad input type, #324.

### Fixed
- Fix table indentation issues, #325, #224.
- Fix blockquote termination inside indented lists, #329.


## [8.2.2] - 2016-12-15
### Added
- Add `-o` / `--output` option to CLI, #312.


## [8.2.1] - 2016-12-02
### Fixed
- Add missed h2..h6 to whitelisted block tags.


## [8.2.0] - 2016-12-01
### Changed
- Updated CM spec compatibility to 0.27 (no significant changes).

### Fixed
- Fix backticks handle inside tables, #303.
- Fix edge case for fenced blocks with `~~~` in info, #301.
- Fix fallback to reference if link is not valid, #302.


## [8.1.0] - 2016-11-03
### Changed
- Make link parse helpers (`md.helpers`) pluggable, #299.


## [8.0.1] - 2016-10-18
### Fixed
- Tables: allow tab characters in markup


## [8.0.0] - 2016-09-16
### Changed
- Benchmarks src cleanup.
- Remove testing in old nodes (but still use es5).
- Updated CM spec compatibility to 0.26 (see list below):
- Two consecutive newlines no longer terminate a list.
- Ordered list terminating a paragraph can now only start with 1.
- Adjust emphasis algorithm (`*foo**bar**baz*` is now parsed as `<strong>`
  inside `<em>`).
- Fix tab width calculation inside lists and blockquotes.


## [7.0.1] - 2016-08-16
### Fixed
- Fence renderer: fix concat of class array, #276.
- Code renderer: do not render double space before attrs, #275.
- Replacer: disable replacements inside autolinks, #272.


## [7.0.0] - 2016-06-22
### Changed
- Bump `linkify-it` dependency to 2.0.0.  `---` no longer terminates
  autodetected links by default. `md.linkifier.set('---', true)` will return old
  behaviour.
- Major version bumped, because internals or `linkify-it` was changed.
  You will not be affected anyhow, if not used direct access to
  `require('linkify-it/re')` for customizations.


## [6.1.1] - 2016-06-21
### Changed
- Render `code_inline` & `code_block` attributes if exist.


## [6.1.0] - 2016-06-19
### Changed
- Updated `fence` renderer to not mutate token. Token stream should be
  immutable after renderer call.


## [6.0.5] - 2016-06-01
### Fixed
- Process `\r` the same way as `\n` and `\r\n\`, #252.


## [6.0.4] - 2016-05-30
### Added
- Added `Token.attrGet()` method for convenience, #251.


## [6.0.3] - 2016-05-30
### Security
- Security fix: possible ReDOS in `linkify-it` (forced bump of `linkify-it` &
  `uc-micro` dependencies). New installs will use fixed packages automatically,
  but we bumped `markdown-it` version for sure & for web builds.


## [6.0.2] - 2016-05-16
### Fixed
- Fix: should not escape twice content of image alt attribute, #246.


## [6.0.1] - 2016-04-02
### Fixed
- Improve support of missing values in tables, #224.


## [6.0.0] - 2016-02-11
### Changed
- Maintenance release. Version bump caused by notable changes in CM spec
  (multiline setext headers, no spaces inside links, ...). API was not changed.
- Fit CM 0.24 spec requirements.

### Fixed
- Fixed nesting limit check in inline blocks, #197.
- Fixed posible tail loss in CLI ouput.


## [5.1.0] - 2016-01-07
### Added
- Token: added `.attrSet()` & `.attrJoin()` methods.
- Highlighter: allow wrapper override (if result starts with "<pre").


## [5.0.3] - 2016-01-04
### Fixed
- Allow single column and mismatched columns count in tables.
- Smartquotes: take into account adjacent tokens.
- Fill `content` property in image token with `alt` source.


## [5.0.2] - 2015-11-20
### Fixed
- Fix meta information (`token.markup` and `token.info`) for autolink tokens.


## [5.0.1] - 2015-10-30
### Fixed
- Improved tables compatibility with github, #120.


## [5.0.0] - 2015-10-05
### Changed
- Internal API change. Due to new CM spec requirements, we had to update
  internals. That should not touch ordinary users, but can affect some external
  plugins. If you are plugin developper - see migration guide:
  https://github.com/markdown-it/markdown-it/blob/master/docs/5.0_migration.md.
- Updated CM spec compatibility to 0.22 (see list below).
- Keep tabs (don't replace with spaces).
- Don't wrap iframes with paragraphs.
- Rewritten emphasis algorithm.

### Fixed
- Fix closure compiler collisions (don't use reserved words), #159.


## [4.4.0] - 2015-07-18
### Changed
- Updated HTML blocks logic to CM 0.21 spec.
- Minor fixes.


## [4.3.1] - 2015-07-15
### Security
- Fix class name injection in fence renderer.

### Fixed
- Allow numbered lists starting from zero.


## [4.3.0] - 2015-06-29
### Changed
- `linkify-it` dependency update (1.2.0). Now accepts dash at the end of links.


## [4.2.2] - 2015-06-10
### Changed
- CM spec 0.20.

### Added
- Added support for multichar substituition in smartquites, #115.

### Fixed
- Fixed code block render inside blockquites, #116.
- Doc fixes.


## [4.2.1] - 2015-05-01
### Changed
- Minor emphasis update to match CM spec 0.19.


## [4.2.0] - 2015-04-21
### Changed
- Bumped [linkify-it](https://github.com/markdown-it/linkify-it) version to
  1.1.0. Now links with IP hosts and without protocols are not linkified by
  default, due possible collisions with some version numbers patterns (0.5.0.0).
  You still can return back old behaviour by `md.linkify.set({ fuzzyIP: true })`.


## [4.1.2] - 2015-04-19
### Changed
- Bumped linkifier version. More strict 2-chars tald support for links without
  schema. Should not linkify things like `io.js` and `node.js`.


## [4.1.1] - 2015-04-15
### Fixed
- Improved pipe chars support in table cells, #86 (thanks to @jbt).


## [4.1.0] - 2015-03-31
### Security
- Disabled `data:` URLs by default (except some image mimes), to avoid
  possible XSS. Version bumped, because features changed (formally). If you did
  not used `data:` URLs, consider this version as 4.0.4 (no API changes).

### Changed
- Simplified link validator code. Now more easy to understand and to copy
  into your projects for customization.


## [4.0.3] - 2015-03-25
### Changed
- Updated linkifier.
- Smartquotes rule cleanup (#76).

### Fixed
- Fixed replacements rule bug in PhantomJS (#77).


## [4.0.2] - 2015-03-22
### Fixed
- Fixed emphasis `marker` fields in tokens (#69).
- Fixed html block tokens with numbers in name (#74).


## [4.0.1] - 2015-03-13
### Added
- Added custom container plugin demo.

### Changed
- Updated `linkify-it` version.


## [4.0.0] - 2015-03-11
### Changed
- Breaking internal API changes. See [v4 migration notes](https://github.com/markdown-it/markdown-it/blob/master/docs/4.0_migration.md). In usual case you will need to update plugins.
- Token internals changed
- Unified the most of renderer methods.
- Changed tokens creation - use `state.push(...)` (see sources)
- Moved `normalizeUrl()` to root class as `.normalizeLink()` &
  added `normalizeLinkText()` method.
- Moved `.validateUrl()` to root class and simplified logic - no more need to
  replace entities.
- Joined md unescape & replace entities logic to `utils.unescapeAll()`.
- Removed `replaceEntities()` in `utils`.
- `md.utils.lib` now exposes useful libs for plugins.
- Use entities data from external package.

### Fixed
- Fixed emphasis regression, caused by CM v0.18 spec (#65).


## [3.1.0] - 2015-03-05
### Changed
- Spec conformance update to 0.18.
- Significantly improved autolinking quality (use `linkify-it` package), #2.

### Fixed
- Rewritten links normalizer to solve different edge cases (use `mdurl`
  package), #29.
- Moved link title entities replace out of renderer.
- Fixed escaped entities in links (`foo\&amp;/bar`).
- Improved smartquotes logic, #61.


## [3.0.7] - 2015-02-22
### Added
- Added basic CLI support.

### Changed
- Use external package for unicode data (punctuation).

### Fixed
- Added \v \f to valid whitespaces.
- Match table columns count by header.


## [3.0.6] - 2015-02-12
### Added
- Sync scroll result => source in demo.

### Changed
- Moved `normalizeReference()` to utils.

### Fixed
- Fixed hang on long vertical list of links. Appeared in 3.0.5. See #54 for
  details. Thanks to @fengmk2 for report!
- Table lines now can have escaped pipe char `\|` (#5).


## [3.0.5] - 2015-02-06
### Changed
- Significantly improved tests coverage (with dead code removal and other
  related things).

### Fixed
- Fixed link validator - could skip some kind of javascript links with uppercase
  digital entities (thanks to @opennota)


## [3.0.4] - 2015-01-13
### Changed
- Improved errors processing in url normalizer (for broken sequences).
- Improved nesting limit processing in inline parser.
- Reorganized tests & improved coverage.
- Show inline diffs for failed tests.


## [3.0.3] - 2015-01-11
### Fixed
- Fixed punctuation check in emphasis.


## [3.0.2] - 2015-01-09
### Fixed
- Allow dashes in HTML tag names (needed for custom HTML tags).


## [3.0.1] - 2015-01-07
### Changed
- Added # to terminator chars.

### Fixed
- Improved link encoder - fix invalid surrogates to avoid errors.


## [3.0.0] - 2015-01-04
### Changed
- Big split. All "rare" rules moved to external plugins (deflist, abbr, footnote,
  sub, sup, ins, mark).
- Updated CM spec conformance to v0.15 (better unicode support).
- Added `md` (parser instance) link to all state objects (instead of former
  options/parser).
- References/Footnotes/Abbrs moved to `block` chain.
- Input normalization moved to `core` chain.
- Splitted links and images to separate rules.
- Renamed some rules.
- Removed `full` preset. Not needed anymore.
- enable/disable methods now throw by default on invalid rules (exceptions can
  be disabled).
- Replace NULL characters with 0xFFFD instead of strip.
- Removed custom fences sugar (overcomplication).
- Rewritten link components parse helpers.
- More functions in `md.utils`.

### Fixed
- Fixed inline html comments & cdata parse.


## [2.2.1] - 2014-12-29
### Added
- Added development info.

### Changed
- .use() now pass any number of params to plugins.

### Fixed
- Fixed line breaks in definitions lists.


## [2.2.0] - 2014-12-28
### Added
- API docs.
- Added 'zero' preset.

### Changed
- Updated CM spec conformance to v0.13.

### Fixed
- Fixed several crashes, when some basic rules are disabled
  (block termination check, references check).


## [2.1.3] - 2014-12-24
### Added
- Added curring to `set`/`configure`/`enable`/`disable` methods.

### Changed
- Demo rework - now can include plugins.
- Docs update.


## [2.1.2] - 2014-12-23
### Changed
- Exposed helpers into parser instances (for plugins).
- Removed utils from global export - been in instances seems enougth.
- Refactored demo & added markdown-it-emoji to it.


## [2.1.1] - 2014-12-22
### Changed
- Refreshed browser builds, missed in prev release.
- Minor changes.


## [2.1.0] - 2014-12-21
### Changed
- Separated method to enable rules by whitelist (enableOnly).
- Changed second param of enable/disable ruler methods.
- Shortcuts in main class for bulk enable/disable rules.
- ASCII-friendly browserified files.
- Separate package for spec tests.


## [2.0.0] - 2014-12-20
### Changed
- New project name & home! Now it's `markdown-it`,
- Sugar for constructor call - `new` is not mandatory now.
- Renamed presets folder (configs -> presets).


[14.1.0]: https://github.com/markdown-it/markdown-it/compare/14.0.0...14.1.0
[14.0.0]: https://github.com/markdown-it/markdown-it/compare/13.0.2...14.0.0
[13.0.2]: https://github.com/markdown-it/markdown-it/compare/13.0.1...13.0.2
[13.0.1]: https://github.com/markdown-it/markdown-it/compare/13.0.0...13.0.1
[13.0.0]: https://github.com/markdown-it/markdown-it/compare/12.3.2...13.0.0
[12.3.2]: https://github.com/markdown-it/markdown-it/compare/12.3.1...12.3.2
[12.3.1]: https://github.com/markdown-it/markdown-it/compare/12.3.0...12.3.1
[12.3.0]: https://github.com/markdown-it/markdown-it/compare/12.2.0...12.3.0
[12.2.0]: https://github.com/markdown-it/markdown-it/compare/12.1.0...12.2.0
[12.1.0]: https://github.com/markdown-it/markdown-it/compare/12.0.6...12.1.0
[12.0.6]: https://github.com/markdown-it/markdown-it/compare/12.0.5...12.0.6
[12.0.5]: https://github.com/markdown-it/markdown-it/compare/12.0.4...12.0.5
[12.0.4]: https://github.com/markdown-it/markdown-it/compare/12.0.3...12.0.4
[12.0.3]: https://github.com/markdown-it/markdown-it/compare/12.0.2...12.0.3
[12.0.2]: https://github.com/markdown-it/markdown-it/compare/12.0.1...12.0.2
[12.0.1]: https://github.com/markdown-it/markdown-it/compare/12.0.0...12.0.1
[12.0.0]: https://github.com/markdown-it/markdown-it/compare/11.0.1...12.0.0
[11.0.1]: https://github.com/markdown-it/markdown-it/compare/11.0.0...11.0.1
[11.0.0]: https://github.com/markdown-it/markdown-it/compare/10.0.0...11.0.0
[10.0.0]: https://github.com/markdown-it/markdown-it/compare/9.1.0...10.0.0
[9.1.0]: https://github.com/markdown-it/markdown-it/compare/9.0.1...9.1.0
[9.0.1]: https://github.com/markdown-it/markdown-it/compare/9.0.0...9.0.1
[9.0.0]: https://github.com/markdown-it/markdown-it/compare/8.4.2...9.0.0
[8.4.2]: https://github.com/markdown-it/markdown-it/compare/8.4.1...8.4.2
[8.4.1]: https://github.com/markdown-it/markdown-it/compare/8.4.0...8.4.1
[8.4.0]: https://github.com/markdown-it/markdown-it/compare/8.3.2...8.4.0
[8.3.2]: https://github.com/markdown-it/markdown-it/compare/8.3.1...8.3.2
[8.3.1]: https://github.com/markdown-it/markdown-it/compare/8.3.0...8.3.1
[8.3.0]: https://github.com/markdown-it/markdown-it/compare/8.2.2...8.3.0
[8.2.2]: https://github.com/markdown-it/markdown-it/compare/8.2.1...8.2.2
[8.2.1]: https://github.com/markdown-it/markdown-it/compare/8.2.0...8.2.1
[8.2.0]: https://github.com/markdown-it/markdown-it/compare/8.1.0...8.2.0
[8.1.0]: https://github.com/markdown-it/markdown-it/compare/8.0.1...8.1.0
[8.0.1]: https://github.com/markdown-it/markdown-it/compare/8.0.0...8.0.1
[8.0.0]: https://github.com/markdown-it/markdown-it/compare/7.0.1...8.0.0
[7.0.1]: https://github.com/markdown-it/markdown-it/compare/7.0.0...7.0.1
[7.0.0]: https://github.com/markdown-it/markdown-it/compare/6.1.1...7.0.0
[6.1.1]: https://github.com/markdown-it/markdown-it/compare/6.1.0...6.1.1
[6.1.0]: https://github.com/markdown-it/markdown-it/compare/6.0.5...6.1.0
[6.0.5]: https://github.com/markdown-it/markdown-it/compare/6.0.4...6.0.5
[6.0.4]: https://github.com/markdown-it/markdown-it/compare/6.0.3...6.0.4
[6.0.3]: https://github.com/markdown-it/markdown-it/compare/6.0.2...6.0.3
[6.0.2]: https://github.com/markdown-it/markdown-it/compare/6.0.1...6.0.2
[6.0.1]: https://github.com/markdown-it/markdown-it/compare/6.0.0...6.0.1
[6.0.0]: https://github.com/markdown-it/markdown-it/compare/5.1.0...6.0.0
[5.1.0]: https://github.com/markdown-it/markdown-it/compare/5.0.3...5.1.0
[5.0.3]: https://github.com/markdown-it/markdown-it/compare/5.0.2...5.0.3
[5.0.2]: https://github.com/markdown-it/markdown-it/compare/5.0.1...5.0.2
[5.0.1]: https://github.com/markdown-it/markdown-it/compare/5.0.0...5.0.1
[5.0.0]: https://github.com/markdown-it/markdown-it/compare/4.4.0...5.0.0
[4.4.0]: https://github.com/markdown-it/markdown-it/compare/4.3.1...4.4.0
[4.3.1]: https://github.com/markdown-it/markdown-it/compare/4.3.0...4.3.1
[4.3.0]: https://github.com/markdown-it/markdown-it/compare/4.2.2...4.3.0
[4.2.2]: https://github.com/markdown-it/markdown-it/compare/4.2.1...4.2.2
[4.2.1]: https://github.com/markdown-it/markdown-it/compare/4.2.0...4.2.1
[4.2.0]: https://github.com/markdown-it/markdown-it/compare/4.1.2...4.2.0
[4.1.2]: https://github.com/markdown-it/markdown-it/compare/4.1.1...4.1.2
[4.1.1]: https://github.com/markdown-it/markdown-it/compare/4.1.0...4.1.1
[4.1.0]: https://github.com/markdown-it/markdown-it/compare/4.0.3...4.1.0
[4.0.3]: https://github.com/markdown-it/markdown-it/compare/4.0.2...4.0.3
[4.0.2]: https://github.com/markdown-it/markdown-it/compare/4.0.1...4.0.2
[4.0.1]: https://github.com/markdown-it/markdown-it/compare/4.0.0...4.0.1
[4.0.0]: https://github.com/markdown-it/markdown-it/compare/3.1.0...4.0.0
[3.1.0]: https://github.com/markdown-it/markdown-it/compare/3.0.7...3.1.0
[3.0.7]: https://github.com/markdown-it/markdown-it/compare/3.0.6...3.0.7
[3.0.6]: https://github.com/markdown-it/markdown-it/compare/3.0.5...3.0.6
[3.0.5]: https://github.com/markdown-it/markdown-it/compare/3.0.4...3.0.5
[3.0.4]: https://github.com/markdown-it/markdown-it/compare/3.0.3...3.0.4
[3.0.3]: https://github.com/markdown-it/markdown-it/compare/3.0.2...3.0.3
[3.0.2]: https://github.com/markdown-it/markdown-it/compare/3.0.1...3.0.2
[3.0.1]: https://github.com/markdown-it/markdown-it/compare/3.0.0...3.0.1
[3.0.0]: https://github.com/markdown-it/markdown-it/compare/2.2.1...3.0.0
[2.2.1]: https://github.com/markdown-it/markdown-it/compare/2.2.0...2.2.1
[2.2.0]: https://github.com/markdown-it/markdown-it/compare/2.1.3...2.2.0
[2.1.3]: https://github.com/markdown-it/markdown-it/compare/2.1.2...2.1.3
[2.1.2]: https://github.com/markdown-it/markdown-it/compare/2.1.1...2.1.2
[2.1.1]: https://github.com/markdown-it/markdown-it/compare/2.1.0...2.1.1
[2.1.0]: https://github.com/markdown-it/markdown-it/compare/2.0.0...2.1.0
[2.0.0]: https://github.com/markdown-it/markdown-it/releases/tag/2.0.0
