import type { GeneratedGame, LotteryId, PrizeFocus } from '../types/lottery'

/** Chaves preservadas — não renomear. */
export const STORAGE_KEYS = {
  games: 'loteriaplus-games-v1',
  perf: 'loteriaplus-perf-v1',
  agenda: 'loteriaplus-agenda-v1',
  bankroll: 'loteriaplus-bankroll-v1',
  /** Real no app (não loteriaplus-fav-v1). */
  favorites: 'loteriaplus-fav-strategy-v1',
  auth: 'loteriaplus-auth-v1',
  onboard: 'loteriaplus-onboard-v3',
} as const

/**
 * Cópias de quarentena (chaves NOVAS — não substituem as oficiais).
 * O conteúdo original nas chaves loteriaplus-*-v1 permanece intacto.
 */
export const QUARANTINE_KEYS = {
  games: 'loteriaplus-games-quarantine-v1',
  perf: 'loteriaplus-perf-quarantine-v1',
  agenda: 'loteriaplus-agenda-quarantine-v1',
  bankroll: 'loteriaplus-bankroll-quarantine-v1',
  favorites: 'loteriaplus-fav-strategy-quarantine-v1',
} as const

/** Alias preservado (FASE 8) — mesma chave de QUARANTINE_KEYS.games. */
export const GAMES_QUARANTINE_KEY = QUARANTINE_KEYS.games

const KEY = STORAGE_KEYS.games
const PERF_KEY = STORAGE_KEYS.perf
const AGENDA_KEY = STORAGE_KEYS.agenda
const BANK_KEY = STORAGE_KEYS.bankroll
const FAV_KEY = STORAGE_KEYS.favorites

function quarantineKeyFor(sourceKey: string): string | null {
  if (sourceKey === KEY) return QUARANTINE_KEYS.games
  if (sourceKey === PERF_KEY) return QUARANTINE_KEYS.perf
  if (sourceKey === AGENDA_KEY) return QUARANTINE_KEYS.agenda
  if (sourceKey === BANK_KEY) return QUARANTINE_KEYS.bankroll
  if (sourceKey === FAV_KEY) return QUARANTINE_KEYS.favorites
  return null
}

export type StorageIssueKind =
  | 'corrupt_json'
  | 'not_array'
  | 'incompatible'
  | 'quota'
  | 'write_failed'
  | 'partial_invalid'

export type StorageIssue = {
  kind: StorageIssueKind
  key: string
  message: string
  /** Dados originais preservados na chave principal. */
  originalPreserved: boolean
  quarantined: boolean
  at: string
}

let lastStorageIssue: StorageIssue | null = null

export function getLastStorageIssue(): StorageIssue | null {
  return lastStorageIssue
}

export function clearLastStorageIssue(): void {
  lastStorageIssue = null
}

function setIssue(issue: Omit<StorageIssue, 'at'>): StorageIssue {
  lastStorageIssue = { ...issue, at: new Date().toISOString() }
  return lastStorageIssue
}

export type GamesStorageInspection = {
  ok: boolean
  games: GeneratedGame[]
  raw: string | null
  invalidCount: number
  duplicateIds: number
  issue: StorageIssue | null
}

function quarantineRaw(sourceKey: string, raw: string): boolean {
  const qKey = quarantineKeyFor(sourceKey)
  if (!qKey) return false
  try {
    const prev = localStorage.getItem(qKey)
    if (prev) {
      try {
        const parsed = JSON.parse(prev) as { raw?: string }
        if (parsed.raw === raw) return true
      } catch {
        /* regrava */
      }
    }
    localStorage.setItem(
      qKey,
      JSON.stringify({
        savedAt: new Date().toISOString(),
        sourceKey,
        raw,
      }),
    )
    return true
  } catch {
    return false
  }
}

function quarantineGamesRaw(raw: string): boolean {
  return quarantineRaw(KEY, raw)
}

/** Exporta payload bruto em quarentena (sourceKey oficial ou a primeira encontrada). */
export function exportQuarantinedRaw(sourceKey?: string): string | null {
  const keys = sourceKey
    ? [quarantineKeyFor(sourceKey)].filter(Boolean)
    : Object.values(QUARANTINE_KEYS)
  for (const qKey of keys) {
    if (!qKey) continue
    try {
      const q = localStorage.getItem(qKey)
      if (!q) continue
      try {
        const parsed = JSON.parse(q) as { raw?: string }
        if (typeof parsed.raw === 'string') return parsed.raw
      } catch {
        return q
      }
      return q
    } catch {
      /* next */
    }
  }
  return null
}

/** @deprecated use exportQuarantinedRaw — mantido para compat. */
export function exportQuarantinedGamesRaw(): string | null {
  return exportQuarantinedRaw(KEY)
}

