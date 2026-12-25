/**
 * Human-friendly bidirectional math expression translator:
 * 1. normalizeHumanInputToSympy: lets students type natural math like `2x`, `2xcos(x^2)`, `x(x+1)`, `2π`
 *    and silently inserts explicit `*` for SymPy verification without ever breaking function names.
 * 2. sympyToHumanLatex: converts machine SymPy strings like `2*x*cos(x**2)` or `x**3 - 3*x**2`
 *    into clean textbook KaTeX (`2x\cos(x^2)`, `x^3 - 3x^2`) with ZERO `*` or `**` noise.
 * 3. formatHumanMathText: cleans inline math inside Chinese problem stems / explanations.
 */

const RESERVED_FUNCS = [
  'arctan',
  'arcsin',
  'arccos',
  'arccot',
  'atan',
  'asin',
  'acos',
  'acot',
  'sinh',
  'cosh',
  'tanh',
  'sqrt',
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'exp',
  'log',
  'ln',
  'abs',
]

const RESERVED_TOKENS = [...RESERVED_FUNCS, 'pi', 'oo', 'inf', 'none']

const SUPERSCRIPT_MAP: Record<string, string> = {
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
  '⁻': '-',
  '⁺': '+',
}

function convertUnicodeSuperscripts(input: string): string {
  return input.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (seq) => {
    const mapped = Array.from(seq)
      .map((ch) => SUPERSCRIPT_MAP[ch] ?? ch)
      .join('')
    return mapped.length > 1 || mapped.startsWith('-') ? `^(${mapped})` : `^${mapped}`
  })
}

