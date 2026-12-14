import { padNumber } from '../services/math'
import { Ball } from './Ball'
import type { FrequencyStat, GameFilters, LotteryConfig } from '../types/lottery'

export type VolantePaintMode = 'cycle' | 'select' | 'fix' | 'exclude'

type Props = {
  config: LotteryConfig
  filters: GameFilters
  frequencies?: FrequencyStat[]
  onToggle: (n: number) => void
  onSelectAll: () => void
  onClearSelection: () => void
  onCompleteSelection?: () => void
  onPickHot?: (nums: number[]) => void
  compactLegend?: boolean
  /** Mobile: pincel em vez do ciclo de 4 toques */
  paintMode?: VolantePaintMode
  onPaintModeChange?: (mode: VolantePaintMode) => void
}

/** Colunas da grade contínua (sem rótulos 00-09). */
function gridColumns(config: LotteryConfig): number {
  if (config.id === 'lotofacil') return 5
  if (config.id === 'diadesorte') return 7
  if (config.id === 'maismilionaria') return 10
  if (config.max - config.min + 1 >= 80) return 10
  return 10
}

export function NumberGrid({
  config,
  filters,
  frequencies,
  onToggle,
  onSelectAll,
  onClearSelection,
  onCompleteSelection,
  onPickHot,
  compactLegend = false,
  paintMode = 'cycle',
  onPaintModeChange,
}: Props) {
  const ranked = frequencies ?? []
  const topHot = ranked.slice(0, 10)
  const hotSet = new Set(topHot.map((f) => f.number))
  const coldSet = new Set(
    [...ranked]
      .sort((a, b) => a.count - b.count || a.number - b.number)
      .slice(0, 8)
      .map((f) => f.number),
  )
  const nums: number[] = []
  for (let n = config.min; n <= config.max; n++) nums.push(n)

  const isLotomania = config.id === 'lotomania'
  const cols = gridColumns(config)

  function stateOf(n: number) {
    if (filters.fixed.includes(n)) return 'fixed' as const
    if (filters.excluded.includes(n)) return 'excluded' as const
    if (filters.selected.includes(n)) return 'selected' as const
    return 'default' as const
  }

  const steps = [
    { click: '1º clique', label: 'Selecionar', className: 'legend-selected' },
    ...(config.filters.fix
      ? [{ click: '2º clique', label: 'Fixar', className: 'legend-fixed' }]
      : []),
    ...(config.filters.exclude
      ? [
          {
            click: config.filters.fix ? '3º clique' : '2º clique',
            label: 'Excluir',
            className: 'legend-excluded',
          },
        ]
      : []),
    {
      click: config.filters.fix && config.filters.exclude ? '4º clique' : 'próximo',
      label: 'Limpar',
      className: 'legend-clear',
    },
  ]

  const showLinhas = filters.strategies?.includes('lotofacil_linhas')
  const showColunas = filters.strategies?.includes('lotofacil_colunas')

  const total = config.max - config.min + 1
  const hasSelection =
    filters.selected.length > 0 || filters.fixed.length > 0 || filters.excluded.length > 0
  const allSelected =
    filters.selected.length >= total && filters.fixed.length === 0 && filters.excluded.length === 0

  const paintModes: { id: VolantePaintMode; label: string; show: boolean }[] = [
    { id: 'select', label: 'Marcar', show: true },
    { id: 'fix', label: 'Fixar', show: !!config.filters.fix },
    { id: 'exclude', label: 'Excluir', show: !!config.filters.exclude },
  ]

  return (
    <div className={isLotomania ? 'volante-lotomania' : undefined}>
      <div className={`click-legend ${compactLegend ? 'is-compact' : ''}`}>
        <div className="click-legend-top">
          <p className="click-legend-title">
            {paintMode !== 'cycle'
              ? 'Escolha o pincel e toque nas bolas'
              : compactLegend
                ? 'Toque nas bolas · quentes marcadas no volante'
                : 'Clique na bola para alternar'}
          </p>
          <div className="click-legend-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={allSelected}
              onClick={onSelectAll}
              title="Marca todas as dezenas no pool"
            >
              Todas
            </button>
            {onCompleteSelection && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onCompleteSelection}
                title={`Completa até ${filters.quantity} dezenas`}
                disabled={
                  filters.selected.length + filters.fixed.length >= filters.quantity
                }
              >
                Completar
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!hasSelection}
              onClick={onClearSelection}
              title="Limpa seleção, fixos e excluídos do volante"
            >
              Limpar
            </button>
          </div>
        </div>
        {onPaintModeChange && (
          <div className="volante-paint-bar" role="tablist" aria-label="Modo do volante">
            {paintModes
              .filter((m) => m.show)
              .map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={paintMode === m.id}
                  className={`gerar-mode-chip ${paintMode === m.id ? 'is-on' : ''}`}
                  onClick={() => onPaintModeChange(m.id)}
                >
                  {m.label}
                </button>
              ))}
          </div>
        )}
        {!compactLegend && paintMode === 'cycle' && (
          <div className="click-legend-items">
            {steps.map((s) => (
              <div key={s.label} className={`click-legend-item ${s.className}`}>
                <span className="click-legend-swatch" aria-hidden />
                <div>
                  <strong>{s.label}</strong>
                  <small>{s.click}</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {topHot.length > 0 && (
        <div className="volante-hot-strip">
          <span className="volante-hot-label">Quentes</span>
          <div className="volante-hot-balls">
            {topHot.slice(0, 8).map((f) => (
              <button
                key={f.number}
                type="button"
                className="volante-hot-chip"
                title={`${f.count}x no histórico`}
                onClick={() => onToggle(f.number)}
              >
                {padNumber(f.number, config.zeroPad)}
              </button>
            ))}
          </div>
          {onPickHot && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onPickHot(topHot.map((f) => f.number))}
            >
              Usar
            </button>
          )}
        </div>
      )}

      <div
        className={`number-grid volante-balls ${config.id === 'lotofacil' ? 'is-lotofacil' : ''} ${
          showLinhas ? 'show-lines' : ''
        } ${showColunas ? 'show-cols' : ''}`}
        style={{ ['--volante-cols' as string]: cols }}
        role="group"
        aria-label={`Volante ${config.shortName}`}
      >
        {nums.map((n) => (
          <Ball
            key={n}
            number={n}
            zeroPad={config.zeroPad}
            state={stateOf(n)}
            hot={hotSet.has(n)}
            cold={coldSet.has(n) && !hotSet.has(n)}
            color={config.color}
            onClick={() => onToggle(n)}
          />
        ))}
      </div>
    </div>
  )
}