export function downloadQuarantinedData(sourceKey?: string): boolean {
  const raw = exportQuarantinedRaw(sourceKey)
  if (!raw) return false
  const tag =
    sourceKey === PERF_KEY
      ? 'perf'
      : sourceKey === AGENDA_KEY
        ? 'agenda'
        : sourceKey === BANK_KEY
          ? 'bankroll'
          : sourceKey === FAV_KEY
            ? 'favoritos'
            : 'jogos'
  const blob = new Blob([raw], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `loteriaplus-${tag}-quarentena-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
  return true
}

export function downloadQuarantinedGames(): boolean {
  return downloadQuarantinedData(KEY)
}

/**
 * Lê e valida o storage de jogos SEM apagar o conteúdo original.
 * JSON corrompido → issue + quarentena; chave oficial intacta.
 */
export function inspectGamesStorage(): GamesStorageInspection {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    const issue = setIssue({
      kind: 'write_failed',
      key: KEY,
      message:
        'Não foi possível ler os jogos no navegador. Os dados locais não foram apagados. Tente outro navegador ou exporte um backup se ainda tiver uma cópia.',
      originalPreserved: true,
      quarantined: false,
    })
    return { ok: false, games: [], raw: null, invalidCount: 0, duplicateIds: 0, issue }
  }

  if (!raw) {
    return { ok: true, games: [], raw: null, invalidCount: 0, duplicateIds: 0, issue: null }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    const quarantined = quarantineGamesRaw(raw)
    const issue = setIssue({
      kind: 'corrupt_json',
      key: KEY,
      message:
        'Os jogos salvos estão com JSON corrompido. O conteúdo original foi preservado e uma cópia foi colocada em quarentena. Não apagamos seus dados. Exporte a quarentena ou restaure um backup válido.',
      originalPreserved: true,
      quarantined,
    })
    return { ok: false, games: [], raw, invalidCount: 0, duplicateIds: 0, issue }
  }

  if (!Array.isArray(parsed)) {
    const quarantined = quarantineGamesRaw(raw)
    const issue = setIssue({
      kind: 'not_array',
      key: KEY,
      message:
        'A estrutura de jogos no armazenamento é incompatível (não é uma lista). Conteúdo original preservado. Exporte a quarentena ou use um backup.',
      originalPreserved: true,
      quarantined,
    })
    return { ok: false, games: [], raw, invalidCount: 0, duplicateIds: 0, issue }
  }

  const { games, invalidSkipped } = parseIncomingGames(parsed)
  const ids = new Set<string>()
  let duplicateIds = 0
  for (const g of games) {
    if (ids.has(g.id)) duplicateIds += 1
    else ids.add(g.id)
  }

  if (invalidSkipped > 0) {
    const issue = setIssue({
      kind: 'partial_invalid',
      key: KEY,
      message: `${invalidSkipped} registro(s) no armazenamento local estão incompletos ou inválidos e não entram na lista ativa. O arquivo original em ${KEY} não foi alterado. Faça um backup e revise os dados.`,
      originalPreserved: true,
      quarantined: false,
    })
    return { ok: false, games, raw, invalidCount: invalidSkipped, duplicateIds, issue }
  }

  if (lastStorageIssue?.key === KEY) lastStorageIssue = null
  return { ok: true, games, raw, invalidCount: 0, duplicateIds, issue: null }
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as DOMException
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  )
}

function writeLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch (err) {
    if (isQuotaError(err)) {
      setIssue({
        kind: 'quota',
        key,
        message:
          'Limite de armazenamento do navegador atingido. Nada foi gravado nesta operação — seus dados anteriores permanecem. Exporte um backup e remova jogos antigos antes de tentar de novo.',
        originalPreserved: true,
        quarantined: false,
      })
      throw new Error(
        'Limite de armazenamento do navegador atingido. A operação NÃO foi concluída. Dados anteriores preservados. Exporte um backup e libere espaço.',
      )
    }
    setIssue({
      kind: 'write_failed',
      key,
      message:
        'Falha ao gravar no navegador. A operação NÃO foi concluída. Dados anteriores preservados.',
      originalPreserved: true,
      quarantined: false,
    })
    throw new Error(
      'Falha ao gravar no navegador. A operação NÃO foi concluída. Dados anteriores preservados.',
    )
  }
}

/** Remove IDs duplicados preservando a primeira ocorrência (lista já costuma ser newest-first). */
export function dedupeGamesById(games: GeneratedGame[]): {
  games: GeneratedGame[]
  duplicatesRemoved: number
} {
  const seen = new Set<string>()
  const out: GeneratedGame[] = []
  let duplicatesRemoved = 0
  for (const g of games) {
    if (seen.has(g.id)) {
      duplicatesRemoved += 1
      continue
    }
    seen.add(g.id)
    out.push(g)
  }
  return { games: out, duplicatesRemoved }
}

/** v1 = só jogos; v2 = snapshot completo (sem auth). */
export const EXPORT_VERSION = 2
export const EXPORT_VERSION_GAMES_V1 = 1

export type FavoriteStrategy = {
  lotteryId: LotteryId
  label: string
  filters: {
    strategies: string[]
    evenOdd: string
    hotBias: number
    selected: number[]
    quantity: number
    gamesCount: number
  }
  savedAt: string
}

export type BankrollSettings = {
  monthKey: string
  monthlyBudget: number
  perContestCap: number
}

export type ListStorageInspection<T> = {
  ok: boolean
  items: T[]
  raw: string | null
  invalidCount: number
  issue: StorageIssue | null
}

export type BankrollStorageInspection = {
  ok: boolean
  settings: BankrollSettings
  raw: string | null
  issue: StorageIssue | null
  /** true se só usamos defaults porque não havia chave (não é corrupção). */
  empty: boolean
}

export function inspectFavoritesStorage(): ListStorageInspection<FavoriteStrategy> {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(FAV_KEY)
  } catch {
    const issue = setIssue({
      kind: 'write_failed',
      key: FAV_KEY,
      message:
        'Não foi possível ler favoritos. Dados originais não foram apagados.',
      originalPreserved: true,
      quarantined: false,
    })
    return { ok: false, items: [], raw: null, invalidCount: 0, issue }
  }
  if (!raw) return { ok: true, items: [], raw: null, invalidCount: 0, issue: null }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    const quarantined = quarantineRaw(FAV_KEY, raw)
    const issue = setIssue({
      kind: 'corrupt_json',
      key: FAV_KEY,
      message:
        'Favoritos com JSON corrompido. Conteúdo original preservado e copiado para quarentena. Não substituímos por lista vazia.',
      originalPreserved: true,
      quarantined,
    })
    return { ok: false, items: [], raw, invalidCount: 0, issue }
  }
  if (!Array.isArray(parsed)) {
    const quarantined = quarantineRaw(FAV_KEY, raw)
    const issue = setIssue({
      kind: 'not_array',
      key: FAV_KEY,
      message:
        'Estrutura de favoritos incompatível. Original preservado em quarentena.',
      originalPreserved: true,
      quarantined,
    })
    return { ok: false, items: [], raw, invalidCount: 0, issue }
  }
  const items: FavoriteStrategy[] = []
  let invalidCount = 0
  for (const item of parsed) {
    if (isValidFavorite(item)) items.push(item)
    else invalidCount += 1
  }
  if (invalidCount > 0) {
    const issue = setIssue({
      kind: 'partial_invalid',
      key: FAV_KEY,
      message: `${invalidCount} favorito(s) inválido(s) ignorados na lista ativa. Chave original ${FAV_KEY} intacta.`,
      originalPreserved: true,
      quarantined: false,
    })
    return { ok: false, items, raw, invalidCount, issue }
  }
  return { ok: true, items, raw, invalidCount: 0, issue: null }
}

export function loadFavorite(lotteryId: LotteryId): FavoriteStrategy | null {
  return loadAllFavorites().find((f) => f.lotteryId === lotteryId) ?? null
}

export function loadAllFavorites(): FavoriteStrategy[] {
  return inspectFavoritesStorage().items
}

export function saveFavorite(fav: FavoriteStrategy): void {
  const current = loadAllFavorites()
  const next = [fav, ...current.filter((f) => f.lotteryId !== fav.lotteryId)].slice(0, 12)
  saveAllFavorites(next)
}

export function saveAllFavorites(list: FavoriteStrategy[]): void {
  writeLocal(FAV_KEY, JSON.stringify(list.slice(0, 12)))
}

/**
 * Carrega jogos válidos. Em corrupção: NÃO apaga a chave oficial;
 * retorna lista vazia/parcial e registra issue (ver getLastStorageIssue).
 */
export function loadGames(): GeneratedGame[] {
  return inspectGamesStorage().games
}

/**
 * Persiste todos os jogos (sem corte silencioso de quantidade).
 * Deduplica IDs. Em quota/falha: lança erro claro — não reporta sucesso.
 */
export function saveGames(games: GeneratedGame[]): void {
  const { games: unique, duplicatesRemoved } = dedupeGamesById(games)
  if (duplicatesRemoved > 0) {
    setIssue({
      kind: 'partial_invalid',
      key: KEY,
      message: `${duplicatesRemoved} id(s) duplicado(s) removido(s) na gravação (mantida a 1ª ocorrência).`,
      originalPreserved: true,
      quarantined: false,
    })
  }
  for (const g of unique) {
    if (!isValidImportedGame(g)) {
      throw new Error(
        'Recusa de gravação: há jogo inválido na lista (id, loteria e dezenas finitas são obrigatórios). Nada foi alterado.',
      )
    }
    if (g.numbers.some((n) => !Number.isFinite(n))) {
      throw new Error(
        'Recusa de gravação: número inválido (NaN/Infinity). Nada foi alterado.',
      )
    }
  }
  writeLocal(KEY, JSON.stringify(unique))
  if (lastStorageIssue?.kind === 'quota' || lastStorageIssue?.kind === 'write_failed') {
    /* writeLocal já setou */
  } else if (lastStorageIssue?.key === KEY && lastStorageIssue.kind !== 'partial_invalid') {
    lastStorageIssue = null
  }
}

export function upsertGames(incoming: GeneratedGame[]): GeneratedGame[] {
  const current = loadGames()
  const next = [...incoming, ...current]
  saveGames(next)
  return next
}

export function updateGame(updated: GeneratedGame): GeneratedGame[] {
  const current = loadGames().map((g) => (g.id === updated.id ? updated : g))
  saveGames(current)
  return current
}

export function removeGame(id: string): GeneratedGame[] {
  const current = loadGames().filter((g) => g.id !== id)
  saveGames(current)
  return current
}

export function removeBatch(batchId: string): GeneratedGame[] {
  const current = loadGames().filter((g) => (g.batchId ?? g.id) !== batchId)
  saveGames(current)
  return current
}

/** Remove vários jogos de uma vez (ex.: todo o grupo do concurso). */
export function removeGames(ids: string[]): GeneratedGame[] {
  const drop = new Set(ids)
  const current = loadGames().filter((g) => !drop.has(g.id))
  saveGames(current)
  return current
}

export function clearGames(): void {
  localStorage.removeItem(KEY)
}

/* ——— Mensagens de confirmação (UI) ——— */

export function messageRemoveGame(g: GeneratedGame, indexLabel?: string): string {
  const cfgLabel = g.lotteryId
  const nums = g.numbers.slice(0, 8).join('-')
  const more = g.numbers.length > 8 ? '…' : ''
  const idx = indexLabel ? ` ${indexLabel}` : ''
  return (
    `Remover o jogo${idx} (${cfgLabel}: ${nums}${more})?\n` +
    `Esta ação não pode ser desfeita.`
  )
}

export function messageRemoveGroup(opts: {
  lotteryName: string
  contestLabel: string
  count: number
}): string {
  return (
    `Remover o grupo inteiro?\n` +
    `${opts.lotteryName} · ${opts.contestLabel} · ${opts.count} jogo(s)\n` +
    `Somente estes jogos serão excluídos. Outros grupos permanecem.`
  )
}

export function messageClearAllGames(count: number): string {
  return (
    `Limpar TODOS os ${count} jogo(s) salvos de todas as modalidades?\n` +
    `Banca, agenda, desempenho e favoritos NÃO serão apagados.\n` +
    `Esta ação não pode ser desfeita.`
  )
}

/* ——— Backup ——— */

export type GamesBackupV1 = {
  version: 1 | typeof EXPORT_VERSION_GAMES_V1
  exportedAt: string
  games: GeneratedGame[]
}

export type FullBackupV2 = {
  version: 2
  exportedAt: string
  app: 'loteriaplus'
  games: GeneratedGame[]
  /** Quantidade exportada — deve bater com games.length. */
  gamesCount: number
  /** true só se todos os jogos em memória entraram no arquivo. */
  complete: boolean
  performance: PerformanceEntry[]
  agenda: AgendaItem[]
  bankroll: BankrollSettings
  favorites: FavoriteStrategy[]
  /** Explicitamente excluídos do export (documentação). */
  excluded: ['auth', 'onboard']
  note?: string
}

export type BackupExportMeta = {
  gamesExported: number
  gamesInStorage: number
  complete: boolean
  note?: string
}

export type GamesBackup = GamesBackupV1 | FullBackupV2

export type ImportResult = {
  version: number
  mode: 'merge' | 'replace'
  games: GeneratedGame[]
  restoredSections: string[]
  warnings: string[]
  /** Jogos no arquivo que foram rejeitados na validação (não silenciosos). */
  invalidSkipped: number
  /** IDs que já existiam e foram atualizados no merge. */
  duplicatesMerged: number
}

type LocalSnapshot = {
  games: string | null
  perf: string | null
  agenda: string | null
  bankroll: string | null
  favorites: string | null
}

function takeSnapshot(): LocalSnapshot {
  return {
    games: localStorage.getItem(KEY),
    perf: localStorage.getItem(PERF_KEY),
    agenda: localStorage.getItem(AGENDA_KEY),
    bankroll: localStorage.getItem(BANK_KEY),
    favorites: localStorage.getItem(FAV_KEY),
  }
}

function restoreSnapshot(snap: LocalSnapshot): void {
  const apply = (k: string, v: string | null) => {
    if (v == null) localStorage.removeItem(k)
    else localStorage.setItem(k, v)
  }
  apply(KEY, snap.games)
  apply(PERF_KEY, snap.perf)
  apply(AGENDA_KEY, snap.agenda)
  apply(BANK_KEY, snap.bankroll)
  apply(FAV_KEY, snap.favorites)
}

const KNOWN_LOTTERIES = new Set<string>([
  'megasena',
  'lotofacil',
  'quina',
  'lotomania',
  'timemania',
  'diadesorte',
  'duplasena',
  'supersete',
  'maismilionaria',
])

function isValidImportedGame(g: unknown): g is GeneratedGame {
  if (!g || typeof g !== 'object') return false
  const o = g as Partial<GeneratedGame>
  if (typeof o.id !== 'string' || !o.id.trim()) return false
  if (typeof o.lotteryId !== 'string' || !KNOWN_LOTTERIES.has(o.lotteryId)) return false
  if (!Array.isArray(o.numbers) || o.numbers.length === 0) return false
  if (!o.numbers.every((n) => typeof n === 'number' && Number.isFinite(n))) return false
  // prized sem checked = inconsistente → normaliza
  return true
}

function normalizeGame(g: GeneratedGame): GeneratedGame {
  const prized = g.checked === true ? !!g.prized : false
  return {
    ...g,
    createdAt: g.createdAt || new Date().toISOString(),
    prized,
    checked: g.checked === true,
  }
}

/** Export legado / só jogos (ainda v1 no campo version do arquivo de jogos-only). */
export function exportGamesJson(games?: GeneratedGame[]): string {
  const list = games ?? loadGames()
  const payload: GamesBackupV1 = {
    version: EXPORT_VERSION_GAMES_V1,
    exportedAt: new Date().toISOString(),
    games: list,
  }
  return JSON.stringify(payload, null, 2)
}

/** Monta backup v2 com metadados de completude — nunca inclui auth/onboard. */
export function buildFullBackup(games?: GeneratedGame[]): {
  payload: FullBackupV2
  meta: BackupExportMeta
} {
  const inStorage = loadGames()
  const list = games ?? inStorage
  // Completo = usou o storage inteiro (sem lista parcial passada pelo chamador)
  const isComplete = games == null
  const note = !isComplete
    ? `Exportação parcial: ${list.length} de ${inStorage.length} jogo(s) — não é backup completo`
    : undefined
  const payload: FullBackupV2 = {
    version: 2,
    exportedAt: new Date().toISOString(),
    app: 'loteriaplus',
    games: list,
    gamesCount: list.length,
    complete: isComplete,
    performance: loadPerformance(),
    agenda: loadAgenda(),
    bankroll: loadBankroll(),
    favorites: loadAllFavorites(),
    excluded: ['auth', 'onboard'],
    ...(note ? { note } : {}),
  }
  return {
    payload,
    meta: {
      gamesExported: list.length,
      gamesInStorage: inStorage.length,
      complete: isComplete,
      note,
    },
  }
}

/** Backup completo v2 — JSON string. */
export function exportFullBackupJson(games?: GeneratedGame[]): string {
  return JSON.stringify(buildFullBackup(games).payload, null, 2)
}

export function downloadGamesBackup(games?: GeneratedGame[]): void {
  const blob = new Blob([exportGamesJson(games)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `loteriaplus-jogos-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

export function downloadFullBackup(games?: GeneratedGame[]): BackupExportMeta {
  const { payload, meta } = buildFullBackup(games)
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  const tag = meta.complete ? 'backup-v2' : 'backup-v2-parcial'
  a.download = `loteriaplus-${tag}-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
  return meta
}

function parseIncomingGames(list: unknown[]): {
  games: GeneratedGame[]
  invalidSkipped: number
} {
  const games: GeneratedGame[] = []
  let invalidSkipped = 0
  for (const item of list) {
    if (isValidImportedGame(item)) games.push(normalizeGame(item))
    else invalidSkipped += 1
  }
  return { games, invalidSkipped }
}

function isValidPerf(e: unknown): e is PerformanceEntry {
  if (!e || typeof e !== 'object') return false
  const o = e as Partial<PerformanceEntry>
  return (
    typeof o.id === 'string' &&
    typeof o.lotteryId === 'string' &&
    KNOWN_LOTTERIES.has(o.lotteryId) &&
    typeof o.contest === 'number'
  )
}

function isValidAgenda(e: unknown): e is AgendaItem {
  if (!e || typeof e !== 'object') return false
  const o = e as Partial<AgendaItem>
  return typeof o.lotteryId === 'string' && KNOWN_LOTTERIES.has(o.lotteryId)
}

function isValidFavorite(e: unknown): e is FavoriteStrategy {
  if (!e || typeof e !== 'object') return false
  const o = e as Partial<FavoriteStrategy>
  return typeof o.lotteryId === 'string' && KNOWN_LOTTERIES.has(o.lotteryId) && !!o.filters
}

/**
 * Importa backup v1 (só jogos), array cru, ou v2 completo.
 * Em falha após início da gravação, restaura snapshot prévio.
 * Nunca toca auth/onboard.
 */
export function importBackupJson(
  raw: string,
  mode: 'merge' | 'replace' = 'merge',
): ImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('JSON inválido — confira o arquivo de backup')
  }

  if (parsed == null || (typeof parsed !== 'object' && !Array.isArray(parsed))) {
    throw new Error('Formato de backup não reconhecido')
  }

  const warnings: string[] = []
  const restoredSections: string[] = []

  // Array cru = v1 compat
  if (Array.isArray(parsed)) {
    const { games: normalized, invalidSkipped } = parseIncomingGames(parsed)
    if (!normalized.length) {
      throw new Error('Nenhum jogo válido no arquivo (id, loteria e dezenas obrigatórios)')
    }
    if (invalidSkipped) {
      warnings.push(`${invalidSkipped} registro(s) inválido(s) ignorados (não importados)`)
    }
    return commitGamesOnly(normalized, mode, 1, warnings, invalidSkipped)
  }

  const obj = parsed as Record<string, unknown>
  const version = Number(obj.version ?? 1)

  if (!Number.isFinite(version)) {
    throw new Error('Versão de backup inválida')
  }
  if (version > EXPORT_VERSION) {
    throw new Error(`Backup versão ${version} é mais novo que este app (v${EXPORT_VERSION})`)
  }

  // Auth nunca importado
  if ('auth' in obj || 'passwordHash' in obj || 'session' in obj) {
    warnings.push('Campos de autenticação ignorados (não são importados)')
  }

  if (obj.complete === false) {
    warnings.push(
      typeof obj.note === 'string' && obj.note
        ? String(obj.note)
        : 'Arquivo marcado como backup incompleto (complete: false)',
    )
  }

  const gamesRaw = obj.games
  if (!Array.isArray(gamesRaw)) {
    throw new Error('Backup sem lista de jogos (campo games)')
  }
  if (
    typeof obj.gamesCount === 'number' &&
    obj.gamesCount !== gamesRaw.length
  ) {
    if (obj.complete === true) {
      throw new Error(
        `Backup inválido: marcado complete=true mas gamesCount (${obj.gamesCount}) ≠ games.length (${gamesRaw.length}). Nada foi alterado.`,
      )
    }
    warnings.push(
      `gamesCount (${obj.gamesCount}) ≠ games.length (${gamesRaw.length}) — usando a lista games`,
    )
  }
  const { games: normalizedGames, invalidSkipped } = parseIncomingGames(gamesRaw)
  if (!normalizedGames.length) {
    throw new Error('Nenhum jogo válido no arquivo (id, loteria e dezenas obrigatórios)')
  }
  if (invalidSkipped) {
    warnings.push(`${invalidSkipped} registro(s) inválido(s) ignorados (não importados)`)
  }

  const isV2 = version >= 2 && obj.app === 'loteriaplus'
  if (version >= 2 && obj.app !== 'loteriaplus') {
    warnings.push('Backup v2 sem marca app=loteriaplus — importando com cautela')
  }

  const snap = takeSnapshot()
  let duplicatesMerged = 0
  try {
    // Jogos
    if (mode === 'replace') {
      saveGames(normalizedGames)
    } else {
      const existing = loadGames()
      const byId = new Map(existing.map((g) => [g.id, g]))
      for (const g of normalizedGames) {
        if (byId.has(g.id)) duplicatesMerged += 1
        byId.set(g.id, g)
      }
      const next = [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      saveGames(next)
    }
    restoredSections.push('games')

    if (isV2 || version >= 2) {
      // Performance
      if (Array.isArray(obj.performance)) {
        const perfs = obj.performance.filter(isValidPerf)
        if (mode === 'replace') {
          savePerformance(perfs)
        } else {
          const byId = new Map(loadPerformance().map((p) => [p.id, p]))
          for (const p of perfs) byId.set(p.id, p)
          savePerformance([...byId.values()])
        }
        restoredSections.push('performance')
      } else if (version >= 2) {
        warnings.push('Seção performance ausente — mantida a local')
      }

      // Agenda
      if (Array.isArray(obj.agenda)) {
        const items = obj.agenda.filter(isValidAgenda)
        if (mode === 'replace') {
          saveAgenda(items)
        } else {
          const byLot = new Map(loadAgenda().map((a) => [a.lotteryId, a]))
          for (const a of items) byLot.set(a.lotteryId, a)
          saveAgenda([...byLot.values()])
        }
        restoredSections.push('agenda')
      } else if (version >= 2) {
        warnings.push('Seção agenda ausente — mantida a local')
      }

      // Banca
      if (obj.bankroll && typeof obj.bankroll === 'object') {
        const b = obj.bankroll as Partial<BankrollSettings>
        const next: BankrollSettings = {
          ...loadBankroll(),
          ...(typeof b.monthKey === 'string' ? { monthKey: b.monthKey } : {}),
          ...(typeof b.monthlyBudget === 'number' && b.monthlyBudget >= 0
            ? { monthlyBudget: b.monthlyBudget }
            : {}),
          ...(typeof b.perContestCap === 'number' && b.perContestCap >= 0
            ? { perContestCap: b.perContestCap }
            : {}),
        }
        if (mode === 'replace' || obj.bankroll) {
          saveBankroll(next)
          restoredSections.push('bankroll')
        }
      } else if (version >= 2) {
        warnings.push('Seção bankroll ausente — mantida a local')
      }

      // Favoritos
      if (Array.isArray(obj.favorites)) {
        const favs = obj.favorites.filter(isValidFavorite)
        if (mode === 'replace') {
          saveAllFavorites(favs)
        } else {
          const byLot = new Map(loadAllFavorites().map((f) => [f.lotteryId, f]))
          for (const f of favs) byLot.set(f.lotteryId, f)
          saveAllFavorites([...byLot.values()])
        }
        restoredSections.push('favorites')
      } else if (version >= 2) {
        warnings.push('Seção favorites ausente — mantida a local')
      }
    }

    // Verificação pós-gravação
    const written = loadGames()
    if (!written.length && normalizedGames.length) {
      throw new Error('Falha na verificação pós-importação dos jogos')
    }

    return {
      version,
      mode,
      games: written,
      restoredSections,
      warnings,
      invalidSkipped,
      duplicatesMerged,
    }
  } catch (err) {
    restoreSnapshot(snap)
    if (err instanceof Error) {
      throw new Error(`Importação abortada e dados anteriores restaurados: ${err.message}`)
    }
    throw new Error('Importação abortada e dados anteriores restaurados')
  }
}

function commitGamesOnly(
  normalized: GeneratedGame[],
  mode: 'merge' | 'replace',
  version: number,
  warnings: string[],
  invalidSkipped = 0,
): ImportResult {
  const snap = takeSnapshot()
  let duplicatesMerged = 0
  try {
    if (mode === 'replace') {
      saveGames(normalized)
    } else {
      const byId = new Map(loadGames().map((g) => [g.id, g]))
      for (const g of normalized) {
        if (byId.has(g.id)) duplicatesMerged += 1
        byId.set(g.id, g)
      }
      const next = [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      saveGames(next)
    }
    const written = loadGames()
    return {
      version,
      mode,
      games: written,
      restoredSections: ['games'],
      warnings,
      invalidSkipped,
      duplicatesMerged,
    }
  } catch (err) {
    restoreSnapshot(snap)
    throw new Error(
      `Importação abortada e dados anteriores restaurados: ${
        err instanceof Error ? err.message : 'erro'
      }`,
    )
  }
}

/** Compat: só jogos (v1 / array / games de v2). */
export function importGamesJson(raw: string, mode: 'merge' | 'replace' = 'merge'): GeneratedGame[] {
  return importBackupJson(raw, mode).games
}

/* ——— Histórico de desempenho ——— */

export type PerformanceEntry = {
  id: string
  at: string
  lotteryId: LotteryId
  contest: number
  gamesCount: number
  bestHits: number
  prizedCount: number
  missedBy?: number
  strategyTags: string[]
  costEstimate?: number
}

export function inspectPerformanceStorage(): ListStorageInspection<PerformanceEntry> {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(PERF_KEY)
  } catch {
    const issue = setIssue({
      kind: 'write_failed',
      key: PERF_KEY,
      message: 'Não foi possível ler o desempenho. Dados originais não foram apagados.',
      originalPreserved: true,
      quarantined: false,
    })
    return { ok: false, items: [], raw: null, invalidCount: 0, issue }
  }
  if (!raw) return { ok: true, items: [], raw: null, invalidCount: 0, issue: null }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    const quarantined = quarantineRaw(PERF_KEY, raw)
    const issue = setIssue({
      kind: 'corrupt_json',
      key: PERF_KEY,
      message:
        'Histórico de desempenho com JSON corrompido. Original preservado e em quarentena — não substituímos por lista vazia.',
      originalPreserved: true,
      quarantined,
    })
    return { ok: false, items: [], raw, invalidCount: 0, issue }
  }
  if (!Array.isArray(parsed)) {
    const quarantined = quarantineRaw(PERF_KEY, raw)
    const issue = setIssue({
      kind: 'not_array',
      key: PERF_KEY,
      message:
        'Estrutura de desempenho incompatível. Original preservado em quarentena.',
      originalPreserved: true,
      quarantined,
    })
    return { ok: false, items: [], raw, invalidCount: 0, issue }
  }
  const items: PerformanceEntry[] = []
  let invalidCount = 0
  for (const item of parsed) {
    if (isValidPerf(item)) items.push(item)
    else invalidCount += 1
  }
  if (invalidCount > 0) {
    const issue = setIssue({
      kind: 'partial_invalid',
      key: PERF_KEY,
      message: `${invalidCount} registro(s) de desempenho inválido(s) fora da lista ativa. Chave ${PERF_KEY} intacta.`,
      originalPreserved: true,
      quarantined: false,
    })
    return { ok: false, items, raw, invalidCount, issue }
  }
  return { ok: true, items, raw, invalidCount: 0, issue: null }
}

export function loadPerformance(): PerformanceEntry[] {
  return inspectPerformanceStorage().items
}

export function savePerformance(entries: PerformanceEntry[]): void {
  writeLocal(PERF_KEY, JSON.stringify(entries.slice(0, 300)))
}

export function recordPerformance(entry: Omit<PerformanceEntry, 'id' | 'at'>): PerformanceEntry[] {
  const next: PerformanceEntry = {
    ...entry,
    id: `perf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
  }
  const list = [next, ...loadPerformance()]
  savePerformance(list)
  return list
}

export function clearPerformance(): void {
  localStorage.removeItem(PERF_KEY)
}

export type PerfSummary = {
  lotteryId: LotteryId
  checks: number
  prizedBatches: number
  avgBestHits: number
  nearMisses: number
  topStrategies: { tag: string; count: number; prized: number }[]
}

export function summarizePerformance(entries?: PerformanceEntry[]): PerfSummary[] {
  const list = entries ?? loadPerformance()
  const byLot = new Map<LotteryId, PerformanceEntry[]>()
  for (const e of list) {
    const arr = byLot.get(e.lotteryId) ?? []
    arr.push(e)
    byLot.set(e.lotteryId, arr)
  }

  const out: PerfSummary[] = []
  for (const [lotteryId, rows] of byLot) {
    const tagMap = new Map<string, { count: number; prized: number }>()
    let bestSum = 0
    let prizedBatches = 0
    let nearMisses = 0
    for (const r of rows) {
      bestSum += r.bestHits
      if (r.prizedCount > 0) prizedBatches += 1
      if (r.prizedCount === 0 && (r.missedBy ?? 99) <= 2 && r.missedBy != null) nearMisses += 1
      for (const tag of r.strategyTags) {
        const cur = tagMap.get(tag) ?? { count: 0, prized: 0 }
        cur.count += 1
        if (r.prizedCount > 0) cur.prized += 1
        tagMap.set(tag, cur)
      }
    }
    const topStrategies = [...tagMap.entries()]
      .map(([tag, v]) => ({ tag, ...v }))
      .sort((a, b) => b.prized - a.prized || b.count - a.count)
      .slice(0, 6)

    out.push({
      lotteryId,
      checks: rows.length,
      prizedBatches,
      avgBestHits: rows.length ? bestSum / rows.length : 0,
      nearMisses,
      topStrategies,
    })
  }
  return out.sort((a, b) => b.checks - a.checks)
}

/* ——— Agenda do automático ——— */

export type AgendaItem = {
  lotteryId: LotteryId
  budget: number
  focus: PrizeFocus
  targetContest?: number
  enabled: boolean
  remindHour: number
  note?: string
  updatedAt: string
}

export function inspectAgendaStorage(): ListStorageInspection<AgendaItem> {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(AGENDA_KEY)
  } catch {
    const issue = setIssue({
      kind: 'write_failed',
      key: AGENDA_KEY,
      message: 'Não foi possível ler a agenda. Dados originais não foram apagados.',
      originalPreserved: true,
      quarantined: false,
    })
    return { ok: false, items: [], raw: null, invalidCount: 0, issue }
  }
  if (!raw) return { ok: true, items: [], raw: null, invalidCount: 0, issue: null }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    const quarantined = quarantineRaw(AGENDA_KEY, raw)
    const issue = setIssue({
      kind: 'corrupt_json',
      key: AGENDA_KEY,
      message:
        'Agenda com JSON corrompido. Original preservado e em quarentena — não substituímos por lista vazia.',
      originalPreserved: true,
      quarantined,
    })
    return { ok: false, items: [], raw, invalidCount: 0, issue }
  }
  if (!Array.isArray(parsed)) {
    const quarantined = quarantineRaw(AGENDA_KEY, raw)
    const issue = setIssue({
      kind: 'not_array',
      key: AGENDA_KEY,
      message: 'Estrutura da agenda incompatível. Original preservado em quarentena.',
      originalPreserved: true,
      quarantined,
    })
    return { ok: false, items: [], raw, invalidCount: 0, issue }
  }
  const items: AgendaItem[] = []
  let invalidCount = 0
  for (const item of parsed) {
    if (isValidAgenda(item)) items.push(item)
    else invalidCount += 1
  }
  if (invalidCount > 0) {
    const issue = setIssue({
      kind: 'partial_invalid',
      key: AGENDA_KEY,
      message: `${invalidCount} item(ns) de agenda inválido(s) fora da lista ativa. Chave ${AGENDA_KEY} intacta.`,
      originalPreserved: true,
      quarantined: false,
    })
    return { ok: false, items, raw, invalidCount, issue }
  }
  return { ok: true, items, raw, invalidCount: 0, issue: null }
}

