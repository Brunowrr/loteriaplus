import { MONTHS, TEAMS } from '../data/lotteries'
import {
  GROUP_LABELS,
  RECOMMENDED_HINTS,
  STRATEGIES_BY_LOTTERY,
  STRATEGY_DEFS,
} from '../data/strategyFilters'
import type { ContestResult, GameFilters, LotteryConfig, StrategyId } from '../types/lottery'
import { padNumber } from '../services/math'
import type { RecommendForecast } from '../services/recommend'
import { calcSumRangeFromHistory } from '../services/sumHistory'

type Props = {
  config: LotteryConfig
  filters: GameFilters
  history?: ContestResult[]
  forecast?: RecommendForecast | null
  onChange: (next: GameFilters) => void
  onClear: () => void
  onRecommend: () => void
  expanded?: boolean
  onToggleExpanded?: () => void
}

export function FiltersPanel({
  config,
  filters,
  history = [],
  forecast = null,
  onChange,
  onClear,
  onRecommend,
  expanded = true,
  onToggleExpanded,
}: Props) {
  const f = config.filters
  const strategies = STRATEGIES_BY_LOTTERY[config.id]
  const active = filters.strategies ?? []
  const activeSet = new Set(active)
  const recommendedHint = `${RECOMMENDED_HINTS[config.id]} · também monta pool com quentes e eco do último concurso`
  const histSum = calcSumRangeFromHistory(config.id, history, filters.quantity)

  const grouped = strategies.reduce<Record<string, StrategyId[]>>((acc, id) => {
    const group = STRATEGY_DEFS[id].group
    ;(acc[group] ??= []).push(id)
    return acc
  }, {})

  function toggleStrategy(id: StrategyId) {
    const current = filters.strategies ?? []
    const next = current.includes(id) ? current.filter((s) => s !== id) : [...current, id]
    onChange({ ...filters, strategies: next })
  }

  return (
    <div
      className={`section panel filters-panel compact themed-side ${expanded ? 'is-expanded' : 'is-collapsed'}`}
      style={{
        ['--filter-accent' as string]: config.color,
        ['--lot' as string]: config.color,
      }}
    >
      <div className="section-head tight">
        <div>
          <h3>Filtros · {config.name}</h3>
          <p>
            {active.length} ativo(s)
            {!expanded ? ' · recolhido' : ' · toque para combinar'}
          </p>
        </div>
        <div className="filter-head-actions">
          {onToggleExpanded && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onToggleExpanded}
              aria-expanded={expanded}
            >
              {expanded ? 'Recolher' : 'Ajustar'}
            </button>
          )}
          {expanded && (
            <>
              <button
                type="button"
                className="btn btn-recommend btn-sm"
                onClick={onRecommend}
                title={recommendedHint}
              >
                Recomendado
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onClear}
                disabled={
                  !active.length &&
                  !filters.fixed.length &&
                  !filters.excluded.length &&
                  !filters.selected.length
                }
              >
                Limpar
              </button>
            </>
          )}
        </div>
      </div>

      {forecast && forecast.lotteryId === config.id && (
        <div
          className="recommend-forecast"
          data-level={forecast.veracity >= 70 ? 'hi' : forecast.veracity >= 45 ? 'mid' : 'lo'}
        >
          <div className="recommend-forecast-head">
            <strong>Prioridade pelo histórico ({config.shortName})</strong>
            <span>
              encaixe {forecast.veracity}% · {forecast.veracityLabel}
            </span>
          </div>
          <p className="recommend-forecast-sum">{forecast.summary}</p>
          <div className="radar-chips">
            {forecast.likelyNumbers.slice(0, Math.min(18, forecast.likelyNumbers.length)).map((n) => (
              <em key={n}>{padNumber(n, config.zeroPad)}</em>
            ))}
          </div>
          <ul className="recommend-forecast-reasons">
            {forecast.reasons.slice(0, 5).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p className="sieve-disclaimer">{forecast.disclaimer}</p>
        </div>
      )}

      <div className="adjust-bar">
        <div className="stepper">
          <span className="stepper-label">Dezenas</span>
          <div className="stepper-ctrl">
            <button
              type="button"
              className="stepper-btn"
              disabled={filters.quantity <= (config.pickMin ?? config.pick)}
              onClick={() =>
                onChange({
                  ...filters,
                  quantity: Math.max(config.pickMin ?? config.pick, filters.quantity - 1),
                })
              }
            >
              −
            </button>
            <strong>{filters.quantity}</strong>
            <button
              type="button"
              className="stepper-btn"
              disabled={filters.quantity >= (config.pickMax ?? config.pick)}
              onClick={() =>
                onChange({
                  ...filters,
                  quantity: Math.min(config.pickMax ?? config.pick, filters.quantity + 1),
                })
              }
            >
              +
            </button>
          </div>
        </div>

        <div className="stepper">
          <span className="stepper-label">Jogos</span>
          <div className="stepper-ctrl">
            <button
              type="button"
              className="stepper-btn"
              disabled={filters.gamesCount <= 1}
              onClick={() => onChange({ ...filters, gamesCount: Math.max(1, filters.gamesCount - 1) })}
            >
              −
            </button>
            <strong>{filters.gamesCount}</strong>
            <button
              type="button"
              className="stepper-btn"
              disabled={filters.gamesCount >= 20}
              onClick={() => onChange({ ...filters, gamesCount: Math.min(20, filters.gamesCount + 1) })}
            >
              +
            </button>
          </div>
        </div>
      </div>

      {expanded && (
      <div className="filter-compact-board">
        {Object.entries(grouped).map(([group, ids]) => (
          <div key={group} className="filter-compact-row">
            <span className="filter-compact-label">
              {GROUP_LABELS[group as keyof typeof GROUP_LABELS]}
            </span>
            <div className="filter-compact-chips">
              {ids.map((id) => {
                const def = STRATEGY_DEFS[id]
                const on = activeSet.has(id)
                return (
                  <button
                    key={id}
                    type="button"
                    className={`filter-chip ${on ? 'is-on' : ''}`}
                    title={def.hint}
                    onClick={() => toggleStrategy(id)}
                  >
                    {on && <span className="filter-chip-dot" aria-hidden />}
                    {def.label}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      )}

      {expanded && f.evenOdd && (
        <div className="boost-block filter-evenodd">
          <p className="boost-label">Pares / ímpares</p>
          <div className="boost-chips">
            {(
              [
                ['any', 'Livre'],
                ['balanced', 'Equilibrado'],
                ['moreEven', 'Mais pares'],
                ['moreOdd', 'Mais ímpares'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`filter-chip ${filters.evenOdd === id ? 'is-on' : ''}`}
                onClick={() => onChange({ ...filters, evenOdd: id })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {expanded && f.hotBias && (
        <div className="hot-slider">
          <div className="hot-slider-head">
            <span>Peso do histórico (quentes)</span>
            <strong>{Math.round(filters.hotBias * 100)}%</strong>
          </div>
          <input
            type="range"
            className="hot-range"
            min={0}
            max={100}
            step={5}
            value={Math.round(filters.hotBias * 100)}
            style={{ ['--hot-fill' as string]: `${Math.round(filters.hotBias * 100)}%` }}
            onChange={(e) => onChange({ ...filters, hotBias: Number(e.target.value) / 100 })}
          />
          <div className="hot-slider-scale">
            <span>Off</span>
            <span>Médio</span>
            <span>Máx</span>
          </div>
        </div>
      )}

      {expanded && f.sumRange && (
        <div className="sum-bar">
          <div className="sum-bar-head">
            <span>Soma das dezenas</span>
            <strong>
              {filters.sumMin} – {filters.sumMax}
            </strong>
          </div>
          {histSum ? (
            <p className="sum-hist-note">
              Histórico ({histSum.samples} concursos): sorteios {histSum.histMin}–{histSum.histMax} ·
              média ~{histSum.avg} · faixa usada {histSum.sumMin}–{histSum.sumMax}
              <button
                type="button"
                className="btn btn-secondary btn-sm sum-hist-btn"
                onClick={() =>
                  onChange({
                    ...filters,
                    sumMin: histSum.sumMin,
                    sumMax: histSum.sumMax,
                    sumUserOverride: false,
                  })
                }
              >
                Usar histórico
              </button>
            </p>
          ) : (
            <p className="sum-hist-note muted">Carregando histórico para calibrar a soma…</p>
          )}
          <div className="sum-steppers">
            <div className="stepper">
              <span className="stepper-label">Mínima</span>
              <div className="stepper-ctrl">
                <button
                  type="button"
                  className="stepper-btn"
                  onClick={() =>
                    onChange({
                      ...filters,
                      sumUserOverride: true,
                      sumMin: Math.min(filters.sumMax - 1, Math.max(0, filters.sumMin - 5)),
                    })
                  }
                >
                  −
                </button>
                <strong>{filters.sumMin}</strong>
                <button
                  type="button"
                  className="stepper-btn"
                  onClick={() =>
                    onChange({
                      ...filters,
                      sumUserOverride: true,
                      sumMin: Math.min(filters.sumMax - 1, filters.sumMin + 5),
                    })
                  }
                >
                  +
                </button>
              </div>
            </div>
            <div className="stepper">
              <span className="stepper-label">Máxima</span>
              <div className="stepper-ctrl">
                <button
                  type="button"
                  className="stepper-btn"
                  onClick={() =>
                    onChange({
                      ...filters,
                      sumUserOverride: true,
                      sumMax: Math.max(filters.sumMin + 1, filters.sumMax - 5),
                    })
                  }
                >
                  −
                </button>
                <strong>{filters.sumMax}</strong>
                <button
                  type="button"
                  className="stepper-btn"
                  onClick={() =>
                    onChange({
                      ...filters,
                      sumUserOverride: true,
                      sumMax: filters.sumMax + 5,
                    })
                  }
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {expanded && (
      <div className="filters-grid compact-grid">
        {f.teams && (
          <div className="field full">
            <label>Time</label>
            <select value={filters.team} onChange={(e) => onChange({ ...filters, team: e.target.value })}>
              {TEAMS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        )}

        {f.months && (
          <div className="field full">
            <label>Mês</label>
            <select value={filters.month} onChange={(e) => onChange({ ...filters, month: e.target.value })}>
              {MONTHS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        )}

        {f.clovers && (
          <div className="field full">
            <label>Trevos</label>
            <div className="filter-compact-chips">
              {[1, 2, 3, 4, 5, 6].map((t) => {
                const isOn = filters.clovers?.includes(t)
                return (
                  <button
                    key={t}
                    type="button"
                    className={`filter-chip ${isOn ? 'is-on' : ''}`}
                    onClick={() => {
                      const current = filters.clovers ?? []
                      const next = isOn
                        ? current.filter((x) => x !== t)
                        : current.length < 2
                          ? [...current, t]
                          : current
                      onChange({ ...filters, clovers: next })
                    }}
                  >
                    {t}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {f.columns && (
          <div className="field full">
            <label>Colunas Super Sete</label>
            <div className="range-row" style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}>
              {Array.from({ length: 7 }).map((_, i) => (
                <input
                  key={i}
                  type="number"
                  min={-1}
                  max={9}
                  value={filters.columns?.[i] ?? -1}
                  onChange={(e) => {
                    const cols = [...(filters.columns ?? Array(7).fill(-1))]
                    cols[i] = Number(e.target.value)
                    onChange({ ...filters, columns: cols })
                  }}
                  title={`Coluna ${i + 1}`}
                />
              ))}
            </div>
          </div>
        )}
      </div>
      )}

      <div className="filters-status mini">
        <span>Fixos {filters.fixed.length}</span>
        <span>Excl. {filters.excluded.length}</span>
        <span>
          Pool {filters.selected.length}
          {filters.selected.length > filters.quantity ? ` → gera ${filters.quantity}` : ''}
        </span>
      </div>
    </div>
  )
}
