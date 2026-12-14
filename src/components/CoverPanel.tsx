import { useMemo, useState } from 'react'
import { LOTTERIES } from '../data/lotteries'
import { formatBRL, ticketUnitPrice } from '../data/pricing'
import { buildCoveringWheel, suggestedWheelPoolSize } from '../services/coverage'
import { defaultCoverHits } from '../services/probability'
import type { FrequencyStat, GameFilters, LotteryId } from '../types/lottery'

type Props = {
  lotteryId: LotteryId
  filters: GameFilters
  frequencies: FrequencyStat[]
  onApply: (patch: Partial<GameFilters>, games?: number[][]) => void
}

export function CoverPanel({ lotteryId, filters, frequencies, onApply }: Props) {
  const cfg = LOTTERIES[lotteryId]
  const defaultCover = defaultCoverHits(lotteryId)
  const [coverHits, setCoverHits] = useState(defaultCover)
  const [gamesCount, setGamesCount] = useState(Math.max(5, filters.gamesCount || 5))

  const poolSize = suggestedWheelPoolSize(lotteryId, filters.quantity)
  const pool = useMemo(() => {
    const excluded = new Set(filters.excluded)
    const base = [...new Set([...filters.fixed, ...filters.selected])]
      .filter((n) => n >= cfg.min && n <= cfg.max && !excluded.has(n))
    if (base.length >= poolSize) return base.slice(0, poolSize).sort((a, b) => a - b)
    const hot = frequencies
      .filter((f) => !excluded.has(f.number) && !base.includes(f.number))
      .map((f) => f.number)
    const merged = [...base, ...hot]
    for (let n = cfg.min; n <= cfg.max && merged.length < poolSize; n++) {
      if (!excluded.has(n) && !merged.includes(n)) merged.push(n)
    }
    return merged.slice(0, poolSize).sort((a, b) => a - b)
  }, [filters, frequencies, cfg, poolSize])

  const unit = ticketUnitPrice(lotteryId, filters.quantity)
  const cost = unit * gamesCount

  function runCover() {
    const games = buildCoveringWheel({
      pool,
      pick: filters.quantity,
      gamesCount,
      coverHits,
      avoidPopular: filters.avoidPopular !== false,
      fixed: filters.fixed,
    })
    onApply(
      {
        selected: pool,
        gamesCount,
        useWheel: true,
        coverage: true,
        quantity: filters.quantity,
      },
      games,
    )
  }

  if (lotteryId === 'supersete' || lotteryId === 'lotomania') {
    return (
      <div className="section panel cover-panel">
        <h3>Fechamento</h3>
        <p className="boost-honest">
          Fechamento clássico não se aplica bem a {cfg.shortName}. Use volume + cobertura no
          gerador.
        </p>
      </div>
    )
  }

  return (
    <div className="section panel cover-panel themed-side">
      <div className="odds-head-line">
        <h3>Fechamento</h3>
        <span className="odds-badge">cobertura</span>
      </div>
      <p className="boost-honest">
        Cobertura <strong>condicional e aproximada</strong> (amostra gulosa, não wheel
        exaustivo): vale se as {cfg.drawnCount} sorteadas estiverem na base de {pool.length}{' '}
        dezenas. Filtros extras e sobreposição podem enfraquecer a garantia.
      </p>

      <label className="boost-budget-field">
        <span>
          Alvo (acertos se as {cfg.drawnCount} sorteadas estiverem na base)
        </span>
        <input
          type="number"
          min={2}
          max={filters.quantity}
          value={coverHits}
          onChange={(e) => setCoverHits(Number(e.target.value) || defaultCover)}
        />
      </label>

      <label className="boost-budget-field">
        <span>Jogos no lote</span>
        <input
          type="number"
          min={1}
          max={20}
          value={gamesCount}
          onChange={(e) => setGamesCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
        />
      </label>

      <div className="budget-live-card">
        <div className="budget-live-grid">
          <div>
            <span>Base</span>
            <em>{pool.length} dezenas</em>
          </div>
          <div>
            <span>Cartela</span>
            <em>
              {filters.quantity} dez. · {formatBRL(unit)}
            </em>
          </div>
          <div>
            <span>Custo est.</span>
            <em>{formatBRL(cost)}</em>
          </div>
          <div>
            <span>Preset</span>
            <em>
              {coverHits} se {cfg.drawnCount} na base
            </em>
          </div>
        </div>
      </div>

      <div className="budget-quick-row">
        {[
          { hits: defaultCover, n: 5 },
          { hits: defaultCover, n: 8 },
          { hits: Math.min(filters.quantity, defaultCover + 1), n: 10 },
        ].map((p) => (
          <button
            key={`${p.hits}-${p.n}`}
            type="button"
            className="budget-quick-chip"
            onClick={() => {
              setCoverHits(p.hits)
              setGamesCount(p.n)
            }}
          >
            <span className="budget-quick-value">
              {p.hits}@{p.n}
            </span>
            <span className="budget-quick-meta">{formatBRL(unit * p.n)}</span>
          </button>
        ))}
      </div>

      <button type="button" className="btn btn-primary budget-generate-btn" onClick={runCover}>
        Gerar fechamento ({gamesCount} jogos)
      </button>
    </div>
  )
}
