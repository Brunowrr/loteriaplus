import { useEffect, useMemo, useRef, useState } from 'react'
import { LOTTERIES } from '../data/lotteries'
import { formatBRL, ticketUnitPrice } from '../data/pricing'
import { compareGroupToResult, minPrizeHits } from '../services/checker'
import { getRefineProfile } from '../services/refineRules'
import { padNumber } from '../services/math'
import type { BankrollSettings, PerformanceEntry } from '../services/storage'
import {
  messageClearAllGames,
  messageRemoveGame,
  messageRemoveGroup,
} from '../services/storage'
import { copyText, formatGamesText, printGamesSheet } from '../services/volante'
import { Ball } from './Ball'
import { BankrollPanel } from './BankrollPanel'
import { PerformancePanel } from './PerformancePanel'
import type { GeneratedGame, LotteryId } from '../types/lottery'

type Props = {
  games: GeneratedGame[]
  onCheck: (game: GeneratedGame) => void
  onCheckBatch: (games: GeneratedGame[], concurso?: number) => void
  onCheckAll: () => void
  onRetarget: (ids: string[], contestNumber: number) => void
  onRefine: (games: GeneratedGame[]) => void
  onRemove: (id: string) => void
  onRemoveGames: (ids: string[]) => void
  onClear: () => void
  onExport: () => void
  onImport: (raw: string, mode: 'merge' | 'replace') => void
  onPurchase: (ids: string[], purchased: boolean) => void
  onNotify: (msg: string) => void
  bankroll: BankrollSettings
  onBankrollChange: (next: BankrollSettings) => void
  performance: PerformanceEntry[]
  onClearPerformance: () => void
  checking?: boolean
}

/** Grupo = mesma loteria + mesmo concurso (várias gerações entram no mesmo lugar). */
type ContestGroup = {
  key: string
  lotteryId: LotteryId
  contest?: number
  games: GeneratedGame[]
  createdAt: string
  updatedAt: string
  dayLabel: string
  timeLabel: string
  totalCost: number
  pick: number
  generationCount: number
}

