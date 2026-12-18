import { LOTTERIES } from '../data/lotteries'
import type {
  ContestFetchMeta,
  ContestResult,
  DataFreshness,
  FrequencyStat,
  LotteryId,
} from '../types/lottery'

/** Origem do payload — preparado para BFF futuro (`bff`). */
export type ApiSource = ContestFetchMeta['source']

export type ContestMeta = ContestFetchMeta

export type HistoryMeta = {
  lotteryId: LotteryId
  requested: number
  received: number
  incomplete: boolean
  failedFetches: number
  sources: ApiSource[]
  fetchedAt: number
  fromCache: boolean
  freshness: DataFreshness
  /** Aviso honesto para a UI (histórico fraco / espelho / etc.) */
  warning?: string
}

export class ApiDataError extends Error {
  constructor(
    message: string,
    readonly code: 'empty' | 'invalid' | 'network' | 'incomplete' = 'invalid',
  ) {
    super(message)
    this.name = 'ApiDataError'
  }
}

type MemoryEntry = {
  at: number
  data: ContestResult
  /** Fonte de rede original (nunca “cache”). */
  networkSource: Exclude<ApiSource, 'cache'>
}

type HistoryMemoryEntry = { at: number; data: ContestResult[]; meta: HistoryMeta }

/** Soft TTL em memória — evita spam; não implica “atualizado”. */
export const MEMORY_TTL_MS = 5 * 60 * 1000
/** Após isto, mesmo com dado válido a UI marca desatualizado. */
export const STALE_AFTER_MS = 15 * 60 * 1000
/** Persistência: mantém concursos validados p/ offline (não mistura com jogos). */
export const PERSIST_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const FETCH_TIMEOUT_MS = 12_000

const PERSIST_KEY = 'loteriaplus-api-cache-v1'
const PERSIST_VERSION = 1 as const

type PersistContest = {
  lotteryId: LotteryId
  concurso: number
  data: ContestResult
  networkSource: Exclude<ApiSource, 'cache'>
  savedAt: number
}

type PersistStore = {
  version: typeof PERSIST_VERSION
  byKey: Record<string, PersistContest>
}

const memory = new Map<string, MemoryEntry>()
const historyMemory = new Map<string, HistoryMemoryEntry>()

let lastHistoryMeta: HistoryMeta | null = null
let lastContestMeta: ContestMeta | null = null

export function getLastHistoryMeta(): HistoryMeta | null {
  return lastHistoryMeta
}

export function getLastContestMeta(): ContestMeta | null {
  return lastContestMeta
}

function contestKey(lotteryId: LotteryId, concurso: number): string {
  return `c:${lotteryId}:${concurso}`
}

function latestKey(lotteryId: LotteryId): string {
  return `latest:${lotteryId}`
}

let apiCacheCorrupt = false

/** Cache persistente ilegível (não apagamos a chave). */
export function isApiCacheCorrupt(): boolean {
  return apiCacheCorrupt
}

function readPersist(): PersistStore {
  try {
    const raw = localStorage.getItem(PERSIST_KEY)
    if (!raw) {
      apiCacheCorrupt = false
      return { version: PERSIST_VERSION, byKey: {} }
    }
    const parsed = JSON.parse(raw) as PersistStore
    if (!parsed || parsed.version !== PERSIST_VERSION || typeof parsed.byKey !== 'object' || parsed.byKey == null) {
      // Não remove a chave corrompida — evita perda silenciosa do blob.
      apiCacheCorrupt = true
      return { version: PERSIST_VERSION, byKey: {} }
    }
    apiCacheCorrupt = false
    return parsed
  } catch {
    apiCacheCorrupt = true
    return { version: PERSIST_VERSION, byKey: {} }
  }
}

function writePersist(store: PersistStore): void {
  try {
    localStorage.setItem(PERSIST_KEY, JSON.stringify(store))
  } catch {
    /* quota / private mode — ignora; memória continua */
  }
}

