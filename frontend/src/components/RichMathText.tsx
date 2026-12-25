import { Fragment, useMemo } from 'react'
import { tokenizeRichMath } from '../utils/mathText'
import { MathLatex } from './MathLatex'

interface Props {
  text: string
  className?: string
}

/**
 * Universal rich math text renderer for Chinese/English prose mixed with either
 * explicit delimiters (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`) or bare LaTeX
 * commands (`\alpha`, `\int_0^{x^2}`, `\lim_{x\to 0^+} \frac{\alpha}{\beta}`).
 */
export function RichMathText({ text, className = '' }: Props) {
  const segments = useMemo(() => tokenizeRichMath(text), [text])
  if (!text) return null

  return (
    <span className={className || undefined}>
      {segments.map((seg, idx) => {
        if (seg.kind === 'display') {
          return (
            <span key={idx} className="block my-1.5">
              <MathLatex latex={seg.value} displayMode />
            </span>
          )
        }
        if (seg.kind === 'inline') {
          return (
            <MathLatex
              key={idx}
              latex={seg.value}
              className="inline align-baseline mx-[0.06em]"
            />
          )
        }
        return <Fragment key={idx}>{seg.value}</Fragment>
      })}
    </span>
  )
}
