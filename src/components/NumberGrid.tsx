import { padNumber } from '../services/math'
import { Ball } from './Ball'
import type { FrequencyStat, GameFilters, LotteryConfig } from '../types/lottery'

type Props = {
  config: LotteryConfig
  filters: GameFilters
  frequencies?: FrequencyStat[]
  onToggle: (n: number) => void
  onSelectAll: () => void
  onClearSelection: () => void
  onPickHot?: (nums: number[]) => void
  compactLegend?: boolean
}

export function NumberGrid({
  config,
  filters,
  frequencies,
  onToggle,
  onSelectAll,
  onClearSelection,
  onPickHot,
  compactLegend = false,
}: Props) {
  const ranked = frequencies ?? []
  const topHot = ranked.slice(0, 10)
  const hotSet = new Set(topHot.map((f) => f.number))
  const coldSet = new Set(
    [...ranked].sort((a, b) => a.count - b.count || a.number - b.number).slice(0, 8).map((f) => f.number),
  )
  const nums: number[] = []
  for (let n = config.min; n <= config.max; n++) nums.push(n)

  const isLotomania = config.id === 'lotomania'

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

  const isLotofacil = config.id === 'lotofacil'
  const useDecadeRows =
    isLotomania ||
    config.id === 'megasena' ||
    config.id === 'quina' ||
    config.id === 'timemania' ||
    config.id === 'duplasena' ||
    config.id === 'maismilionaria'

  // Lotofácil: grade 5×5; Mega/Time/Quina: fileiras por dezena (menos scroll no app)
  const lotofacilRows = isLotofacil
    ? Array.from({ length: 5 }, (_, row) => ({
        label: `L${row + 1}`,
        numbers: nums.filter((n) => Math.ceil(n / 5) === row + 1),
      }))
    : null

  const decadeGroups = useDecadeRows
    ? Array.from({ length: 10 }, (_, decade) => {
        const start = decade * 10
        const end = start + 9
        return {
          label: `${String(start).padStart(2, '0')}-${String(end).padStart(2, '0')}`,
          numbers: nums.filter((n) => n >= start && n <= end),
        }
      }).filter((g) => g.numbers.length > 0)
    : null

  const showLinhas = filters.strategies?.includes('lotofacil_linhas')
  const showColunas = filters.strategies?.includes('lotofacil_colunas')

  const total = config.max - config.min + 1
  const hasSelection =
    filters.selected.length > 0 || filters.fixed.length > 0 || filters.excluded.length > 0
  const allSelected =
    filters.selected.length >= total && filters.fixed.length === 0 && filters.excluded.length === 0

  return (
    <div>
      <div className={`click-legend ${compactLegend ? 'is-compact' : ''}`}>
        <div className="click-legend-top">
          <p className="click-legend-title">
            {compactLegend ? 'Toque nas bolas · quentes marcadas no volante' : 'Clique na bola para alternar'}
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
        {!compactLegend && (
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

      {lotofacilRows ? (
        <div className={`lotofacil-board ${showLinhas ? 'show-lines' : ''} ${showColunas ? 'show-cols' : ''}`}>
          {lotofacilRows.map((group) => (
            <div key={group.label} className="lotofacil-row" data-line={group.label}>
              {group.numbers.map((n) => (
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
          ))}
        </div>
      ) : decadeGroups ? (
        <div className="decade-board">
          {decadeGroups.map((group) => (
            <div key={group.label} className="decade-row">
              <span className="decade-tag">{group.label}</span>
              <div className="decade-balls" aria-label={`Dezenas ${group.label}`}>
                {group.numbers.map((n) => (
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
          ))}
        </div>
      ) : (
        <div className="number-grid">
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
      )}
    </div>
  )
}