function normalizeSingleExpr(raw: string): string {
  let s = raw.trim()
  if (!s) return ''
  if (/^(none|无|无极值|无拐点)$/i.test(s)) return 'none'

  // 1. Clean common Unicode, Chinese handwriting & keyboard variants
  s = convertUnicodeSuperscripts(s)
    .replace(/×|·|⋅|•|∙|∗/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/（|［|\[/g, '(')
    .replace(/）|］|\]/g, ')')
    .replace(/｛/g, '{')
    .replace(/｝/g, '}')
    .replace(/π/g, 'pi')
    .replace(/∞/g, 'oo')
    // Treat ASCII dot `.` as multiplication when NOT a decimal number (\d.\d)
    .replace(/([a-zA-Z)\]])\s*\.\s*([a-zA-Z0-9(\[])/g, '$1*$2')
    .replace(/(\d)\s*\.\s*([a-zA-Z(\[])/g, '$1*$2')
    // Absolute value bars: `ln|x|` -> `ln(abs(x))`, `|x-1|` -> `abs(x-1)`
    .replace(/\b(ln|log)\s*\|([^|]+)\|/gi, '$1(abs($2))')
    .replace(/\|([^|]+)\|/g, 'abs($1)')
    // Square roots
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([a-zA-Z0-9]+)/g, 'sqrt($1)')
    // Braced exponents `x^{2n}` -> `x^(2n)`
    .replace(/\^\s*\{([^{}]+)\}/g, '^($1)')
    // Chinese/Soviet-style trig & hyperbolic aliases
    .replace(/\barcctg\b/gi, 'arccot')
    .replace(/\barctg\b/gi, 'arctan')
    .replace(/\bctg\b/gi, 'cot')
    .replace(/\btg\b/gi, 'tan')
    .replace(/\bsh\b/gi, 'sinh')
    .replace(/\bch\b/gi, 'cosh')
    .replace(/\bth\b/gi, 'tanh')
    // Normalize handwritten uppercase X -> x
    .replace(/X/g, 'x')

  // Natural exponential shorthand: e^(2x), e^2x, e^-x, e^x^2
  s = s
    .replace(/\be\s*\^\s*\(([^()]+)\)/gi, 'exp($1)')
    .replace(/\be\s*\^\s*(-?(?:\d+\s*)?[a-zA-Z](?:\s*\^\s*(?:\([^()]+\)|-?[a-zA-Z0-9]+))?|-?\d+)/gi, 'exp($1)')

  // Trig/log power shorthand: `sin^2 x`, `cos^2(2x)`, `sec^2 x` -> `(sin(x))^(2)`
  const powerFuncPattern =
    /\b(arcsin|arccos|arctan|arccot|asin|acos|atan|acot|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|ln|log)\s*\^\s*(\([^()]+\)|-?\d+)\s*(\([^()]+\)|(?:\d+\s*)?[a-zA-Z](?:\s*\^\s*(?:\([^()]+\)|-?[a-zA-Z0-9]+))?)/gi
  s = s.replace(powerFuncPattern, (_, fn: string, pow: string, arg: string) => {
    const cleanArg = arg.startsWith('(') ? arg : `(${arg})`
    const cleanPow = pow.startsWith('(') ? pow : `(${pow})`
    return `(${fn.toLowerCase()}${cleanArg})^${cleanPow}`
  })

  // 2. Protect reserved math function names & constants with unique single-token placeholders
  const placeholders: string[] = []
  const tokenRegex = new RegExp(`(${RESERVED_TOKENS.join('|')})`, 'gi')
  s = s.replace(tokenRegex, (match) => {
    const idx = placeholders.length
    placeholders.push(match.toLowerCase())
    return `\uE000${idx}\uE001`
  })

  // 3. Wrap omitted parentheses on handwritten function arguments BEFORE implicit `*`:
  //    e.g. `2x cos x^2` -> `2x cos(x^2)`, `sin 2x` -> `sin(2x)`, `sin2x` -> `sin(2x)`, `ln x` -> `ln(x)`
  const funcArgRegex =
    /\uE000(\d+)\uE001\s*(?!\()(-?(?:\d+(?:\.\d+)?\s*)?[a-zA-Z](?:\s*\^\s*(?:\([^()]+\)|-?[a-zA-Z0-9]+))?|-?\d+(?:\.\d+)?)/g
  s = s.replace(funcArgRegex, (full, idxStr: string, arg: string) => {
    const word = placeholders[Number(idxStr)]
    if (RESERVED_FUNCS.includes(word)) {
      return `\uE000${idxStr}\uE001(${arg.trim()})`
    }
    return full
  })

  // 4. Insert explicit `*` for natural implicit multiplication:
  //    - number followed by variable, placeholder, or '('  e.g. 2x, 2sin(x), 2(x+1), 2pi
  s = s.replace(/(\d)\s*([a-zA-Z(]|\uE000)/g, '$1*$2')
  //    - closing ')' followed by number, variable, placeholder, or '('  e.g. (x+1)(x-1), (x+1)x, sin(x)cos(x)
  s = s.replace(/\)\s*([a-zA-Z0-9(]|\uE000)/g, ')*$1')
  //    - variable followed by placeholder (function or pi) or '('  e.g. xcos(x^2), x(x+1), x sin(x)
  s = s.replace(/([a-zA-Z])\s*(\uE000|\()/g, '$1*$2')
  //    - placeholder `pi` followed by variable/number/placeholder/'('
  s = s.replace(/\uE000(\d+)\uE001\s*([a-zA-Z0-9(]|\uE000)/g, (full, idxStr: string, next: string) => {
    const word = placeholders[Number(idxStr)]
    if (word === 'pi') {
      return `\uE000${idxStr}\uE001*${next}`
    }
    return full
  })
  //    - space between two variables like `x y` -> `x*y`
  s = s.replace(/([a-zA-Z])\s+([a-zA-Z])/g, '$1*$2')

  // 5. Restore protected tokens
  s = s.replace(/\uE000(\d+)\uE001/g, (_, idxStr: string) => placeholders[Number(idxStr)] || '')

  // 6. Collapse accidental duplicate operators
  s = s.replace(/\*{3,}/g, '**').replace(/\s+/g, ' ').trim()
  return s
}

/**
 * Normalizes student's natural math input (including comma-separated multi-root answers)
 * into SymPy-ready syntax before submission.
 */
export function normalizeHumanInputToSympy(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  const normalizedComma = trimmed.replace(/，/g, ',')
  if (normalizedComma.includes(',')) {
    return normalizedComma
      .split(',')
      .map((part) => normalizeSingleExpr(part))
      .filter(Boolean)
      .join(', ')
  }
  return normalizeSingleExpr(normalizedComma)
}

function stripOuterParens(s: string): string {
  const t = s.trim()
  if (!t.startsWith('(') || !t.endsWith(')')) return t
  let depth = 0
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '(') depth += 1
    else if (t[i] === ')') {
      depth -= 1
      if (depth === 0 && i < t.length - 1) return t
    }
  }
  return t.slice(1, -1).trim()
}

/**
 * Balanced-parenthesis fraction converter: turns nested expressions like
 * `1/(x^6(1+x^2))`, `(x+2)/(x^2\sqrt{1-x^2})`, `(1+\sqrt{1-x^2})/(1-\sqrt{1-x^2})`
 * into crisp textbook stacked `\frac{...}{...}`.
 */
function convertSimpleFractions(expr: string): string {
  let out = expr
  let guard = 0
  while (guard < 12) {
    guard += 1
    // Find a '/' that is NOT already inside \frac command
    const slashIdx = out.indexOf('/')
    if (slashIdx === -1) break

    // Scan LEFT for numerator operand (stops at top-level +, -, =, comma, or unmatched '(' / '{')
    let leftStart = slashIdx - 1
    while (leftStart >= 0 && out[leftStart] === ' ') leftStart -= 1
    let pDepth = 0
    let bDepth = 0
    let numStart = leftStart
    for (let i = leftStart; i >= 0; i--) {
      const ch = out[i]
      if (ch === ')') pDepth += 1
      else if (ch === '(') {
        if (pDepth === 0) {
          numStart = i + 1
          break
        }
        pDepth -= 1
      } else if (ch === '}') bDepth += 1
      else if (ch === '{') {
        if (bDepth === 0) {
          numStart = i + 1
          break
        }
        bDepth -= 1
      } else if (pDepth === 0 && bDepth === 0 && (ch === '+' || ch === '-' || ch === '=' || ch === ',')) {
        numStart = i + 1
        break
      }
      numStart = i
    }

    // Scan RIGHT for denominator operand (stops at top-level +, -, =, comma, '/', or unmatched ')' / '}')
    let rightStart = slashIdx + 1
    while (rightStart < out.length && out[rightStart] === ' ') rightStart += 1
    pDepth = 0
    bDepth = 0
    let denEnd = rightStart
    for (let i = rightStart; i < out.length; i++) {
      const ch = out[i]
      if (ch === '(') pDepth += 1
      else if (ch === ')') {
        if (pDepth === 0) {
          denEnd = i
          break
        }
        pDepth -= 1
      } else if (ch === '{') bDepth += 1
      else if (ch === '}') {
        if (bDepth === 0) {
          denEnd = i
          break
        }
        bDepth -= 1
      } else if (pDepth === 0 && bDepth === 0 && (ch === '+' || ch === '-' || ch === '=' || ch === ',' || ch === '/')) {
        denEnd = i
        break
      }
      denEnd = i + 1
    }

    const numRaw = out.slice(numStart, slashIdx).trim()
    const denRaw = out.slice(slashIdx + 1, denEnd).trim()
    if (!numRaw || !denRaw) break

    const numClean = stripOuterParens(numRaw)
    const denClean = stripOuterParens(denRaw)
    out = out.slice(0, numStart) + `\\frac{${numClean}}{${denClean}}` + out.slice(denEnd)
  }
  return out
}

/**
 * Converts machine SymPy string into clean, natural editable human input
 * (e.g. `1/(x**6*(1+x**2))` -> `1/(x^6(1+x^2))`, `(x+2)/(x**2*sqrt(1-x**2))` -> `(x+2)/(x^2√(1-x^2))`).
 */
export function sympyToEditableHuman(raw: string): string {
  if (!raw) return ''
  return raw
    .trim()
    .replace(/\*\*/g, '^')
    .replace(/\bpi\b/gi, 'π')
    .replace(/\boo\b/gi, '∞')
    .replace(/\bsqrt\(/g, '√(')
    .replace(/\blog\(/g, 'ln(')
    .replace(/(\d)\s*\*\s*([a-zA-Z(π√])/g, '$1$2')
    .replace(/([a-zA-Z)π])\s*\*\s*([a-zA-Z(π√])/g, '$1$2')
    .replace(/\^\(([^()]+)\)/g, '^($1)')
}

/** Builds full textbook problem LaTeX for any of the 7 supported problem types */
export function buildProblemPreviewLatex(
  problemType: string,
  exprRaw: string,
  variable = 'x',
  lowerBound?: string | null,
  upperBound?: string | null,
): string {
  const v = variable || 'x'
  const exprTex = sympyToHumanLatex(normalizeHumanInputToSympy(exprRaw))
  if (!exprTex) return ''
  if (problemType === 'indefinite_integral') {
    return `\\int ${exprTex}\\,d${v}`
  }
  if (problemType === 'definite_integral') {
    const a = sympyToHumanLatex(normalizeHumanInputToSympy(lowerBound || '0')) || '0'
    const b = sympyToHumanLatex(normalizeHumanInputToSympy(upperBound || '1')) || '1'
    return `\\int_{${a}}^{${b}} ${exprTex}\\,d${v}`
  }
  if (problemType === 'limit') {
    const pt = sympyToHumanLatex(normalizeHumanInputToSympy(lowerBound || '0')) || '0'
    const dir = upperBound === '+' ? '^+' : upperBound === '-' ? '^-' : ''
    return `\\lim_{${v} \\to ${pt}${dir}} ${exprTex}`
  }
  if (problemType === 'higher_derivative') {
    const ord = upperBound && /^\d+$/.test(upperBound.trim()) ? upperBound.trim() : '2'
    return `\\frac{d^{${ord}}}{d${v}^{${ord}}}\\!\\left(${exprTex}\\right)`
  }
  if (problemType === 'derivative') {
    return `\\frac{d}{d${v}}\\!\\left(${exprTex}\\right)`
  }
  return `f(${v}) = ${exprTex}`
}

function replaceBalancedCall(input: string, fnName: string, builder: (inner: string) => string): string {
  let result = input
  const needle = `${fnName}(`
  let guard = 0
  while (guard < 20) {
    guard += 1
    const idx = result.indexOf(needle)
    if (idx === -1) break
    let depth = 0
    let end = -1
    for (let i = idx + needle.length - 1; i < result.length; i++) {
      if (result[i] === '(') depth += 1
      else if (result[i] === ')') {
        depth -= 1
        if (depth === 0) {
          end = i
          break
        }
      }
    }
    if (end === -1) break
    const inner = result.slice(idx + needle.length, end)
    result = result.slice(0, idx) + builder(inner) + result.slice(end + 1)
  }
  return result
}

function convertPureExprToLatex(raw: string): string {
  let s = raw.trim()
  if (!s) return ''
  if (/^(none|无|无极值|无拐点)$/i.test(s)) return '\\text{无 (none)}'

  // Normalize power & basic symbols first
  s = s
    .replace(/\*\*/g, '^')
    .replace(/×/g, '*')
    .replace(/\bpi\b/gi, '\\pi')
    .replace(/\boo\b|\binf\b/gi, '\\infty')

  // Convert nested exp(...) and sqrt(...) safely with balanced parentheses
  s = replaceBalancedCall(s, 'sqrt', (inner) => `\\sqrt{${inner}}`)
  s = replaceBalancedCall(s, 'exp', (inner) => `e^{${inner}}`)

  // Convert trigonometric & log names to LaTeX commands
  s = s
    .replace(/\barctan\b|\batan\b/gi, '\\arctan')
    .replace(/\barcsin\b|\basin\b/gi, '\\arcsin')
    .replace(/\barccos\b|\bacos\b/gi, '\\arccos')
    .replace(/\barccot\b|\bacot\b/gi, '\\operatorname{arccot}')
    .replace(/\bsin\b/gi, '\\sin')
    .replace(/\bcos\b/gi, '\\cos')
    .replace(/\btan\b/gi, '\\tan')
    .replace(/\bcot\b/gi, '\\cot')
    .replace(/\bln\b|\blog\b/gi, '\\ln')

  // Convert exponents ^(expr) and ^token into braced LaTeX
  s = s.replace(/\^\(([^()]+)\)/g, '^{$1}')
  s = s.replace(/\^([a-zA-Z0-9]+)/g, '^{$1}')

  // Clean `*` multiplication: keep `\cdot` ONLY between two digits, hide `*` everywhere else like textbooks!
  s = s.replace(/(\d)\s*\*\s*(\d)/g, '$1 \\cdot $2')
  s = s.replace(/\s*\*\s*/g, '')

  // Beautify simple fractions
  s = convertSimpleFractions(s)

  // Ensure space after LaTeX commands if directly followed by a letter (e.g. `\pi x`)
  s = s.replace(/\\(pi|sin|cos|tan|cot|ln|arctan|arcsin|arccos)([a-zA-Z])/g, '\\$1 $2')

  return s.trim()
}

/**
 * Converts a SymPy display string (possibly with Chinese prefix like `f'(x) = ...` or `极值点：x = 0, 2`)
 * into textbook-grade KaTeX LaTeX with ZERO `*` or `**`.
 */
export function sympyToHumanLatex(raw: string): string {
  const s = (raw || '').trim()
  if (!s) return ''

  // Handle strings containing Chinese descriptions alongside formulas
  // e.g. `x=2 (极小值 y=-1)` -> `x = 2\;(\text{极小值 } y = -1)`
  if (/[\u4e00-\u9fa5]/.test(s)) {
    const parenMatch = s.match(/^([^()（\u4e00-\u9fa5]+?)\s*[（(]([^()（）]+)[）)]$/)
    if (parenMatch) {
      const mathHead = convertPureExprToLatex(parenMatch[1])
      const note = formatHumanMathText(parenMatch[2])
      return `${mathHead}\\;\\text{（${note}）}`
    }
    const colonMatch = s.match(/^([^:：]+[:：]\s*)(.+)$/)
    if (colonMatch) {
      const label = colonMatch[1].trim()
      const rest = colonMatch[2].trim()
      if (!/[\u4e00-\u9fa5]/.test(rest)) {
        return `\\text{${label}}\\;${convertPureExprToLatex(rest)}`
      }
    }
    return `\\text{${formatHumanMathText(s)}}`
  }

  // Handle equality like `f'(x) = 2*x*cos(x**2)` or `y' = ...`
  const eqParts = s.split('=')
  if (eqParts.length === 2) {
    return `${convertPureExprToLatex(eqParts[0])} = ${convertPureExprToLatex(eqParts[1])}`
  }

  // Handle comma-separated roots like `-1, 3`
  if (s.includes(',')) {
    return s
      .split(',')
      .map((part) => convertPureExprToLatex(part))
      .join(',\\; ')
  }

  return convertPureExprToLatex(s)
}

/**
 * Cleans SymPy machine syntax inside plain Chinese prose / problem stems / Markdown exports
 * (e.g. `f(x) = x^3 - 3*x^2 + 2` -> `f(x) = x³ - 3x² + 2`, `x * sin(x)` -> `x sin(x)`).
 * Safely skips LaTeX commands (`\int`, `\frac`, etc.) and `$...$` math so it never corrupts LaTeX syntax.
 */
export function formatHumanMathText(text: string): string {
  if (!text) return ''
  // Never mutate ^2 / ^3 inside raw LaTeX or explicit $...$ math strings
  if (/\\[a-zA-Z]+|\$[^$\n]+\$/.test(text)) {
    return text
  }
  return text
    .replace(/\*\*2\b/g, '²')
    .replace(/\*\*3\b/g, '³')
    .replace(/\*\*4\b/g, '⁴')
    .replace(/\^2\b/g, '²')
    .replace(/\^3\b/g, '³')
    .replace(/\*\*/g, '^')
    .replace(/\bpi\b/g, 'π')
    .replace(/\boo\b/g, '∞')
    .replace(/(\d)\s*\*\s*([a-zA-Z(π])/g, '$1$2')
    .replace(/([a-zA-Z)π])\s*\*\s*([a-zA-Z(π])/g, '$1 $2')
    .replace(/exp\(([^()]+)\)/g, 'e^($1)')
    .replace(/sqrt\(([^()]+)\)/g, '√($1)')
}
