import { useEffect, useState } from 'react'

const KEY = 'loteriaplus-onboard-v2'

type Props = {
  onStartQuick: () => void
  onStartBuild: () => void
}

export function OnboardingTip({ onStartQuick, onStartBuild }: Props) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setOpen(true)
    } catch {
      setOpen(true)
    }
  }, [])

  if (!open) return null

  function dismiss(remember = true) {
    if (remember) {
      try {
        localStorage.setItem(KEY, '1')
      } catch {
        /* ignore */
      }
    }
    setOpen(false)
  }

  return (
    <div className="logout-overlay onboard-overlay" role="dialog" aria-modal="true">
      <div className="logout-dialog onboard-dialog">
        <h3 id="onboard-title">Como usar o LoteriaPlus</h3>
        <ol className="onboard-steps">
          <li>
            <strong>Rápido</strong> — digite o valor e gere o lote do dia.
          </li>
          <li>
            <strong>Volante</strong> — você marca as bolas e sorteia.
          </li>
          <li>
            <strong>Avançado / Peneira</strong> — estatística dos últimos concursos só na sua
            seleção (possível, não certeza).
          </li>
          <li>
            <strong>Simulador</strong> — testa seu lote nos últimos 30 resultados reais.
          </li>
        </ol>
        <p className="sieve-disclaimer">
          O app organiza e peneira com histórico da Caixa. Ele não adivinha o próximo sorteio.
        </p>
        <div className="logout-actions onboard-actions">
          <button type="button" className="btn btn-secondary" onClick={() => dismiss(true)}>
            Entendi
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              dismiss(true)
              onStartQuick()
            }}
          >
            Jogar rápido
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              dismiss(true)
              onStartBuild()
            }}
          >
            Montar meu jogo
          </button>
        </div>
      </div>
    </div>
  )
}