function persistPut(
  lotteryId: LotteryId,
  data: ContestResult,
  networkSource: Exclude<ApiSource, 'cache'>,
  alsoAsLatest: boolean,
): void {
  const store = readPersist()
  const savedAt = Date.now()
  const entry: PersistContest = {
    lotteryId,
    concurso: data.concurso,
    data: stripMeta(data),
    networkSource,
    savedAt,
  }
  store.byKey[contestKey(lotteryId, data.concurso)] = entry
  if (alsoAsLatest) {
    store.byKey[latestKey(lotteryId)] = entry
  }
  // GC leve: remove entradas velhas
  const cutoff = Date.now() - PERSIST_TTL_MS
  for (const [k, v] of Object.entries(store.byKey)) {
    if (v.savedAt < cutoff) delete store.byKey[k]
  }
  writePersist(store)
}

function persistGet(key: string): PersistContest | null {
  const hit = readPersist().byKey[key]
  if (!hit) return null
  if (Date.now() - hit.savedAt > PERSIST_TTL_MS) return null
  return hit
}

function stripMeta(c: ContestResult): ContestResult {
  const { meta: _m, ...rest } = c
  return rest
}

export function computeFreshness(fetchedAt: number, fromCache: boolean, now = Date.now()): DataFreshness {
  if (fromCache && now - fetchedAt > STALE_AFTER_MS) return 'stale'
  if (now - fetchedAt > STALE_AFTER_MS) return 'stale'
  if (fromCache) return 'stale'
  return 'updated'
}

export function formatApiSource(source: ApiSource): string {
  switch (source) {
    case 'dev-proxy':
      return 'proxy local (Caixa)'
    case 'caixa':
      return 'Caixa'
    case 'mirror':
      return 'espelho (terceiro)'
    case 'cache':
      return 'cache local'
    case 'bff':
      return 'BFF'
  }
}

export function formatFetchedAt(ts: number): string {
  try {
    return new Date(ts).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return '—'
  }
}

export function formatFreshnessLabel(freshness: DataFreshness): string {
  switch (freshness) {
    case 'updated':
      return 'Atualizado'
    case 'stale':
      return 'Desatualizado'
    case 'unavailable':
      return 'Indisponível'
    case 'incomplete':
      return 'Incompleto'
  }
}

/** Texto honesto p/ UI: origem · estado · consulta ≠ data do sorteio. */
export function describeContestFreshness(contest: ContestResult): string {
  const m = contest.meta
  if (!m) return 'Origem não informada'
  const net = m.networkSource ?? (m.fromCache ? undefined : m.source)
  const origin = m.fromCache
    ? `cache · fonte ${formatApiSource(net ?? m.source)}`
    : formatApiSource(m.source)
  const state = formatFreshnessLabel(m.freshness ?? computeFreshness(m.fetchedAt, m.fromCache))
  const consulted = formatFetchedAt(m.queriedAt ?? m.fetchedAt)
  const draw = contest.data ? ` · sorteio ${contest.data}` : ''
  return `${state} · ${origin} · consultado ${consulted}${draw}`
}

function attachMeta(
  contest: ContestResult,
  opts: {
    networkSource: Exclude<ApiSource, 'cache'>
    fromCache: boolean
    fetchedAt: number
    freshness?: DataFreshness
  },
): ContestResult {
  const queriedAt = Date.now()
  const freshness =
    opts.freshness ?? computeFreshness(opts.fetchedAt, opts.fromCache, queriedAt)
  const meta: ContestMeta = {
    source: opts.fromCache ? 'cache' : opts.networkSource,
    networkSource: opts.networkSource,
    fetchedAt: opts.fetchedAt,
    queriedAt,
    fromCache: opts.fromCache,
    freshness,
  }
  lastContestMeta = meta
  return { ...contest, meta }
}

