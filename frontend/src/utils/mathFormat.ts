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

function normalizeSingleExpr(raw: string): string {
  let s = raw.trim()
  if (!s) return ''
  if (/^(none|无|无极值|无拐点)$/i.test(s)) return 'none'

  // 1. Clean common Unicode & keyboard variants
  s = s
    .replace(/×|·|⋅/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/π/g, 'pi')
    .replace(/∞/g, 'oo')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([a-zA-Z0-9]+)/g, 'sqrt($1)')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁴/g, '^4')
    .replace(/e\^\(([^()]+)\)/gi, 'exp($1)')
    .replace(/e\^([a-zA-Z0-9]+)/gi, 'exp($1)')

  // 2. Protect reserved math function names & constants with unique single-token placeholders
  const placeholders: string[] = []
  const tokenRegex = new RegExp(`(${RESERVED_TOKENS.join('|')})`, 'gi')
  s = s.replace(tokenRegex, (match) => {
    const idx = placeholders.length
    placeholders.push(match.toLowerCase())
    return `\uE000${idx}\uE001`
  })

  // 3. Insert explicit `*` for natural implicit multiplication:
  //    - number followed by variable, placeholder, or '('  e.g. 2x, 2sin(x), 2(x+1), 2pi
  s = s.replace(/(\d)\s*([a-zA-Z(]|\uE000)/g, '$1*$2')
  //    - closing ')' followed by number, variable, placeholder, or '('  e.g. (x+1)(x-1), (x+1)x
  s = s.replace(/\)\s*([a-zA-Z0-9(]|\uE000)/g, ')*$1')
  //    - variable followed by placeholder (function or pi) or '('  e.g. xcos(x^2), x(x+1), x sin(x)
  s = s.replace(/([a-zA-Z])\s*(\uE000|\()/g, '$1*$2')
  //    - placeholder (like pi or cos) followed by variable/number ONLY when placeholder is `pi`
  s = s.replace(/\uE000(\d+)\uE001\s*([a-zA-Z0-9(]|\uE000)/g, (full, idxStr: string, next: string) => {
    const word = placeholders[Number(idxStr)]
    if (word === 'pi') {
      return `\uE000${idxStr}\uE001*${next}`
    }
    // Allow shorthand like `sin x` -> `sin(x)` when space separates func & single var without '('
    if (RESERVED_FUNCS.includes(word) && next !== '(' && /^[a-zA-Z0-9]$/.test(next)) {
      return `\uE000${idxStr}\uE001(${next})`
    }
    return full
  })
  //    - space between two variables like `x y` -> `x*y`
  s = s.replace(/([a-zA-Z])\s+([a-zA-Z])/g, '$1*$2')

  // 4. Restore protected tokens
  s = s.replace(/\uE000(\d+)\uE001/g, (_, idxStr: string) => placeholders[Number(idxStr)] || '')

  // 5. Collapse accidental duplicate operators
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

/** Converts simple top-level or parenthesized `a/b` fractions into clean `\frac{a}{b}` */
function convertSimpleFractions(expr: string): string {
  let out = expr
  // (A)/(B)
  out = out.replace(/\(([^()]+)\)\s*\/\s*\(([^()]+)\)/g, '\\frac{$1}{$2}')
  // A/(B)
  out = out.replace(/([a-zA-Z0-9\\{}^]+)\s*\/\s*\(([^()]+)\)/g, '\\frac{$1}{$2}')
  // (A)/B
  out = out.replace(/\(([^()]+)\)\s*\/\s*([a-zA-Z0-9\\{}^]+)/g, '\\frac{$1}{$2}')
  // plain number/symbol fraction like 16/3 or 1/2
  out = out.replace(/\b(\d+)\s*\/\s*(\d+)\b/g, '\\frac{$1}{$2}')
  return out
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
 */
export function formatHumanMathText(text: string): string {
  if (!text) return ''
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
