# HANDOFF.md — Libreta de relevo (Antigravity ⇄ Claude Code)

> Última actualización: **2026-12-30** por **Antigravity**

## Estado actual: **Sprint 2 · Fase S2-F0 implementada (pendiente de prueba real en LoL)** sobre `SPRINT_2_SPEC.md`
- **Carpeta:** `C:\Users\PC\Desktop\Proyecto Prio`
- **Servidor local:** `http://127.0.0.1:4747` (iniciable con doble clic en `start-prio.bat`)
- **Estado de checks:**
  - `npm.cmd run typecheck` → OK (0 errores en servidor y cliente)
  - `npm.cmd test` → **54/54 tests en verde** (`vitest`: 8 F0 + 9 F1 + 10 F2 + 5 F3 + 7 engines + 15 S2-F0)
  - `npm.cmd run build` → OK (`client/dist/` con fuentes `.woff2` locales y `server/dist/` compilados)
- **Parche DataDragon activo:** `16.24.1` (`championFull.json` en `es_MX`, **173 campeones**: `55 curated / 118 base / 0 auto`)

## Resumen de fase S2-F0 (Correcciones de la auditoría A1–A12)
- **A1 / A2 (`lcu.ts`, `gameplanEngine.ts`, `GameplanView.tsx`):** `mapPosition` ahora devuelve `Role | null`. Si no hay posición asignada, tu rol usa `config.primaryRole`. El rival de línea (y la alerta de `Gank temprano`) solo se muestra como `"Rival probable"` (`enemyLanerConfidence: 'likely'`) cuando **exactamente un** enemigo sin posición coincide en rol; con 0 o ≥2 queda `null`. Con `:2999` activo, `position` manda y confirma.
- **A3 (`state/sessionState.ts`, `index.ts`):** El `Plan` y las variantes elegidas en Draft (`manualDraftVariants`) se conservan durante `GameStart`, `InProgress`, `Reconnect` y mientras `:2999` esté activo; se limpian al entrar en `EndOfGame`, `WaitingForStats`, `Lobby`, `None`, o al iniciar un nuevo `ChampSelect`.
- **A4 (`matchStore.ts`, `historyService.ts`, `index.ts`):** `ProfileStoreData` guarda `accountKey`, `riotApiPuuid` y `riotApiKeyHash` (compatible con archivos antiguos sin esos campos). Con LoL cerrado + Riot API Key + mismo Riot ID, sincronizar conserva las partidas del disco y usa `riotApiPuuid` (no el PUUID del LCU) para Autopsia. No mezcla historiales si el Riot ID difiere, y cambiar la API Key borra `riotApiPuuid`.
- **A5 / A6 / A7 / A8 (`ddragon.ts`, `liveClient.ts`, `adaptiveBuildEngine.ts`, `LiveCoachView.tsx`):**
  - **A5:** Con 6 ítems completos (sin contar amuleto por ID ni `slot: 6`), devuelve `buildComplete: true`, sin sugerencias de compra ni oro faltante, respetando slots disponibles.
  - **A6:** `ownsOrUpgraded` recorre el árbol `from` (con respaldo estático para botas/componentes) para reconocer mejoras como `3175` (*Zapatos de Lanzahechizos*) y no volver a sugerir `1001`/`3020`.
  - **A7:** La variante elegida en Draft (ej. Shaco AP) se propaga a `Plan` y `En Vivo` (usando también `inferLiveVariantDamage` y stats si no hay selección manual).
  - **A8:** Con `2420` (*Guardabrazo*) ya comprado, no vuelve a sugerir `1029` (*Armadura de Tela*).
- **A9 / A10 (`simulator/scenarios.ts`, `gameplanEngine.ts`):** El escenario Demo resuelve `championId` y `championName` desde `championPool[0]`. Si el jugador no ha elegido campeón, `generateGameplan30s` devuelve `null` (espera).
- **A11 (`lcu.ts`):** `importRunePageToLcu` solo devuelve `NO_SLOT` cuando el error del LCU indica límite de páginas; el resto devuelve `INTERNAL`.
- **A12 (`config.ts`):** `config.json` corrupto se renombra a `config.json.corrupt` (sin perder la API Key) y `saveConfig` escribe de forma atómica (`.tmp` + rename).
- **A13:** Diferido a `S2-F4` según `SPRINT_2_SPEC.md`.

