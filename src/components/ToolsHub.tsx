import type { ReactNode } from 'react'

export type ToolId = 'stats' | 'sieve' | 'sim' | 'chance' | 'boost' | 'cover' | 'radar'

const TOOLS: { id: ToolId; title: string; blurb: string }[] = [
  {
    id: 'stats',
    title: 'Estatística',
    blurb: 'Ranking, atraso e sugestão de filtros do histórico.',
  },
  {
    id: 'sieve',
    title: 'Peneira',
    blurb: 'Filtra sua seleção pelos últimos concursos.',
  },
  {
    id: 'sim',
    title: 'Simulador',
    blurb: 'Testa o lote já gerado nos resultados oficiais.',
  },
  {
    id: 'chance',
    title: 'Chance',
    blurb: 'Odds e encaixe do lote atual.',
  },
  {
    id: 'boost',
    title: 'Premiação',
    blurb: 'Foco de faixa e ajuste de cartela.',
  },
  {
    id: 'cover',
    title: 'Fechamento',
    blurb: 'Cobertura / roda com o pool marcado.',
  },
  {
    id: 'radar',
    title: 'Radar',
    blurb: 'Quentes, frias e eco do último concurso.',
  },
]

type Props = {
  active: ToolId | null
  onPick: (id: ToolId) => void
  onBack: () => void
  children?: ReactNode
}

export function ToolsHub({ active, onPick, onBack, children }: Props) {
  if (active) {
    const meta = TOOLS.find((t) => t.id === active)
    return (
      <div className="tools-screen">
        <div className="tools-screen-head">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            ← Ferramentas
          </button>
          <div>
            <strong>{meta?.title ?? 'Ferramenta'}</strong>
            <span>{meta?.blurb}</span>
          </div>
        </div>
        <div className="tools-screen-body">{children}</div>
      </div>
    )
  }

  return (
    <div className="tools-hub">
      <header className="tools-hub-intro">
        <h2>Ferramentas</h2>
        <p>
          Análise e teste num só lugar (desktop e mobile). Gerar jogos continua na aba Gerar.
        </p>
      </header>
      <div className="tools-hub-grid">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            className="tools-hub-card"
            onClick={() => onPick(t.id)}
          >
            <strong>{t.title}</strong>
            <span>{t.blurb}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
