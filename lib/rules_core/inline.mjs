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
// Known limitation: inside a token that spans a `\|`, `position + index` is
// still one short per `\|` after it (e.g. the `x` of text `a | x`, from
// `a \| x`, single line `code_inline` too). Mapping these needs a new field.
function mapEscapedPipes (children, pipes, lineOffset) {
  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    // no position (e.g. `link_open`), see the inline rules
    if (!child.position && !child.size) continue

    const start = child.position - lineOffset
    const end = start + child.size
    let before = 0
    while (before < pipes.length && pipes[before] < start) before++
    let within = before
    while (within < pipes.length && pipes[within] < end) within++

    child.position += before
    child.size += within - before
  }
}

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
