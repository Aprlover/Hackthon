import { formatHumanMathText } from './mathFormat'

export interface MathTextSegment {
  kind: 'text' | 'inline' | 'display'
  value: string
}

const UNICODE_SUP_MAP: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '-',
}

const UNICODE_SUB_MAP: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
}

/**
 * Clean a raw LaTeX expression before feeding it to KaTeX:
 * - Strips accidental outer `$` / `$$` / `\(` / `\[` delimiters
 * - Repairs control characters accidentally decoded from single-escaped JSON (`\x0crac` -> `\frac`)
 * - Restores Unicode superscripts/subscripts (`x²` -> `x^{2}`, `t³` -> `t^{3}`) that break or look uneven in KaTeX
 * - Normalizes common Unicode math symbols when mixed into a LaTeX expression
 */
export function sanitizeLatexForKatex(raw: string): string {
  // Repair accidental JSON control characters BEFORE .trim(), since \x0c (\f), \x09 (\t), \x0d (\r) are whitespace!
  let s = (raw || '')
    .replace(/\x08(?=(?:eta|inom|ig|ar|egin|ot|ullet|oxed)\b)/g, '\\b')
    .replace(/\x0c(?=(?:rac|orall)\b)/g, '\\f')
    .replace(/\x09(?=(?:an|anh|heta|imes|o|ext|ilde|au|op|riangle|herefore|frac)\b)/g, '\\t')
    .replace(/\x0d(?=(?:ight|ho|ceil|floor|angle)\b)/g, '\\r')
    .trim()
  if (!s) return ''

  // Strip stray outer delimiters
  s = s.replace(/^\$+|\$+$/g, '').trim()
  s = s.replace(/^\\\[|\\\]$/g, '').trim()
  s = s.replace(/^\\\(|\\\)$/g, '').trim()

  // Convert Unicode superscripts inside LaTeX (e.g. `x²` -> `x^{2}`, `0⁺` -> `0^{+}`)
  s = s.replace(/\^?([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+)/g, (_, seq: string) => {
    const mapped = Array.from(seq)
      .map((ch) => UNICODE_SUP_MAP[ch] ?? ch)
      .join('')
    return `^{${mapped}}`
  })
  s = s.replace(/_?([₀₁₂₃₄₅₆₇₈₉]+)/g, (_, seq: string) => {
    const mapped = Array.from(seq)
      .map((ch) => UNICODE_SUB_MAP[ch] ?? ch)
      .join('')
    return `_{${mapped}}`
  })

  // Normalize stray Unicode math symbols inside LaTeX
  s = s
    .replace(/∫/g, '\\int ')
    .replace(/∑/g, '\\sum ')
    .replace(/∏/g, '\\prod ')
    .replace(/→/g, '\\to ')
    .replace(/⇒/g, '\\implies ')
    .replace(/∞/g, '\\infty ')
    .replace(/≤/g, '\\le ')
    .replace(/≥/g, '\\ge ')
    .replace(/≠/g, '\\neq ')
    .replace(/≈/g, '\\approx ')
    .replace(/±/g, '\\pm ')
    .replace(/×/g, '\\times ')
    .replace(/·|⋅/g, '\\cdot ')
    .replace(/−/g, '-')
    .replace(/√\(([^()]+)\)/g, '\\sqrt{$1}')
    .replace(/√([a-zA-Z0-9])/g, '\\sqrt{$1}')
    .replace(/α/g, '\\alpha ')
    .replace(/β/g, '\\beta ')
    .replace(/γ/g, '\\gamma ')
    .replace(/λ/g, '\\lambda ')
    .replace(/π/g, '\\pi ')
    .replace(/θ/g, '\\theta ')
    .replace(/ξ/g, '\\xi ')
    .replace(/μ/g, '\\mu ')
    .replace(/σ/g, '\\sigma ')
    .replace(/Δ/g, '\\Delta ')
    .replace(/\blim_(?=\{|[a-zA-Z])/g, '\\lim_')

  return s.trim()
}

const CJK_CHAR_RE = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/
const LATEX_CMD_RE = /\\(?:[a-zA-Z]+|[,;!|{}])/
const BRACED_MATH_RE = /(?:[a-zA-Z0-9)\]αβγπ∫∑∏]|\\lim)[_^]\{[^{}]+\}/

function hasBareCjkOutsideTextCommand(expr: string): boolean {
  const stripped = expr.replace(/\\(?:text|textrm|textbf|operatorname)\s*\{[^{}]*\}/g, '')
  return CJK_CHAR_RE.test(stripped)
}

/**
 * Pass 1: Split explicit math delimiters (`$$...$$`, `\[...\]`, `\(...\)`, `$...$`)
 * without falsely treating currency amounts like `$100 到 $200` as math.
 */
