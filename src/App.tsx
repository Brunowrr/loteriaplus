import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { LoginScreen } from './components/LoginScreen'
import { PwaHint } from './components/PwaHint'
import { DrawAnimation } from './components/DrawAnimation'
import { FiltersPanel } from './components/FiltersPanel'
import { LotteryPicker } from './components/LotteryPicker'
import { LotteryContextBar } from './components/LotteryContextBar'
import { LotteryLogo } from './components/LotterySymbol'
import { NumberGrid } from './components/NumberGrid'
import { SuperSeteGrid } from './components/SuperSeteGrid'
import { VolanteStatusBar } from './components/VolanteStatusBar'
import { AutoDailyPanel } from './components/AutoDailyPanel'
import { ContestRadar } from './components/ContestRadar'
import { CoverPanel } from './components/CoverPanel'
import { SievePanel } from './components/SievePanel'
import { OnboardingTip } from './components/OnboardingTip'
import { RecentDrawsStrip } from './components/RecentDrawsStrip'
import { LotSimulator } from './components/LotSimulator'
import { BuildGameBar } from './components/BuildGameBar'
import { ToolsHub, type ToolId } from './components/ToolsHub'
import { StatsProjectionPanel } from './components/StatsProjectionPanel'
import { OddsCard } from './components/OddsCard'
import { PrizeBoostPanel } from './components/PrizeBoostPanel'
import { PrizeInfo } from './components/PrizeInfo'
import { SavedGames } from './components/SavedGames'
import { DashboardPanel } from './components/DashboardPanel'
import { defaultFilters, LOTTERIES, lotteryThemeStyle, MONTHS, TEAMS } from './data/lotteries'
import {
  applyUiTheme,
  loadUiTheme,
  saveUiTheme,
  toggleUiTheme,
  type UiTheme,
} from './services/theme'
import { analyzeGame } from './services/analysis'
import {
  calcFrequencies,
  describeContestFreshness,
  fetchContest,
  fetchHistoryDetailed,
  fetchLatest,
  formatApiSource,
  formatFetchedAt,
  formatFreshnessLabel,
  peekCachedLatest,
} from './services/api'
import { checkGame, compareGroupToResult } from './services/checker'
import { generateGames } from './services/generator'
import { formatPercent } from './services/math'
import { optimizeFromSelectedPool } from './services/probability'
import {
  applyRecommendedSelection,
  type RecommendForecast,
} from './services/recommend'
import { recommendedFiltersFor } from './data/strategyFilters'
import { nextContestNumber, buildRefinePlan } from './services/contestTarget'
import { calcSumRangeFromHistory } from './services/sumHistory'
import { ticketUnitPrice } from './data/pricing'
import {
  clearColumnPicks,
  columnsFromPicks,
  completeClassicSelection,
  completeColumnPicks,
  isSuperSeteReady,
  normalizeColumnPicks,
  volanteCostSummary,
} from './services/volanteRules'
import { loadSession, logout as authLogout } from './services/auth'
import { calcRoi, ensureBankrollMonth, remainingForContest } from './services/bankroll'
import { planPrizeBudget } from './services/budget'
import { buildDrawRadar, topExtraSuggestion } from './services/drawStats'
import {
  clearGames,
  clearPerformance,
  downloadFullBackup,
  downloadQuarantinedData,
  getLastStorageIssue,
  importBackupJson,
  inspectAllPersistentStorage,
  loadAgenda,
  loadBankroll,
  loadFavorite,
  loadGames,
  loadPerformance,
  markGamesPurchased,
  recordPerformance,
  removeGame,
  removeGames,
  saveFavorite,
  saveGames,
  updateGame,
  upsertGames,
  type BankrollSettings,
  type PerformanceEntry,
} from './services/storage'
import type {
  ContestResult,
  FrequencyStat,
  GeneratedGame,
  LotteryId,
  PrizeFocus,
} from './types/lottery'

type Tab = 'painel' | 'gerar' | 'ferramentas' | 'meus' | 'premios'
type GerarMode = 'manual' | 'auto'
type VolantePaint = 'select' | 'fix' | 'exclude'

