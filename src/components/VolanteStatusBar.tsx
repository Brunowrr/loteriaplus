import { formatBRL } from '../data/pricing'
import type { VolanteCostSummary } from '../services/volanteRules'

type Props = {
  summary: VolanteCostSummary
  color?: string
}

/** Contador + custo sempre visível no volante (mobile sticky-friendly). */
export function VolanteStatusBar({ summary, color }: Props) {
  return (
    <div
      className={`volante-status-bar ${summary.ready ? 'is-ready' : ''}`}
      style={color ? { ['--lot' as string]: color } : undefined}
      role="status"
      aria-live="polite"
    >
      <div className="volante-status-main">
        <span className="volante-status-count">
          {summary.selected}
          <small>/{summary.required}</small>
        </span>
        <div className="volante-status-text">
          <strong>{summary.label}</strong>
          {summary.detail && <small>{summary.detail}</small>}
        </div>
      </div>
      <div className="volante-status-cost">
        <span>Custo</span>
        <strong>
          {summary.unitCost > 0 ? formatBRL(summary.batchCost) : '—'}
        </strong>
        {summary.gamesCount > 1 && summary.unitCost > 0 && (
          <small>
            {summary.gamesCount}× {formatBRL(summary.unitCost)}
          </small>
        )}
      </div>
    </div>
  )
}
