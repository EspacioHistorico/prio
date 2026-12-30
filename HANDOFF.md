# HANDOFF.md — Libreta de relevo (Antigravity ⇄ Claude Code)

> Última actualización: **2026-12-30** por **Antigravity**

## Estado actual: **Fase 0 (F0) completada** sobre `SPRINT_1_SPEC.md`
- **Carpeta:** `C:\Users\PC\Desktop\Proyecto Prio`
- **Servidor local:** `http://127.0.0.1:4747` (iniciable con doble clic en `start-prio.bat`)
- **Estado de checks:**
  - `node --check scripts/dev.mjs` → OK
  - `npm.cmd run typecheck` → OK (0 errores en servidor y cliente)
  - `npm.cmd test` → **15/15 tests en verde** (`vitest`: 8 de F0 + 7 existentes)
  - `npm.cmd run build` → OK (`client/dist/` y `server/dist/` compilados)
- **Parche DataDragon activo en caché:** `16.24.1` (173 campeones en `es_MX`)

## Qué se completó en F0 (Seguridad y confianza)
1. **Runas seguras (`server/src/connectors/lcu.ts`)**
   - Nunca borra páginas de runas del usuario: solo reemplaza páginas cuyo nombre empiece por `Prio - `.
   - Si no hay página de Prio y no queda espacio, devuelve HTTP `409` con `code: 'NO_SLOT'` y el mensaje en español.
   - Si falla el `POST` tras borrar una página anterior de Prio, restaura la página previa automáticamente.
2. **Protección de Riot API Key y orígenes locales (`server/src/security.ts`, `server/src/index.ts`, `SettingsModal.tsx`)**
   - Eliminada la dependencia `cors` de `server/package.json`.
   - Middleware REST + verificación de upgrade `/ws`: rechaza con `403` cualquier `Host` fuera de `127.0.0.1`/`localhost` o cualquier `Origin` distinto de `:4747`/`:5173`.
   - `PublicUserConfig` en `AppSnapshot`: la `riotApiKey` **nunca** se envía al cliente; solo `riotApiKeySet: boolean`.
   - `sanitizeConfigUpdate`: conserva la clave si llega vacía u omitida y permite borrarla con `clearRiotApiKey: true` (botón **Borrar clave** en Ajustes).
3. **Carpeta de datos única (`server/src/config.ts`, `server/src/ddragon.ts`)**
   - `resolveDataDir()` resuelve siempre `<raíz>/data` buscando `package.json` con `"name": "prio"`, con soporte `PRIO_DATA_DIR` para tests.
   - Migración automática: copia `config.json` y `ddragon-cache.json` desde `server/dist/data` si faltan en `data/`, conservando los originales.
4. **Runa e ítems vigentes (`server/src/engines/championMeta.ts`, `server/src/ddragon.ts`)**
   - `RUNES_ELECTROCUTE`: `8138` → `8140` (*Recuerdos Macabros*).
   - `Zed`: `[3142, 6697, 6694, 3026]`.
   - `Pyke`: `[3142, 3179, 3026, 3156]`.
   - `Khazix`: `[3142, 6697, 6694, 3026]` (sin `6701`).
   - Fallback `getChampionMeta`: `3191` → `2420` (*Guardabrazo del Buscador*).
   - Añadido `3179` (*Guja Sombría*) y retirado `6701` de `FALLBACK_ITEMS`.
5. **Arranque de desarrollo y normalización LCU**
   - Corregido `scripts/dev.mjs` (sin anotaciones TypeScript).
   - `normalizeLcuGame` exportada: solo atribuye `participants[0]` si `participants.length === 1`; si no encuentra al jugador devuelve `null`. Eliminado el fallback `'Ahri'`.

## Próximas fases de `SPRINT_1_SPEC.md`
- **F1:** Cobertura de los 173 campeones (`championBase.ts`, `championClassifier.ts`, fichas `curated` para Shaco AD/AP, Teemo, Shen, Heimerdinger, Ezreal, Yasuo).
- **F2:** `matchStore.ts`, `historyService.ts`, `statsEngine.ts`, historial persistente y Autopsia por partida.
- **F3:** Draft Engine con estadísticas personales y variantes de Shaco.
- **F4:** Interfaz **"Prioridad Uno"** (Losa, Sofia Sans, Splash Art dinámico, Perfil inicial).

## Próximo paso inmediato
Continuar con la **Fase 1 (F1 — 173 campeones)** de `SPRINT_1_SPEC.md`.
