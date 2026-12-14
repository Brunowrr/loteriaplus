import {
  SUPERSETE_COLUMNS,
  SUPERSETE_MAX_PER_COLUMN,
  columnCounts,
  isSuperSeteReady,
  normalizeColumnPicks,
  superSeteCombinations,
  superSeteTicketPrice,
} from '../services/volanteRules'
import { formatBRL } from '../data/pricing'
import type { GameFilters } from '../types/lottery'

type Props = {
  filters: GameFilters
  color: string
  onChangePicks: (picks: number[][]) => void
  onClear: () => void
  onComplete: () => void
}

export function SuperSeteGrid({ filters, color, onChangePicks, onClear, onComplete }: Props) {
  const picks = normalizeColumnPicks(filters.columnPicks)
  const counts = columnCounts(picks)
  const ready = isSuperSeteReady(picks)
  const combos = superSeteCombinations(picks)
  const unit = superSeteTicketPrice(picks)

  function toggle(col: number, digit: number) {
    const next = picks.map((c) => [...c])
    const set = new Set(next[col])
    if (set.has(digit)) set.delete(digit)
    else {
      if (set.size >= SUPERSETE_MAX_PER_COLUMN) return
      set.add(digit)
    }
    next[col] = [...set].sort((a, b) => a - b)
    onChangePicks(next)
  }

  const summary = picks
    .map((c, i) => `C${i + 1}: ${c.length ? c.join(' · ') : '—'}`)
    .join('  |  ')

  return (
    <div className="supersete-volante" style={{ ['--lot' as string]: color }}>
      <div className="click-legend is-compact">
        <div className="click-legend-top">
          <p className="click-legend-title">
            7 colunas · 0 a 9 · até {SUPERSETE_MAX_PER_COLUMN} por coluna
          </p>
          <div className="click-legend-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onComplete}
              title="Preenche colunas vazias com 1 dígito"
            >
              Completar
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onClear}
              disabled={counts.every((n) => n === 0)}
            >
              Limpar
            </button>
          </div>
        </div>
      </div>

      <div className="supersete-columns" role="group" aria-label="Volante Super Sete">
        {Array.from({ length: SUPERSETE_COLUMNS }).map((_, col) => (
          <div key={col} className="supersete-col">
            <div className="supersete-col-head">
              <span>Coluna {col + 1}</span>
              <strong aria-live="polite">
                {counts[col]}/{SUPERSETE_MAX_PER_COLUMN}
              </strong>
            </div>
            <div className="supersete-digits" role="group" aria-label={`Coluna ${col + 1}`}>
              {Array.from({ length: 10 }).map((_, digit) => {
                const on = picks[col].includes(digit)
                const blocked = !on && counts[col] >= SUPERSETE_MAX_PER_COLUMN
                return (
                  <button
                    key={digit}
                    type="button"
                    className={`supersete-digit ${on ? 'is-on' : ''} ${blocked ? 'is-blocked' : ''}`}
                    aria-pressed={on}
                    aria-label={`Coluna ${col + 1}, dígito ${digit}${on ? ', selecionado' : ''}`}
                    disabled={blocked}
                    onClick={() => toggle(col, digit)}
                  >
                    {digit}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="supersete-summary" aria-live="polite">
        <p className="supersete-summary-line">{summary}</p>
        <p className="supersete-summary-cost">
          {ready
            ? `${combos} combinação(ões) · ${formatBRL(unit)} por jogo`
            : 'Selecione ao menos 1 dígito em cada coluna'}
        </p>
      </div>
    </div>
  )
}
