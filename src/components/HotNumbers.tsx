import { padNumber } from '../services/math'
import type { FrequencyStat, GameFilters, LotteryConfig } from '../types/lottery'

type Props = {
  config: LotteryConfig
  frequencies: FrequencyStat[]
  filters: GameFilters
  loading?: boolean
  onPick: (n: number) => void
  onPickMany: (nums: number[]) => void
  onClearPool: () => void
}

function stateOf(n: number, filters: GameFilters) {
  if (filters.fixed.includes(n)) return 'fixed' as const
  if (filters.excluded.includes(n)) return 'excluded' as const
  if (filters.selected.includes(n)) return 'selected' as const
  return 'idle' as const
}

export function HotNumbers({
  config,
  frequencies,
  filters,
  loading,
  onPick,
  onPickMany,
  onClearPool,
}: Props) {
  const top = frequencies.slice(0, 12)
  const cold = [...frequencies].sort((a, b) => a.count - b.count || a.number - b.number).slice(0, 8)
  const bulk = top.map((f) => f.number)
  const alreadyInPool = bulk.every(
    (n) => filters.selected.includes(n) || filters.fixed.includes(n) || filters.excluded.includes(n),
  )
  const hasPool =
    filters.selected.length > 0 || filters.fixed.length > 0 || filters.excluded.length > 0

  return (
    <div
      className="section panel hot-panel themed-side"
      style={{ ['--lot' as string]: config.color, ['--filter-accent' as string]: config.color }}
    >
      <div className="hot-head">
        <div>
          <h3>Números em alta</h3>
          <p>Baseados no histórico · entram com peso no gerador</p>
        </div>
        <div className="hot-head-actions">
          <button
            type="button"
            className="btn btn-secondary hot-bulk-btn"
            disabled={loading || top.length === 0 || alreadyInPool}
            onClick={() => onPickMany(bulk)}
            title="Manda todos os quentes ao pool; o Sortear monta o jogo com os filtros"
          >
            Enviar todos
          </button>
          <button
            type="button"
            className="btn btn-secondary hot-bulk-btn"
            disabled={!hasPool}
            onClick={onClearPool}
            title="Limpa o pool de seleção"
          >
            Limpar
          </button>
        </div>
      </div>

      {loading ? (
        <p className="muted">Carregando histórico…</p>
      ) : top.length === 0 ? (
        <p className="muted">Sem dados de frequência no momento.</p>
      ) : (
        <>
          <div className="hot-balls" style={{ ['--lot' as string]: config.color }}>
            {top.map((f) => {
              const state = stateOf(f.number, filters)
              return (
                <button
                  key={f.number}
                  type="button"
                  className={`hot-mini hot-card-${state}`}
                  onClick={() => onPick(f.number)}
                  aria-pressed={state !== 'idle'}
                  title={`${padNumber(f.number, config.zeroPad)} · ${f.count}x · ${f.percent.toFixed(1)}%`}
                >
                  <span className="hot-ball">{padNumber(f.number, config.zeroPad)}</span>
                  <small>{f.count}x</small>
                </button>
              )
            })}
          </div>

          <div className="hot-cold-compact">
            <span className="hot-cold-label">Frios</span>
            <div className="hot-balls cold">
              {cold.map((f) => {
                const state = stateOf(f.number, filters)
                return (
                  <button
                    key={f.number}
                    type="button"
                    className={`hot-mini hot-card-${state}`}
                    onClick={() => onPick(f.number)}
                    aria-pressed={state !== 'idle'}
                    title={`${padNumber(f.number, config.zeroPad)} · ${f.count}x`}
                  >
                    <span className="hot-ball cold">{padNumber(f.number, config.zeroPad)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
