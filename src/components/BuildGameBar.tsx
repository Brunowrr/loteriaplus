type Step = 1 | 2 | 3 | 4

type Props = {
  step: Step
  onStep: (s: Step) => void
  onRecommend: () => void
  onGenerate: () => void
  onOpenSimulator: () => void
  canGenerate: boolean
  hasGames: boolean
  gamesCount: number
  onGamesCount: (n: number) => void
  onClose: () => void
}

const STEPS: [Step, string, string][] = [
  [1, 'Loteria', 'Escolha a modalidade no trilho'],
  [2, 'Possíveis', 'Analise o histórico e monte o pool'],
  [3, 'Quantos', 'Defina quantos jogos gerar'],
  [4, 'Gerar', 'Sorteie o lote e, se quiser, simule'],
]

export function BuildGameBar({
  step,
  onStep,
  onRecommend,
  onGenerate,
  onOpenSimulator,
  canGenerate,
  hasGames,
  gamesCount,
  onGamesCount,
  onClose,
}: Props) {
  const tip = STEPS.find(([n]) => n === step)?.[2] ?? ''

  return (
    <div className="build-game-bar" role="region" aria-label="Montar meu jogo">
      <div className="build-game-title">
        <div>
          <strong>Montar meu jogo</strong>
          <span>
            Passo {step} de 4 · {tip}
          </span>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          Fechar
        </button>
      </div>

      <div className="build-steps">
        {STEPS.map(([n, label]) => (
          <button
            key={n}
            type="button"
            className={`build-step ${step === n ? 'is-on' : ''} ${step > n ? 'is-done' : ''}`}
            onClick={() => onStep(n)}
          >
            <em>{n}</em>
            {label}
          </button>
        ))}
      </div>

      <div className="build-actions">
        {step === 2 && (
          <button type="button" className="btn btn-recommend" onClick={onRecommend}>
            Analisar histórico
          </button>
        )}

        {step === 3 && (
          <div className="build-games-step">
            <label className="build-games-field">
              <span>Quantos jogos</span>
              <div className="build-games-stepper">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={gamesCount <= 1}
                  onClick={() => onGamesCount(Math.max(1, gamesCount - 1))}
                  aria-label="Menos jogos"
                >
                  −
                </button>
                <strong>{gamesCount}</strong>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={gamesCount >= 50}
                  onClick={() => onGamesCount(Math.min(50, gamesCount + 1))}
                  aria-label="Mais jogos"
                >
                  +
                </button>
              </div>
            </label>
            <div className="build-games-presets">
              {[1, 3, 5, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`gerar-mode-chip ${gamesCount === n ? 'is-on' : ''}`}
                  onClick={() => onGamesCount(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canGenerate}
              onClick={onGenerate}
            >
              Sortear {gamesCount} jogo(s)
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!hasGames}
              onClick={onOpenSimulator}
            >
              Abrir simulador
            </button>
          </>
        )}

        {step < 4 && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onStep((step + 1) as Step)}
          >
            Próximo
          </button>
        )}
      </div>
    </div>
  )
}
