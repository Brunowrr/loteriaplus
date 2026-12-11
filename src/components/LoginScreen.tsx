import { useState, type FormEvent } from 'react'
import { login } from '../services/auth'

type Props = {
  onSuccess: () => void
}

export function LoginScreen({ onSuccess }: Props) {
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPass, setShowPass] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const result = await login(user, pass)
      if (!result.ok) {
        setError(result.error)
        return
      }
      onSuccess()
    } catch {
      setError('Não foi possível validar o acesso')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-screen">
      <div className="login-bg" aria-hidden />
      <form className="login-card" onSubmit={(e) => void handleSubmit(e)}>
        <div className="login-brand">
          <img
            src={`${import.meta.env.BASE_URL}brand/logo-mark.svg`}
            alt=""
            width={72}
            height={72}
          />
          <h1>
            Loteria<span>Plus</span>
          </h1>
          <p>Acesso restrito · sistema em estágio final</p>
        </div>

        <label className="login-field">
          Usuário
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={user}
            onChange={(e) => setUser(e.target.value)}
            placeholder="seu usuário"
            disabled={busy}
            required
            autoFocus
          />
        </label>

        <label className="login-field">
          Senha
          <div className="login-pass-row">
            <input
              type={showPass ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              placeholder="••••••••"
              disabled={busy}
              required
            />
            <button
              type="button"
              className="login-eye"
              onClick={() => setShowPass((v) => !v)}
              tabIndex={-1}
            >
              {showPass ? 'Ocultar' : 'Ver'}
            </button>
          </div>
        </label>

        {error && <p className="login-error">{error}</p>}

        <button type="submit" className="btn btn-primary login-submit" disabled={busy}>
          {busy ? 'Validando…' : 'Entrar'}
        </button>

        <p className="login-foot">Credenciais protegidas por hash · sessão local</p>
        <p className="login-disclaimer">
          Ferramenta de organização e matemática combinatória das loterias da Caixa. Não há
          garantia de lucro — jogue só com banca que você pode perder.
        </p>
      </form>
    </div>
  )
}
