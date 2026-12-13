import { useEffect, useState } from 'react'

const KEY = 'loteriaplus-pwa-hint-v1'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function PwaHint() {
  const [visible, setVisible] = useState(false)
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (localStorage.getItem(KEY)) return
    // só em telas estreitas / touch
    const narrow = window.matchMedia('(max-width: 720px)').matches
    if (!narrow) return

    const onBip = (e: Event) => {
      e.preventDefault()
      setDeferred(e as BeforeInstallPromptEvent)
      setVisible(true)
    }
    window.addEventListener('beforeinstallprompt', onBip)

    // iOS / fallback: mostra dica mesmo sem evento
    const t = window.setTimeout(() => {
      if (!localStorage.getItem(KEY)) setVisible(true)
    }, 2500)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBip)
      window.clearTimeout(t)
    }
  }, [])

  if (!visible) return null

  async function install() {
    if (deferred) {
      await deferred.prompt()
      await deferred.userChoice
    }
    dismiss()
  }

  function dismiss() {
    localStorage.setItem(KEY, '1')
    setVisible(false)
  }

  return (
    <div className="pwa-hint" role="status">
      <div>
        <strong>Use como app</strong>
        <p>
          {deferred
            ? 'Instale na tela inicial para abrir rápido no celular.'
            : 'No Safari/Chrome: Compartilhar → Adicionar à tela de início.'}
        </p>
      </div>
      <div className="pwa-hint-actions">
        {deferred && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void install()}>
            Instalar
          </button>
        )}
        <button type="button" className="btn btn-secondary btn-sm" onClick={dismiss}>
          Ok
        </button>
      </div>
    </div>
  )
}
