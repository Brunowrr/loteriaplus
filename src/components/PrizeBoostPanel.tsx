import { useEffect, useMemo, useState } from 'react'
import { formatBRL, ticketUnitPrice } from '../data/pricing'
import { LOTTERIES } from '../data/lotteries'
import { backtestGames, walkForwardBacktest, type BacktestResult } from '../services/backtest'
import { planPrizeBudget } from '../services/budget'
import { formatPercent } from '../services/math'
import { formatOddsRatio } from '../services/probability'
import type {
  ContestResult,
  GameFilters,
  GeneratedGame,
  LotteryId,
  PrizeFocus,
} from '../types/lottery'

type Props = {
  lotteryId: LotteryId
  filters: GameFilters
  games: GeneratedGame[]
  history: ContestResult[]
  onChangeFilters: (patch: Partial<GameFilters>) => void
  onApplyBudget: (plan: { pick: number; gamesCount: number }) => void
  onGenerateBoosted: () => void
}

export function PrizeBoostPanel({
  lotteryId,
  filters,
  games,
  history,
  onChangeFilters,
  onApplyBudget,
  onGenerateBoosted,
}: Props) {
  const cfg = LOTTERIES[lotteryId]
  const [budget, setBudget] = useState(35)
  const [backtest, setBacktest] = useState<BacktestResult | null>(null)
  const [wfBusy, setWfBusy] = useState(false)

  useEffect(() => {
    setBacktest(null)
    setBudget(Math.max(35, Math.ceil(ticketUnitPrice(lotteryId, cfg.pick) * 5)))
  }, [lotteryId, cfg.pick])

  const focus = filters.prizeFocus ?? 'min'
  const unit = ticketUnitPrice(lotteryId, filters.quantity)
  const plan = useMemo(
    () => planPrizeBudget(lotteryId, budget, focus),
    [lotteryId, budget, focus],
  )

  const activeGames = games.filter((g) => g.lotteryId === lotteryId)

  function setFocus(next: PrizeFocus) {
    onChangeFilters({ prizeFocus: next })
  }

  function runBacktest() {
    const result = backtestGames(lotteryId, activeGames, history)
    setBacktest(result)
  }

  function runWalkForward() {
    setWfBusy(true)
    window.setTimeout(() => {
      try {
        const result = walkForwardBacktest(lotteryId, filters, history, {
          minTrain: 12,
          maxTests: 16,
        })
        setBacktest(result)
      } finally {
        setWfBusy(false)
      }
    }, 30)
  }

  const minLabel = [...cfg.prizeTiers].sort((a, b) => a.hits - b.hits)[0]?.label ?? 'mínima'

  return (
    <details
      className="section panel prize-boost themed-side"
      style={{ ['--lot' as string]: cfg.color, ['--filter-accent' as string]: cfg.color }}
    >
      <summary className="prize-boost-summary">
        <span>
          <strong>Melhorar premiação</strong>
          <small>orçamento · cobertura · backtest</small>
        </span>
        <em className="odds-badge">abrir</em>
      </summary>

      <p className="boost-honest">
        Filtros e histórico organizam o lote. Para subir a % matemática: mais jogos no orçamento.
      </p>

      <div className="boost-block">
        <p className="boost-label">Foco</p>
        <div className="boost-chips">
          {(
            [
              ['min', `Faixa mínima (${minLabel})`],
              ['balanced', 'Equilibrado'],
              ['jackpot', 'Prêmio máximo'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`filter-chip ${focus === id ? 'is-on' : ''}`}
              onClick={() => setFocus(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="boost-block">
        <p className="boost-label">Montagem do lote</p>
        <div className="boost-toggles">
          <label className="boost-toggle">
            <input
              type="checkbox"
              checked={filters.coverage !== false}
              onChange={(e) => onChangeFilters({ coverage: e.target.checked })}
            />
            <span>Cobertura — menos overlap entre jogos</span>
          </label>
          <label className="boost-toggle">
            <input
              type="checkbox"
              checked={!!filters.useWheel}
              onChange={(e) => onChangeFilters({ useWheel: e.target.checked })}
            />
            <span>Roda — diversifica o pool (ainda respeita soma/filtros)</span>
          </label>
          <label className="boost-toggle">
            <input
              type="checkbox"
              checked={filters.avoidPopular !== false}
              onChange={(e) => onChangeFilters({ avoidPopular: e.target.checked })}
            />
            <span>Evitar populares — menos divisão de prêmio se ganhar</span>
          </label>
        </div>
      </div>

      <div className="boost-block">
        <p className="boost-label">Orçamento · cartela {formatBRL(unit)}</p>
        <div className="boost-budget-row">
          <label className="boost-budget-input">
            R$
            <input
              type="number"
              min={unit}
              step={0.5}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value) || 0)}
            />
          </label>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!plan}
            onClick={() => plan && onApplyBudget({ pick: plan.pick, gamesCount: plan.gamesCount })}
          >
            Aplicar plano
          </button>
        </div>
        {plan ? (
          <p className="boost-plan">
            Melhor sob {formatBRL(budget)}: <strong>{plan.label}</strong>
            <br />
            Alguma premiação ~{formatPercent(plan.anyPrize * 100)} (
            {formatOddsRatio(plan.anyPrize)})
            {plan.leftover > 0.05 ? ` · sobra ${formatBRL(plan.leftover)}` : ''}
          </p>
        ) : (
          <p className="boost-plan muted">Orçamento abaixo da aposta mínima.</p>
        )}
      </div>

      <div className="boost-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={onGenerateBoosted}>
          Gerar com estas opções
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={!activeGames.length || !history.length}
          onClick={runBacktest}
          title="Simula o lote atual no histórico (pode ser otimista)"
        >
          Backtest lote
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={history.length < 20 || wfBusy}
          onClick={runWalkForward}
          title="Gera com o passado e testa no concurso seguinte"
        >
          {wfBusy ? 'Walk-forward…' : 'Walk-forward'}
        </button>
      </div>

      {backtest && (
        <div className="boost-backtest">
          <strong>
            {backtest.mode === 'walk-forward' ? 'Walk-forward' : 'In-sample'} · {backtest.contests}{' '}
            concursos
          </strong>
          <p>{backtest.summary}</p>
          <div className="boost-backtest-list">
            {backtest.hits.slice(0, 8).map((h) => (
              <div key={h.concurso} className={`boost-hit ${h.prized ? 'ok' : ''}`}>
                <span>#{h.concurso}</span>
                <strong>
                  {h.bestHits} acertos
                  {h.prizeLabel ? ` · ${h.prizeLabel}` : ''}
                </strong>
                <em>{h.prized ? 'premiou' : '—'}</em>
              </div>
            ))}
          </div>
        </div>
      )}
    </details>
  )
}