function dayLabelOf(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10)
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function timeLabelOf(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function groupKeyOf(g: GeneratedGame) {
  if (g.targetContest != null) return `${g.lotteryId}:c${g.targetContest}`
  // sem concurso: agrupa pelo dia para não misturar semanas
  return `${g.lotteryId}:d${g.createdAt.slice(0, 10)}`
}

function buildGroups(games: GeneratedGame[]): ContestGroup[] {
  const map = new Map<string, GeneratedGame[]>()
  for (const g of games) {
    const key = groupKeyOf(g)
    const list = map.get(key)
    if (list) list.push(g)
    else map.set(key, [g])
  }

  const groups: ContestGroup[] = []
  for (const [key, list] of map) {
    const sorted = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    const head = sorted[0]
    const last = sorted[sorted.length - 1]
    const pick = Math.max(...sorted.map((g) => g.numbers.length))
    const totalCost = sorted.reduce(
      (s, g) => s + ticketUnitPrice(g.lotteryId, g.numbers.length),
      0,
    )
    const genIds = new Set(sorted.map((g) => g.batchId ?? g.createdAt.slice(0, 16)))
    groups.push({
      key,
      lotteryId: head.lotteryId,
      contest: head.targetContest,
      games: sorted,
      createdAt: head.createdAt,
      updatedAt: last.createdAt,
      dayLabel: dayLabelOf(last.createdAt),
      timeLabel: timeLabelOf(last.createdAt),
      totalCost,
      pick,
      generationCount: genIds.size,
    })
  }

  // mais recente primeiro (última inclusão no grupo)
  return groups.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

function extrasOf(g: GeneratedGame): string[] {
  const extras: string[] = []
  if (g.lotteryId === 'timemania' && g.extra?.team) extras.push(g.extra.team)
  if (g.lotteryId === 'diadesorte' && g.extra?.month) extras.push(g.extra.month)
  if (g.lotteryId === 'maismilionaria' && g.extra?.clovers?.length) {
    extras.push(`Trevos ${g.extra.clovers.join('-')}`)
  }
  return extras
}

function badgeOf(g: GeneratedGame) {
  if (!g.checked) return { cls: 'wait', text: 'Aguardando' }
  if (g.prized) return { cls: 'ok', text: g.prizeLabel?.split(' · ')[0] ?? `${g.hits} pts` }
  if ((g.hits ?? 0) > 0) {
    const miss =
      g.missedBy != null && g.missedBy > 0 ? ` · faltaram ${g.missedBy}` : ''
    return { cls: 'near', text: `${g.hits} pts${miss}` }
  }
  return { cls: 'miss', text: 'Sem acerto' }
}

function numsPreview(g: GeneratedGame, zeroPad: boolean) {
  return g.numbers.map((n) => padNumber(n, zeroPad)).join(' · ')
}

export function SavedGames({
  games,
  onCheck,
  onCheckBatch,
  onCheckAll,
  onRetarget,
  onRefine,
  onRemove,
  onRemoveGames,
  onClear,
  onExport,
  onImport,
  onPurchase,
  onNotify,
  bankroll,
  onBankrollChange,
  performance,
  onClearPerformance,
  checking,
}: Props) {
  const [filterLottery, setFilterLottery] = useState<LotteryId | 'all'>('all')
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'checked' | 'prized'>(
    'all',
  )
  const [filterContest, setFilterContest] = useState('')
  const [filterPeriod, setFilterPeriod] = useState<'all' | '7d' | '30d' | '90d'>('all')
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [editContest, setEditContest] = useState<Record<string, string>>({})
  const [showPerf, setShowPerf] = useState(false)
  const [showBank, setShowBank] = useState(
    () => typeof window === 'undefined' || !window.matchMedia('(max-width: 720px)').matches,
  )
  const fileRef = useRef<HTMLInputElement>(null)
  /** Conteúdo do arquivo aguardando escolha Substituir / Mesclar / Cancelar */
  const [pendingRestore, setPendingRestore] = useState<string | null>(null)

  const filteredGames = useMemo(() => {
    const contestQ = filterContest.trim()
    const now = Date.now()
    const periodMs =
      filterPeriod === '7d'
        ? 7 * 864e5
        : filterPeriod === '30d'
          ? 30 * 864e5
          : filterPeriod === '90d'
            ? 90 * 864e5
            : null

    return games.filter((g) => {
      if (filterLottery !== 'all' && g.lotteryId !== filterLottery) return false
      if (filterStatus === 'pending' && g.checked) return false
      if (filterStatus === 'checked' && !g.checked) return false
      if (filterStatus === 'prized' && !(g.checked && g.prized)) return false
      if (contestQ) {
        const c = g.targetContest != null ? String(g.targetContest) : ''
        const m = g.matchedContest != null ? String(g.matchedContest) : ''
        if (!c.includes(contestQ) && !m.includes(contestQ)) return false
      }
      if (periodMs != null) {
        const t = Date.parse(g.createdAt)
        if (!Number.isFinite(t) || now - t > periodMs) return false
      }
      return true
    })
  }, [games, filterLottery, filterStatus, filterContest, filterPeriod])

  const groups = useMemo(() => buildGroups(filteredGames), [filteredGames])

  const lotteryIds = useMemo(() => {
    const ids = new Set(games.map((g) => g.lotteryId))
    return (Object.keys(LOTTERIES) as LotteryId[]).filter((id) => ids.has(id))
  }, [games])

  const flatLots = useMemo(() => {
    const visible =
      filterLottery === 'all' ? groups : groups.filter((g) => g.lotteryId === filterLottery)

    return (filterLottery === 'all' ? lotteryIds : [filterLottery]).flatMap((lotteryId) => {
      const list = visible.filter((g) => g.lotteryId === lotteryId)
      if (!list.length) return []
      const cfg = LOTTERIES[lotteryId]
      // Atual = concurso mais alto; se empatar/sem, o atualizado por último
      const currentKey = [...list].sort((a, b) => {
        const ca = a.contest ?? -1
        const cb = b.contest ?? -1
        if (cb !== ca) return cb - ca
        return b.updatedAt.localeCompare(a.updatedAt)
      })[0]?.key

      return [
        {
          lotteryId,
          cfg,
          totalCost: list.reduce((s, g) => s + g.totalCost, 0),
          totalGames: list.reduce((s, g) => s + g.games.length, 0),
          groups: list.map((g) => ({ ...g, isCurrent: g.key === currentKey })),
        },
      ]
    })
  }, [groups, lotteryIds, filterLottery])

  useEffect(() => {
    const currentId =
      flatLots.flatMap((l) => l.groups).find((g) => g.isCurrent)?.key ??
      flatLots[0]?.groups[0]?.key ??
      null
    setOpenKey(currentId)
  }, [filterLottery, games.length, flatLots[0]?.groups.find((g) => g.isCurrent)?.key])

  function toggle(key: string) {
    setOpenKey((cur) => (cur === key ? null : key))
  }

  return (
    <div className="section panel saved-games">
      <div className="section-head">
        <div>
          <h3>Meus jogos</h3>
          <p>Organizado por concurso · novas gerações entram no mesmo grupo</p>
        </div>
        <div className="actions" style={{ marginTop: 0 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onExport}>
            Backup completo
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileRef.current?.click()}
          >
            Restaurar
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              const raw = await file.text()
              setPendingRestore(raw)
            }}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowBank((v) => !v)}
          >
            {showBank ? 'Ocultar banca' : 'Banca'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowPerf((v) => !v)}
          >
            {showPerf ? 'Ocultar desempenho' : 'Desempenho'}
          </button>
          <button type="button" className="btn btn-primary" onClick={onCheckAll} disabled={!games.length || checking}>
            {checking ? 'Conferindo…' : 'Conferir todos'}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={!games.length}
            onClick={() => {
              if (!window.confirm(messageClearAllGames(games.length))) return
              onClear()
            }}
          >
            Limpar
          </button>
        </div>
      </div>

      {pendingRestore && (
        <div className="restore-choice" role="dialog" aria-labelledby="restore-choice-title">
          <h4 id="restore-choice-title">Restaurar backup</h4>
          <p>
            Escolha uma ação. <strong>Cancelar</strong> não altera nenhum dado.
            Auth/login nunca é importado. Em falha, os dados anteriores são restaurados.
          </p>
          <div className="restore-choice-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                const raw = pendingRestore
                setPendingRestore(null)
                onImport(raw, 'replace')
              }}
            >
              Substituir
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                const raw = pendingRestore
                setPendingRestore(null)
                onImport(raw, 'merge')
              }}
            >
              Mesclar
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                setPendingRestore(null)
                onNotify('Restauração cancelada — nenhum dado foi alterado')
              }}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {showBank && (
        <BankrollPanel games={games} bankroll={bankroll} onChange={onBankrollChange} />
      )}

      {showPerf && (
        <PerformancePanel entries={performance} onClear={onClearPerformance} />
      )}

      <div className="saved-lottery-filters" role="tablist" aria-label="Filtrar loteria">
        <button
          type="button"
          className={`gerar-mode-chip ${filterLottery === 'all' ? 'is-on' : ''}`}
          onClick={() => {
            setFilterLottery('all')
            setOpenKey(null)
          }}
        >
          Todas
        </button>
        {lotteryIds.map((id) => (
          <button
            key={id}
            type="button"
            className={`gerar-mode-chip ${filterLottery === id ? 'is-on' : ''}`}
            style={
              filterLottery === id
                ? { background: LOTTERIES[id].color, color: '#0b1220' }
                : undefined
            }
            onClick={() => {
              setFilterLottery(id)
              setOpenKey(null)
            }}
          >
            {LOTTERIES[id].shortName || LOTTERIES[id].name}
          </button>
        ))}
      </div>

      <div className="saved-lottery-filters" role="tablist" aria-label="Filtrar status">
        {(
          [
            ['all', 'Todos'],
            ['pending', 'Pendentes'],
            ['checked', 'Conferidos'],
            ['prized', 'Premiados'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`gerar-mode-chip ${filterStatus === id ? 'is-on' : ''}`}
            onClick={() => setFilterStatus(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="saved-lottery-filters saved-extra-filters">
        <label className="saved-filter-field">
          Concurso
          <input
            type="search"
            inputMode="numeric"
            placeholder="nº"
            value={filterContest}
            onChange={(e) => setFilterContest(e.target.value)}
          />
        </label>
        <label className="saved-filter-field">
          Período
          <select
            value={filterPeriod}
            onChange={(e) => setFilterPeriod(e.target.value as typeof filterPeriod)}
          >
            <option value="all">Todos</option>
            <option value="7d">7 dias</option>
            <option value="30d">30 dias</option>
            <option value="90d">90 dias</option>
          </select>
        </label>
        <span className="muted saved-filter-count">
          {filteredGames.length}/{games.length} jogo(s)
        </span>
      </div>

      {!games.length ? (
        <div className="empty">Nenhum jogo salvo ainda.</div>
      ) : !filteredGames.length ? (
        <div className="empty">Nenhum jogo com estes filtros.</div>
      ) : (
        <div className="saved-lottery-stack">
          {flatLots.map((lot) => (
            <section
              key={lot.lotteryId}
              className="saved-lottery-block"
              style={{ ['--lot' as string]: lot.cfg.color }}
            >
              <header className="saved-lottery-head">
                <div className="saved-lottery-brand">
                  <span className="saved-lottery-dot" aria-hidden />
                  <div>
                    <h4>{lot.cfg.name}</h4>
                    <p>
                      {lot.groups.length} concurso{lot.groups.length > 1 ? 's' : ''} · {lot.totalGames}{' '}
                      jogo{lot.totalGames > 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
                <div className="saved-lottery-total">
                  <span>Total</span>
                  <strong>{formatBRL(lot.totalCost)}</strong>
                </div>
              </header>

              <div className="saved-batch-stack">
                {lot.groups.map((group) => {
                  const open = openKey === group.key
                  const prizedN = group.games.filter((g) => g.prized).length
                  const checked = group.games.every((g) => g.checked)
                  const purchasedAll = group.games.every((g) => g.purchased)
                  const purchasedSome = group.games.some((g) => g.purchased)
                  const matched = group.games.find((g) => g.matchedContest)?.matchedContest
                  const compare = checked ? compareGroupToResult(group.games) : null
                  const status = !checked
                    ? purchasedAll
                      ? { cls: 'wait', text: 'Comprado · aguarda' }
                      : { cls: 'wait', text: 'Gerado' }
                    : prizedN > 0
                      ? { cls: 'ok', text: `${prizedN} premiado${prizedN > 1 ? 's' : ''}` }
                      : compare?.missedBy != null && compare.missedBy > 0
                        ? { cls: 'near', text: `Faltaram ${compare.missedBy}` }
                        : { cls: 'miss', text: 'Sem faixa' }

                  const title =
                    group.contest != null ? `Concurso ${group.contest}` : 'Sem concurso definido'

                  return (
                    <article
                      key={group.key}
                      className={`saved-lot ${open ? 'is-open' : ''} ${group.isCurrent ? 'is-current' : ''}`}
                    >
                      <button
                        type="button"
                        className="saved-lot-head"
                        aria-expanded={open}
                        onClick={() => toggle(group.key)}
                      >
                        <div className={`saved-lot-mark ${group.isCurrent ? 'is-current' : ''}`}>
                          {group.isCurrent ? (
                            <span>Atual</span>
                          ) : group.contest != null ? (
                            <span className="saved-lot-mark-date">{group.contest}</span>
                          ) : (
                            <span className="saved-lot-mark-date">—</span>
                          )}
                        </div>

                        <div className="saved-lot-main">
                          <div className="saved-lot-title-row">
                            <h5>
                              {title}
                              <span>
                                {group.games.length} jogo{group.games.length > 1 ? 's' : ''}
                                {group.generationCount > 1
                                  ? ` · ${group.generationCount} gerações`
                                  : ''}
                              </span>
                            </h5>
                            <div className="saved-lot-badges">
                              {group.isCurrent && <span className="badge now">Atual</span>}
                              <span className={`badge ${status.cls}`}>{status.text}</span>
                            </div>
                          </div>

                          <div className="saved-checklist" aria-label="Status do lote">
                            <span className="is-on">Gerado</span>
                            <span className={purchasedSome ? 'is-on' : ''}>
                              {purchasedAll ? 'Comprado' : purchasedSome ? 'Parcial' : 'Comprado'}
                            </span>
                            <span className={checked ? 'is-on' : ''}>Conferido</span>
                          </div>

                          <div className="saved-lot-meta">
                            <span className="saved-lot-chip is-value">{formatBRL(group.totalCost)}</span>
                            <span className="saved-lot-chip">
                              {group.games.length}× cartela · {group.pick} dez.
                            </span>
                            <span className="saved-lot-chip">
                              Atualizado {group.dayLabel}
                              {group.timeLabel ? ` · ${group.timeLabel}` : ''}
                            </span>
                            {matched != null && (
                              <span className="saved-lot-chip">Conferido · {matched}</span>
                            )}
                            {compare && (
                              <span className="saved-lot-chip is-compare">{compare.summary}</span>
                            )}
                          </div>

                          {!open && (
                            <div className="saved-lot-preview">
                              {group.games.slice(0, 4).map((g, i) => (
                                <div key={g.id} className="saved-lot-preview-row">
                                  <span className="saved-lot-preview-tag">J{i + 1}</span>
                                  <span className="saved-lot-preview-nums">
                                    {numsPreview(g, lot.cfg.zeroPad)}
                                  </span>
                                </div>
                              ))}
                              {group.games.length > 4 && (
                                <div className="saved-lot-preview-more">
                                  +{group.games.length - 4} jogo(s)
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        <span className={`saved-lot-caret ${open ? 'is-open' : ''}`} aria-hidden />
                      </button>

                      {open && (
                        <div className="saved-lot-body">
                          <div className="saved-batch-games">
                            {group.games.map((g, idx) => {
                              const badge = badgeOf(g)
                              const extras = extrasOf(g)
                              return (
                                <div key={g.id} className="saved-game-row">
                                  <div className="saved-game-row-top">
                                    <span className="saved-game-index">Jogo {idx + 1}</span>
                                    <span className={`badge ${badge.cls}`}>
                                      {g.checked && g.matchedContest
                                        ? `${badge.text} · ${g.matchedContest}`
                                        : badge.text}
                                    </span>
                                    <span className="saved-game-price">
                                      {formatBRL(ticketUnitPrice(g.lotteryId, g.numbers.length))}
                                    </span>
                                  </div>
                                  <div className="game-meta" style={{ marginTop: 0 }}>
                                    Gerado em {dayLabelOf(g.createdAt)}
                                    {timeLabelOf(g.createdAt) ? ` · ${timeLabelOf(g.createdAt)}` : ''}
                                    {g.strategyTags?.length
                                      ? ` · origem: ${g.strategyTags.slice(0, 4).join(', ')}`
                                      : g.batchId
                                        ? ` · lote ${g.batchId.slice(0, 8)}`
                                        : ''}
                                    {g.checked && g.matchedContest != null
                                      ? ` · conferido no #${g.matchedContest}`
                                      : ''}
                                  </div>
                                  <div className="draw-balls saved-game-balls">
                                    {g.numbers.map((n, nIdx) => {
                                      const hit = g.hitNumbers?.includes(n)
                                      return (
                                        <Ball
                                          key={`${g.id}-${n}-${nIdx}`}
                                          number={n}
                                          zeroPad={lot.cfg.zeroPad}
                                          state={g.checked ? (hit ? 'hit' : 'miss') : 'selected'}
                                          color={lot.cfg.color}
                                          size="sm"
                                        />
                                      )
                                    })}
                                  </div>
                                  {(extras.length > 0 || g.prizeLabel || g.drawDetail) && (
                                    <div className="game-meta">
                                      {[...extras, g.prizeLabel, g.drawDetail]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </div>
                                  )}
                                  <div className="saved-game-actions">
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      onClick={async () => {
                                        const ok = await copyText(formatGamesText([g]))
                                        onNotify(ok ? 'Dezenas copiadas' : 'Falha ao copiar')
                                      }}
                                    >
                                      Copiar
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => onCheck(g)}
                                      disabled={checking}
                                    >
                                      Conferir
                                      {g.targetContest ? ` · ${g.targetContest}` : ''}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-danger btn-sm"
                                      onClick={() => {
                                        if (
                                          !window.confirm(
                                            messageRemoveGame(g, `Jogo ${idx + 1}`),
                                          )
                                        ) {
                                          return
                                        }
                                        onRemove(g.id)
                                      }}
                                    >
                                      Remover
                                    </button>
                                  </div>
                                </div>
                              )
                            })}
                          </div>

                          <div className="saved-retarget">
                            <label>
                              Concurso jogado
                              <input
                                type="number"
                                min={1}
                                value={
                                  editContest[group.key] ??
                                  (group.contest != null ? String(group.contest) : '')
                                }
                                onChange={(e) =>
                                  setEditContest((prev) => ({
                                    ...prev,
                                    [group.key]: e.target.value,
                                  }))
                                }
                                placeholder="ex.: 3848"
                              />
                            </label>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={checking}
                              onClick={() => {
                                const n = Number(editContest[group.key] ?? group.contest)
                                if (!Number.isFinite(n) || n < 1) return
                                onRetarget(
                                  group.games.map((g) => g.id),
                                  n,
                                )
                              }}
                            >
                              Remarcar
                            </button>
                          </div>

                          <div className="saved-mobile-primary">
                            <button
                              type="button"
                              className={`btn ${purchasedAll ? 'btn-secondary' : 'btn-primary'}`}
                              onClick={() =>
                                onPurchase(
                                  group.games.map((g) => g.id),
                                  !purchasedAll,
                                )
                              }
                            >
                              {purchasedAll ? 'Comprado ✓' : '1. Marcar comprado'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={checking || group.contest == null}
                              onClick={() => onCheckBatch(group.games, group.contest)}
                            >
                              2. Conferir
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={async () => {
                                const ok = await copyText(formatGamesText(group.games))
                                onNotify(ok ? 'Lote copiado' : 'Falha ao copiar')
                              }}
                            >
                              Copiar
                            </button>
                          </div>

                          <div className="saved-batch-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm desktop-only-action"
                              onClick={async () => {
                                const ok = await copyText(formatGamesText(group.games))
                                onNotify(ok ? 'Lote copiado' : 'Falha ao copiar')
                              }}
                            >
                              Copiar lote
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => printGamesSheet(group.games)}
                            >
                              Imprimir / anotar
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm desktop-only-action ${purchasedAll ? 'btn-secondary' : 'btn-primary'}`}
                              onClick={() =>
                                onPurchase(
                                  group.games.map((g) => g.id),
                                  !purchasedAll,
                                )
                              }
                            >
                              {purchasedAll ? 'Desmarcar compra' : 'Marcar comprado'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm desktop-only-action"
                              disabled={checking || group.contest == null}
                              onClick={() => onCheckBatch(group.games, group.contest)}
                              title="Confere só no concurso marcado neste grupo"
                            >
                              Conferir no {group.contest ?? '—'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={checking || !checked}
                              onClick={() => onRefine(group.games)}
                              title={
                                prizedN > 0
                                  ? 'Já premiou: fixa o que bateu e sobe faixa no próximo concurso'
                                  : 'Gera lote novo p/ o próximo concurso usando os quase-acertos'
                              }
                            >
                              {prizedN > 0 &&
                              compare &&
                              compare.bestHits <
                                Math.max(...lot.cfg.prizeTiers.map((t) => t.hits))
                                ? `Subir faixa (${compare.bestHits}→${compare.bestHits + 1}+)`
                                : 'Refinar p/ próximo'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => {
                                if (
                                  !window.confirm(
                                    messageRemoveGroup({
                                      lotteryName: lot.cfg.name,
                                      contestLabel: title,
                                      count: group.games.length,
                                    }),
                                  )
                                ) {
                                  return
                                }
                                onRemoveGames(group.games.map((g) => g.id))
                              }}
                            >
                              Remover grupo
                            </button>
                          </div>
                          {compare &&
                            compare.prizedCount === 0 &&
                            compare.missedBy != null &&
                            compare.missedBy > 0 &&
                            compare.missedBy <= getRefineProfile(lot.lotteryId).nearGap && (
                              <p className="saved-refine-hint">
                                Quase lá — melhor {compare.bestHits} pts, faltaram{' '}
                                {compare.missedBy} para a faixa mínima ({compare.minNeeded}).{' '}
                                <strong>Refinar</strong> sobe volume com as dezenas que mais
                                bateram ({lot.cfg.shortName}).
                              </p>
                            )}
                          {compare &&
                            compare.prizedCount > 0 &&
                            compare.bestHits <
                              Math.max(...lot.cfg.prizeTiers.map((t) => t.hits)) &&
                            !(lot.lotteryId === 'lotomania' && compare.bestHits === 0) && (
                              <p className="saved-refine-hint is-win">
                                Premiou com {compare.bestHits} pts
                                {lot.lotteryId === 'lotofacil'
                                  ? ` (faixa ${compare.bestHits})`
                                  : ''}
                                ! <strong>Subir faixa</strong> usa a regra da{' '}
                                {lot.cfg.shortName}: fixa o núcleo que bateu e gera mais jogos
                                para mirar{' '}
                                {Math.min(
                                  compare.bestHits + 1,
                                  Math.max(...lot.cfg.prizeTiers.map((t) => t.hits)),
                                )}
                                +.
                              </p>
                            )}
                          {checked &&
                            compare &&
                            (compare.prizedCount > 0 ||
                              compare.bestHits >= minPrizeHits(lot.lotteryId)) && (
                              <p className="saved-climb-tip">
                                {getRefineProfile(lot.lotteryId).tip}
                              </p>
                            )}
                        </div>
                      )}
                    </article>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
