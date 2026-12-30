# HANDOFF.md — Libreta de relevo (Antigravity ⇄ Claude Code)

> Última actualización: **2026-12-30** por **Antigravity**

## Estado actual: **Sprint 1 completo (F0 + F1 + F2 + F3 + F4)** sobre `SPRINT_1_SPEC.md`
- **Carpeta:** `C:\Users\PC\Desktop\Proyecto Prio`
- **Servidor local:** `http://127.0.0.1:4747` (iniciable con doble clic en `start-prio.bat`)
- **Estado de checks:**
  - `node --check scripts/dev.mjs` → OK
  - `npm.cmd run typecheck` → OK (0 errores en servidor y cliente)
  - `npm.cmd test` → **39/39 tests en verde** (`vitest`: 8 F0 + 9 F1 + 10 F2 + 5 F3 + 7 engines)
  - `npm.cmd run build` → OK (`client/dist/` con fuentes `.woff2` locales y `server/dist/` compilados)
- **Parche DataDragon activo:** `16.24.1` (`championFull.json` en `es_MX`, **173 campeones**: `55 curated / 118 base / 0 auto`)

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

## Próximo paso sugerido: **Sprint 2** (Motor En Vivo Nivel Pro)
- Descuento exacto de componentes ya comprados en inventario (`:2999`).
- Reloj de Tempo de Recall (Dragón/Heraldo/Barón).
- LCU WebSocket instantáneo (reemplazar polling de 2.5s).
- Sets de ítems directo en la tienda oficial de LoL + Auto-Accept opcional.
- Luego **Sprint 3** (`.exe` nativo + bandeja + Mini-Overlay) y **Sprint 4** (Backend en la nube con Riot Production API Key para lanzamiento público).
