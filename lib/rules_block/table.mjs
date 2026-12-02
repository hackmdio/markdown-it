// GFM table, https://github.github.com/gfm/#tables-extension-

import { isSpace, trimLeftOffset } from '../common/utils.mjs'
import { markEscapedPipes } from './state_block.mjs'

// Limit the amount of empty autocompleted cells in a table,
// see https://github.com/markdown-it/markdown-it/issues/1000,
//
// Both pulldown-cmark and commonmark-hs limit the number of cells this way to ~200k.
// We set it to 65k, which can expand user input by a factor of x370
// (256x256 square is 1.8kB expanded into 650kB).
const MAX_AUTOCOMPLETED_CELLS = 0x10000

function getLine (state, line) {
  const pos = state.bMarks[line] + state.tShift[line]
  const max = state.eMarks[line]

  return state.src.slice(pos, max)
}

// Source position of `getLine(state, line).trim()`: besides the spaces and
// tabs counted by `tShift`, `trim()` removes Unicode whitespace such as U+00A0
function trimmedLineStart (state, line) {
  return state.bMarks[line] + state.tShift[line] + trimLeftOffset(getLine(state, line))
}

// Sets the positions of the open, inline and close tokens of a row's cells.
//
// - The open token covers the `|` before its cell (size 1), or sits at the
//   start of the cell (size 0) for the first cell of a row without a leading `|`.
// - The close token sits on the `|` after its cell (size 0); the last cell of
//   the row claims the trailing `|` (size 1), or sits at the end of the cell
//   (size 0) if there is none.
// - Autocompleted cells (missing from the row): all three at the end of the
//   line, size 0.
//
// `cells` lists [open, inline, close] for each cell, `columns` the cells of
// the row once the empty first and last columns of a leading and trailing `|`
// are dropped.
function setCellPositions (state, line, cells, columns, hasLeadingPipe, hasTrailingPipe) {
  let pos = trimmedLineStart(state, line)
  if (hasLeadingPipe) { pos++ }

  for (let i = 0; i < cells.length; i++) {
    const [open, inline, close] = cells[i]

    if (i >= columns.length) {
      const eol = state.eMarks[line]
      open.position = inline.position = close.position = eol
      open.size = close.size = 0
      continue
    }

    if (i === 0 && !hasLeadingPipe) {
      open.position = pos
      open.size = 0
    } else {
      open.position = pos - 1
      open.size = 1
    }

    inline.position = pos + trimLeftOffset(columns[i])
    pos += sourceCellLength(columns[i])

    close.position = pos
    close.size = (i === columns.length - 1 && hasTrailingPipe) ? 1 : 0
    pos++
  }
}

// Length of a cell in the source: every `|` left in a cell was `\|`
function sourceCellLength (cell) {
  let length = cell.length
  for (let i = cell.indexOf('|'); i !== -1; i = cell.indexOf('|', i + 1)) { length++ }
  return length
}

// Every `|` left in the content of a cell was `\|` (see `sourceCellLength`):
// record their indices, where the dropped backslashes were, so that core
// `inline` maps the positions of the cell's children back to the source.
// The indices are computed here rather than in core `inline`, from the content
// the table set: only cells made by this rule are marked, as other table rules
// may leave `|` in a cell for other reasons.
function markCellPipes (state, token) {
  const content = token.content
  let i = content.indexOf('|')
  if (i === -1) return

  const pipes = []
  for (; i !== -1; i = content.indexOf('|', i + 1)) { pipes.push(i) }
  markEscapedPipes(state, token, pipes)
}

function escapedSplit (str) {
  const result = []
  const max = str.length

  let pos = 0
  let ch = str.charCodeAt(pos)
  let isEscaped = false
  let lastPos = 0
  let current = ''

  while (pos < max) {
    if (ch === 0x7c/* | */) {
      if (!isEscaped) {
        // pipe separating cells, '|'
        result.push(current + str.substring(lastPos, pos))
        current = ''
        lastPos = pos + 1
      } else {
        // escaped pipe, '\|'
        current += str.substring(lastPos, pos - 1)
        lastPos = pos
      }
    }

    isEscaped = (ch === 0x5c/* \ */)
    pos++

    ch = str.charCodeAt(pos)
  }

  result.push(current + str.substring(lastPos))

  return result
}