export function loadAgenda(): AgendaItem[] {
  return inspectAgendaStorage().items
}

export function saveAgenda(items: AgendaItem[]): void {
  writeLocal(AGENDA_KEY, JSON.stringify(items))
}

export function upsertAgendaItem(item: AgendaItem): AgendaItem[] {
  const list = loadAgenda().filter((a) => a.lotteryId !== item.lotteryId)
  list.unshift({ ...item, updatedAt: new Date().toISOString() })
  saveAgenda(list)
  return list
}

export function removeAgendaItem(lotteryId: LotteryId): AgendaItem[] {
  const list = loadAgenda().filter((a) => a.lotteryId !== lotteryId)
  saveAgenda(list)
  return list
}

/* ——— Banca ——— */

const DEFAULT_BANK: BankrollSettings = {
  monthKey: '',
  monthlyBudget: 150,
  perContestCap: 35,
}

export function inspectBankrollStorage(): BankrollStorageInspection {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(BANK_KEY)
  } catch {
    const issue = setIssue({
      kind: 'write_failed',
      key: BANK_KEY,
      message: 'Não foi possível ler a banca. Dados originais não foram apagados.',
      originalPreserved: true,
      quarantined: false,
    })
    return { ok: false, settings: { ...DEFAULT_BANK }, raw: null, issue, empty: false }
  }
  if (!raw) {
    return { ok: true, settings: { ...DEFAULT_BANK }, raw: null, issue: null, empty: true }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    const quarantined = quarantineRaw(BANK_KEY, raw)
    const issue = setIssue({
      kind: 'corrupt_json',
      key: BANK_KEY,
      message:
        'Banca com JSON corrompido. Original preservado e em quarentena — defaults só na tela, sem sobrescrever a chave.',
      originalPreserved: true,
      quarantined,
    })
    return { ok: false, settings: { ...DEFAULT_BANK }, raw, issue, empty: false }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const quarantined = quarantineRaw(BANK_KEY, raw)
    const issue = setIssue({
      kind: 'incompatible',
      key: BANK_KEY,
      message:
        'Estrutura da banca incompatível. Original preservado em quarentena. Defaults só em memória.',
      originalPreserved: true,
      quarantined,
    })
    return { ok: false, settings: { ...DEFAULT_BANK }, raw, issue, empty: false }
  }
  const b = parsed as Partial<BankrollSettings>
  const monthOk = typeof b.monthKey === 'string'
  const budgetOk =
    typeof b.monthlyBudget === 'number' &&
    Number.isFinite(b.monthlyBudget) &&
    b.monthlyBudget >= 0
  const capOk =
    typeof b.perContestCap === 'number' &&
    Number.isFinite(b.perContestCap) &&
    b.perContestCap >= 0
  const settings: BankrollSettings = {
    monthKey: monthOk ? b.monthKey! : DEFAULT_BANK.monthKey,
    monthlyBudget: budgetOk ? b.monthlyBudget! : DEFAULT_BANK.monthlyBudget,
    perContestCap: capOk ? b.perContestCap! : DEFAULT_BANK.perContestCap,
  }
  if (!monthOk || !budgetOk || !capOk) {
    const issue = setIssue({
      kind: 'partial_invalid',
      key: BANK_KEY,
      message:
        'Banca com campos inconsistentes (NaN/ausentes). Chave original intacta; valores seguros só em memória até você salvar de novo com dados válidos.',
      originalPreserved: true,
      quarantined: false,
    })
    return { ok: false, settings, raw, issue, empty: false }
  }
  return { ok: true, settings, raw, issue: null, empty: false }
}

