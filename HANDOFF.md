# HANDOFF.md — Libreta de relevo (Antigravity ⇄ Claude Code)

> Última actualización: **2026-12-30** por **Antigravity**

## Estado actual: **F0, F1, F2 y F3 completadas** sobre `SPRINT_1_SPEC.md`
- **Carpeta:** `C:\Users\PC\Desktop\Proyecto Prio`
- **Servidor local:** `http://127.0.0.1:4747` (iniciable con doble clic en `start-prio.bat`)
- **Estado de checks:**
  - `node --check scripts/dev.mjs` → OK
  - `npm.cmd run typecheck` → OK (0 errores en servidor y cliente)
  - `npm.cmd test` → **39/39 tests en verde** (`vitest`: 8 F0 + 9 F1 + 10 F2 + 5 F3 + 7 engines)
  - `npm.cmd run build` → OK (`client/dist/` y `server/dist/` compilados)
- **Parche DataDragon activo:** `16.24.1` (`championFull.json` en `es_MX`, **173 campeones**: `55 curated / 118 base / 0 auto`)

## Qué se completó en F3 (Draft Engine con estadísticas personales y variantes)
1. **Contrato `DraftRecommendation` (`shared/types.ts`)**
   - Añadidos `personal: ChampionPersonalStats | null` y `personalBonus: number`.
2. **Motor de Draft (`server/src/engines/draftEngine.ts`)**
   - Exportado `computePersonalBonus(stats)`: `0` con `< 5` partidas; `clamp(round((adjustedWinrate - 0.5) * 40), -6, +6)` (`6–2 → +4`, `2–6 → -4`, `3–0 → 0`, `20–0 → +6`).
   - Firma actualizada: `analyzeDraft(champSelect, config, stats = [], manualVariants?)`.
   - Prioriza estadísticas del rol actual y luego generales (`role: null`).
   - Relleno del Top 3 en orden: `championPool` → campeones jugados por el usuario en ese rol → catálogo curado.
   - Integración de `gamesInRole` y `magicShare` con `selectChampionVariant` (variantes automáticas de Shaco AD/AP + override manual).
   - Con `zenMode: true`, el bono se aplica internamente pero no se muestra un récord negativo.
   - Etiqueta siempre `"encaje X/100"`, nunca probabilidad de victoria.
3. **Integración y UI (`historyService.ts`, `index.ts`, `DraftView.tsx`)**
   - Añadido `getDraftPersonalStats(mode, config, role)` (solo SoloQ, Flex y Normal en mapa 11 sin remakes).
   - `DraftView.tsx` muestra `"encaje /100"` y el récord personal honesto (sin `%` si `< 5` partidas y respetando `zenMode`).
4. **Tests (`server/src/engines/__tests__/f3.test.ts`)**
   - 5 tests nuevos verificando bono `±6`, orden sin stats, bans con nombres locales (`Maestro Yi`/`Wukong`/`Bardo`), variantes de Shaco y relleno con campeones jugados en el rol.

## Próxima fase de `SPRINT_1_SPEC.md`
- **F4:** **Rediseño visual completo "Prioridad Uno"** (sección 2):
  - Paleta `#101314` / `#181D1F` / `#2C3437`, **Losa única `#E9EEEC` con texto oscuro `#101314`**, color semántico puro (`AD #F0803C`, `AP #6AA8F7`, `oro #E9B949`, `bien #58BD90`, `peligro #F0646A`).
  - Tipografía **Sofia Sans** + **Sofia Sans Extra Condensed** servida en local (`@fontsource-variable/*`, sin Google Fonts).
  - **Splash Art dinámico** (`centered/{id}_0.jpg` con excepción `FiddleSticks_0.jpg` y fallback `splash/`) en Perfil, Draft, Plan y Autopsia; sin splash en En Vivo.
  - 5 pestañas: **Perfil (inicial) · Draft · Plan · En Vivo · Autopsia**.
  - Tabla clicable de partidas en Perfil (abre Autopsia de cualquiera con 1 clic), filtros por cola/campeón, gráfico de oro a todo ancho con marcadores de muerte/turning points sobre `map11.png` y estados obligatorios de 2.8.
  - Responsive sin scroll horizontal a 1280, 900 y 420 px.

## Próximo paso inmediato
Continuar con la **Fase 4 (F4 — Interfaz completa "Prioridad Uno")**.