### Puntos [VERIFICAR] pendientes en LoL real (S2-F0)
- **A3:** Confirmar el momento exacto del cambio de fase del LCU durante la pantalla de carga en una partida real.
- **A5:** Confirmar el índice exacto de `slot` del amuleto en `:2999` (mientras tanto también se detecta por ID `3340/3363/3364/3330`).

## Resumen de fases completadas del Sprint 1
- **F0 — Seguridad y confianza:** Runas seguras (nunca borra páginas del usuario), protección `Host`/`Origin` + `PublicUserConfig` sin exponer Riot API Key, `DATA_DIR` único con migración segura, runa `8140` e ítems vigentes `16.24.1`.
- **F1 — Cobertura de los 173 campeones:** `championBase.ts`, `championClassifier.ts`, 55 `curated` (incl. Shaco AD/AP, Teemo, Shen, Heimerdinger, Ezreal con Manamune, Yasuo con `playTip`), `118 base`, `0 auto`, `GET /api/champions`, `POST /api/draft/variant`, `rawChampionName` y `pen: 0`.
- **F2 — Historial multi-jugador, Perfil real, Stats y Autopsia honesta:** `matchStore.ts` (`data/profiles/<sha256_16>.json`), `statsEngine.ts`, `historyService.ts`, Autopsia contra rival de línea real (`lane_opponent`), `deathTimes` para misión temprana, endpoints REST `/api/profile`, `/api/matches`, `/api/matches/sync`, `/api/matches/:gameId/autopsy`, `/api/mission`, `/api/champions/stats` y anti-ruido WS.
- **F3 — Draft Engine con estadísticas personales y variantes:** Bono personal `[-6, +6]` (`0` con `<5` partidas), variantes automáticas de Shaco (`magicShare`), bans por ID numérico, respeto a `zenMode` y etiqueta `"encaje /100"`.
- **F4 — Diseño único "Prioridad Uno":**
  - Paleta `#101314` / `#181D1F` / `#2C3437`, **1 Losa clara `#E9EEEC` por pantalla**, color semántico puro (`AD #F0803C`, `AP #6AA8F7`, `oro #E9B949`, `bien #58BD90`, `peligro #F0646A`).
  - Tipografía **Sofia Sans** + **Sofia Sans Extra Condensed** servida en local (`@fontsource-variable/*`, sin Google Fonts).
  - **Splash Art dinámico** (`ChampionSplash.tsx` con `absolute inset-0`, fallback `splash/` → fondo liso y excepción `FiddleSticks_0.jpg`) en Perfil, Draft, Plan y Autopsia; sin splash en En Vivo.
  - 5 pestañas: **Perfil (inicial) · Draft · Plan · En Vivo · Autopsia**; cambio automático solo al cambiar de fase.
  - **Autopsia** con `map11.png`, gráfico de oro a todo ancho sincronizado con muertes y puntos de quiebre, botones **Anterior / Siguiente** y **Usar como mi misión**.
  - `SettingsModal` con aviso legal de Riot Games.

## Verificación visual realizada (sección 6.3)
- **5 pantallas revisadas** en Demo a `1280px`, `900px` y `420px`: **0 scroll horizontal** en todos los tamaños.
- **1 Losa por pantalla**, ningún texto `< 13px`, fuentes `.woff2` cargadas localmente (sin `fonts.googleapis.com`).
- **En Vivo a `900×700`**: sin Splash Art; Losa (`Compra`), oro gigante, barra `AD/AP` y mayor amenaza visibles por encima del pliegue.
- **Bugs detectados y corregidos durante QA:**
  1. `ChampionSplash.tsx`: faltaba `absolute inset-0` en el contenedor de imagen (empujaba el texto fuera del hero); corregido y verificado en Perfil, Draft, Plan y Autopsia.
  2. `historyService.ts`: en modo Demo, `getMatchAutopsy` devolvía siempre Ahri; ahora refleja la partida elegida (`Syndra 8/2/9`, `Orianna 3/6/4`, etc.) y `Anterior`/`Siguiente` funcionan.

## Próximo paso sugerido: **Sprint 2 · Fase S2-F1 (LCU WebSocket)**
- Implementar `server/src/connectors/lcuSocket.ts` según la sección 3 de `SPRINT_2_SPEC.md`.
- Pendiente respuesta del usuario sobre su tecla de Destello (`D` o `F`) antes de `S2-F3`.
