/**
 * Gate visual client-side para GitHub Pages (sem backend).
 * Credenciais NÃO ficam em texto puro — só o hash SHA-256 com salt.
 * Isso impede leitura casual no repo.
 *
 * NÃO é segurança de servidor: o bundle e o hash estão no cliente.
 * Qualquer pessoa com DevTools pode contornar. Serve só para limitar
 * curiosos na demo pública — não protege dados sensíveis.
 */

/** Texto para UI — limitações honestas (sem backend). */
export const AUTH_SECURITY_NOTICE =
  'Autenticação só no navegador (GitHub Pages, sem servidor). Não é login seguro: o hash está no cliente e pode ser contornado. Não use senha de outros serviços. Sessão e senha nunca entram no backup.'

const SALT = 'loteriaplus-v1'
/** sha256(`${SALT}:${user}:${pass}`) — gerado offline; senha nunca no código */
const CREDENTIAL_HASH =
  'c14cb844f877a6c73b56b8ba16a4199a0f03bab094ac2c44838297eaf85c5959'

const SESSION_KEY = 'loteriaplus-auth-v1'
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 dias

export type AuthSession = {
  ok: true
  at: number
  /** fingerprint da sessão (não a senha) */
  token: string
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Comparação em tempo constante (mesmo tamanho). */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export async function verifyCredentials(user: string, pass: string): Promise<boolean> {
  const u = user.trim().toLowerCase()
  const p = pass
  if (!u || !p) return false
  const digest = await sha256Hex(`${SALT}:${u}:${p}`)
  return timingSafeEqual(digest, CREDENTIAL_HASH)
}

export async function createSession(user: string): Promise<AuthSession> {
  const at = Date.now()
  const token = await sha256Hex(`${SALT}:session:${user.trim().toLowerCase()}:${at}`)
  const session: AuthSession = { ok: true, at, token }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  return session
}

export function loadSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as AuthSession
    if (!s?.ok || !s.at || !s.token) return null
    if (Date.now() - s.at > SESSION_TTL_MS) {
      clearSession()
      return null
    }
    return s
  } catch {
    return null
  }
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY)
}

export async function login(user: string, pass: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const valid = await verifyCredentials(user, pass)
  if (!valid) return { ok: false, error: 'Usuário ou senha incorretos' }
  await createSession(user)
  return { ok: true }
}

export function logout(): void {
  clearSession()
}