export default function table (state, startLine, endLine, silent) {
  // should have at least two lines
  if (startLine + 2 > endLine) { return false }

  let nextLine = startLine + 1

  if (state.sCount[nextLine] < state.blkIndent) { return false }

  // if it's indented more than 3 spaces, it should be a code block
  if (state.sCount[nextLine] - state.blkIndent >= 4) { return false }

  // first character of the second line should be '|', '-', ':',
  // and no other characters are allowed but spaces;
  // basically, this is the equivalent of /^[-:|][-:|\s]*$/ regexp

  let pos = state.bMarks[nextLine] + state.tShift[nextLine]
  if (pos >= state.eMarks[nextLine]) { return false }

  const firstCh = state.src.charCodeAt(pos++)
  if (firstCh !== 0x7C/* | */ && firstCh !== 0x2D/* - */ && firstCh !== 0x3A/* : */) { return false }

  if (pos >= state.eMarks[nextLine]) { return false }

  const secondCh = state.src.charCodeAt(pos++)
  if (secondCh !== 0x7C/* | */ && secondCh !== 0x2D/* - */ && secondCh !== 0x3A/* : */ && !isSpace(secondCh)) {
    return false
  }

  // if first character is '-', then second character must not be a space
  // (due to parsing ambiguity with list)
  if (firstCh === 0x2D/* - */ && isSpace(secondCh)) { return false }

  while (pos < state.eMarks[nextLine]) {
    const ch = state.src.charCodeAt(pos)

    if (ch !== 0x7C/* | */ && ch !== 0x2D/* - */ && ch !== 0x3A/* : */ && !isSpace(ch)) { return false }

    pos++
  }

  let lineText = getLine(state, startLine + 1)
  let columns = lineText.split('|')
  const aligns = []
  for (let i = 0; i < columns.length; i++) {
    const t = columns[i].trim()
    if (!t) {
      // allow empty columns before and after table, but not in between columns;
      // e.g. allow ` |---| `, disallow ` ---||--- `
      if (i === 0 || i === columns.length - 1) {
        continue
      } else {
        return false
      }
    }

    if (!/^:?-+:?$/.test(t)) { return false }
    if (t.charCodeAt(t.length - 1) === 0x3A/* : */) {
      aligns.push(t.charCodeAt(0) === 0x3A/* : */ ? 'center' : 'right')
    } else if (t.charCodeAt(0) === 0x3A/* : */) {
      aligns.push('left')
    } else {
      aligns.push('')
    }
  }

  lineText = getLine(state, startLine).trim()
  if (lineText.indexOf('|') === -1) { return false }
  if (state.sCount[startLine] - state.blkIndent >= 4) { return false }
  columns = escapedSplit(lineText)
  let hasLeadingPipe = columns.length > 0 && columns[0] === ''
  if (hasLeadingPipe) columns.shift()
  let hasTrailingPipe = columns.length > 0 && columns[columns.length - 1] === ''
  if (hasTrailingPipe) columns.pop()

  // header row will define an amount of columns in the entire table,
  // and align row should be exactly the same (the rest of the rows can differ)
  const columnCount = columns.length
  if (columnCount === 0 || columnCount !== aligns.length) { return false }

  if (silent) { return true }

  const oldParentType = state.parentType
  state.parentType = 'table'

  // use 'blockquote' lists for termination because it's
  // the most similar to tables
  const terminatorRules = state.md.block.ruler.getRules('blockquote')

  const token_to = state.push('table_open', 'table', 1)
  const tableLines = [startLine, 0]
  token_to.map = tableLines
  token_to.size = 0
  token_to.position = state.bMarks[startLine]

  const token_tho = state.push('thead_open', 'thead', 1)
  token_tho.map = [startLine, startLine + 1]
  token_tho.size = 0
  token_tho.position = state.bMarks[startLine]

  const token_htro = state.push('tr_open', 'tr', 1)
  token_htro.map = [startLine, startLine + 1]
  token_htro.size = 0
  token_htro.position = state.bMarks[startLine]

  let cells = []

  for (let i = 0; i < columns.length; i++) {
    const token_ho = state.push('th_open', 'th', 1)
    token_ho.map      = [startLine, startLine + 1]

    if (aligns[i]) {
      token_ho.attrs  = [['style', 'text-align:' + aligns[i]]]
    }

    const token_il = state.push('inline', '', 0)
    token_il.content  = columns[i].trim()
    token_il.children = []
    token_il.size     = token_il.content.length
    token_il.map      = [startLine, startLine + 1]
    markCellPipes(state, token_il)

    const token_hc = state.push('th_close', 'th', -1)
    cells.push([token_ho, token_il, token_hc])
  }

  setCellPositions(state, startLine, cells, columns, hasLeadingPipe, hasTrailingPipe)

  const token_htrc = state.push('tr_close', 'tr', -1)
  token_htrc.size     = 0
  token_htrc.position = state.eMarks[startLine]

  const token_thc = state.push('thead_close', 'thead', -1)
  token_thc.size     = state.eMarks[startLine + 1] - state.bMarks[startLine + 1]
  token_thc.position = state.bMarks[startLine + 1]

  let tbodyLines
  let autocompletedCells = 0

  for (nextLine = startLine + 2; nextLine < endLine; nextLine++) {
    if (state.sCount[nextLine] < state.blkIndent) { break }

    let terminate = false
    for (let i = 0, l = terminatorRules.length; i < l; i++) {
      if (terminatorRules[i](state, nextLine, endLine, true)) {
        terminate = true
        break
      }
    }

    if (terminate) { break }
    lineText = getLine(state, nextLine).trim()
    if (!lineText) { break }
    if (state.sCount[nextLine] - state.blkIndent >= 4) { break }
    columns = escapedSplit(lineText)
    hasLeadingPipe = columns.length > 0 && columns[0] === ''
    if (hasLeadingPipe) columns.shift()
    hasTrailingPipe = columns.length > 0 && columns[columns.length - 1] === ''
    if (hasTrailingPipe) columns.pop()

    // note: autocomplete count can be negative if user specifies more columns than header,
    // but that does not affect intended use (which is limiting expansion)
    autocompletedCells += columnCount - columns.length
    if (autocompletedCells > MAX_AUTOCOMPLETED_CELLS) { break }

    if (nextLine === startLine + 2) {
      const token_tbo = state.push('tbody_open', 'tbody', 1)
      token_tbo.map = tbodyLines = [startLine + 2, 0]
      token_tbo.size = 0
      token_tbo.position = state.bMarks[startLine + 2]
    }

    const token_tro = state.push('tr_open', 'tr', 1)
    token_tro.map = [nextLine, nextLine + 1]
    token_tro.size = 0
    token_tro.position = state.bMarks[nextLine]

    cells = []

    for (let i = 0; i < columnCount; i++) {
      const token_tdo = state.push('td_open', 'td', 1)

      if (aligns[i]) {
        token_tdo.attrs  = [['style', 'text-align:' + aligns[i]]]
      }

      const token_il = state.push('inline', '', 0)
      token_il.content  = columns[i] ? columns[i].trim() : ''
      token_il.children = []
      token_il.size     = token_il.content.length
      token_il.map      = [nextLine, nextLine + 1]
      markCellPipes(state, token_il)

      const token_tdc = state.push('td_close', 'td', -1)
      cells.push([token_tdo, token_il, token_tdc])
    }

    setCellPositions(state, nextLine, cells, columns, hasLeadingPipe, hasTrailingPipe)

    const token_trc = state.push('tr_close', 'tr', -1)
    token_trc.size = 0
    token_trc.position = state.eMarks[nextLine]
  }

  if (tbodyLines) {
    const token_tbc = state.push('tbody_close', 'tbody', -1)
    token_tbc.size     = 0
    token_tbc.position = state.eMarks[nextLine]
    tbodyLines[1] = nextLine
  }

  const token_tc = state.push('table_close', 'table', -1)
  token_tc.size     = 0
  token_tc.position = state.eMarks[nextLine]
  tableLines[1] = nextLine

  state.parentType = oldParentType
  state.line = nextLine
  return true
}
