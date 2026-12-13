type Step = 1 | 2 | 3 | 4

type Props = {
  step: Step
  onStep: (s: Step) => void
  onRecommend: () => void
  onGenerate: () => void
  onSimulate: () => void
  canGenerate: boolean
  hasGames: boolean
}

export function BuildGameBar({
  step,
  onStep,
  onRecommend,
  onGenerate,
  onSimulate,
  canGenerate,
  hasGames,
}: Props) {
  return (
    <div className="build-game-bar" role="region" aria-label="Montar meu jogo">
      <div className="build-game-title">
        <strong>Montar meu jogo</strong>
        <span>Passo {step} de 4</span>
      </div>
      <div className="build-steps">
        {(
          [
            [1, 'Loteria'],
            [2, 'Possíveis'],
            [3, 'Gerar'],
            [4, 'Simular'],
          ] as const
        ).map(([n, label]) => (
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
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canGenerate}
            onClick={onGenerate}
          >
            Sortear lote
          </button>
        )}
        {step === 4 && (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!hasGames}
            onClick={onSimulate}
          >
            Ver simulador
          </button>
        )}
        {step < 4 && (
          <button type="button" className="btn btn-secondary" onClick={() => onStep((step + 1) as Step)}>
            Próximo
          </button>
        )}
      </div>
    </div>
  )
}
