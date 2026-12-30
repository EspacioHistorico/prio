# CLAUDE.md — Guía del proyecto **Prio**

## Qué es Prio
**Prio** es una aplicación compañera ultraligera para *League of Legends* en **español**.
Está construida para superar a Porofessor/Blitz/Mobalytics/iTero sin bloatware, **100% sobre APIs oficiales de Riot Games (políticas 2026–2027)**:
- **LCU API** (`<lolInstallPath>/lockfile`): fase del cliente, perfil/rango/maestría, historial reciente, Champ Select e importación de runas.
- **Live Client Data API (`https://127.0.0.1:2999`)**: estado de partida en vivo (oro, ítems, amenazas).
- **Riot Web API v5** (opcional): Match v5 + Timeline v5 con API Key del usuario.
- **DataDragon (`es_MX`)**: iconos, nombres y caché local del último parche.

### Reglas estrictas (NO romper nunca)
- Cero lectura/escritura de memoria del juego.
- Cero Overwolf y cero anuncios in-game.
- Cero timers de definitivas enemigas o ventajas competitivas prohibidas.
- Usar `new https.Agent({ rejectUnauthorized: false })` **solo** en conexiones HTTPS locales a `127.0.0.1` (LCU y puerto `2999`). Nunca setear `NODE_TLS_REJECT_UNAUTHORIZED=0` globalmente.
- Toda la interfaz, textos tácticos y documentación deben estar en **español natural de LoL** (*Powerspike, CS, Back, Cortacuras, Frontline, Win Condition, KDA, LP, Gank*).

## Arquitectura del repositorio
- `shared/types.ts` — Tipos TypeScript compartidos entre servidor y cliente.
- `server/src/index.ts` — Express + WebSocket (`/ws`) en `http://127.0.0.1:4747`. Sirve `client/dist/` compilado.
- `server/src/config.ts` — Persistencia de `UserConfig` (en `data/config.json`, ignorado por Git).
- `server/src/ddragon.ts` — Descarga/caché de DataDragon (`es_MX`) con fallback integrado.
- `server/src/engines/championMeta.ts` — Base táctica curada de campeones, runas e ítems (usar IDs vigentes; ej. `2420` para *Guardabrazo del Buscador*).
- `server/src/engines/draftEngine.ts` — Análisis de composición y Top 3 picks del pool del usuario.
- `server/src/engines/gameplanEngine.ts` — Gameplan de 30s + **Modo Zen** (anti-tilt).
- `server/src/engines/adaptiveBuildEngine.ts` — Radar de amenazas, **Calculadora de Próximo Back** y progreso de 1 Misión.
- `server/src/engines/timelineEngine.ts` — Autopsia de Timeline v5 (Turning Points, Gold Leak, Mapa de Muertes) y **LP Guard**.
- `server/src/connectors/` — `lcu.ts`, `liveClient.ts`, `riotApi.ts`.
- `server/src/simulator/scenarios.ts` — 4 escenarios interactivos para pruebas sin abrir LoL.
- `client/src/` — React 19 + TypeScript + Vite + Tailwind CSS v4.
- `start-prio.bat` — Launcher doble clic para el usuario en Windows.
- `abrir-claude.bat` — Abre Claude Code directamente en esta carpeta.

## Entorno Windows (importante)
- **Usar siempre `npm.cmd` y `npx.cmd`** (PowerShell bloquea `npm.ps1` por ExecutionPolicy).
- Node.js v26+, sin dependencias nativas C++ (`node-gyp`).

## Comandos de verificación
Ejecutar siempre desde `C:\Users\PC\Desktop\Proyecto Prio`:
```bat
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

## Protocolo de colaboración con Antigravity (MUY IMPORTANTE)
El usuario trabaja con **Antigravity** y **Claude Code** por turnos sobre esta misma carpeta:
1. **Antes de empezar**, lee `HANDOFF.md` y ejecuta `git status`.
2. **No edites nunca al mismo tiempo** que Antigravity.
3. **Al terminar tu cambio**, ejecuta `typecheck`, `test` y `build`, actualiza `HANDOFF.md` con lo que hiciste y qué sigue, y deja un commit limpio en Git con un mensaje claro.
4. Recuerda que **el usuario no sabe programar**: explícale siempre los cambios en lenguaje simple y dile exactamente cómo probarlo.
