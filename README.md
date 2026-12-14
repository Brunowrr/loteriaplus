# Loterias Plus 2.0

Gerador e organizador web das loterias brasileiras (Caixa): volantes, filtros, conferência, banca, dashboard e backup local.

Ferramenta de **organização + matemática combinatória** — sem garantia de lucro e sem falsa previsão.

**Versão:** 2.0.0  
**Stack:** React 19 · Vite 6 · TypeScript · LocalStorage · GitHub Pages (sem backend)

## Funcionalidades

- Nove modalidades: Mega-Sena, Lotofácil, Quina, Lotomania, Timemania, Dia de Sorte, Dupla Sena, Super Sete, +Milionária
- Gerador manual/automático, filtros, números quentes, chance combinatória
- Volantes com contador/custo; Super Sete em 7 colunas
- Meus Jogos: cadastro, filtros, conferência, compra registrada
- Backup **v2** (completo) e compatibilidade **v1**; Substituir / Mesclar / Cancelar
- Dashboard, relatórios, CSV e impressão/PDF
- Banca, agenda, favoritos, desempenho
- Temas claro e escuro
- API com cascata (proxy dev → Caixa → espelho) e cache com freshness

## Executar localmente

```bash
npm install
npm run dev
```

Abra `http://localhost:5173`.

Login local (hash no cliente) protege a demo pública — **não é autenticação de servidor**. Qualquer pessoa com DevTools pode contornar. Não use senha de outros serviços. Sessão e senha **nunca** entram no backup.

## Testes e build

```bash
npm test
npm run build
npm run preview
```

O build gera `dist/` e copia para `docs/` (GitHub Pages), com `.nojekyll` e `404.html`.

## Publicar no GitHub Pages

**Não faça deploy sem autorização do mantenedor.**

1. `npm run build` (atualiza `docs/`)
2. Commit de `docs/` + código
3. GitHub → Settings → Pages → Deploy from a branch → **main** → pasta **`/docs`**
4. URL típica: `https://<user>.github.io/<repo>/`

Detalhes e troubleshooting: [DEPLOY.md](./DEPLOY.md).  
Histórico: [CHANGELOG.md](./CHANGELOG.md).

`vite.config.ts` usa `base: './'` (caminhos relativos) para funcionar sob `/nome-do-repo/`.

## Backup e restauração

1. Em **Meus jogos**, exporte o backup (preferencialmente **completo v2**).
2. Para restaurar, importe o arquivo JSON e escolha:
   - **Substituir** — troca as seções cobertas pelo backup
   - **Mesclar** — atualiza IDs iguais sem duplicar; une o restante
   - **Cancelar** — não altera nada
3. Arquivos inválidos ou incompletos inconsistentes são rejeitados; em falha de gravação os dados anteriores são restaurados quando possível.
4. Auth e onboarding **não** fazem parte do backup.

## Armazenamento local

Chaves oficiais (não renomear):

| Chave | Conteúdo |
|---|---|
| `loteriaplus-games-v1` | Jogos |
| `loteriaplus-perf-v1` | Desempenho |
| `loteriaplus-agenda-v1` | Agenda |
| `loteriaplus-bankroll-v1` | Banca |
| `loteriaplus-fav-strategy-v1` | Favoritos |
| `loteriaplus-auth-v1` | Sessão local |
| `loteriaplus-onboard-v3` | Onboarding |
| `loteriaplus-api-cache-v1` | Cache de concursos |
| `loteriaplus-ui-theme-v1` | Tema claro/escuro |

Em corrupção, o app **não apaga** a chave oficial: coloca cópia em quarentena (`loteriaplus-*-quarantine-v1`) e avisa na interface.

## Limitações

- Sem backend: tudo no navegador do usuário
- Auth local = gate de demo, não segurança real
- Cache de API pode ficar `stale`; a UI não deve tratar cache como “ao vivo”
- Dependência da disponibilidade da API Caixa / espelho

## Licença / uso

Uso responsável. Jogue apenas com valores que possa perder.