function rememberLive(
  lotteryId: LotteryId,
  data: ContestResult,
  networkSource: Exclude<ApiSource, 'cache'>,
  asLatest: boolean,
): ContestResult {
  const at = Date.now()
  const keyed = contestKey(lotteryId, data.concurso)
  memory.set(keyed, { at, data: stripMeta(data), networkSource })
  if (asLatest) memory.set(latestKey(lotteryId), { at, data: stripMeta(data), networkSource })
  persistPut(lotteryId, data, networkSource, asLatest)
  return attachMeta(data, { networkSource, fromCache: false, fetchedAt: at, freshness: 'updated' })
}

function fromMemory(key: string): ContestResult | null {
  const hit = memory.get(key)
  if (!hit) return null
  if (Date.now() - hit.at > MEMORY_TTL_MS) return null
  return attachMeta(hit.data, {
    networkSource: hit.networkSource,
    fromCache: true,
    fetchedAt: hit.at,
  })
}

function fromPersist(key: string): ContestResult | null {
  const hit = persistGet(key)
  if (!hit) return null
  // reidrata memória soft
  memory.set(key, {
    at: hit.savedAt,
    data: hit.data,
    networkSource: hit.networkSource,
  })
  return attachMeta(hit.data, {
    networkSource: hit.networkSource,
    fromCache: true,
    fetchedAt: hit.savedAt,
    freshness: 'stale',
  })
}

/** Lê cache validado sem rede (offline / falha). */
export function peekCachedLatest(lotteryId: LotteryId): ContestResult | null {
  return fromMemory(latestKey(lotteryId)) ?? fromPersist(latestKey(lotteryId))
}

export function peekCachedContest(lotteryId: LotteryId, concurso: number): ContestResult | null {
  return fromMemory(contestKey(lotteryId, concurso)) ?? fromPersist(contestKey(lotteryId, concurso))
}

/** Limpa só memória (TTL). Persistência sobra para offline. */
export function clearApiCaches(): void {
  memory.clear()
  historyMemory.clear()
  lastHistoryMeta = null
  lastContestMeta = null
}

/** Limpa memória + persistência de API (não toca jogos do usuário). */
export function clearPersistedApiCache(): void {
  clearApiCaches()
  try {
    localStorage.removeItem(PERSIST_KEY)
  } catch {
    /* ignore */
  }
}

/** Invalida soft TTL para forçar nova rede na próxima busca. */
export function invalidateMemoryCache(lotteryId?: LotteryId): void {
  if (!lotteryId) {
    memory.clear()
    historyMemory.clear()
    return
  }
  for (const k of [...memory.keys()]) {
    if (k.includes(`:${lotteryId}`) || k.endsWith(`:${lotteryId}`) || k.includes(`${lotteryId}:`)) {
      memory.delete(k)
    }
  }
  for (const k of [...historyMemory.keys()]) {
    if (k.includes(lotteryId)) historyMemory.delete(k)
  }
}

function parseNumbers(raw: unknown): number[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((n) => (typeof n === 'string' ? Number.parseInt(n, 10) : Number(n)))
    .filter((n) => Number.isFinite(n))
}

/** `[]` é truthy em JS — não usar `a || b` para escolher dezenas. */
function firstNumbers(...candidates: unknown[]): number[] {
  for (const c of candidates) {
    const nums = parseNumbers(c)
    if (nums.length) return nums
  }
  return []
}

function normalizeRateio(data: Record<string, unknown>): ContestResult['listaRateioPremio'] {
  if (Array.isArray(data.listaRateioPremio) && data.listaRateioPremio.length) {
    return data.listaRateioPremio as ContestResult['listaRateioPremio']
  }
  if (Array.isArray(data.premiacoes)) {
    return (data.premiacoes as Record<string, unknown>[]).map((p, i) => ({
      faixa: i + 1,
      descricaoFaixa: String(p.descricao ?? p.descricaoFaixa ?? `Faixa ${i + 1}`),
      numeroDeGanhadores: Number(p.ganhadores ?? p.numeroDeGanhadores ?? 0),
      valorPremio: Number(p.valorPremio ?? p.valor ?? 0),
    }))
  }
  return []
}

