# Changelog

## 2.0.0 — Loterias Plus 2.0

Lançamento consolidado do ciclo de desenvolvimento 2.0 (FASES 1–9).

### Principais melhorias

- **Matemática e premiação:** regras oficiais centralizadas (`prizeRules`), Dupla Sena com dois sorteios, preços com guardas, testes de confiabilidade.
- **API e cache:** cascata proxy → Caixa → espelho; freshness (`updated` / `stale` / `unavailable` / `incomplete`); cache persistente `loteriaplus-api-cache-v1`.
- **Meus Jogos e backup:** filtros, sem truncamento silencioso; backup **v2** completo + compatibilidade **v1**; Substituir / Mesclar / Cancelar; auth fora do backup.
- **Volantes:** status de seleção/custo; Super Sete com 7 colunas (máx. 3 dígitos); Completar / Limpar; mobile.
- **Dashboard e relatórios:** indicadores reais; CSV (BOM + `;`) e impressão/PDF; diferenciação gasto × rateio × prêmio identificado.
- **Visual:** identidade profissional; temas claro/escuro persistentes; navegação desktop/mobile.
- **Segurança e dados:** validação/quarentena de LocalStorage (jogos, perf, agenda, banca, favoritos); CSV Injection mitigado; mensagens honestas em falha de quota; limitações da auth local documentadas.

### Modalidades

Mega-Sena, Lotofácil, Quina, Lotomania, Timemania, Dia de Sorte, Dupla Sena, Super Sete, +Milionária.

### Notas

- Persistência apenas no navegador (sem backend).
- Autenticação local é gate visual — não é login de servidor.
- Publicação: build → pasta `docs/` → GitHub Pages (`base: './'`).