function splitExplicitMath(input: string): Array<{ kind: 'raw' | 'inline' | 'display'; value: string }> {
  const out: Array<{ kind: 'raw' | 'inline' | 'display'; value: string }> = []
  let i = 0
  let textStart = 0
  const n = input.length

  const flushRaw = (end: number) => {
    if (end > textStart) {
      out.push({ kind: 'raw', value: input.slice(textStart, end) })
    }
  }

  while (i < n) {
    // Escaped dollar `\$`
    if (input[i] === '\\' && input[i + 1] === '$') {
      i += 2
      continue
    }

    // Display `$$ ... $$`
    if (input[i] === '$' && input[i + 1] === '$') {
      const close = input.indexOf('$$', i + 2)
      if (close !== -1) {
        const inner = input.slice(i + 2, close).trim()
        if (inner) {
          flushRaw(i)
          out.push({ kind: 'display', value: sanitizeLatexForKatex(inner) })
          i = close + 2
          textStart = i
          continue
        }
      }
    }

    // Display `\[ ... \]`
    if (input[i] === '\\' && input[i + 1] === '[') {
      const close = input.indexOf('\\]', i + 2)
      if (close !== -1) {
        const inner = input.slice(i + 2, close).trim()
        if (inner) {
          flushRaw(i)
          out.push({ kind: 'display', value: sanitizeLatexForKatex(inner) })
          i = close + 2
          textStart = i
          continue
        }
      }
    }

    // Inline `\( ... \)`
    if (input[i] === '\\' && input[i + 1] === '(') {
      const close = input.indexOf('\\)', i + 2)
      if (close !== -1) {
        const inner = input.slice(i + 2, close).trim()
        if (inner) {
          flushRaw(i)
          out.push({ kind: 'inline', value: sanitizeLatexForKatex(inner) })
          i = close + 2
          textStart = i
          continue
        }
      }
    }

    // Inline `$ ... $` (single-line, non-empty, no bare CJK outside \text{})
    if (input[i] === '$' && input[i + 1] !== '$') {
      let close = -1
      for (let j = i + 1; j < n; j++) {
        if (input[j] === '\n') break
        if (input[j] === '\\' && j + 1 < n) {
          j += 1
          continue
        }
        if (input[j] === '$') {
          close = j
          break
        }
      }
      if (close > i + 1) {
        const inner = input.slice(i + 1, close).trim()
        if (inner && !hasBareCjkOutsideTextCommand(inner)) {
          flushRaw(i)
          out.push({ kind: 'inline', value: sanitizeLatexForKatex(inner) })
          i = close + 1
          textStart = i
          continue
        }
      }
    }

    i += 1
  }

  flushRaw(n)
  return out
}

const MATH_WORDS = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'arcsin', 'arccos', 'arctan', 'arccot',
  'sinh', 'cosh', 'tanh', 'sqrt', 'log', 'ln', 'exp',
  'lim', 'max', 'min', 'sup', 'inf', 'det', 'dim', 'ker',
  'deg', 'gcd', 'lcm', 'mod', 'arg', 'abs', 'sgn', 'tr',
  'dx', 'dt', 'dy', 'du', 'dv', 'dz', 'dr', 'ds', 'dtheta',
])

function hasEnglishProse(chunk: string): boolean {
  // Strip `\command` tokens before checking for 4+ letter English words
  const noCmd = chunk.replace(/\\[a-zA-Z]+/g, ' ')
  const words = noCmd.match(/\b[a-zA-Z]{4,}\b/g) || []
  return words.some((w) => !MATH_WORDS.has(w.toLowerCase()))
}

/**
 * Split a non-delimited chunk on CJK/fullwidth punctuation runs while keeping
 * `\text{...}` / `\operatorname{...}` atomic so Chinese inside `\text{证毕}` stays intact.
 */