export default function App() {
  const [lotteryId, setLotteryId] = useState<LotteryId>('megasena')
  const [filters, setFilters] = useState(() => defaultFilters('megasena'))
  const [tab, setTab] = useState<Tab>('painel')
  const [uiTheme, setUiTheme] = useState<UiTheme>(() => loadUiTheme())
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 720px)').matches : false,
  )
  const [gerarMode, setGerarMode] = useState<GerarMode>(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches
      ? 'auto'
      : 'manual',
  )
  const [filtersExpanded, setFiltersExpanded] = useState(false)
  const [mobileExtrasOpen, setMobileExtrasOpen] = useState(false)
  const [contest, setContest] = useState<ContestResult | null>(null)
  const [history, setHistory] = useState<ContestResult[]>([])
  const [frequencies, setFrequencies] = useState<FrequencyStat[]>([])
  const [loadingApi, setLoadingApi] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [apiWarning, setApiWarning] = useState<string | null>(null)
  const [apiFreshness, setApiFreshness] = useState<string | null>(null)
  const [saved, setSaved] = useState<GeneratedGame[]>(() => loadGames())
  const [performance, setPerformance] = useState<PerformanceEntry[]>(() => loadPerformance())
  const [bankroll, setBankroll] = useState<BankrollSettings>(() => ensureBankrollMonth(loadBankroll()))
  const [preview, setPreview] = useState<GeneratedGame | null>(null)
  const [pendingGames, setPendingGames] = useState<GeneratedGame[]>([])
  const [oddsGames, setOddsGames] = useState<GeneratedGame[]>([])
  const [animating, setAnimating] = useState(false)
  const [checking, setChecking] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [storageIssue, setStorageIssue] = useState(
    () => inspectAllPersistentStorage().issue,
  )
  const [authed, setAuthed] = useState(() => loadSession() != null)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [recommendForecast, setRecommendForecast] = useState<RecommendForecast | null>(null)
  const [buildStep, setBuildStep] = useState<1 | 2 | 3 | 4>(1)
  const [showBuildGuide, setShowBuildGuide] = useState(false)
  const [volantePaint, setVolantePaint] = useState<VolantePaint>('select')
  const [simOpen, setSimOpen] = useState(false)
  const [mobileTool, setMobileTool] = useState<ToolId | null>(null)
  const drawPanelRef = useRef<HTMLDivElement | null>(null)

  const radar = useMemo(
    () => buildDrawRadar(lotteryId, history, frequencies),
    [lotteryId, history, frequencies],
  )

  const favorite = useMemo(() => loadFavorite(lotteryId), [lotteryId, filters.gamesCount, recommendForecast])

  useEffect(() => {
    if (!pendingGames.length) return
    const node = drawPanelRef.current
    if (!node) return
    const id = window.setTimeout(() => {
      node.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 80)
    return () => window.clearTimeout(id)
  }, [pendingGames])

  const config = LOTTERIES[lotteryId]
  const themeStyle = useMemo(
    () => lotteryThemeStyle(config.color, config.colorSoft),
    [config.color, config.colorSoft],
  )

  useEffect(() => {
    const root = document.documentElement
    for (const [key, value] of Object.entries(themeStyle)) {
      root.style.setProperty(key, value)
    }
    root.dataset.lottery = lotteryId
  }, [themeStyle, lotteryId])

  useEffect(() => {
    applyUiTheme(uiTheme)
    saveUiTheme(uiTheme)
  }, [uiTheme])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(null), 4200)
  }, [])

  const persistSaved = useCallback(
    (list: GeneratedGame[], okMsg?: string) => {
      try {
        saveGames(list)
        setSaved(list)
        setStorageIssue(getLastStorageIssue())
        if (okMsg) showToast(okMsg)
        return true
      } catch (err) {
        setStorageIssue(getLastStorageIssue())
        showToast(
          err instanceof Error
            ? err.message
            : 'Falha ao salvar. A operação NÃO foi concluída. Dados anteriores preservados.',
        )
        return false
      }
    },
    [showToast],
  )

  const runGameMutation = useCallback(
    (fn: () => GeneratedGame[], okMsg?: string) => {
      try {
        const next = fn()
        setSaved(next)
        setStorageIssue(getLastStorageIssue())
        if (okMsg) showToast(okMsg)
        return true
      } catch (err) {
        setStorageIssue(getLastStorageIssue())
        showToast(
          err instanceof Error
            ? err.message
            : 'Falha ao salvar. A operação NÃO foi concluída. Dados anteriores preservados.',
        )
        return false
      }
    },
    [showToast],
  )

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 720px)')
    const apply = () => setIsMobile(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  /** Mobile: guia e análise ficam só em Ferramentas. */
  useEffect(() => {
    if (!isMobile) return
    if (showBuildGuide) setShowBuildGuide(false)
  }, [isMobile, showBuildGuide])

  /** Lembrete leve da agenda (horário local + permissão de notificação). */
  useEffect(() => {
    const tick = () => {
      const hour = new Date().getHours()
      const key = `loteriaplus-agenda-ping-${new Date().toISOString().slice(0, 10)}-${hour}`
      if (sessionStorage.getItem(key)) return
      const due = loadAgenda().filter((a) => a.enabled && a.remindHour === hour)
      if (!due.length) return
      sessionStorage.setItem(key, '1')
      const msg = due
        .map((a) => {
          const name = LOTTERIES[a.lotteryId].shortName
          const c = a.targetContest != null ? ` #${a.targetContest}` : ''
          return `${name}${c} · R$ ${a.budget.toFixed(0)}`
        })
        .join(' · ')
      showToast(`Agenda: ${msg}`)
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification('LoteriaPlus · agenda', { body: msg })
        } catch {
          /* ignore */
        }
      }
    }
    tick()
    const id = window.setInterval(tick, 60_000)
    return () => window.clearInterval(id)
  }, [showToast])

  function handleLotteryChange(next: LotteryId) {
    if (next === lotteryId) return
    setLotteryId(next)
    setFilters(defaultFilters(next))
    setRecommendForecast(null)
    setPreview(null)
    setPendingGames([])
    setOddsGames([])
    setHistory([])
    setContest(null)
    setFrequencies([])
    setAnimating(false)
    setApiError(null)
    setApiWarning(null)
    setApiFreshness(null)
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoadingApi(true)
      setApiError(null)
      setApiWarning(null)
      setApiFreshness(null)
      try {
        const latest = await fetchLatest(lotteryId)
        if (cancelled) return
        setContest(latest)
        setHistory([latest])
        setFrequencies(calcFrequencies([latest], config.min, config.max))
        setApiFreshness(describeContestFreshness(latest))
        setLoadingApi(false)
        try {
          const { contests: hist, meta } = await fetchHistoryDetailed(lotteryId, 60)
          if (cancelled) return
          setHistory(hist)
          setFrequencies(calcFrequencies(hist, config.min, config.max))
          if (meta.warning) {
            setApiWarning(meta.warning)
            showToast(meta.warning)
          }
          const src = meta.sources[0]
          setApiFreshness(
            `${formatFreshnessLabel(meta.freshness)} · ${hist.length} concursos · ${
              src ? formatApiSource(src) : 'API'
            } · consultado ${formatFetchedAt(meta.fetchedAt)}`,
          )
          const sumRange = calcSumRangeFromHistory(lotteryId, hist, LOTTERIES[lotteryId].pick)
          if (sumRange && LOTTERIES[lotteryId].filters.sumRange) {
            setFilters((prev) => {
              if (prev.sumUserOverride) return prev
              return {
                ...prev,
                sumMin: sumRange.sumMin,
                sumMax: sumRange.sumMax,
                sumUserOverride: false,
              }
            })
          }
        } catch (histErr) {
          if (!cancelled) {
            const msg =
              histErr instanceof Error
                ? histErr.message
                : 'Histórico incompleto — stats só com o último concurso'
            setApiWarning(msg)
            showToast(msg)
          }
        }
      } catch (err) {
        if (!cancelled) {
          const cached = peekCachedLatest(lotteryId)
          if (cached) {
            setContest(cached)
            setHistory([cached])
            setFrequencies(calcFrequencies([cached], config.min, config.max))
            setApiError(null)
            setApiWarning(
              'Rede indisponível — exibindo último resultado validado em cache (pode estar desatualizado)',
            )
            setApiFreshness(describeContestFreshness(cached))
          } else {
            setApiError(err instanceof Error ? err.message : 'Erro ao consultar a API da Caixa')
            setContest(null)
            setHistory([])
            setFrequencies([])
            setApiFreshness(`${formatFreshnessLabel('unavailable')} · sem cache local`)
          }
          setLoadingApi(false)
        }
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [lotteryId, config.min, config.max, showToast])

  // Mantém soma alinhada ao histórico quando muda a qtd. de dezenas (se o usuário não editou)
  useEffect(() => {
    if (!config.filters.sumRange || history.length < 3) return
    const range = calcSumRangeFromHistory(lotteryId, history, filters.quantity)
    if (!range) return
    setFilters((prev) => {
      if (prev.sumUserOverride) return prev
      if (prev.sumMin === range.sumMin && prev.sumMax === range.sumMax) return prev
      return { ...prev, sumMin: range.sumMin, sumMax: range.sumMax }
    })
  }, [lotteryId, history, filters.quantity, config.filters.sumRange])

  function pickManyNumbers(nums: number[]) {
    setFilters((prev) => {
      const taken = new Set([...prev.selected, ...prev.fixed, ...prev.excluded])
      const add = nums.filter((n) => !taken.has(n))
      if (!add.length) {
        showToast('Nada novo para o pool')
        return prev
      }

      showToast(`${add.length} no pool · Sortear monta ${prev.quantity} dezena(s)`)
      return {
        ...prev,
        selected: [...prev.selected, ...add],
      }
    })
  }

  function clearSelection() {
    setFilters((prev) => ({
      ...prev,
      selected: [],
      fixed: [],
      excluded: [],
      ...(lotteryId === 'supersete'
        ? { columnPicks: clearColumnPicks(), columns: Array(7).fill(-1) }
        : {}),
    }))
    showToast('Seleção limpa')
  }

  function completeSelection() {
    if (lotteryId === 'supersete') {
      setFilters((prev) => {
        const picks = completeColumnPicks(prev.columnPicks)
        return {
          ...prev,
          columnPicks: picks,
          columns: columnsFromPicks(picks),
        }
      })
      showToast('Colunas completadas')
      return
    }
    setFilters((prev) => {
      const filled = completeClassicSelection(lotteryId, prev)
      const fixed = new Set(prev.fixed)
      return {
        ...prev,
        selected: filled.filter((n) => !fixed.has(n)),
      }
    })
    showToast('Seleção completada')
  }

  function selectAllNumbers() {
    const all: number[] = []
    for (let n = config.min; n <= config.max; n++) all.push(n)
    setFilters((prev) => ({
      ...prev,
      selected: all,
      fixed: [],
      excluded: [],
    }))
    showToast(`Todas as ${all.length} dezenas no pool`)
  }

  function handleRecommend() {
    const { filters: next, summary, forecast } = applyRecommendedSelection(
      lotteryId,
      filters,
      frequencies,
      history,
    )
    setFilters(next)
    setRecommendForecast(forecast)
    setFiltersExpanded(true)
    saveFavorite({
      lotteryId,
      label: `${config.shortName} · ${forecast.window} conc.`,
      filters: {
        strategies: next.strategies ?? [],
        evenOdd: next.evenOdd,
        hotBias: next.hotBias,
        selected: next.selected,
        quantity: next.quantity,
        gamesCount: next.gamesCount,
      },
      savedAt: new Date().toISOString(),
    })
    showToast(`Recomendado · ${summary} · consistência ${forecast.consistency}%`)
  }

  function handleLoadFavorite() {
    const fav = loadFavorite(lotteryId)
    if (!fav) {
      showToast('Nenhuma estratégia salva nesta loteria — use Recomendado antes')
      return
    }
    setFilters((prev) => ({
      ...prev,
      strategies: fav.filters.strategies as typeof prev.strategies,
      evenOdd: fav.filters.evenOdd as typeof prev.evenOdd,
      hotBias: fav.filters.hotBias,
      selected: fav.filters.selected,
      quantity: fav.filters.quantity,
      gamesCount: fav.filters.gamesCount,
    }))
    showToast(`Favorito carregado · ${fav.label}`)
  }

  function toggleNumber(n: number) {
    setFilters((prev) => {
      const canFix = config.filters.fix
      const canExclude = config.filters.exclude
      const clearFrom = (arr: number[]) => arr.filter((x) => x !== n)

      const isSelected = prev.selected.includes(n)
      const isFixed = prev.fixed.includes(n)
      const isExcluded = prev.excluded.includes(n)

      const next = {
        ...prev,
        fixed: clearFrom(prev.fixed),
        excluded: clearFrom(prev.excluded),
        selected: clearFrom(prev.selected),
      }

      // Mobile (e pincel ativo): um toque aplica/remove no modo escolhido
      if (isMobile) {
        const mode = volantePaint
        if (mode === 'select') {
          if (!isSelected) next.selected.push(n)
        } else if (mode === 'fix' && canFix) {
          if (!isFixed) next.fixed.push(n)
        } else if (mode === 'exclude' && canExclude) {
          if (!isExcluded) next.excluded.push(n)
        }
        return next
      }

      // Desktop: ciclo livre -> selecionar -> fixar -> excluir -> livre
      let phase: 'select' | 'fix' | 'exclude' | 'clear' = 'select'
      if (isSelected) phase = canFix ? 'fix' : canExclude ? 'exclude' : 'clear'
      else if (isFixed) phase = canExclude ? 'exclude' : 'clear'
      else if (isExcluded) phase = 'clear'

      if (phase === 'select') next.selected.push(n)
      else if (phase === 'fix') next.fixed.push(n)
      else if (phase === 'exclude') next.excluded.push(n)

      return next
    })
  }

  function runGenerate(override?: {
    quantity?: number
    gamesCount?: number
    tune?: boolean
    filtersPatch?: Partial<typeof filters>
  }) {
    try {
      let quantity = override?.quantity ?? filters.quantity
      let gamesCount = override?.gamesCount ?? filters.gamesCount
      let tuneNote = ''

      const merged = {
        ...filters,
        ...override?.filtersPatch,
        quantity,
        gamesCount,
      }

      const poolSize = merged.selected.length + merged.fixed.length

      // Mantém cartela e jogos do usuário; anota estratégia se houver pool
      if (override?.tune !== false && poolSize > 0 && lotteryId !== 'supersete') {
        const opt = optimizeFromSelectedPool(lotteryId, poolSize, quantity, gamesCount)
        if (opt) {
          quantity = opt.quantity
          gamesCount = opt.gamesCount
          tuneNote = opt.label
        }
      }

      const working = {
        ...merged,
        quantity,
        gamesCount: Math.max(1, gamesCount),
      }

      const target = contest ? nextContestNumber(contest) : undefined
      const games = generateGames(lotteryId, working, frequencies, target, history)
      setPendingGames(games)
      setOddsGames(games)
      setPreview(games[0] ?? null)
      setAnimating(true)
      return { games, tuneNote, working }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível gerar')
      return null
    }
  }

  function handleGenerate() {
    const result = runGenerate()
    if (!result) return
    const chance = result.games[0]?.batchOdds
    const minLabel = chance?.minLabel ?? 'faixa mínima'
    const chanceTxt = chance
      ? ` · ${formatPercent(chance.anyPrize * 100)} de pelo menos ${minLabel}`
      : ''
    showToast(
      result.tuneNote
        ? `Estratégia · ${result.tuneNote}${chanceTxt}`
        : `Jogos gerados${chanceTxt}`,
    )
  }

  function handleOptimizeStrategy() {
    // Aplica filtros + histórico; a % só sobe de verdade com mais jogos (orçamento)
    const patch = recommendedFiltersFor(lotteryId)
    const sumRange = calcSumRangeFromHistory(lotteryId, history, filters.quantity)
    const nextFilters = {
      ...filters,
      ...patch,
      quantity: filters.quantity,
      gamesCount: filters.gamesCount,
      selected: filters.selected,
      fixed: filters.fixed,
      excluded: filters.excluded,
      team: filters.team,
      month: filters.month,
      clovers: filters.clovers,
      columns: filters.columns,
      coverage: true,
      avoidPopular: true,
      hotBias: Math.max(filters.hotBias, 0.45),
      ...(sumRange && !filters.sumUserOverride
        ? { sumMin: sumRange.sumMin, sumMax: sumRange.sumMax, sumUserOverride: false }
        : {}),
    }
    setFilters(nextFilters)
    const result = runGenerate({
      quantity: nextFilters.quantity,
      gamesCount: nextFilters.gamesCount,
      tune: false,
      filtersPatch: nextFilters,
    })
    if (result?.games.length) {
      const chance = result.games[0]?.batchOdds
      showToast(
        `Filtros + histórico aplicados · ${nextFilters.gamesCount} jogo(s) · chance math ${formatPercent((chance?.anyPrize ?? 0) * 100)} (suba N no orçamento para aumentar %)`,
      )
    }
  }

  function handleAddGamesSameCartela(gamesCount: number) {
    setFilters((prev) => ({ ...prev, gamesCount }))
    const result = runGenerate({
      quantity: filters.quantity,
      gamesCount,
      tune: false,
    })
    if (result?.games.length) {
      const chance = result.games[0]?.batchOdds
      showToast(
        `${gamesCount} jogos · mesma cartela (${filters.quantity} dez.) · ${formatPercent((chance?.anyPrize ?? 0) * 100)} de alguma premiação`,
      )
    }
  }

  function handleApplyBudget(plan: { pick: number; gamesCount: number }) {
    setFilters((prev) => ({
      ...prev,
      quantity: plan.pick,
      gamesCount: plan.gamesCount,
    }))
    const result = runGenerate({
      quantity: plan.pick,
      gamesCount: plan.gamesCount,
      tune: false,
    })
    if (result?.games.length) {
      const chance = result.games[0]?.batchOdds
      showToast(
        `Orçamento · ${plan.gamesCount}×${plan.pick} dez. · ${formatPercent((chance?.anyPrize ?? 0) * 100)} de alguma premiação`,
      )
    }
  }

  function handleGenerateBoosted() {
    const result = runGenerate({ tune: false })
    if (result?.games.length) {
      const chance = result.games[0]?.batchOdds
      const flags = [
        filters.coverage !== false ? 'cobertura' : null,
        filters.useWheel ? 'roda' : null,
        filters.avoidPopular !== false ? 'anti-popular' : null,
        filters.prizeFocus ?? 'min',
      ]
        .filter(Boolean)
        .join(' · ')
      showToast(
        `Lote reforçado · ${flags} · ${formatPercent((chance?.anyPrize ?? 0) * 100)}`,
      )
    }
  }

  function handleAutoDaily(plan: {
    pick: number
    gamesCount: number
    budget: number
    focus: PrizeFocus
  }) {
    const patch = recommendedFiltersFor(lotteryId)
    const sumRange = calcSumRangeFromHistory(lotteryId, history, plan.pick)
    const extras = topExtraSuggestion(lotteryId, history)
    const { filters: rec } = applyRecommendedSelection(
      lotteryId,
      {
        ...filters,
        ...patch,
        quantity: plan.pick,
        gamesCount: plan.gamesCount,
        prizeFocus: plan.focus,
        coverage: true,
        avoidPopular: true,
        // Wheel em lote grande trava o app — só até ~20 jogos
        useWheel: plan.gamesCount >= 3 && plan.gamesCount <= 20,
        hotBias: Math.max(0.55, filters.hotBias, patch.hotBias ?? 0),
        team: filters.team || extras.team,
        month: filters.month || extras.month,
        clovers: filters.clovers?.length ? filters.clovers : extras.clovers,
        ...(sumRange
          ? { sumMin: sumRange.sumMin, sumMax: sumRange.sumMax, sumUserOverride: false }
          : {}),
      },
      frequencies,
      history,
    )
    setFilters(rec)
    const result = runGenerate({
      quantity: plan.pick,
      gamesCount: plan.gamesCount,
      tune: false,
      filtersPatch: rec,
    })
    if (result?.games.length) {
      const chance = result.games[0]?.batchOdds
      showToast(
        `Lote do dia · R$ ${plan.budget} · ${plan.gamesCount}×${plan.pick} · ${formatPercent((chance?.anyPrize ?? 0) * 100)}`,
      )
    }
  }

  // Conferência ao vivo: novo concurso → confere jogos salvos desta loteria
  useEffect(() => {
    let cancelled = false
    let lastSeen = contest?.concurso ?? 0

    const tick = async () => {
      try {
        const latest = await fetchLatest(lotteryId)
        if (cancelled) return
        if (latest.concurso === lastSeen) return
        const isNew = lastSeen > 0 && latest.concurso !== lastSeen
        lastSeen = latest.concurso
        setContest(latest)

        // Só confere jogos marcados para ESTE concurso (nunca “chuta” o último)
        const pending = loadGames().filter(
          (g) => g.lotteryId === lotteryId && g.targetContest === latest.concurso,
        )
        if (!pending.length || !isNew) return

        let list = loadGames()
        let prized = 0
        for (const g of pending) {
          const updated = checkGame(g, latest)
          list = list.map((x) => (x.id === updated.id ? updated : x))
          if ((updated.hits ?? 0) > 0) prized++
        }
        persistSaved(
          list,
          prized
            ? `Ao vivo · concurso ${latest.concurso} · ${prized} premiado(s)`
            : `Ao vivo · concurso ${latest.concurso} conferido`,
        )
      } catch {
        /* rede — não altera storage */
      }
    }

    const id = window.setInterval(() => void tick(), 90_000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [lotteryId, showToast, contest?.concurso])

  async function handleConfirmSave() {
    if (!pendingGames.length) return
    const batchId =
      pendingGames[0]?.batchId ?? `batch-${lotteryId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    // Sempre amarra no próximo concurso oficial (não no sorteio de ontem)
    let latest = contest
    try {
      latest = await fetchLatest(lotteryId)
      setContest(latest)
    } catch {
      /* usa contest em memória */
    }
    const target =
      pendingGames[0]?.targetContest &&
      latest &&
      pendingGames[0]!.targetContest! > latest.concurso
        ? pendingGames[0]!.targetContest
        : latest
          ? nextContestNumber(latest)
          : pendingGames[0]?.targetContest
    const stamped = pendingGames.map((g) => ({
      ...g,
      batchId: g.batchId ?? batchId,
      targetContest: target,
    }))
    if (
      runGameMutation(
        () => upsertGames(stamped),
        stamped.length === 1
          ? `Jogo salvo · jogar no concurso ${target ?? '—'}`
          : `Lote de ${stamped.length} jogos · jogar no concurso ${target ?? '—'}`,
      )
    ) {
      setOddsGames(stamped)
      setPendingGames([])
    }
  }

  function handleDiscardPending() {
    setPendingGames([])
    setPreview(null)
    setAnimating(false)
    showToast('Jogo descartado')
  }

  /** Busca o resultado EXATO do concurso pedido (sem cair no de ontem). */
  async function resolvePlayedContest(
    game: GeneratedGame,
    forceContest?: number,
  ): Promise<ContestResult> {
    const latest = await fetchLatest(game.lotteryId)
    const wanted = forceContest ?? game.targetContest
    if (wanted == null) {
      throw new Error('Defina o concurso jogado antes de conferir')
    }
    if (wanted > latest.concurso) {
      throw new Error(
        `Concurso ${wanted} ainda não sorteado (último: ${latest.concurso}${latest.data ? ` · ${latest.data}` : ''})`,
      )
    }
    if (wanted === latest.concurso) return latest
    return fetchContest(game.lotteryId, wanted)
  }

  function rememberCheck(updatedGames: GeneratedGame[], contestNum: number) {
    if (!updatedGames.length) return
    const cmp = compareGroupToResult(updatedGames)
    const tags = [
      ...new Set(updatedGames.flatMap((g) => g.strategyTags ?? [])),
    ]
    const cost = updatedGames.reduce(
      (s, g) => s + ticketUnitPrice(g.lotteryId, g.numbers.length),
      0,
    )
    setPerformance(
      recordPerformance({
        lotteryId: updatedGames[0].lotteryId,
        contest: contestNum,
        gamesCount: updatedGames.length,
        bestHits: cmp.bestHits,
        prizedCount: cmp.prizedCount,
        missedBy: cmp.missedBy,
        strategyTags: tags,
        costEstimate: cost,
      }),
    )
  }

  async function handleCheck(game: GeneratedGame, forceContest?: number) {
    setChecking(true)
    try {
      const result = await resolvePlayedContest(game, forceContest)
      const updated = checkGame({ ...game, targetContest: forceContest ?? game.targetContest }, result)
      const when = result.data ? ` · ${result.data}` : ''
      if (
        runGameMutation(
          () => updateGame(updated),
          updated.prized
            ? `${updated.prizeLabel} · concurso ${result.concurso}${when}`
            : updated.missedBy != null && updated.missedBy > 0
              ? `${updated.hits ?? 0} pts · faltaram ${updated.missedBy} · #${result.concurso}${when}`
              : `Sem faixa · concurso ${result.concurso}${when}`,
        )
      ) {
        rememberCheck([updated], result.concurso)
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha na conferência')
    } finally {
      setChecking(false)
    }
  }

  async function handleCheckBatch(games: GeneratedGame[], forceContest?: number) {
    if (!games.length) return
    setChecking(true)
    try {
      let list = [...saved]
      let prized = 0
      let contestLabel = ''
      let contestNum = 0
      const updatedBatch: GeneratedGame[] = []
      const wanted = forceContest ?? games[0]?.targetContest
      for (const game of games) {
        try {
          const result = await resolvePlayedContest(game, wanted)
          contestLabel = `${result.concurso}${result.data ? ` · ${result.data}` : ''}`
          contestNum = result.concurso
          const updated = checkGame({ ...game, targetContest: wanted ?? game.targetContest }, result)
          if (updated.prized) prized += 1
          updatedBatch.push(updated)
          list = list.map((g) => (g.id === updated.id ? updated : g))
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Falha na conferência do lote')
          persistSaved(list)
          return
        }
      }
      if (contestNum) rememberCheck(updatedBatch, contestNum)
      const cmp = compareGroupToResult(updatedBatch)
      persistSaved(
        list,
        prized > 0
          ? `Conferido no concurso ${contestLabel} · ${prized} premiado(s)`
          : cmp.missedBy != null && cmp.missedBy > 0
            ? `Conferido #${contestLabel} · melhor ${cmp.bestHits} · faltaram ${cmp.missedBy}`
            : `Conferido no concurso ${contestLabel} · sem faixa premiada`,
      )
    } finally {
      setChecking(false)
    }
  }

  function handleRetargetGames(ids: string[], contestNumber: number) {
    const n = Math.max(1, Math.floor(contestNumber))
    const list = loadGames().map((g) =>
      ids.includes(g.id)
        ? {
            ...g,
            targetContest: n,
            checked: false,
            hits: undefined,
            hitNumbers: undefined,
            prizeLabel: undefined,
            matchedContest: undefined,
            prized: undefined,
            missedBy: undefined,
            drawDetail: undefined,
            prizeAmount: undefined,
          }
        : g,
    )
    persistSaved(list, `Grupo remarcado para o concurso ${n}`)
  }

  /**
   * Refina a partir do lote conferido (todas as loterias, regras próprias).
   * Já premiado → “subir faixa”; quase → reforço do que bateu.
   */
  async function handleRefineFromGroup(fromGames: GeneratedGame[]) {
    if (!fromGames.length) return
    const lid = fromGames[0].lotteryId
    const cfg = LOTTERIES[lid]
    setChecking(true)
    try {
      if (lid !== lotteryId) {
        setLotteryId(lid)
        setPreview(null)
        setPendingGames([])
        setOddsGames([])
      }
      const latest = await fetchLatest(lid)
      const { contests: hist, meta: histMeta } = await fetchHistoryDetailed(lid, 60)
      const freqs = calcFrequencies(hist, cfg.min, cfg.max)
      setContest(latest)
      setHistory(hist)
      setFrequencies(freqs)
      if (histMeta.warning) setApiWarning(histMeta.warning)

      const plan = buildRefinePlan(fromGames, freqs)
      if (!plan) {
        showToast('Não há base para refinar este lote')
        return
      }
      const roiNow = calcRoi(loadGames(), bankroll)
      const spendLeft = remainingForContest(roiNow)
      const unit = ticketUnitPrice(lid, cfg.pick)
      const budgetPlan =
        spendLeft >= unit ? planPrizeBudget(lid, spendLeft, plan.prizeFocus) : null
      // No subir faixa, prioriza o volume do plano (não corta pela banca pequena)
      const gamesCount =
        plan.mode === 'climb'
          ? Math.max(plan.gamesCount, budgetPlan?.gamesCount ?? 0)
          : (budgetPlan?.gamesCount ?? plan.gamesCount)
      const quantity =
        plan.mode === 'climb' ? plan.quantity : (budgetPlan?.pick ?? plan.quantity)
      const patch = recommendedFiltersFor(lid)
      const nextFilters = {
        ...defaultFilters(lid),
        ...patch,
        selected: plan.selected,
        fixed: plan.fixed,
        excluded: plan.excluded,
        quantity,
        gamesCount,
        hotBias: Math.max(plan.hotBias, patch.hotBias ?? 0),
        evenOdd: lid === 'supersete' ? ('any' as const) : ('balanced' as const),
        coverage: plan.coverage,
        avoidPopular: plan.avoidPopular,
        useWheel: plan.useWheel && gamesCount <= 20,
        prizeFocus: plan.prizeFocus,
        strategies: [
          ...new Set([...(patch.strategies ?? []), ...(plan.climbStrategies ?? [])]),
        ],
        ...(plan.columns ? { columns: plan.columns } : {}),
        ...(plan.clovers ? { clovers: plan.clovers } : {}),
        ...(plan.team ? { team: plan.team } : {}),
        ...(plan.month ? { month: plan.month } : {}),
      }
      const sumRange = calcSumRangeFromHistory(lid, hist, nextFilters.quantity)
      if (sumRange && lid !== 'supersete' && lid !== 'lotomania') {
        nextFilters.sumMin = sumRange.sumMin
        nextFilters.sumMax = sumRange.sumMax
      }
      setFilters(nextFilters)
      setGerarMode('manual')
      setFiltersExpanded(true)
      setTab('gerar')

      const target = nextContestNumber(latest)
      const generated = generateGames(lid, nextFilters, freqs, target, hist)
      setPendingGames(generated)
      setOddsGames(generated)
      setPreview(generated[0] ?? null)
      setAnimating(true)
      const fixMsg = plan.fixed.length ? ` · ${plan.fixed.length} fixas` : ''
      const colMsg =
        plan.columns?.filter((c) => c >= 0).length
          ? ` · ${plan.columns.filter((c) => c >= 0).length} colunas travadas`
          : ''
      const bankMsg = budgetPlan ? ` · banca ok` : ''
      showToast(
        `${plan.title} · ${cfg.shortName} · concurso ${target} · ${gamesCount} jogos${fixMsg}${colMsg}${bankMsg}`,
      )
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao refinar')
    } finally {
      setChecking(false)
    }
  }

  async function handleCheckAll() {
    setChecking(true)
    try {
      let list = [...saved]
      let ok = 0
      let pending = 0
      let missing = 0
      const freshly: GeneratedGame[] = []
      for (const game of list) {
        if (game.targetContest == null) {
          missing += 1
          continue
        }
        try {
          const result = await resolvePlayedContest(game)
          const updated = checkGame(game, result)
          list = list.map((g) => (g.id === updated.id ? updated : g))
          freshly.push(updated)
          ok += 1
        } catch {
          pending += 1
        }
      }
      persistSaved(list)
      const byKey = new Map<string, GeneratedGame[]>()
      for (const g of freshly) {
        if (g.matchedContest == null) continue
        const key = `${g.lotteryId}:${g.matchedContest}`
        const arr = byKey.get(key) ?? []
        arr.push(g)
        byKey.set(key, arr)
      }
      for (const group of byKey.values()) {
        if (group[0]?.matchedContest != null) rememberCheck(group, group[0].matchedContest)
      }
      const bits = [`Conferidos ${ok}`]
      if (pending) bits.push(`${pending} aguardando sorteio`)
      if (missing) bits.push(`${missing} sem concurso definido`)
      showToast(bits.join(' · '))
    } finally {
      setChecking(false)
    }
  }

  const volanteSummary = useMemo(
    () => volanteCostSummary(lotteryId, filters),
    [lotteryId, filters],
  )

  const selectedAsPreview = useMemo(() => {
    if (lotteryId === 'supersete') {
      const picks = normalizeColumnPicks(filters.columnPicks)
      if (!picks.every((c) => c.length === 1)) return null
      return picks.map((c) => c[0]!)
    }
    if (filters.selected.length !== filters.quantity) return null
    return filters.selected.slice().sort((a, b) => a - b)
  }, [lotteryId, filters.selected, filters.quantity, filters.columnPicks])

  if (!authed) {
    return <LoginScreen onSuccess={() => setAuthed(true)} />
  }

  return (
    <div
      className={`app-shell ${isMobile ? 'is-mobile' : ''}`}
      style={themeStyle as CSSProperties}
      data-lottery={lotteryId}
    >
      {isMobile && <PwaHint />}
      <OnboardingTip
        onStartQuick={() => {
          setTab('gerar')
          setGerarMode('auto')
          setShowBuildGuide(false)
          setMobileTool(null)
        }}
        onStartBuild={() => {
          setTab('ferramentas')
          setMobileTool('stats')
          setShowBuildGuide(false)
          if (!isMobile) {
            setShowBuildGuide(true)
            setBuildStep(1)
            setFiltersExpanded(true)
            setGerarMode('manual')
          }
        }}
      />
      <header className="topbar">
        <div className="brand">
          <img
            className="brand-mark"
            src={`${import.meta.env.BASE_URL}brand/logo-mark.svg`}
            alt="LoteriaPlus"
            width={64}
            height={64}
          />
          <div className="brand-copy">
            <h1>
              Loteria<span>Plus</span>
            </h1>
            <p className="brand-tagline">
              <span className="brand-chip">Estatística + volante</span>
              loterias da Caixa — sem falsa previsão
            </p>
          </div>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="theme-toggle"
            title={uiTheme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
            aria-label={uiTheme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
            onClick={() => setUiTheme((t) => toggleUiTheme(t))}
          >
            {uiTheme === 'dark' ? '☀' : '☾'}
          </button>
          <nav className="nav-tabs nav-tabs-desktop" aria-label="Seções">
            <button type="button" className={tab === 'painel' ? 'active' : ''} onClick={() => setTab('painel')}>
              Início
            </button>
            <button type="button" className={tab === 'gerar' ? 'active' : ''} onClick={() => setTab('gerar')}>
              Gerar
            </button>
            <button
              type="button"
              className={tab === 'ferramentas' ? 'active' : ''}
              onClick={() => setTab('ferramentas')}
            >
              Ferramentas
            </button>
            <button type="button" className={tab === 'meus' ? 'active' : ''} onClick={() => setTab('meus')}>
              Meus jogos
            </button>
            <button type="button" className={tab === 'premios' ? 'active' : ''} onClick={() => setTab('premios')}>
              Premiação
            </button>
            <button
              type="button"
              className="nav-logout"
              title="Sair"
              onClick={() => setLogoutConfirmOpen(true)}
            >
              Sair
            </button>
          </nav>
          <button
            type="button"
            className="nav-logout-mobile"
            title="Sair"
            onClick={() => setLogoutConfirmOpen(true)}
          >
            Sair
          </button>
        </div>
      </header>

      {storageIssue && (
        <div className="storage-alert" role="alert">
          <div>
            <strong>Atenção aos dados locais</strong>
            <p>{storageIssue.message}</p>
          </div>
          <div className="storage-alert-actions">
            {storageIssue.quarantined && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  if (downloadQuarantinedData(storageIssue.key)) {
                    showToast(
                      'Cópia em quarentena exportada. Os dados originais na chave oficial continuam no navegador.',
                    )
                  } else {
                    showToast('Nenhuma cópia em quarentena disponível.')
                  }
                }}
              >
                Exportar quarentena
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setStorageIssue(null)}
            >
              Entendi
            </button>
          </div>
        </div>
      )}

      <LotteryPicker value={lotteryId} onChange={handleLotteryChange} />
      <LotteryContextBar lotteryId={lotteryId} contest={contest} loading={loadingApi} />

      {(tab === 'gerar' || tab === 'premios') &&
        history.length > 0 &&
        !showBuildGuide &&
        !isMobile && (
          <RecentDrawsStrip lotteryId={lotteryId} history={history} limit={10} />
        )}

      {tab === 'gerar' && showBuildGuide && !isMobile && (
        <BuildGameBar
          step={buildStep}
          onStep={setBuildStep}
          onRecommend={() => {
            handleRecommend()
            setBuildStep(2)
            setTab('ferramentas')
            setMobileTool('stats')
          }}
          onGenerate={() => {
            handleGenerate()
            setBuildStep(4)
          }}
          onOpenSimulator={() => setSimOpen(true)}
          canGenerate={
            lotteryId === 'supersete'
              ? isSuperSeteReady(filters.columnPicks)
              : filters.selected.length + filters.fixed.length >= filters.quantity
          }
          hasGames={pendingGames.length > 0 || oddsGames.some((g) => g.lotteryId === lotteryId)}
          gamesCount={filters.gamesCount}
          onGamesCount={(n) => setFilters((prev) => ({ ...prev, gamesCount: n }))}
          onClose={() => setShowBuildGuide(false)}
        />
      )}

      {tab === 'gerar' && (
        <div className={`gerar-wrap mode-${gerarMode} ${lotteryId === 'lotomania' ? 'gerar-mania' : ''}`}>
          <div className="gerar-toolbar">
            <div className="gerar-mode-bar" role="tablist" aria-label="Modo de geração">
              {(
                [
                  ['auto', 'Rápido'],
                  ['manual', 'Volante'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={gerarMode === id}
                  className={`gerar-mode-chip ${gerarMode === id ? 'is-on' : ''}`}
                  onClick={() => {
                    setGerarMode(id)
                    setFiltersExpanded(false)
                    setShowBuildGuide(false)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="gerar-extra-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setTab('ferramentas')
                  setMobileTool(null)
                }}
              >
                Ferramentas
              </button>
              {!isMobile && (
                <button
                  type="button"
                  className={`btn btn-secondary btn-sm ${showBuildGuide ? 'is-on' : ''}`}
                  onClick={() => {
                    setShowBuildGuide((v) => !v)
                    setGerarMode('manual')
                    setFiltersExpanded(true)
                    setBuildStep(1)
                  }}
                >
                  {showBuildGuide ? 'Fechar guia' : 'Guia'}
                </button>
              )}
              {!isMobile && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!favorite}
                  title={
                    favorite
                      ? `Carrega a última estratégia recomendada (${favorite.label})`
                      : 'Salva automaticamente quando você usa Recomendado / Analisar histórico'
                  }
                  onClick={handleLoadFavorite}
                >
                  Favorito
                </button>
              )}
              {(pendingGames.length > 0 || oddsGames.some((g) => g.lotteryId === lotteryId)) && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSimOpen(true)}
                >
                  Simular
                </button>
              )}
            </div>
          </div>

          <div className={`layout ${lotteryId === 'lotomania' ? 'layout-mania' : ''} layout-${gerarMode}`}>
            <div className="stack">
              {gerarMode !== 'auto' && (
                <div className="section panel">
                  <div className="section-head">
                    <div>
                      <h2 className="lottery-title" aria-label={config.name}>
                        <span className="lottery-title-logo" style={{ ['--lot' as string]: config.color }}>
                          <LotteryLogo id={config.id} name={config.name} />
                        </span>
                      </h2>
                      <p className="volante-subtitle">
                        {isMobile ? 'Pincel + toque nas bolas' : 'Toque nas bolas e sorteie'}
                      </p>
                    </div>
                  </div>

                  <VolanteStatusBar summary={volanteSummary} color={config.color} />

                  {config.id === 'supersete' ? (
                    <SuperSeteGrid
                      filters={filters}
                      color={config.color}
                      onChangePicks={(picks) =>
                        setFilters((prev) => ({
                          ...prev,
                          columnPicks: picks,
                          columns: columnsFromPicks(picks),
                        }))
                      }
                      onClear={clearSelection}
                      onComplete={completeSelection}
                    />
                  ) : (
                    <NumberGrid
                      config={config}
                      filters={filters}
                      frequencies={frequencies}
                      onToggle={toggleNumber}
                      onSelectAll={selectAllNumbers}
                      onClearSelection={clearSelection}
                      onCompleteSelection={completeSelection}
                      onPickHot={pickManyNumbers}
                      compactLegend={gerarMode === 'manual' || isMobile}
                      paintMode={isMobile ? volantePaint : 'cycle'}
                      onPaintModeChange={
                        isMobile
                          ? (mode) => {
                              if (mode === 'cycle') return
                              setVolantePaint(mode)
                            }
                          : undefined
                      }
                    />
                  )}

                  <div className="actions volante-actions">
                    <button type="button" className="btn btn-primary" onClick={handleGenerate}>
                      Sortear {filters.gamesCount} jogo(s)
                      {volanteSummary.unitCost > 0
                        ? ` · ${volanteSummary.batchCost.toLocaleString('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                          })}`
                        : ''}
                    </button>
                    {selectedAsPreview && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                          const extra: GeneratedGame['extra'] = {}
                          if (lotteryId === 'timemania') extra.team = filters.team ?? TEAMS[0]
                          if (lotteryId === 'diadesorte') {
                            extra.month = filters.month ?? MONTHS[new Date().getMonth()]
                          }
                          if (lotteryId === 'maismilionaria' && filters.clovers?.length) {
                            extra.clovers = filters.clovers
                          }

                          const game: GeneratedGame = {
                            id: `manual-${Date.now()}`,
                            lotteryId,
                            numbers: selectedAsPreview,
                            batchId: `batch-${lotteryId}-${Date.now()}-manual`,
                            createdAt: new Date().toISOString(),
                            targetContest: contest ? nextContestNumber(contest) : undefined,
                            extra: Object.keys(extra).length ? extra : undefined,
                            analysis: analyzeGame(
                              lotteryId,
                              selectedAsPreview,
                              filters,
                              frequencies,
                              history,
                            ),
                          }
                          setPendingGames([game])
                          setPreview(game)
                          setAnimating(true)
                          showToast('Confira a seleção e confirme para salvar')
                        }}
                      >
                        Pré-visualizar
                      </button>
                    )}
                  </div>
                </div>
              )}

              {gerarMode === 'auto' && (
                <div className="section panel auto-hero">
                  <div className="section-head">
                    <div>
                      <h2 className="lottery-title" aria-label={config.name}>
                        <span className="lottery-title-logo" style={{ ['--lot' as string]: config.color }}>
                          <LotteryLogo id={config.id} name={config.name} />
                        </span>
                      </h2>
                      <p>Orçamento → lote com histórico e filtros</p>
                    </div>
                  </div>
                  <AutoDailyPanel
                    key={`auto-${lotteryId}`}
                    lotteryId={lotteryId}
                    filters={filters}
                    nextContest={contest ? nextContestNumber(contest) : undefined}
                    spendCap={remainingForContest(calcRoi(saved, bankroll))}
                    onRun={handleAutoDaily}
                    onFiltersPatch={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
                    busy={animating}
                    embedded
                  />
                </div>
              )}

              {gerarMode !== 'auto' && (
                <FiltersPanel
                  config={config}
                  filters={filters}
                  history={history}
                  forecast={recommendForecast}
                  onChange={setFilters}
                  onClear={() => {
                    const base = defaultFilters(lotteryId)
                    const sumRange = calcSumRangeFromHistory(lotteryId, history, base.quantity)
                    setFilters(
                      sumRange
                        ? { ...base, sumMin: sumRange.sumMin, sumMax: sumRange.sumMax }
                        : base,
                    )
                    setRecommendForecast(null)
                  }}
                  onRecommend={handleRecommend}
                  expanded={filtersExpanded}
                  onToggleExpanded={() => setFiltersExpanded((v) => !v)}
                />
              )}
            </div>

            <div
              ref={drawPanelRef}
              className={`stack side-stack ${isMobile && !pendingGames.length ? 'mobile-collapsed' : ''}`}
            >
              {isMobile && !pendingGames.length ? (
                <details
                  className="mobile-extras"
                  open={mobileExtrasOpen}
                  onToggle={(e) => setMobileExtrasOpen((e.target as HTMLDetailsElement).open)}
                >
                  <summary>Mais opções (sorteio, odds, quentes)</summary>
                  <div className="mobile-extras-body">
                    <DrawAnimation
                      config={config}
                      game={preview}
                      games={pendingGames}
                      animating={animating}
                      pendingCount={pendingGames.length}
                      onDone={() => setAnimating(false)}
                      onConfirm={handleConfirmSave}
                      onDiscard={handleDiscardPending}
                      onRegenerate={handleGenerate}
                      onSelectGame={(g) => {
                        setPreview(g)
                        setAnimating(false)
                      }}
                    />
                    {gerarMode === 'manual' && (
                      <OddsCard
                        key={`odds-m-${lotteryId}`}
                        lotteryId={lotteryId}
                        games={oddsGames}
                        pick={filters.quantity}
                        gamesCount={filters.gamesCount}
                        onOptimizeStrategy={handleOptimizeStrategy}
                        onAddGames={handleAddGamesSameCartela}
                      />
                    )}
                  </div>
                </details>
              ) : (
                <>
                  <DrawAnimation
                    config={config}
                    game={preview}
                    games={pendingGames}
                    animating={animating}
                    pendingCount={pendingGames.length}
                    onDone={() => setAnimating(false)}
                    onConfirm={handleConfirmSave}
                    onDiscard={handleDiscardPending}
                    onRegenerate={handleGenerate}
                    onSelectGame={(g) => {
                      setPreview(g)
                      setAnimating(false)
                    }}
                  />

                  {gerarMode === 'manual' && (pendingGames.length > 0 || oddsGames.length > 0) && (
                    <OddsCard
                      key={`odds-manual-${lotteryId}`}
                      lotteryId={lotteryId}
                      games={pendingGames.length ? pendingGames : oddsGames}
                      pick={filters.quantity}
                      gamesCount={filters.gamesCount}
                      onOptimizeStrategy={handleOptimizeStrategy}
                      onAddGames={handleAddGamesSameCartela}
                    />
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'ferramentas' && (
        <ToolsHub
          active={mobileTool}
          onPick={(id) => {
            if (id === 'sim') {
              setSimOpen(true)
              setMobileTool(null)
              return
            }
            setMobileTool(id)
          }}
          onBack={() => setMobileTool(null)}
        >
          {mobileTool === 'stats' && (
            <StatsProjectionPanel
              key={`tools-stats-${lotteryId}`}
              lotteryId={lotteryId}
              filters={filters}
              history={history}
              frequencies={frequencies}
              pendingGames={pendingGames.length ? pendingGames : oddsGames}
              onOpenSimulator={() => setSimOpen(true)}
              onApplyFilters={(next, summary) => {
                setFilters(next)
                setRecommendForecast(null)
                showToast(`Filtros sugeridos · ${summary}`)
              }}
              onGenerate={(numsList, tag) => {
                const target = contest ? nextContestNumber(contest) : undefined
                const batchId = `batch-${lotteryId}-stats-${Date.now()}`
                const games = numsList.map((numbers, i) => ({
                  id: `${lotteryId}-stats-${Date.now()}-${i}`,
                  lotteryId,
                  numbers,
                  batchId,
                  createdAt: new Date().toISOString(),
                  targetContest: target,
                  strategyTags: ['estatistica', tag],
                  analysis: analyzeGame(lotteryId, numbers, filters, frequencies, history),
                }))
                setPendingGames(games)
                setOddsGames(games)
                setPreview(games[0] ?? null)
                setAnimating(true)
                setTab('gerar')
                setGerarMode(isMobile ? 'auto' : gerarMode)
                setMobileTool(null)
                showToast(`Lote estatístico · ${games.length} jogos · ${tag}`)
              }}
              onPatchPool={(selected) => pickManyNumbers(selected)}
            />
          )}
          {mobileTool === 'sieve' && (
            <SievePanel
              key={`tools-sieve-${lotteryId}`}
              lotteryId={lotteryId}
              filters={filters}
              history={history}
              onGenerate={(numsList, report) => {
                const target = contest ? nextContestNumber(contest) : undefined
                const batchId = `batch-${lotteryId}-sieve-${Date.now()}`
                const games = numsList.map((numbers, i) => ({
                  id: `${lotteryId}-sieve-${Date.now()}-${i}`,
                  lotteryId,
                  numbers,
                  batchId,
                  createdAt: new Date().toISOString(),
                  targetContest: target,
                  strategyTags: ['peneira', `janela-${report.window}`],
                  analysis: analyzeGame(
                    lotteryId,
                    numbers,
                    {
                      ...filters,
                      selected: report.pool,
                      fixed: filters.fixed.filter((n) => report.pool.includes(n)),
                    },
                    frequencies,
                    history,
                  ),
                }))
                setFilters((prev) => ({
                  ...prev,
                  selected: report.pool,
                  gamesCount: games.length,
                }))
                setPendingGames(games)
                setOddsGames(games)
                setPreview(games[0] ?? null)
                setAnimating(true)
                setTab('gerar')
                setMobileTool(null)
                showToast(
                  `Peneira · ${games.length} jogos só na sua pool · consistência ${report.consistency}%`,
                )
              }}
            />
          )}
          {mobileTool === 'chance' && (
            <OddsCard
              key={`tools-odds-${lotteryId}`}
              lotteryId={lotteryId}
              games={pendingGames.length ? pendingGames : oddsGames}
              pick={filters.quantity}
              gamesCount={filters.gamesCount}
              onOptimizeStrategy={handleOptimizeStrategy}
              onAddGames={handleAddGamesSameCartela}
            />
          )}
          {mobileTool === 'boost' && (
            <PrizeBoostPanel
              key={`tools-boost-${lotteryId}`}
              lotteryId={lotteryId}
              filters={filters}
              games={pendingGames.length ? pendingGames : oddsGames}
              history={history}
              onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
              onApplyBudget={handleApplyBudget}
              onGenerateBoosted={handleGenerateBoosted}
            />
          )}
          {mobileTool === 'cover' && (
            <CoverPanel
              key={`tools-cover-${lotteryId}`}
              lotteryId={lotteryId}
              filters={filters}
              frequencies={frequencies}
              onApply={(patch) => {
                setFilters((prev) => ({ ...prev, ...patch }))
                const result = runGenerate({
                  quantity: patch.quantity ?? filters.quantity,
                  gamesCount: patch.gamesCount ?? filters.gamesCount,
                  tune: false,
                  filtersPatch: patch,
                })
                if (result?.games.length) {
                  setTab('gerar')
                  setMobileTool(null)
                  showToast(`Fechamento · ${result.games.length} jogos · cobertura condicional`)
                }
              }}
            />
          )}
          {mobileTool === 'radar' && (
            <ContestRadar
              key={`tools-radar-${lotteryId}`}
              radar={radar}
              filters={filters}
              onApply={(patch) => {
                setFilters((prev) => ({ ...prev, ...patch }))
                showToast('Radar aplicado ao pool')
              }}
            />
          )}
        </ToolsHub>
      )}

      {tab === 'painel' && (
        <DashboardPanel
          games={saved}
          bankroll={bankroll}
          performance={performance}
          contest={contest}
          lotteryId={lotteryId}
          onOpenMeus={() => setTab('meus')}
          onOpenPremios={() => setTab('premios')}
          onOpenGerar={() => {
            setTab('gerar')
            setMobileTool(null)
          }}
        />
      )}

      {tab === 'meus' && (
        <SavedGames
          games={saved}
          checking={checking}
          bankroll={bankroll}
          onBankrollChange={setBankroll}
          performance={performance}
          onClearPerformance={() => {
            clearPerformance()
            setPerformance([])
          }}
          onExport={() => {
            const meta = downloadFullBackup()
            showToast(
              meta.complete
                ? `Backup completo · ${meta.gamesExported} jogo(s)`
                : meta.note ??
                    `Backup parcial · ${meta.gamesExported}/${meta.gamesInStorage} jogo(s)`,
            )
          }}
          onImport={(raw, mode) => {
            try {
              const result = importBackupJson(raw, mode)
              setSaved(result.games)
              setStorageIssue(getLastStorageIssue())
              if (result.restoredSections.includes('performance')) {
                setPerformance(loadPerformance())
              }
              if (result.restoredSections.includes('bankroll')) {
                setBankroll(loadBankroll())
              }
              const sections = result.restoredSections.join(', ')
              const extras = [
                result.invalidSkipped
                  ? `${result.invalidSkipped} inválido(s) ignorado(s)`
                  : null,
                result.duplicatesMerged
                  ? `${result.duplicatesMerged} id(s) já existentes atualizado(s)`
                  : null,
                result.warnings[0] ?? null,
              ]
                .filter(Boolean)
                .join(' · ')
              showToast(
                mode === 'replace'
                  ? `Substituído v${result.version} (${sections})${extras ? ` · ${extras}` : ''}`
                  : `Mesclado v${result.version} · ${result.games.length} jogo(s)${
                      extras ? ` · ${extras}` : ''
                    }`,
              )
            } catch (err) {
              setStorageIssue(getLastStorageIssue())
              showToast(
                err instanceof Error
                  ? err.message
                  : 'Falha ao importar. Dados atuais preservados.',
              )
            }
          }}
          onPurchase={(ids, purchased) => {
            runGameMutation(
              () => markGamesPurchased(ids, purchased),
              purchased ? 'Lote marcado como comprado' : 'Compra desmarcada',
            )
          }}
          onNotify={showToast}
          onCheck={(g) => void handleCheck(g)}
          onCheckBatch={(gs, concurso) => void handleCheckBatch(gs, concurso)}
          onCheckAll={handleCheckAll}
          onRetarget={handleRetargetGames}
          onRefine={(gs) => void handleRefineFromGroup(gs)}
          onRemove={(id) => runGameMutation(() => removeGame(id))}
          onRemoveGames={(ids) => runGameMutation(() => removeGames(ids))}
          onClear={() => {
            clearGames()
            setSaved([])
            setStorageIssue(null)
            showToast('Todos os jogos foram removidos. Outros dados (banca/agenda) preservados.')
          }}
        />
      )}

      {tab === 'premios' && (
        <PrizeInfo
          config={config}
          contest={contest}
          history={history}
          loading={loadingApi}
          error={apiError}
          warning={apiWarning}
          freshness={apiFreshness}
          onRefreshLatest={async () => {
            setLoadingApi(true)
            setApiError(null)
            try {
              const latest = await fetchLatest(lotteryId, { force: true })
              setContest(latest)
              setApiFreshness(describeContestFreshness(latest))
              const { contests: hist, meta } = await fetchHistoryDetailed(lotteryId, 60, {
                force: true,
              })
              setHistory(hist)
              setFrequencies(calcFrequencies(hist, config.min, config.max))
              if (meta.warning) setApiWarning(meta.warning)
              else setApiWarning(null)
              setApiFreshness(
                `${formatFreshnessLabel(meta.freshness)} · ${hist.length} concursos · consultado ${formatFetchedAt(meta.fetchedAt)}`,
              )
              showToast('Resultados atualizados')
            } catch (err) {
              const cached = peekCachedLatest(lotteryId)
              if (cached) {
                setContest(cached)
                setApiWarning(
                  'Falha na atualização — mantendo cache validado (pode estar desatualizado)',
                )
                setApiFreshness(describeContestFreshness(cached))
              } else {
                setApiError(err instanceof Error ? err.message : 'Falha ao atualizar')
              }
            } finally {
              setLoadingApi(false)
            }
          }}
        />
      )}

      {toast && <div className="toast">{toast}</div>}

      {simOpen && (
        <div
          className="sim-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSimOpen(false)
          }}
        >
          <div
            className="sim-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Simulador de lote"
          >
            <div className="sim-modal-head">
              <div>
                <strong>Simulador</strong>
                <span>Testa o lote nos resultados oficiais — calibra expectativa</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSimOpen(false)
                  if (mobileTool === 'sim') setMobileTool(null)
                }}
              >
                Fechar
              </button>
            </div>
            <LotSimulator
              key={`sim-modal-${lotteryId}`}
              lotteryId={lotteryId}
              games={pendingGames.length ? pendingGames : oddsGames}
              history={history}
            />
          </div>
        </div>
      )}

      <nav className="mobile-bottom-nav" aria-label="Navegação principal">
        <button
          type="button"
          className={tab === 'painel' ? 'is-on' : ''}
          onClick={() => {
            setTab('painel')
            setMobileTool(null)
          }}
        >
          <span className="mob-ico" aria-hidden>
            ▣
          </span>
          Início
        </button>
        <button
          type="button"
          className={tab === 'gerar' ? 'is-on' : ''}
          onClick={() => {
            setTab('gerar')
            setMobileTool(null)
          }}
        >
          <span className="mob-ico" aria-hidden>
            ✦
          </span>
          Gerar
        </button>
        <button
          type="button"
          className={tab === 'ferramentas' ? 'is-on' : ''}
          onClick={() => setTab('ferramentas')}
        >
          <span className="mob-ico" aria-hidden>
            ⌗
          </span>
          Ferramentas
        </button>
        <button
          type="button"
          className={tab === 'meus' ? 'is-on' : ''}
          onClick={() => setTab('meus')}
        >
          <span className="mob-ico" aria-hidden>
            ▤
          </span>
          Jogos
        </button>
        <button
          type="button"
          className={tab === 'premios' ? 'is-on' : ''}
          onClick={() => setTab('premios')}
        >
          <span className="mob-ico" aria-hidden>
            ★
          </span>
          Prêmios
        </button>
      </nav>

      {logoutConfirmOpen && (
        <div
          className="logout-overlay"
          role="presentation"
          onClick={() => setLogoutConfirmOpen(false)}
        >
          <div
            className="logout-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            aria-describedby="logout-desc"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="logout-title">Sair da conta?</h3>
            <p id="logout-desc">
              Tem certeza que deseja sair? Seus jogos continuam salvos neste aparelho — só volta
              para a tela de login.
            </p>
            <div className="logout-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setLogoutConfirmOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  authLogout()
                  setLogoutConfirmOpen(false)
                  setAuthed(false)
                }}
              >
                Sim, sair
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
