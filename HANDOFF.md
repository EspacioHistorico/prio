# HANDOFF.md — Libreta de relevo (Antigravity ⇄ Claude Code)

> Última actualización: **2026-12-30** por **Antigravity**

## Estado actual: **F0, F1 y F2 completadas** sobre `SPRINT_1_SPEC.md`
- **Carpeta:** `C:\Users\PC\Desktop\Proyecto Prio`
- **Servidor local:** `http://127.0.0.1:4747` (iniciable con doble clic en `start-prio.bat`)
- **Estado de checks:**
  - `node --check scripts/dev.mjs` → OK
  - `npm.cmd run typecheck` → OK (0 errores en servidor y cliente)
  - `npm.cmd test` → **34/34 tests en verde** (`vitest`: 8 F0 + 9 F1 + 10 F2 + 7 engines)
  - `npm.cmd run build` → OK (`client/dist/` y `server/dist/` compilados)
- **Parche DataDragon activo:** `16.24.1` (`championFull.json` en `es_MX`, **173 campeones**: `55 curated / 118 base / 0 auto`)

## Qué se completó en F2 (Historial multi-jugador, Perfil real, Stats y Autopsia honesta)
1. **Persistencia multi-jugador (`server/src/store/matchStore.ts`)**
   - Un archivo por cuenta en `data/profiles/<sha256_16>.json` (máx 300 partidas, escritura atómica `.tmp` → `rename`).
   - Unificación de `gameId` (`LA2_123` / `LOL_123` / `123` → `'123'`), fusión sin duplicados conservando `roleConfidence: 'high'`.
   - Archivos corruptos se renombra a `.corrupt` sin tumbar el servidor. Cero nombres/PUUID de otros jugadores guardados.
2. **Motor de estadísticas puras (`server/src/engines/statsEngine.ts`)**
   - Clasificación de colas (`ranked_solo`, `ranked_flex`, `normal`, `aram`, `arena`, `other`), detección de remakes.
   - Deducción de roles (`inferRoleFromList` y `resolveTeamRoles`): `JUNGLE` sin Castigo nunca es jungla.
   - `KDA`, `CS/min` sobre totales, `winrate`, `adjustedWinrate`, `magicShare`, calidad de muestra (`insufficient` / `low` / `ok`).
3. **Autopsia honesta y misión temprana (`timelineEngine.ts`, `liveClient.ts`, `adaptiveBuildEngine.ts`)**
   - Comparación de oro contra el **rival de línea real** (`lane_opponent`) cuando existe en timeline; si no, `estimate` (nunca "Curva Esmeralda").
   - Muertes con `kind` (`execution`, `solo_kill`, `gank`, `teamfight`); `avoidable` solo antes del minuto 5.
   - Objetivos ampliados (`DRAGON` + subtipos, `BARON_NASHOR`, `RIFTHERALD`, `HORDE`) omitiendo si se desconoce equipo y con `goldSwing: null`.
   - Misiones por rol: `UTILITY` nunca recibe CS; `JUNGLE` solo si `< 5.0` (máx `6.0`).
   - Misión temprana evaluada con `deathTimes` reales del puerto `:2999` (`untilSec: 360`).
   - LP Guard solo en SoloQ/Flex sin remakes, corte de racha tras >24 h y `null` con `< 5` muestras.
4. **Servicio de historial y endpoints F2 (`historyService.ts`, `lcu.ts`, `riotApi.ts`, `index.ts`)**
   - Caché de 60 s en LCU para rango y maestrías; sync deduplicado y fusión LCU + Riot API (máx 4 concurrentes + `Retry-After` en 429).
   - Endpoints: `GET /api/profile`, `GET /api/matches`, `POST /api/matches/sync`, `GET /api/matches/:gameId/autopsy` (solo lectura, caché LRU de 20), `POST /api/mission`, `GET /api/champions/stats`.
   - Reintentos de sync post-partida a los 5, 15 y 40 s y emisión WS solo cuando cambia el snapshot (sin `lastUpdated`).
   - `AutopsyView.tsx` adaptado a `referenceGold`, `referenceKind`, `goldSwing: null`, `winrateAfterLoss: null` y `hasTimeline: false`.

## Próximas fases de `SPRINT_1_SPEC.md`
- **F3:** Draft Engine con estadísticas personales (`±6` máx), filtro por rol/ranked+normal y variantes de Shaco usando `magicShare`.
- **F4:** Interfaz **"Prioridad Uno"** (Losa clara única por pantalla, Sofia Sans + Extra Condensed local, Splash Art dinámico, Perfil como pantalla inicial, tabla de partidas clicable y estados obligatorios de 2.8).

## Próximo paso inmediato
Continuar con la **Fase 3 (F3 — Draft Engine con estadísticas y variantes)**.
