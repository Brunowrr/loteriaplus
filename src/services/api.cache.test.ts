import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LotteryId } from '../types/lottery'
import {
  clearPersistedApiCache,
  computeFreshness,
  dedupeContests,
  describeContestFreshness,
  fetchContest,
  fetchLatest,
  formatFreshnessLabel,
  invalidateMemoryCache,
  MEMORY_TTL_MS,
  normalizeContest,
  peekCachedLatest,
  STALE_AFTER_MS,
} from './api'

function megaPayload(concurso = 2900) {
  return {
    numero: concurso,
    listaDezenas: ['01', '02', '03', '04', '05', '06'],
    dataApuracao: '01/01/2026',
    acumulado: false,
  }
}

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response)
}

describe('freshness helpers', () => {
  it('cache nunca é updated; rede recente é updated', () => {
    const now = Date.now()
    expect(computeFreshness(now, false, now)).toBe('updated')
    expect(computeFreshness(now, true, now)).toBe('stale')
    expect(computeFreshness(now - STALE_AFTER_MS - 1, false, now)).toBe('stale')
    expect(formatFreshnessLabel('unavailable')).toBe('Indisponível')
    expect(formatFreshnessLabel('incomplete')).toBe('Incompleto')
  })

  it('describeContestFreshness diferencia consulta e sorteio', () => {
    const c = normalizeContest(megaPayload(10), 'megasena')
    c.meta = {
      source: 'caixa',
      networkSource: 'caixa',
      fetchedAt: Date.now(),
      queriedAt: Date.now(),
      fromCache: false,
      freshness: 'updated',
    }
    const text = describeContestFreshness(c)
    expect(text).toMatch(/Atualizado/)
    expect(text).toMatch(/Caixa/)
    expect(text).toMatch(/sorteio/)
  })

  it('dedupeContests remove duplicados', () => {
    const a = normalizeContest(megaPayload(5), 'megasena')
    const b = normalizeContest(megaPayload(5), 'megasena')
    const c = normalizeContest(megaPayload(4), 'megasena')
    expect(dedupeContests([a, b, c])).toHaveLength(2)
  })
})