/**
 * Carrega banca. Em corrupção: NÃO grava defaults na chave oficial.
 */
export function loadBankroll(): BankrollSettings {
  return inspectBankrollStorage().settings
}

export function saveBankroll(settings: BankrollSettings): void {
  if (
    !Number.isFinite(settings.monthlyBudget) ||
    !Number.isFinite(settings.perContestCap) ||
    settings.monthlyBudget < 0 ||
    settings.perContestCap < 0
  ) {
    throw new Error(
      'Recusa de gravação da banca: valores inválidos (NaN/negativos). Nada foi alterado.',
    )
  }
  writeLocal(BANK_KEY, JSON.stringify(settings))
}

/**
 * Inspeciona jogos + perf + agenda + banca + favoritos.
 * Não apaga chaves oficiais. Expõe a issue mais grave para a UI.
 */
export function inspectAllPersistentStorage(): {
  issue: StorageIssue | null
  issues: StorageIssue[]
} {
  const issues: StorageIssue[] = []
  const collect = (issue: StorageIssue | null) => {
    if (issue) issues.push(issue)
  }
  collect(inspectGamesStorage().issue)
  collect(inspectPerformanceStorage().issue)
  collect(inspectAgendaStorage().issue)
  collect(inspectBankrollStorage().issue)
  collect(inspectFavoritesStorage().issue)
  const rank: Record<StorageIssueKind, number> = {
    corrupt_json: 0,
    not_array: 1,
    incompatible: 2,
    partial_invalid: 3,
    quota: 4,
    write_failed: 5,
  }
  issues.sort((a, b) => rank[a.kind] - rank[b.kind])
  lastStorageIssue = issues[0] ?? null
  return { issue: lastStorageIssue, issues }
}

/** Marca jogos como comprados (gasto confirmado na lotérica). */
export function markGamesPurchased(ids: string[], purchased = true): GeneratedGame[] {
  const now = new Date().toISOString()
  const drop = new Set(ids)
  const current = loadGames().map((g) => {
    if (!drop.has(g.id)) return g
    if (!purchased) {
      return { ...g, purchased: false, purchasedAt: undefined }
    }
    return { ...g, purchased: true, purchasedAt: g.purchasedAt ?? now }
  })
  saveGames(current)
  return current
}
