import { useEffect, useMemo, useState } from 'react'
import { describeContestFreshness, fetchContest, fetchLatest } from '../services/api'
import { formatMoney, padNumber } from '../services/math'
import type { ContestResult, LotteryConfig } from '../types/lottery'
import { Ball } from './Ball'
import { LotteryLogo } from './LotterySymbol'

type Props = {
  config: LotteryConfig
  contest: ContestResult | null
  history?: ContestResult[]
  loading?: boolean
  error?: string | null
  warning?: string | null
  freshness?: string | null
  /** Atualização manual forçada (invalida soft cache). */
  onRefreshLatest?: () => void | Promise<void>
}

export function PrizeInfo({
  config,
  contest: latest,
  history = [],
  loading,
  error,
  warning,
  freshness,
  onRefreshLatest,
}: Props) {
  const [view, setView] = useState<ContestResult | null>(latest)
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [jump, setJump] = useState('')
  const [reveal, setReveal] = useState(0)
  const localFreshness = freshness ?? (view ? describeContestFreshness(view) : null)

  useEffect(() => {
    setView(latest)
    setLocalError(null)
    setJump(latest ? String(latest.concurso) : '')
  }, [config.id, latest?.concurso])

  useEffect(() => {
    if (!view?.dezenas?.length) {
      setReveal(0)
      return
    }
    setReveal(0)
    let i = 0
    const id = window.setInterval(() => {
      i += 1
      setReveal(i)
      if (i >= view.dezenas.length + (view.dezenas2?.length ?? 0)) {
        window.clearInterval(id)
      }
    }, 55)
    return () => window.clearInterval(id)
  }, [view?.concurso, config.id])

  const isLatest = !!latest && !!view && view.concurso === latest.concurso
  const recent = useMemo(() => {
    const map = new Map<number, ContestResult>()
    for (const h of history) map.set(h.concurso, h)
    if (latest) map.set(latest.concurso, latest)
    if (view) map.set(view.concurso, view)
    return [...map.values()].sort((a, b) => b.concurso - a.concurso).slice(0, 12)
  }, [history, latest, view])

  async function loadContest(n: number) {
    if (!Number.isFinite(n) || n < 1) {
      setLocalError('Número de concurso inválido')
      return
    }
    if (view?.concurso === n && !busy) return
    setBusy(true)
    setLocalError(null)
    try {
      if (latest && n === latest.concurso) {
        setView(latest)
        setJump(String(n))
        return
      }
      const fromHist = history.find((h) => h.concurso === n)
      if (fromHist) {
        setView(fromHist)
        setJump(String(n))
        return
      }
      const data = await fetchContest(config.id, n)
      setView(data)
      setJump(String(n))
    } catch {
      setLocalError(`Não foi possível carregar o concurso ${n}`)
    } finally {
      setBusy(false)
    }
  }

  async function goLatest() {
    setBusy(true)
    setLocalError(null)
    try {
      const data = latest ?? (await fetchLatest(config.id))
      setView(data)
      setJump(String(data.concurso))
    } catch {
      setLocalError('Falha ao buscar o último concurso')
    } finally {
      setBusy(false)
    }
  }

  async function refreshNow() {
    setBusy(true)
    setLocalError(null)
    try {
      if (onRefreshLatest) {
        await onRefreshLatest()
        return
      }
      const data = await fetchLatest(config.id, { force: true })
      setView(data)
      setJump(String(data.concurso))
    } catch {
      setLocalError('Não foi possível atualizar — mantendo dados anteriores se houver')
    } finally {
      setBusy(false)
    }
  }

  function goPrev() {
    if (!view) return
    void loadContest(view.concurso - 1)
  }

  function goNext() {
    if (!view || !latest) return
    if (view.concurso >= latest.concurso) return
    void loadContest(view.concurso + 1)
  }

  const showError = localError || error

  return (
    <div
      className="section panel prize-stage themed-side"
      style={{ ['--lot' as string]: config.color, ['--filter-accent' as string]: config.color }}
    >
      <div className="prize-stage-head">
        <div className="prize-stage-brand">
          <span className="lottery-title-logo" style={{ ['--lot' as string]: config.color }}>
            <LotteryLogo id={config.id} name={config.name} />
          </span>
          <div>
            <h3>Resultado oficial</h3>
            <p>
              {isLatest ? 'Concurso mais recente' : `Consultando concurso ${view?.concurso ?? '—'}`}
              {view?.data ? ` · ${view.data}` : ''}
            </p>
          </div>
        </div>

        <div className="prize-nav">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={goPrev}
            disabled={!view || busy || view.concurso <= 1}
            title="Concurso anterior"
          >
            ←
          </button>
          <form
            className="prize-jump"
            onSubmit={(e) => {
              e.preventDefault()
              void loadContest(Number(jump))
            }}
          >
            <label>
              Concurso
              <input
                type="number"
                min={1}
                value={jump}
                onChange={(e) => setJump(e.target.value)}
                disabled={busy}
              />
            </label>
            <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>
              Ir
            </button>
          </form>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={goNext}
            disabled={!view || !latest || busy || view.concurso >= latest.concurso}
            title="Próximo concurso"
          >
            →
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void goLatest()}
            disabled={busy || isLatest}
          >
            Último
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void refreshNow()}
            disabled={busy || loading}
            title="Consulta a rede de novo (não usa só o cache)"
          >
            Atualizar
          </button>
        </div>
      </div>

      {(loading || busy) && <p className="muted prize-status">Buscando resultado da Caixa…</p>}
      {showError && <p className="prize-error">{showError}</p>}
      {!showError && warning && <p className="prize-warning">{warning}</p>}
      {localFreshness && !loading && (
        <p
          className="prize-freshness"
          title="Estado ≠ data do sorteio. Cache não é declarado como atualizado."
        >
          {localFreshness}
        </p>
      )}

      {view && !loading && (
        <>
          <div className="prize-hero">
            <div className="prize-hero-meta">
              <div className="prize-hero-contest">
                <span>Concurso</span>
                <strong key={view.concurso} className="prize-contest-num">
                  {view.concurso}
                </strong>
              </div>
              <div className="prize-hero-chips">
                {view.acumulado && <span className="prize-chip is-acc">Acumulou</span>}
                {isLatest && <span className="prize-chip is-live">Atual</span>}
                {view.dataProximoConcurso && (
                  <span className="prize-chip">Próx. {view.dataProximoConcurso}</span>
                )}
                {view.numeroConcursoProximo != null && (
                  <span className="prize-chip">#{view.numeroConcursoProximo}</span>
                )}
              </div>
            </div>

            <div className="prize-draw-block">
              <div className="prize-draw-label">
                <span>{view.dezenas2?.length ? '1º sorteio' : 'Dezenas sorteadas'}</span>
                <small>
                  {view.dezenas2?.length
                    ? 'Dupla Sena — primeiro resultado'
                    : `${view.dezenas.length} número(s)`}
                </small>
              </div>
              <div className="prize-balls">
                {view.dezenas.map((n, i) => (
                  <span
                    key={`${view.concurso}-a-${n}-${i}`}
                    className={`prize-ball-wrap ${i < reveal ? 'is-in' : ''}`}
                    style={{ ['--i' as string]: i }}
                  >
                    <Ball
                      number={n}
                      zeroPad={config.zeroPad}
                      state="selected"
                      color={config.color}
                      size="xl"
                      variant="premium"
                      index={i}
                      enter={i < reveal}
                    />
                  </span>
                ))}
              </div>
            </div>

            {view.dezenas2 && view.dezenas2.length > 0 && (
              <div className="prize-draw-block prize-draw-second">
                <div className="prize-draw-label">
                  <span>2º sorteio</span>
                  <small>Dupla Sena — confira os dois resultados do mesmo concurso</small>
                </div>
                <div className="prize-balls">
                  {view.dezenas2.map((n, i) => {
                    const idx = i + view.dezenas.length
                    return (
                      <span
                        key={`${view.concurso}-b-${n}-${i}`}
                        className={`prize-ball-wrap ${idx < reveal ? 'is-in' : ''}`}
                        style={{ ['--i' as string]: idx }}
                      >
                        <Ball
                          number={n}
                          zeroPad={config.zeroPad}
                          state="selected"
                          color={config.color}
                          size="xl"
                          variant="premium"
                          index={idx}
                          enter={idx < reveal}
                        />
                      </span>
                    )
                  })}
                </div>
              </div>
            )}

            {(view.trevos?.length || view.timeCoracao || view.mesSorte) && (
              <div className="prize-extra-row">
                {view.trevos?.length ? (
                  <div className="prize-extra">
                    <span>Trevos</span>
                    <strong>{view.trevos.map((t) => padNumber(t, true)).join(' · ')}</strong>
                  </div>
                ) : null}
                {view.timeCoracao ? (
                  <div className="prize-extra">
                    <span>Time do coração</span>
                    <strong>{view.timeCoracao}</strong>
                  </div>
                ) : null}
                {view.mesSorte ? (
                  <div className="prize-extra">
                    <span>Mês da sorte</span>
                    <strong>{view.mesSorte}</strong>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          <div className="prize-jackpot" key={`jackpot-${view.concurso}`}>
            <div className="prize-jackpot-glow" aria-hidden />
            <div className="prize-jackpot-copy">
              <span className="prize-jackpot-label">
                {isLatest ? 'Premiação atual' : 'Estimativa do próximo'}
                {view.acumulado ? ' · acumulada' : ''}
              </span>
              <strong className="prize-jackpot-value">
                {view.valorEstimadoProximoConcurso
                  ? formatMoney(view.valorEstimadoProximoConcurso)
                  : '—'}
              </strong>
              <p className="prize-jackpot-sub">
                {view.numeroConcursoProximo != null
                  ? `Próximo concurso ${view.numeroConcursoProximo}`
                  : 'Próximo concurso'}
                {view.dataProximoConcurso ? ` · ${view.dataProximoConcurso}` : ''}
              </p>
            </div>
            <div className="prize-jackpot-side">
              <div>
                <span>Arrecadação</span>
                <strong>
                  {view.valorArrecadado ? formatMoney(view.valorArrecadado) : '—'}
                </strong>
              </div>
              <div>
                <span>Este concurso</span>
                <strong>{view.concurso}</strong>
              </div>
            </div>
          </div>

          <div className="prize-rateio" key={`rateio-${view.concurso}`}>
            <div className="prize-rateio-head">
              <div>
                <h4>Rateio do concurso {view.concurso}</h4>
                <p>Quanto saiu em cada faixa</p>
              </div>
            </div>
            {view.listaRateioPremio.length === 0 ? (
              <p className="muted">Sem faixas de rateio neste retorno.</p>
            ) : (
              <div className="prize-faixas">
                <div className="prize-faixas-legend" aria-hidden>
                  <span>Faixa</span>
                  <span>Ganhadores</span>
                  <span>Valor</span>
                </div>
                {view.listaRateioPremio.map((p, idx) => {
                  const noWinner = p.numeroDeGanhadores === 0
                  const main = idx === 0
                  return (
                    <div
                      key={`${p.faixa}-${p.descricaoFaixa}`}
                      className={[
                        'prize-faixa',
                        main ? 'is-main' : '',
                        noWinner ? 'is-empty' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={{ ['--tier-i' as string]: idx }}
                    >
                      <div className="prize-faixa-name">
                        <strong>{p.descricaoFaixa}</strong>
                        {noWinner && <small>não houve ganhador</small>}
                      </div>
                      <div className="prize-faixa-winners">
                        {p.numeroDeGanhadores.toLocaleString('pt-BR')}
                      </div>
                      <div className="prize-faixa-value">
                        {formatMoney(p.valorPremio)}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {recent.length > 1 && (
            <div className="prize-recent">
              <div className="prize-rateio-head">
                <h4>Outros concursos</h4>
                <p>Toque para ver o resultado</p>
              </div>
              <div className="prize-recent-list">
                {recent.map((c) => (
                  <button
                    key={c.concurso}
                    type="button"
                    className={`prize-recent-chip ${
                      view.concurso === c.concurso ? 'is-on' : ''
                    }`}
                    onClick={() => void loadContest(c.concurso)}
                    disabled={busy}
                  >
                    <strong>{c.concurso}</strong>
                    <small>{c.data || '—'}</small>
                    {c.acumulado ? <em>Acum.</em> : null}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