describe('cascata + cache persistente', () => {
  beforeEach(() => {
    const store: Record<string, string> = {}
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v
      },
      removeItem: (k: string) => {
        delete store[k]
      },
    })
    clearPersistedApiCache()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearPersistedApiCache()
  })

  it('usa Caixa quando proxy falha e espelho não é necessário', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/api-caixa/')) {
        return jsonResponse({}, 500)
      }
      if (String(url).includes('portaldeloterias')) {
        return jsonResponse(megaPayload(3001))
      }
      return jsonResponse({}, 500)
    })
    vi.stubGlobal('fetch', fetchMock)

    const latest = await fetchLatest('megasena', { force: true })
    expect(latest.concurso).toBe(3001)
    expect(latest.meta?.fromCache).toBe(false)
    expect(latest.meta?.freshness).toBe('updated')
    expect(latest.meta?.networkSource ?? latest.meta?.source).toBe('caixa')
  })

  it('fallback mirror quando Caixa e proxy falham — origem mirror', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('herokuapp')) {
        return jsonResponse(megaPayload(3002))
      }
      return jsonResponse({}, 503)
    })
    vi.stubGlobal('fetch', fetchMock)

    const latest = await fetchLatest('megasena', { force: true })
    expect(latest.concurso).toBe(3002)
    expect(latest.meta?.networkSource).toBe('mirror')
    expect(latest.meta?.freshness).toBe('updated')
  })

  it('todas as fontes indisponíveis sem cache → erro', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({}, 503)))
    await expect(fetchLatest('megasena', { force: true })).rejects.toThrow()
  })

  it('timeout / AbortError é tratado como falha de rede', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('Aborted', 'AbortError')
      }),
    )
    await expect(fetchLatest('megasena', { force: true })).rejects.toThrow(
      /Timeout|rede|Falha|indispon|cache/i,
    )
  })

  it('preserva cache validado após falha de rede', async () => {
    let mode: 'ok' | 'down' = 'ok'
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (mode === 'down') return jsonResponse({}, 503)
        if (String(url).includes('portaldeloterias') || String(url).includes('herokuapp')) {
          return jsonResponse(megaPayload(3010))
        }
        return jsonResponse({}, 500)
      }),
    )

    const first = await fetchLatest('megasena', { force: true })
    expect(first.concurso).toBe(3010)
    invalidateMemoryCache('megasena')
    mode = 'down'

    const second = await fetchLatest('megasena', { force: true })
    expect(second.concurso).toBe(3010)
    expect(second.meta?.fromCache).toBe(true)
    expect(second.meta?.freshness).toBe('stale')
    expect(peekCachedLatest('megasena')?.concurso).toBe(3010)
  })

  it('cache em memória dentro do TTL evita nova rede', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(megaPayload(3020)))
    // force first via caixa path — make proxy fail so only one success path counted loosely
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/api-caixa/')) return jsonResponse({}, 500)
        return jsonResponse(megaPayload(3020))
      }),
    )

    await fetchLatest('megasena', { force: true })
    const callsAfterFirst = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.length
    await fetchLatest('megasena')
    const callsAfterSecond = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.length
    expect(callsAfterSecond).toBe(callsAfterFirst)
    expect(MEMORY_TTL_MS).toBeGreaterThan(0)
    void fetchMock
  })

  it('force ignora soft cache e consulta rede', async () => {
    let concurso = 3030
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/api-caixa/')) return jsonResponse({}, 500)
        return jsonResponse(megaPayload(concurso))
      }),
    )
    await fetchLatest('megasena', { force: true })
    concurso = 3031
    const again = await fetchLatest('megasena', { force: true })
    expect(again.concurso).toBe(3031)
  })

  it('resultado inválido de uma fonte não vira oficial; tenta próxima', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/api-caixa/')) {
          return jsonResponse({ numero: 1, listaDezenas: [] })
        }
        if (String(url).includes('portaldeloterias')) {
          return jsonResponse(megaPayload(3040))
        }
        return jsonResponse({}, 500)
      }),
    )
    const c = await fetchLatest('megasena', { force: true })
    expect(c.concurso).toBe(3040)
  })

  it('Dupla incompleta na fonte é rejeitada na cascata', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          numero: 100,
          listaDezenas: ['01', '02', '03', '04', '05', '06'],
          // sem listaDezenasSegundoSorteio
        }),
      ),
    )
    await expect(fetchLatest('duplasena', { force: true })).rejects.toThrow(/2º sorteio/)
  })

  it('fetchContest por número + peek após persist', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/api-caixa/')) return jsonResponse({}, 500)
        return jsonResponse(megaPayload(3055))
      }),
    )
    const c = await fetchContest('megasena', 3055, { force: true })
    expect(c.concurso).toBe(3055)
    invalidateMemoryCache()
    expect(peekCachedLatest('megasena')).toBeNull()
    // concurso específico ainda no persist
    const again = await fetchContest('megasena', 3055, { force: true })
    // rede down? force still tries network first — stub still ok
    expect(again.concurso).toBe(3055)
  })

  it('nove modalidades: payload mínimo válido passa na normalização+assert via fetch', async () => {
    const payloads: Record<LotteryId, Record<string, unknown>> = {
      megasena: megaPayload(1),
      lotofacil: {
        numero: 1,
        listaDezenas: Array.from({ length: 15 }, (_, i) => String(i + 1).padStart(2, '0')),
      },
      quina: {
        numero: 1,
        listaDezenas: ['01', '02', '03', '04', '05'],
      },
      lotomania: {
        numero: 1,
        listaDezenas: Array.from({ length: 20 }, (_, i) => String(i).padStart(2, '0')),
      },
      timemania: {
        numero: 1,
        listaDezenas: ['01', '02', '03', '04', '05', '06', '07'],
        nomeTimeCoracaoSorteado: 'Flamengo',
      },
      diadesorte: {
        numero: 1,
        listaDezenas: ['01', '02', '03', '04', '05', '06', '07'],
        nomeMesSorte: 'Janeiro',
      },
      duplasena: {
        numero: 1,
        listaDezenas: ['01', '02', '03', '04', '05', '06'],
        listaDezenasSegundoSorteio: ['07', '08', '09', '10', '11', '12'],
      },
      supersete: {
        numero: 1,
        listaDezenas: ['1', '2', '3', '4', '5', '6', '7'],
      },
      maismilionaria: {
        numero: 1,
        listaDezenas: ['01', '02', '03', '04', '05', '06'],
        trevosSorteados: ['1', '2'],
      },
    }

    for (const id of Object.keys(payloads) as LotteryId[]) {
      clearPersistedApiCache()
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          if (String(url).includes('/api-caixa/')) return jsonResponse({}, 500)
          return jsonResponse(payloads[id])
        }),
      )
      const c = await fetchLatest(id, { force: true })
      expect(c.concurso).toBe(1)
      expect(c.meta?.freshness).toBe('updated')
    }
  })
})
