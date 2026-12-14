import { LOTTERIES } from '../data/lotteries'
import { formatPercent } from '../services/math'
import {
  calcBatchPrizeOdds,
  calcOdds,
  calcPrizeOdds,
  formatOddsRatio,
} from '../services/probability'
import type { GeneratedGame, LotteryId } from '../types/lottery'

type Props = {
  lotteryId: LotteryId
  games: GeneratedGame[]
  pick?: number
  gamesCount?: number
  onOptimizeStrategy?: () => void
  /** Sobe só a qtd. de jogos (mesma cartela — não encarece o bilhete unitário) */
  onAddGames?: (gamesCount: number) => void
}

export function OddsCard({
  lotteryId,
  games,
  pick: pickProp,
  gamesCount: gamesCountProp,
  onOptimizeStrategy,
  onAddGames,
}: Props) {
  const cfg = LOTTERIES[lotteryId]
  const pickMin = cfg.pickMin ?? cfg.pick
  const pickMax = cfg.pickMax ?? cfg.pick
  const active = games.filter((g) => g.lotteryId === lotteryId)
  // Recalcula se o lote for desta loteria; ignora batch stale de outra modalidade
  const batch = active.length ? calcBatchPrizeOdds(active) : null
  const minLabel = [...cfg.prizeTiers].sort((a, b) => a.hits - b.hits)[0]?.label ?? 'mínima'
  const maxLabel = cfg.prizeTiers[0]?.label ?? 'máxima'

  const rawPick = batch?.pick ?? pickProp ?? cfg.pick
  const pick = Math.min(pickMax, Math.max(pickMin, rawPick))
  const nGames = batch?.gamesCount ?? Math.max(1, gamesCountProp ?? 1)
  const oneGame = calcPrizeOdds(lotteryId, pick, 1)
  const with3 = calcPrizeOdds(lotteryId, pick, 3)
  const with5 = calcPrizeOdds(lotteryId, pick, 5)
  const estimate = batch
    ? null
    : calcPrizeOdds(lotteryId, pick, nGames)
  const combos = calcOdds(lotteryId, pick, nGames)
  const mainAny = batch?.anyPrize ?? estimate!.anyPrizeN
  const mainJackpot = batch?.jackpot ?? estimate!.jackpotN
  const jackpotLabel = batch?.jackpotLabel ?? estimate!.jackpotLabel
  const tiers = batch?.tiers ?? estimate!.tiers.map((t) => ({ ...t, chance: t.chanceN }))

  const isLotofacil = lotteryId === 'lotofacil'
  const showScaleTip = isLotofacil || oneGame.anyPrizeOne >= 0.05

  return (
    <div
      className="section panel odds-panel themed-side"
      style={{ ['--lot' as string]: cfg.color, ['--filter-accent' as string]: cfg.color }}
    >
      <div className="odds-head-line">
        <h3>Chance de ganho</h3>
        <span className={`odds-badge ${batch ? 'real' : ''}`}>
          {batch ? 'lote · math' : 'estimativa'}
        </span>
      </div>
      <p className="odds-honest-note">
        Valores combinatórios — não são tip de lucro. Subir % = mais jogos na mesma cartela.
        {oneGame.note ? ` ${oneGame.note}` : ''}
      </p>

      <div className="odds-grid">
        <div className="odds-cell highlight">
          <span>Alguma premiação</span>
          <strong>{formatPercent(mainAny * 100)}</strong>
          <small>
            {formatOddsRatio(mainAny)} · {nGames} jogo(s) · {pick} dez.
            {batch?.effectiveGames != null && batch.gamesCount > 1
              ? ` · N≈${batch.effectiveGames.toFixed(1)}`
              : ''}
          </small>
        </div>
        <div className="odds-cell">
          <span>1 jogo ({minLabel}+)</span>
          <strong>{formatPercent(oneGame.anyPrizeOne * 100)}</strong>
          <small>{formatOddsRatio(oneGame.anyPrizeOne)} por cartela</small>
        </div>
        <div className="odds-cell">
          <span>{jackpotLabel}</span>
          <strong>{formatOddsRatio(mainJackpot)}</strong>
          <small>{formatPercent(mainJackpot * 100)}</small>
        </div>
      </div>

      {batch && batch.gamesCount > 1 && (batch.avgOverlap ?? 0) > 0.02 && (
        <p className="odds-overlap-note">
          Sobreposição média {(batch.avgOverlap! * 100).toFixed(0)}% entre cartelas → chance
          ajustada (independência seria{' '}
          {formatPercent((batch.anyPrizeIndependent ?? batch.anyPrize) * 100)}).
        </p>
      )}

      {showScaleTip && (
        <div className="odds-scale">
          <p>
            {isLotofacil ? (
              <>
                Na Lotofácil, <strong>~10,6% por jogo</strong> na faixa mínima ({minLabel}) é o cálculo
                real — uma das melhores chances das loterias. Não é pouco: 1 em ~9 cartelas tende a
                premiar. Subir dezenas encarece; o caminho barato é repetir a mesma cartela em mais
                jogos.
              </>
            ) : (
              <>
                Com a cartela de {pick} dezenas, 1 jogo tem {formatPercent(oneGame.anyPrizeOne * 100)}{' '}
                de alguma premiação. Mais jogos (sem subir dezenas) aumenta o lote sem encarecer o
                bilhete unitário.
              </>
            )}
          </p>
          <div className="odds-scale-row">
            <span>
              1 jogo <strong>{formatPercent(oneGame.anyPrizeOne * 100)}</strong>
            </span>
            <span>
              3 jogos <strong>{formatPercent(with3.anyPrizeN * 100)}</strong>
            </span>
            <span>
              5 jogos <strong>{formatPercent(with5.anyPrizeN * 100)}</strong>
            </span>
          </div>
          {onAddGames && nGames < 5 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm odds-scale-btn"
              onClick={() => onAddGames(Math.min(5, nGames + 2))}
            >
              Gerar com {Math.min(5, nGames + 2)} jogos (mesma cartela)
            </button>
          )}
        </div>
      )}

      <div className="odds-tier-table">
        {tiers.map((t) => (
          <div key={`${t.hits}-${t.label}`} className="odds-tier-line">
            <span>{t.label}</span>
            <strong>{formatPercent(t.chance * 100)}</strong>
            <em>{formatOddsRatio(t.chance)}</em>
          </div>
        ))}
      </div>

      <div className="odds-mini-foot">
        <span>
          Combinações (dezenas): {combos.totalCombinations.toLocaleString('pt-BR')}
          {combos.ticketSpace != null && combos.ticketSpace !== combos.totalCombinations
            ? ` · bilhete: ${combos.ticketSpace.toLocaleString('pt-BR')}`
            : ''}{' '}
          · {minLabel} → {maxLabel}
        </span>
      </div>

      {onOptimizeStrategy && (
        <div className="odds-improve">
          <div>
            <strong>Filtros recomendados</strong>
            <span>Aplica histórico/estratégias. Para subir %, use o orçamento (mais jogos).</span>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onOptimizeStrategy}>
            Aplicar filtros
          </button>
        </div>
      )}
    </div>
  )
}