/** Normaliza payload bruto — ainda sem validar. Exposto para testes. */
export function normalizeContest(
  data: Record<string, unknown>,
  _lotteryId: LotteryId,
): ContestResult {
  const dezenas = firstNumbers(data.listaDezenas, data.dezenas, data.numeros, data.dezenasOrdemSorteio)
  const dezenas2 = firstNumbers(data.listaDezenasSegundoSorteio)
  const trevos = firstNumbers(data.trevosSorteados, data.listaTrevos, data.trevos)

  return {
    concurso: Number(data.numero ?? data.concurso ?? 0),
    data: String(data.dataApuracao ?? data.data ?? ''),
    dezenas,
    dezenas2: dezenas2.length ? dezenas2 : undefined,
    trevos: trevos.length ? trevos : undefined,
    timeCoracao: data.nomeTimeCoracaoSorteado
      ? String(data.nomeTimeCoracaoSorteado)
      : data.timeCoracao
        ? String(data.timeCoracao)
        : undefined,
    mesSorte: data.nomeMesSorte
      ? String(data.nomeMesSorte)
      : data.mesSorte
        ? String(data.mesSorte)
        : undefined,
    acumulado: Boolean(data.acumulado ?? data.acumulou),
    valorEstimadoProximoConcurso: Number(
      data.valorEstimadoProximoConcurso ?? data.valorAcumuladoProximoConcurso ?? 0,
    ),
    valorArrecadado: Number(data.valorArrecadado ?? 0),
    listaRateioPremio: normalizeRateio(data),
    dataProximoConcurso: data.dataProximoConcurso ? String(data.dataProximoConcurso) : undefined,
    numeroConcursoProximo: data.numeroConcursoProximo
      ? Number(data.numeroConcursoProximo)
      : data.proximoConcurso
        ? Number(data.proximoConcurso)
        : undefined,
  }
}

/**
 * Valida dezenas de um sorteio: quantidade, intervalo e (quando aplicável) unicidade.
 * Super Sete: dígitos 0–9 por coluna — repetição entre colunas é válida.
 */
export function assertValidDrawNumbers(
  lotteryId: LotteryId,
  nums: number[],
  label: string,
): void {
  const cfg = LOTTERIES[lotteryId]
  const expected = cfg.drawnCount
  const allowDup = lotteryId === 'supersete'
  if (nums.length < expected) {
    throw new ApiDataError(
      `${label}: esperava ${expected} dezenas, veio ${nums.length}`,
      'invalid',
    )
  }
  if (lotteryId === 'supersete' && nums.length !== expected) {
    throw new ApiDataError(
      `${label}: Super Sete exige exatamente ${expected} colunas, veio ${nums.length}`,
      'invalid',
    )
  }
  const seen = new Set<number>()
  for (const n of nums) {
    if (!Number.isInteger(n) || n < cfg.min || n > cfg.max) {
      throw new ApiDataError(
        `${label}: número fora do intervalo ${cfg.min}–${cfg.max} (${n})`,
        'invalid',
      )
    }
    if (!allowDup) {
      if (seen.has(n)) {
        throw new ApiDataError(`${label}: dezena duplicada (${n})`, 'invalid')
      }
      seen.add(n)
    }
  }
}

/**
 * Rejeita concurso vazio / inválido.
 * Não inventa dezenas nem campos especiais ausentes.
 */
