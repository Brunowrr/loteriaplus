import { useEffect, useRef, useState } from 'react'
import { Ball } from './Ball'
import { GameInsights } from './GameInsights'
import type { GeneratedGame, LotteryConfig, NumberTemperature } from '../types/lottery'

type Props = {
  config: LotteryConfig
  game: GeneratedGame | null
  games?: GeneratedGame[]
  animating: boolean
  pendingCount?: number
  onDone?: () => void
  onConfirm?: () => void
  onDiscard?: () => void
  onRegenerate?: () => void
  onSelectGame?: (game: GeneratedGame) => void
}

export function DrawAnimation({
  config,
  game,
  games = [],
  animating,
  pendingCount = 0,
  onDone,
  onConfirm,
  onDiscard,
  onRegenerate,
  onSelectGame,
}: Props) {
  const [visibleCount, setVisibleCount] = useState(0)
  const [showDetails, setShowDetails] = useState(false)
  const onDoneRef = useRef(onDone)
  const ranForId = useRef<string | null>(null)

  const list = games.length ? games : game ? [game] : []
  const activeIndex = game ? Math.max(0, list.findIndex((g) => g.id === game.id)) : 0

  useEffect(() => {
    onDoneRef.current = onDone
  }, [onDone])

  useEffect(() => {
    setShowDetails(false)
  }, [game?.id])

  useEffect(() => {
    if (!game) {
      setVisibleCount(0)
      ranForId.current = null
      return
    }

    if (!animating) {
      setVisibleCount(game.numbers.length)
      ranForId.current = game.id
      return
    }

    if (ranForId.current === game.id) {
      return
    }
    ranForId.current = game.id

    setVisibleCount(0)
    let i = 0
    let finished = false

    const timer = window.setInterval(() => {
      i += 1
      setVisibleCount(i)
      if (i >= game.numbers.length) {
        window.clearInterval(timer)
        finished = true
        onDoneRef.current?.()
      }
    }, 280)

    return () => {
      window.clearInterval(timer)
      if (!finished) {
        ranForId.current = null
      }
    }
  }, [game, animating])

  function tempOf(n: number): NumberTemperature | undefined {
    return game?.analysis?.temperatures.find((t) => t.number === n)?.temperature
  }

  const visible = game ? game.numbers.slice(0, visibleCount) : []
  const showConfirm = !!game && pendingCount > 0 && !animating && visibleCount >= game.numbers.length
  const doneDrawing = !!game && visibleCount >= game.numbers.length

  return (
    <div
      className="section panel themed-side"
      style={{ ['--lot' as string]: config.color, ['--filter-accent' as string]: config.color }}
    >
      <div className="section-head">
        <div>
          <h3>Sorteio</h3>
          <p>
            {list.length > 1
              ? `${list.length} jogos gerados · visualizando ${activeIndex + 1} de ${list.length}`
              : showConfirm
                ? 'Confira as dezenas antes de salvar.'
                : 'As bolas saem como no globo.'}
          </p>
        </div>
      </div>

      {list.length > 1 && (
        <div className="draw-game-tabs" style={{ ['--lot' as string]: config.color }}>
          {list.map((g, idx) => (
            <button
              key={g.id}
              type="button"
              className={`draw-game-tab ${g.id === game?.id ? 'active' : ''}`}
              onClick={() => onSelectGame?.(g)}
              aria-pressed={g.id === game?.id}
              title={`Jogo ${idx + 1}`}
            >
              <span className="draw-game-index">{idx + 1}</span>
            </button>
          ))}
        </div>
      )}

      <div className={`draw-stage ${showConfirm ? 'draw-stage-ready' : ''}`}>
        {!game ? (
          <p className="muted">Gere um jogo para ver as bolas rodarem.</p>
        ) : (
          <div className="draw-content">
            <div className="draw-balls">
              {visible.map((n, idx) => (
                <Ball
                  key={`${game.id}-${n}`}
                  number={n}
                  zeroPad={config.zeroPad}
                  state="selected"
                  temperature={tempOf(n)}
                  drawing={idx === visibleCount - 1 && animating}
                  color={config.color}
                  size="lg"
                  showTempLabel={doneDrawing && !showConfirm}
                />
              ))}
            </div>

            {game.extra && doneDrawing && (
              <div className="extra-tag" style={{ justifyContent: 'center' }}>
                {game.lotteryId === 'timemania' && game.extra.team && (
                  <span className="tag">{game.extra.team}</span>
                )}
                {game.lotteryId === 'diadesorte' && game.extra.month && (
                  <span className="tag">{game.extra.month}</span>
                )}
                {game.lotteryId === 'maismilionaria' && game.extra.clovers && (
                  <span className="tag">Trevos {game.extra.clovers.join(' · ')}</span>
                )}
              </div>
            )}

            {showConfirm && (
              <div className="confirm-dock">
                <button type="button" className="btn btn-primary confirm-save" onClick={onConfirm}>
                  Salvar {pendingCount > 1 ? `${pendingCount} jogos` : ''}
                </button>
                <button type="button" className="confirm-link" onClick={onRegenerate}>
                  Gerar de novo
                </button>
                <button type="button" className="confirm-link danger" onClick={onDiscard}>
                  Descartar
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {doneDrawing && game.analysis && (
        <div className="draw-footer">
          {!!game.analysis.reasons?.length && (
            <div className="why-game why-game-inline">
              <strong>Por que este jogo</strong>
              <ul>
                {game.analysis.reasons.slice(0, 5).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          )}
          <button
            type="button"
            className="confirm-link"
            onClick={() => setShowDetails((v) => !v)}
          >
            {showDetails ? 'Ocultar detalhes' : 'Ver análise completa'}
          </button>
          {showDetails && (
            <div className="draw-details">
              <GameInsights game={game} config={config} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
