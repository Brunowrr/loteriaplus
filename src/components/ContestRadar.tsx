import { padNumber } from '../services/math'
import type { DrawRadar } from '../services/drawStats'
import type { GameFilters } from '../types/lottery'

type Props = {
  radar: DrawRadar
  filters: GameFilters
  onApply: (patch: Partial<GameFilters>) => void
}

export function ContestRadar({ radar, filters, onApply }: Props) {
  const extrasTitle =
    radar.extrasKind === 'team'
      ? 'Time do Coração'
      : radar.extrasKind === 'month'
        ? 'Mês da Sorte'
        : radar.extrasKind === 'clover'
          ? 'Trevos'
          : null

  function applyHotPool() {
    const selected = radar.hot.map((h) => h.number)
    const patch: Partial<GameFilters> = {
      selected: [...new Set([...filters.fixed, ...selected])].filter(
        (n) => !filters.excluded.includes(n),
      ),
      hotBias: Math.max(filters.hotBias, 0.55),
      strategies: [...new Set([...(filters.strategies ?? []), 'repetir_ultimo' as const])],
    }
    if (radar.extrasKind === 'team' && radar.extras[0]) patch.team = radar.extras[0].key
    if (radar.extrasKind === 'month' && radar.extras[0]) patch.month = radar.extras[0].key
    if (radar.extrasKind === 'clover') {
      patch.clovers = radar.extras.slice(0, 2).map((e) => Number(e.key))
    }
    onApply(patch)
  }

  return (
    <div className="section panel contest-radar themed-side">
      <div className="odds-head-line">
        <h3>Radar do concurso</h3>
        <span className="odds-badge">{radar.contests} hist.</span>
      </div>
      <p className="boost-honest">
        Estatística descritiva — ajuda a montar a base, não prevê o sorteio. Eco médio do último:{' '}
        <strong>{radar.lastEcho.avgRepeat.toFixed(1)}</strong> dezenas.
      </p>

      <div className="radar-grid">
        <div>
          <span className="radar-label">Quentes</span>
          <div className="radar-chips">
            {radar.hot.slice(0, 8).map((h) => (
              <em key={h.number}>{padNumber(h.number, true)}</em>
            ))}
          </div>
        </div>
        <div>
          <span className="radar-label">Mais atrasadas</span>
          <div className="radar-chips is-cold">
            {radar.delays.slice(0, 8).map((d) => (
              <em key={d.number} title={`${d.delay} concursos`}>
                {padNumber(d.number, true)}
              </em>
            ))}
          </div>
        </div>
      </div>

      <div className="radar-meta">
        <span>
          Pares {radar.evenOdd.even} · Ímpares {radar.evenOdd.odd}
        </span>
        {radar.lastEcho.last.length > 0 && (
          <span>
            Último: {radar.lastEcho.last.map((n) => padNumber(n, true)).join(' ')}
          </span>
        )}
      </div>

      {radar.decades.length > 0 && (
        <div className="radar-decades">
          {radar.decades.map((d) => (
            <div key={d.label} className="radar-decade-row">
              <span>{d.label}</span>
              <i style={{ width: `${Math.min(100, d.pct * 2)}%` }} />
              <em>{d.count}</em>
            </div>
          ))}
        </div>
      )}

      {extrasTitle && radar.extras.length > 0 && (
        <div className="radar-extras">
          <span className="radar-label">{extrasTitle}</span>
          <ul>
            {radar.extras.slice(0, 8).map((e) => (
              <li key={e.key}>
                <strong>{e.label}</strong>
                <span>
                  {e.count}× · atraso {e.lastAgo}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <button type="button" className="btn btn-secondary budget-generate-btn" onClick={applyHotPool}>
        Aplicar no pool
      </button>
    </div>
  )
}
