# HANDOFF.md — Libreta de relevo (Antigravity ⇄ Claude Code)

> Última actualización: **2026-12-30** por **Antigravity**

## Estado actual: **Fase 0 (F0) y Fase 1 (F1) completadas** sobre `SPRINT_1_SPEC.md`
- **Carpeta:** `C:\Users\PC\Desktop\Proyecto Prio`
- **Servidor local:** `http://127.0.0.1:4747` (iniciable con doble clic en `start-prio.bat`)
- **Estado de checks:**
  - `node --check scripts/dev.mjs` → OK
  - `npm.cmd run typecheck` → OK (0 errores en servidor y cliente)
  - `npm.cmd test` → **24/24 tests en verde** (`vitest`: 8 F0 + 9 F1 + 7 engines)
  - `npm.cmd run build` → OK (`client/dist/` y `server/dist/` compilados)
- **Parche DataDragon activo:** `16.24.1` (`championFull.json` en `es_MX`, **173 campeones**)

## Qué se completó en F1 (Cobertura de 173 campeones)
1. **DataDragon enriquecido (`server/src/ddragon.ts`)**
   - Ahora descarga `championFull.json` (`es_MX`) con `tags`, `info`, `attackRange`, `ultimateName`, `enemytips`, tooltips HTML y `purchasable`/`map11` en ítems.
   - Añadido `getChampionSplashUrl(id)` con excepción `Fiddlesticks` → `FiddleSticks_0.jpg`.
   - Añadidos ítems de las 14 plantillas y 4 mains curados a `FALLBACK_ITEMS`.
2. **173 campeones cubiertos (`championBase.ts`, `championClassifier.ts`, `championMeta.ts`)**
   - **55 `curated`** (51 anteriores + **Shaco AD/AP**, **Teemo**, **Shen**, **Heimerdinger**), **118 `base`** (con las 14 plantillas de build exactas de la spec) y **0 `auto`** en `16.24.1`.
   - **Yasuo**: añadido `playTip`. **Ezreal**: `coreItems: [3078, 3004, 6694, 3026]` + `playTip`.
   - **Shaco**: variantes `ad` (`SHACO_AD`, default JUNGLE) y `ap` (`SHACO_AP`, default UTILITY) con las 3 reglas de selección (`selectChampionVariant`) e inferencia de daño por ítems en vivo (`inferLiveVariantDamage`).
   - `resolveChampion(ref)` acepta ID numérico, ID DataDragon, prefijo `game_character_displayname_*` y nombre `es_MX` sin tildes/signos; campeón inexistente devuelve `null` (nunca `'Ahri'`).
   - Clasificador automático (`classifyChampionAuto`) listo para campeones futuros con `coverage: 'auto'`.
3. **Integración en motores, Live Client, endpoints y UI**
   - `liveClient.ts`: lee `rawChampionName` antes que `championName`.
   - `adaptiveBuildEngine.ts`: respeta `penItem === 0` (nunca recomienda penetración en `tank`/`engage`/`enchanter`/`Shen`), infiere daño real de Shaco enemigo e incluye `coverage`.
   - `gameplanEngine.ts`: `enemyLaner` / `enemyIconUrl` nullable (no inventa Zed) + `playTip` y `tradeRule` separados.
   - `draftEngine.ts`: compara ocupados/baneados por ID numérico, acepta `manualVariants`, incluye `championKey`, `splashUrl`, `coverage`, `variantId` y `variants`.
   - Nuevos endpoints: `GET /api/champions` (173) y `POST /api/draft/variant`.
   - Ajustes mínimos en `DraftView.tsx` (badge `Guía base`/`Estimado` + selector de variante) y `GameplanView.tsx` (`playTip` + `tradeRule`).
4. **Fixture offline y tests (`f1.test.ts` + `fixtures/ddragon-16-24-1.json`)**
   - Valida resolución de los 173, conteo exacto `55/118/0`, Draven/Riven/Tryndamere/Maestro Yi como AD, **100% de ítems comprables en mapa 11**, **100% de runas válidas por árbol y fila**, reglas de Shaco, `pen: 0`, clasificador `auto` y splash de Fiddlesticks.

## Próximas fases de `SPRINT_1_SPEC.md`
- **F2:** `matchStore.ts`, `historyService.ts`, `statsEngine.ts`, historial persistente en disco, Autopsia por partida y endpoints `/api/profile`, `/api/matches`, `/api/matches/sync`, `/api/matches/:gameId/autopsy`, `/api/mission`, `/api/champions/stats`.
- **F3:** Draft Engine con estadísticas personales (±6 máx) y selector de variantes integrado.
- **F4:** Interfaz **"Prioridad Uno"** (Losa, Sofia Sans, Splash Art dinámico, Perfil inicial).

## Próximo paso inmediato
Continuar con la **Fase 2 (F2 — Historial, perfil y Autopsia por partida en servidor)** de `SPRINT_1_SPEC.md`.