function splitByCjkKeepingTextCommands(chunk: string): Array<{ isCjk: boolean; value: string }> {
  const parts: Array<{ isCjk: boolean; value: string }> = []
  let i = 0
  const n = chunk.length
  let buf = ''
  let mode: 'cjk' | 'other' | null = null

  const flush = () => {
    if (buf && mode) {
      parts.push({ isCjk: mode === 'cjk', value: buf })
      buf = ''
    }
  }

  while (i < n) {
    // Keep `\text{...}` or `\operatorname{...}` atomic inside `other` mode
    if (chunk[i] === '\\' && /^\\(?:text|textrm|textbf|operatorname)\s*\{/.test(chunk.slice(i))) {
      const braceStart = chunk.indexOf('{', i)
      let depth = 0
      let end = braceStart
      for (let j = braceStart; j < n; j++) {
        if (chunk[j] === '{') depth += 1
        else if (chunk[j] === '}') {
          depth -= 1
          if (depth === 0) {
            end = j + 1
            break
          }
        }
      }
      if (end > braceStart) {
        if (mode !== 'other') {
          flush()
          mode = 'other'
        }
        buf += chunk.slice(i, end)
        i = end
        continue
      }
    }

    const ch = chunk[i]
    const isCjk = CJK_CHAR_RE.test(ch)
    const nextMode = isCjk ? 'cjk' : 'other'
    if (mode !== nextMode) {
      flush()
      mode = nextMode
    }
    buf += ch
    i += 1
  }
  flush()
  return parts
}

function splitTopLevelCommas(expr: string): string[] {
  const parts: string[] = []
  let start = 0
  let braceDepth = 0
  let parenDepth = 0
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i]
    if (ch === '\\' && i + 1 < expr.length) {
      i += 1
      continue
    }
    if (ch === '{') braceDepth += 1
    else if (ch === '}' && braceDepth > 0) braceDepth -= 1
    else if (ch === '(') parenDepth += 1
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1
    else if (ch === ',' && braceDepth === 0 && parenDepth === 0) {
      const next = expr[i + 1]
      if (next === ' ' || next === '\\') {
        parts.push(expr.slice(start, i))
        start = i + 1
      }
    }
  }
  parts.push(expr.slice(start))
  return parts
}

/**
 * Pass 2: Rescue bare un-delimited LaTeX inside Chinese prose (e.g.
 * `设 \alpha = \int_{0}^{x^2} \tan\sqrt{t}\,dt，当 x \to 0^+ 时，\alpha = o(\beta)。`)
 * while leaving regular prose untouched.
 */
function rescueBareLatexSegments(rawChunk: string): MathTextSegment[] {
  if (!LATEX_CMD_RE.test(rawChunk) && !BRACED_MATH_RE.test(rawChunk)) {
    return [{ kind: 'text', value: formatHumanMathText(rawChunk) }]
  }

  const out: MathTextSegment[] = []
  const pushText = (t: string) => {
    if (!t) return
    const cleaned = formatHumanMathText(t)
    const prev = out[out.length - 1]
    if (prev && prev.kind === 'text') prev.value += cleaned
    else out.push({ kind: 'text', value: cleaned })
  }

  const atoms = splitByCjkKeepingTextCommands(rawChunk)
  for (const atom of atoms) {
    if (atom.isCjk) {
      pushText(atom.value)
      continue
    }

    const piece = atom.value
    const looksMath = LATEX_CMD_RE.test(piece) || BRACED_MATH_RE.test(piece)
    if (!looksMath || hasEnglishProse(piece)) {
      pushText(piece)
      continue
    }

    // Separate leading/trailing ASCII sentence punctuation & spaces back into text
    const leadMatch = piece.match(/^([\s,.;:!?]*)/)
    const trailMatch = piece.match(/([\s,.;:!?]*)$/)
    const lead = leadMatch ? leadMatch[1] : ''
    const trail = trailMatch ? trailMatch[1] : ''
    const coreStart = lead.length
    const coreEnd = Math.max(coreStart, piece.length - trail.length)
    const core = piece.slice(coreStart, coreEnd)

    if (!core || (!LATEX_CMD_RE.test(core) && !BRACED_MATH_RE.test(core))) {
      pushText(piece)
      continue
    }

    if (lead) pushText(lead)
    // Split wide comma-separated clauses (e.g. `\alpha = \int..., \beta = \int...`) so inline prose wraps cleanly on 390px screens
    const clauses = core.length > 36 ? splitTopLevelCommas(core) : [core]
    clauses.forEach((clause, idx) => {
      if (idx > 0) pushText(', ')
      const trimmed = clause.trim()
      if (!trimmed) return
      if (LATEX_CMD_RE.test(trimmed) || BRACED_MATH_RE.test(trimmed)) {
        out.push({ kind: 'inline', value: sanitizeLatexForKatex(trimmed) })
      } else {
        pushText(trimmed)
      }
    })
    if (trail) pushText(trail)
  }

  return out
}

/**
 * Tokenizes mixed Chinese/English prose + explicit (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`)
 * AND bare un-delimited LaTeX into safe segments for `RichMathText`.
 */
export function tokenizeRichMath(text: string): MathTextSegment[] {
  if (!text) return []
  const explicitParts = splitExplicitMath(text)
  const segments: MathTextSegment[] = []

  for (const part of explicitParts) {
    if (part.kind === 'inline' || part.kind === 'display') {
      segments.push({ kind: part.kind, value: part.value })
    } else {
      for (const seg of rescueBareLatexSegments(part.value)) {
        const prev = segments[segments.length - 1]
        if (seg.kind === 'text' && prev && prev.kind === 'text') {
          prev.value += seg.value
        } else {
          segments.push(seg)
        }
      }
    }
  }
  return segments
}
