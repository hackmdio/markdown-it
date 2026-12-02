# AGENTS.md

Guidance for coding agents working in this repository.

## What this repository is

- A public fork of [markdown-it](https://github.com/markdown-it/markdown-it)
  14.x, published to npm as `@hackmd/markdown-it` from `hackmdio/markdown-it`.
  The last upstream sync is the `merge: upstream 14.1.0` commit; `README.md`
  and `CONTRIBUTING.md` are mostly upstream's.
- The fork's main addition is source mapping: `Token#position` and
  `Token#size`, source offsets in `meta` of code tokens, the `zwspIndent`
  option and helpers such as `utils.getLineOffset`. See `CHANGELOG.md`.
- Keep the diff from upstream small and well scoped: change only what the
  fix needs, follow the surrounding style, and don't reformat, rename or
  reorganise upstream code. Rendered HTML must not change unless that is the
  point of the change.

## Public repository, private tracking

Work on this fork is tracked in a private issue tracker, and the application
that consumes it is private. This repository is public, so:

- Never put tracker ticket IDs, internal product, project or repository
  names, customer details or internal links in code, comments, tests,
  commit messages, branch names, PR titles or bodies, review comments, or
  `CHANGELOG.md`.
- Describe the behaviour instead ("paragraph close position in
  blockquotes", not a ticket reference). Keep links to tracking items in the
  private systems.

## Checks

- `npm test` runs `eslint`, a CommonJS build, the mocha tests under `c8`
  coverage, and `support/specsplit.mjs`. There is no separate Markdown lint.
- CI (`.github/workflows/ci.yml`) runs `npm test` on Node 18; the release
  workflows use Node 24. Node 24 works locally. Node 26 breaks `npm test`:
  the bundled `c8` fails with `require is not defined in ES module scope`.
- The tests load the package through `require('../')`, which is the built
  `dist/index.cjs.js`. Run `npm test` (or `CJS_ONLY=1 npm run build` first)
  rather than mocha alone, or you test a stale build.
- `npm test` rewrites the tracked `dist/index.cjs.js`. Discard it before
  committing: `git checkout -- dist`.
- For changes on hot paths (block or inline rules, `getLines`, tables),
  check that parsing time stays linear on large inputs; see
  `CONTRIBUTING.md` for the benchmark.

## Position and annotation tests

- Position tests live in `test/annotation.js`. Assert source slices rather
  than bare numbers where possible: `src.slice(token.position,
  token.position + token.size)` (see `assertTokenContent`).
- Cover containers (blockquotes, lists, nested), lazy continuation, tabs
  and partially consumed tabs, CRLF and Unicode whitespace when the code
  touches offsets.
- Show that rendered HTML is unchanged: the CommonMark and markdown-it
  fixtures in `test/fixtures` run as part of `npm test`.

## CHANGELOG

- [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) format. The
  unreleased version sits at the top as `## [x.y.z] - Unreleased`.
- One heading per kind per version (`### Added`, `### Changed`,
  `### Fixed`, then `### Documentation`). Add a bullet under the existing
  heading instead of adding a second one. When merging `master` into a
  branch, keep every bullet from both sides under the single heading.
- Describe the behaviour change and its effect on positions, and say when
  rendered HTML is unchanged.

## Pull requests and releases

- Branch from `master`. PRs are usually merged with a merge commit. To
  update a branch, merge `master` into it; don't force-push shared branches.
- Don't commit `dist/` in PRs. The release workflow rebuilds it and commits
  it with the version bump.
- Don't bump the version or publish from a PR. Releases run in GitHub
  Actions: the manually triggered **Bump version and release** workflow
  (`bump-version.yml`) tags the release and dispatches **Publish to npm**
  (`publish.yml`), which publishes with npm trusted publishing. See
  `RELEASING.md`.

## Agent disclosure

- A PR opened by an agent says so in its body, naming the tool and model
  (e.g. "Made with <tool> (<model>)").
- Every commit an agent makes ends with a trailer line naming the tool and
  model: `Agent: <tool> (<model>)`.
