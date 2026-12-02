import { escapedPipes, restoreInlineLines, savedInlineLines } from '../rules_block/state_block.mjs'

// Map the positions of the children of a table cell back to the source:
// `escapedSplit` dropped the backslash of each `\|` before inline parsing, so
// children after a `\|` start too early, and children spanning one are too
// short. `pipes` lists the indices of the `|` in the content, which are where
// the backslashes were (see `markEscapedPipes`).
//
// The children are in content coordinates plus `lineOffset`, the line offset
// that `getLineOffset` returned while parsing (cells are single line). In
// content coordinates, a start or end at `i` moves by the number of
// backslashes before `i`: a backslash belongs to the token that contains its
// `|`, and a 0-length token right before a `\|` stays before the backslash.
//
// Known limitations:
// - inside a token that spans a `\|`, `position + index` is still one short
//   per `\|` after it (e.g. the `x` of text `a | x`, from `a \| x`, single
//   line `code_inline` too). Mapping these needs a new field.
// - with `linkify`, the core `linkify` rule runs after this mapping and
//   splits text spanning a `\|` with `position + index`: links it finds
//   without a protocol (`www.x.com` in `| a \| www.x.com b |`) and the text
//   after them start one character early per `\|` before them. Links with a
//   protocol, found by the inline `linkify` rule, are mapped.
function mapEscapedPipes (children, pipes, lineOffset) {
  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    // no position (e.g. `link_open`), see the inline rules
    if (!child.position && !child.size) continue

    const start = child.position - lineOffset
    const before = countBefore(pipes, start, 0)
    const within = countBefore(pipes, start + child.size, before)

    child.position += before
    child.size += within - before
  }
}

// Number of indices in sorted `pipes` that are less than `pos`, knowing that
// at least `low` are: a binary search, so that a cell with many children and
// many `\|` is not quadratic.
function countBefore (pipes, pos, low) {
  let high = pipes.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (pipes[mid] < pos) low = mid + 1
    else high = mid
  }
  return low
}

// `positionOffset` (optional) is added to the position of every token, e.g.
// the length of a front matter stripped from the source before parsing. The
// absolute source offsets in `meta` (`srcLineStarts` of `fence` and
// `code_block` tokens) are shifted with it; offsets relative to
// `token.position` (`srcLineOffsets` of `code_inline`) need no change.
export default function inline (state, positionOffset) {
  const tokens = state.tokens
  const blockState = state.blockState
  // line offsets of inline tokens that a rule overwrote after they were
  // pushed (see StateBlock#getLines)
  const saved = blockState ? savedInlineLines(blockState) : null
  // table cells whose content had `\|` (see `markEscapedPipes`)
  const escapes = blockState ? escapedPipes(blockState) : null

  // Parse inlines
  for (let i = 0, l = tokens.length; i < l; i++) {
    const tok = tokens[i]
    tok.position += positionOffset || 0
    if (positionOffset) {
      const lineStarts = tok.meta && tok.meta.srcLineStarts
      if (lineStarts) {
        for (let k = 0; k < lineStarts.length; k++) lineStarts[k] += positionOffset
      }
    }

    if (tok.type === 'inline') {
      if (saved) restoreInlineLines(blockState, saved, tok)

      state.md.inline.parse(
        tok.content,
        state.md,
        Object.assign(
          {},
          state.env,
          { parentToken: tok, parentState: state, parentTokenIndex: i }
        ),
        tok.children
      )

      if (escapes) {
        const pipes = escapes.get(tok)
        if (pipes) {
          mapEscapedPipes(tok.children, pipes, blockState.lineOffsets[tok.map[0]] || 0)
        }
      }

      // Update position of all children to be absolute
      for (let child = 0; child < tok.children.length; child++) {
        tok.children[child].position += tok.position
      }
    }
  }
}
