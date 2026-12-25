import type { CSSProperties, ReactNode } from 'react'
import type { AxiomverseDomain } from '../data/axiomverseDomains'
import { getDomainBackdropUrl } from '../utils/coverCapture'
import { BiomeBackdropSvg } from './DomainMapCanvas'
import { RichMathText } from './RichMathText'

interface Props {
  domain: AxiomverseDomain
  directive: string
  stem: string
  children?: ReactNode
}

export function ProblemFolio({ domain, directive, stem, children }: Props) {
  return (
    <section className="problem-folio" style={{ '--folio': domain.accent } as CSSProperties}>
      <img src={getDomainBackdropUrl(domain.worldId)} alt="" className="folio-scene" />
      <BiomeBackdropSvg domain={domain} isDark />
      <div className="relative">
        <div className="flex items-center gap-2 text-xs font-semibold text-cyan-50">
          <span className="folio-mark">{domain.heroMonogram}</span>
          <span>{domain.name}</span>
          <span className="text-[10px] font-mono tracking-widest opacity-80">{domain.dispatchCode}</span>
        </div>
        <h4 className="font-display font-bold text-[15px] md:text-lg leading-relaxed mt-2">
          <RichMathText text={stem || directive} />
        </h4>
        {stem && directive && stem !== directive && <p className="text-xs text-amber-100 mt-1">{directive}</p>}
        {children}
      </div>
    </section>
  )
}
