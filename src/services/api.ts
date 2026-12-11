import { LOTTERIES } from '../data/lotteries'
import type { ContestResult, FrequencyStat, LotteryId } from '../types/lottery'

const cache = new Map<string, { at: number; data: ContestResult }>()
const historyCache = new Map<string, { at: number; data: ContestResult[] }>()
const TTL = 5 * 60 * 1000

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
  // API heroku: premiacoes[{ descricao, ganhadores, valorPremio }]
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

function normalize(data: Record<string, unknown>, _lotteryId: LotteryId): ContestResult {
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
    mesSorte: data.nomeMesSorte ? String(data.nomeMesSorte) : undefined,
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

async function fetchJson(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Falha ao buscar: ${res.status}`)
  return (await res.json()) as Record<string, unknown>
}

async function fetchLotteryJson(slug: string, concurso?: number): Promise<Record<string, unknown>> {
  const paths = [
    concurso != null ? `/api-caixa/${slug}/${concurso}` : `/api-caixa/${slug}`,
    concurso != null
      ? `https://servicebus2.caixa.gov.br/portaldeloterias/api/${slug}/${concurso}`
      : `https://servicebus2.caixa.gov.br/portaldeloterias/api/${slug}`,
    concurso != null
      ? `https://loteriascaixa-api.herokuapp.com/api/${slug}/${concurso}`
      : `https://loteriascaixa-api.herokuapp.com/api/${slug}/latest`,
  ]
  let lastErr: unknown
  for (const url of paths) {
    try {
      return await fetchJson(url)
    } catch (e) {
      lastErr = e
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Falha ao buscar loteria')
}

export async function fetchLatest(lotteryId: LotteryId): Promise<ContestResult> {
  const key = `latest:${lotteryId}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.data

  const slug = LOTTERIES[lotteryId].apiSlug
  const data = await fetchLotteryJson(slug)
  const normalized = normalize(data, lotteryId)
  cache.set(key, { at: Date.now(), data: normalized })
  return normalized
}

export async function fetchContest(lotteryId: LotteryId, concurso: number): Promise<ContestResult> {
  const key = `c:${lotteryId}:${concurso}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.data

  const slug = LOTTERIES[lotteryId].apiSlug
  const data = await fetchLotteryJson(slug, concurso)
  const normalized = normalize(data, lotteryId)
  cache.set(key, { at: Date.now(), data: normalized })
  return normalized
}

export async function fetchHistory(lotteryId: LotteryId, count = 50): Promise<ContestResult[]> {
  const key = `h:${lotteryId}:${count}`
  const hit = historyCache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.data

  const latest = await fetchLatest(lotteryId)
  const results: ContestResult[] = [latest]
  const start = latest.concurso - 1
  const end = Math.max(1, latest.concurso - count + 1)

  const batchSize = 6
  for (let c = start; c >= end; c -= batchSize) {
    const batch: Promise<ContestResult | null>[] = []
    for (let i = 0; i < batchSize && c - i >= end; i++) {
      batch.push(fetchContest(lotteryId, c - i).catch(() => null))
    }
    const part = await Promise.all(batch)
    for (const item of part) {
      if (item) results.push(item)
    }
    // evita martelar a API da Caixa
    await new Promise((r) => setTimeout(r, 120))
  }

  results.sort((a, b) => b.concurso - a.concurso)
  historyCache.set(key, { at: Date.now(), data: results })
  return results
}

export function calcFrequencies(
  history: ContestResult[],
  min: number,
  max: number,
): FrequencyStat[] {
  const counts = new Map<number, number>()
  for (let n = min; n <= max; n++) counts.set(n, 0)

  let draws = 0
  for (const contest of history) {
    const nums = contest.dezenas
    if (!nums.length) continue
    draws++
    for (const n of nums) {
      if (n >= min && n <= max) counts.set(n, (counts.get(n) ?? 0) + 1)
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
