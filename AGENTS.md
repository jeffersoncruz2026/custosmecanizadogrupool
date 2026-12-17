<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Cost-panel-specific filter styling is scoped under `.painel-custo-filtros`; shared filter components retain their default appearance elsewhere. Why: visual changes to this panel must not restyle administration screens.

- Calculation rules live as pure functions in `src/lib/calc.ts` and `src/lib/parse.ts`, tested in `src/test/calc.test.ts`; pages never recompute costs. Why: one place for the business rules.
- Pages read data through `src/lib/data.ts` query options and `useAnalise()` (`src/lib/use-analise.ts`), using the browser Supabase client under RLS. Why: no server functions are needed.
- Month data is read with one request per month through the `ler_analise(competência)` database function (`analiseMesQ`), which wraps the aggregated views (`v_custos_agregados`, `v_custos_por_maquina`, `v_rateios`) and returns one JSON; all-month history comes from `ler_evolucao()` (`evolucaoQ`) with non-blocking `useQuery`. Why: paging the views re-ran the aggregation per 1,000-row page and made loading slow. Other large lists still page with `buscarTudo`.
- Global filters (competência, visão, coligada, tipo, unidade) live in the URL search of the pathless layout `src/routes/_painel/route.tsx`, read with `useFiltros()`. Why: they follow the user between pages.
- Only Microsoft accounts of the company domain `@otaviolage.com` may use the app: `/login` signs in with Supabase OAuth provider `azure`, and the `_painel` layout `beforeLoad` calls `verificarAcesso()` (`src/lib/acesso.ts`), which signs out any other domain. The domain rule is the pure function `emailCorporativo`, tested in `src/test/acesso.test.ts`. Why: the report is internal; the owner asked for corporate sign-in. The browser check is not security by itself: RLS and the `ler_*` functions must require an authenticated `@otaviolage.com` JWT (changed through Lovable).
- `xlsx` is installed from the SheetJS CDN tarball, not the npm registry. Why: the registry copy is outdated.
- A visão item for one complement of an account is stored as the text `CONTA ▸ COMPLEMENTO` (helpers `chaveItem`/`separarItem`/`colunaDoItem` in `src/lib/calc.ts`); split accounts are listed in `contas_por_complemento`, and `v_custos_agregados` fills `complemento` only for them. Why: keeps saved visões and `salvar_visao` unchanged while letting one account feed several columns.

- Vehicle cost tables render the selected view columns from `MaquinaLinha.colunas` and its maintenance remainder; never reclassify accounting descriptions in the table. Why: saved account/complement changes must match dashboard cards and table totals.
- The semi-trailer cost allocation is computed in the database by `ler_rateio_reboque(competências, coligada)` (read with `rateioReboqueQ`); `detalharVeiculos` only attaches its result to the rows and never recomputes the rate. Why: the owner wants the same values on every screen.
- `/administrador`, `/categorias`, `/locais`, `/responsaveis`, `/benchmark`, `/semirreboques`, `/conciliacao`, `/importar` and `/configuracoes` use `protegerAdministracao`; the layout shows their menu only when `ehAmbienteEditor` recognizes localhost or a Lovable preview host. Why: the owner wants these tools absent from the published app; host classification is not user authorization.
- Vehicle categories and locais are stored as JSON in the `parametros` table (`categorias_veiculo`/`categorias_lista`, `locais_veiculo`/`locais_lista`), read with `categoriasQ`, `listaCategoriasQ`, `vinculoLocaisQ`, `listaLocaisQ`; `calcular` fills `MaquinaLinha.categoria`/`local`, with `PENDENTE_CLASSIFICACAO`/`SEM_LOCAL` when absent. The driver/person in charge per vehicle follows the same pattern (`responsaveis_veiculo`, `responsaveisQ`, `parseResponsaveis`, `MaquinaLinha.responsavel`, null when absent) and is only displayed next to the vehicle name and in the Máquinas export. Why: no schema change was needed; ask Lovable for dedicated tables if these grow.
- The fuel benchmark uses only official PBEV/INMETRO values, imported through the ConsumoCarros API (`src/lib/benchmark.ts`), and stores the matched records with their source document, page and row in `parametros` (`benchmark_consumo`, read with `benchmarkQ`). Matching, fuel and comparison rules are pure functions in `calc.ts`/`parse.ts` (`descreverVeiculo`, `identificarRegistro`, `combustivelDosAbastecimentos`, `benchmarkDaLinha`); ambiguous matches stay `duvida` with the best-ranked official record as a suggestion shown in the report as "sugerido · validar" until validated, and nothing is estimated. Bump `VERSAO_REGRAS_BENCHMARK` when matching rules change so stored bases are rebuilt. Light flex vehicles are always compared against the official ethanol value (`combustivelParaComparar`); diesel and single-fuel records use their own fuel, and fueling data only separates diesel from gasoline/flex models. Why: the owner forbids estimated values, and the report must not call the API when it opens. `useBenchmark` refreshes the base when it is 30+ days old and never overwrites manual validations (`mesclarBaseBenchmark`). Vehicles outside PBEV (heavy trucks) get a manual reference typed by the user with a mandatory source (status `manual`, `aplicarReferenciaManual`/`validarReferenciaManual`); the automatic refresh keeps it untouched and the report labels it "Referência manual", never as official. Why: no official automatic source exists for heavy trucks in Brazil.