export function assertValidContest(lotteryId: LotteryId, contest: ContestResult): void {
  if (!Number.isFinite(contest.concurso) || contest.concurso < 1) {
    throw new ApiDataError(
      `Concurso inválido (${contest.concurso || 0}) — resposta da API descartada`,
      'invalid',
    )
  }
  if (!contest.dezenas.length) {
    throw new ApiDataError(
      `Concurso ${contest.concurso} sem dezenas — resposta da API descartada`,
      'empty',
    )
  }

  const drawLabel = `Concurso ${contest.concurso}`
  assertValidDrawNumbers(lotteryId, contest.dezenas, drawLabel)

  if (lotteryId === 'duplasena') {
    if (!contest.dezenas2?.length) {
      throw new ApiDataError(
        `Dupla Sena ${contest.concurso}: 2º sorteio ausente — resultado incompleto descartado`,
        'incomplete',
      )
    }
    assertValidDrawNumbers(
      lotteryId,
      contest.dezenas2,
      `Dupla Sena ${contest.concurso} · 2º sorteio`,
    )
  }

  if (lotteryId === 'maismilionaria') {
    if (!contest.trevos?.length) {
      throw new ApiDataError(
        `+Milionária ${contest.concurso}: trevos ausentes — resultado incompleto descartado`,
        'incomplete',
      )
    }
    const trevos = contest.trevos
    if (trevos.length !== 2) {
      throw new ApiDataError(
        `+Milionária ${contest.concurso}: esperava 2 trevos, veio ${trevos.length}`,
        'invalid',
      )
    }
    const seen = new Set<number>()
    for (const t of trevos) {
      if (!Number.isInteger(t) || t < 1 || t > 6) {
        throw new ApiDataError(
          `+Milionária ${contest.concurso}: trevo fora de 1–6 (${t})`,
          'invalid',
        )
      }
      if (seen.has(t)) {
        throw new ApiDataError(
          `+Milionária ${contest.concurso}: trevo duplicado (${t})`,
          'invalid',
        )
      }
      seen.add(t)
    }
  }

  // Extras: se vierem, validar; se faltarem, não inventar (Time/Mês podem faltar em espelhos)
  if (lotteryId === 'timemania' && contest.timeCoracao != null) {
    if (!String(contest.timeCoracao).trim()) {
      throw new ApiDataError(
        `Timemania ${contest.concurso}: Time do Coração vazio`,
        'invalid',
      )
    }
  }
  if (lotteryId === 'diadesorte' && contest.mesSorte != null) {
    if (!String(contest.mesSorte).trim()) {
      throw new ApiDataError(
        `Dia de Sorte ${contest.concurso}: Mês da Sorte vazio`,
        'invalid',
      )
    }
  }
}

type FetchAttempt = { url: string; source: Exclude<ApiSource, 'cache'> }

async function fetchJson(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<Record<string, unknown>> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) throw new ApiDataError(`Falha ao buscar: ${res.status}`, 'network')
    const text = await res.text()
    if (!text?.trim()) throw new ApiDataError('Resposta HTTP vazia', 'empty')
    try {
      return JSON.parse(text) as Record<string, unknown>
    } catch {
      throw new ApiDataError('Resposta HTTP não é JSON válido', 'invalid')
    }
  } catch (e) {
    if (e instanceof ApiDataError) throw e
    if (e instanceof DOMException && e.name === 'AbortError') {
      throw new ApiDataError('Timeout na consulta à API', 'network')
    }
    throw new ApiDataError(e instanceof Error ? e.message : 'Falha de rede', 'network')
  } finally {
    clearTimeout(timer)
  }
}

function buildAttempts(slug: string, concurso?: number): FetchAttempt[] {
  return [
    {
      source: 'dev-proxy',
      url: concurso != null ? `/api-caixa/${slug}/${concurso}` : `/api-caixa/${slug}`,
    },
    {
      source: 'caixa',
      url:
        concurso != null
          ? `https://servicebus2.caixa.gov.br/portaldeloterias/api/${slug}/${concurso}`
          : `https://servicebus2.caixa.gov.br/portaldeloterias/api/${slug}`,
    },
    {
      source: 'mirror',
      url:
        concurso != null
          ? `https://loteriascaixa-api.herokuapp.com/api/${slug}/${concurso}`
          : `https://loteriascaixa-api.herokuapp.com/api/${slug}/latest`,
    },
  ]
}

export type CascadeResult = {
  data: ContestResult
  source: Exclude<ApiSource, 'cache'>
  /** Fontes tentadas antes do sucesso (para diagnóstico). */
  attempted: ApiSource[]
}

async function fetchLotteryJson(
  slug: string,
  lotteryId: LotteryId,
  concurso?: number,
): Promise<CascadeResult> {
  const attempts = buildAttempts(slug, concurso)
  const attempted: ApiSource[] = []
  let lastErr: unknown
  for (const attempt of attempts) {
    attempted.push(attempt.source)
    try {
      const raw = await fetchJson(attempt.url)
      const normalized = normalizeContest(raw, lotteryId)
      assertValidContest(lotteryId, normalized)
      return { data: normalized, source: attempt.source, attempted }
    } catch (e) {
      lastErr = e
      // inválido/incompleto desta fonte: tenta a próxima (não inventa)
    }
  }
  if (lastErr instanceof ApiDataError) throw lastErr
  throw new ApiDataError(
    lastErr instanceof Error ? lastErr.message : 'Falha ao buscar loteria em todas as fontes',
    'network',
  )
}

export type FetchOptions = {
  /** Ignora soft TTL e busca na rede. */
  force?: boolean
}

async function resolveWithFallback(
  lotteryId: LotteryId,
  key: string,
  network: () => Promise<CascadeResult>,
  asLatest: boolean,
  force: boolean,
): Promise<ContestResult> {
  if (!force) {
    const mem = fromMemory(key)
    if (mem) return mem
  } else {
    memory.delete(key)
  }

  try {
    const { data, source } = await network()
    return rememberLive(lotteryId, data, source, asLatest)
  } catch (err) {
    const persisted = fromPersist(key)
    if (persisted) return persisted
    if (!force) {
      const mem = memory.get(key)
      if (mem) {
        return attachMeta(mem.data, {
          networkSource: mem.networkSource,
          fromCache: true,
          fetchedAt: mem.at,
          freshness: 'stale',
        })
      }
    }
    throw err
  }
}

export async function fetchLatest(
  lotteryId: LotteryId,
  opts: FetchOptions = {},
): Promise<ContestResult> {
  const slug = LOTTERIES[lotteryId].apiSlug
  const key = latestKey(lotteryId)
  return resolveWithFallback(
    lotteryId,
    key,
    () => fetchLotteryJson(slug, lotteryId),
    true,
    !!opts.force,
  )
}

export async function fetchContest(
  lotteryId: LotteryId,
  concurso: number,
  opts: FetchOptions = {},
): Promise<ContestResult> {
  if (!Number.isFinite(concurso) || concurso < 1) {
    throw new ApiDataError(`Número de concurso inválido: ${concurso}`, 'invalid')
  }
  const slug = LOTTERIES[lotteryId].apiSlug
  const key = contestKey(lotteryId, concurso)
  return resolveWithFallback(
    lotteryId,
    key,
    () => fetchLotteryJson(slug, lotteryId, concurso),
    false,
    !!opts.force,
  )
}

export type HistoryFetchResult = {
  contests: ContestResult[]
  meta: HistoryMeta
}

/** Remove concursos duplicados (mantém a 1ª ocorrência — preferir mais recente). */
export function dedupeContests(list: ContestResult[]): ContestResult[] {
  const map = new Map<number, ContestResult>()
  for (const c of list) {
    if (!Number.isFinite(c.concurso)) continue
    if (!map.has(c.concurso)) map.set(c.concurso, c)
  }
  return [...map.values()].sort((a, b) => b.concurso - a.concurso)
}

/**
 * Histórico com meta de completude — App deve avisar se `incomplete`.
 */
export async function fetchHistoryDetailed(
  lotteryId: LotteryId,
  count = 50,
  opts: FetchOptions = {},
): Promise<HistoryFetchResult> {
  const key = `h:${lotteryId}:${count}`
  if (!opts.force) {
    const hit = historyMemory.get(key)
    if (hit && Date.now() - hit.at < MEMORY_TTL_MS) {
      lastHistoryMeta = {
        ...hit.meta,
        fromCache: true,
        freshness: computeFreshness(hit.at, true),
        fetchedAt: hit.at,
      }
      return { contests: hit.data, meta: lastHistoryMeta }
    }
  }

  const latest = await fetchLatest(lotteryId, opts)
  const results: ContestResult[] = [latest]
  const sources = new Set<ApiSource>()
  if (latest.meta?.networkSource) sources.add(latest.meta.networkSource)
  else if (latest.meta?.source && latest.meta.source !== 'cache') sources.add(latest.meta.source)

  const start = latest.concurso - 1
  const end = Math.max(1, latest.concurso - count + 1)
  let failedFetches = 0

  const batchSize = 6
  for (let c = start; c >= end; c -= batchSize) {
    const batch: Promise<ContestResult | null>[] = []
    for (let i = 0; i < batchSize && c - i >= end; i++) {
      batch.push(
        fetchContest(lotteryId, c - i)
          .then((item) => {
            const s = item.meta?.networkSource ?? item.meta?.source
            if (s && s !== 'cache') sources.add(s)
            return item
          })
          .catch(() => {
            failedFetches += 1
            return null
          }),
      )
    }
    const part = await Promise.all(batch)
    for (const item of part) {
      if (item) results.push(item)
    }
    await new Promise((r) => setTimeout(r, 120))
  }

  const deduped = dedupeContests(results)
  const received = deduped.length
  const incomplete = received < Math.min(count, latest.concurso) * 0.6 || received < 8
  const usedMirror = [...sources].includes('mirror')
  const onlyCache = [...sources].length === 0 && !!latest.meta?.fromCache

  const warnings: string[] = []
  if (incomplete) {
    warnings.push(
      `Histórico incompleto: ${received}/${count} concursos` +
        (failedFetches ? ` (${failedFetches} falha(s))` : '') +
        ' — estatísticas podem ficar frágeis',
    )
  }
  if (usedMirror) {
    warnings.push('Parte dos dados veio de espelho terceiro (pode atrasar vs Caixa)')
  }
  if (onlyCache || latest.meta?.freshness === 'stale') {
    warnings.push('Dados de cache — confirme atualização quando a rede estiver disponível')
  }

  const freshness: DataFreshness = incomplete
    ? 'incomplete'
    : latest.meta?.freshness === 'stale' || usedMirror
      ? 'stale'
      : 'updated'

  const meta: HistoryMeta = {
    lotteryId,
    requested: count,
    received,
    incomplete,
    failedFetches,
    sources: [...sources],
    fetchedAt: Date.now(),
    fromCache: !!latest.meta?.fromCache,
    freshness,
    warning: warnings.length ? warnings.join(' · ') : undefined,
  }

  historyMemory.set(key, { at: meta.fetchedAt, data: deduped, meta })
  lastHistoryMeta = meta
  return { contests: deduped, meta }
}

/** Compat: retorna só a lista; use `getLastHistoryMeta()` ou `fetchHistoryDetailed`. */
export async function fetchHistory(lotteryId: LotteryId, count = 50): Promise<ContestResult[]> {
  const { contests } = await fetchHistoryDetailed(lotteryId, count)
  return contests
}

export function calcFrequencies(
  history: ContestResult[],
  min: number,
  max: number,
): FrequencyStat[] {
  const counts = new Map<number, number>()
  for (let n = min; n <= max; n++) counts.set(n, 0)

  let draws = 0
  for (const contest of dedupeContests(history)) {
    const drawSets = [contest.dezenas, contest.dezenas2].filter(
      (arr): arr is number[] => Array.isArray(arr) && arr.length > 0,
    )
    for (const nums of drawSets) {
      draws++
      for (const n of nums) {
        if (n >= min && n <= max) counts.set(n, (counts.get(n) ?? 0) + 1)
      }
    }
  }

  const stats: FrequencyStat[] = []
  for (let n = min; n <= max; n++) {
    const count = counts.get(n) ?? 0
    stats.push({
      number: n,
      count,
      percent: draws ? (count / draws) * 100 : 0,
    })
  }

  return stats.sort((a, b) => b.count - a.count || a.number - b.number)
}
