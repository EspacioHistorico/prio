# HANDOFF.md — Libreta de relevo (Antigravity ⇄ Claude Code)

> Última actualización: **2026-12-30** por **Antigravity**

## Estado actual: MVP v0.1 funcional y conectado al LoL real
- **Carpeta:** `C:\Users\PC\Desktop\Proyecto Prio`
- **Servidor local:** `http://127.0.0.1:4747` (iniciable con doble clic en `start-prio.bat`)
- **Estado de checks:**
  - `npm.cmd run typecheck` → OK (0 errores)
  - `npm.cmd test` → **7/7 tests en verde** (`vitest`)
  - `npm.cmd run build` → OK (`client/dist/` y `server/dist/` compilados)
- **Parche DataDragon activo en caché:** `16.24.1` (173 campeones en `es_MX`)

## Qué ya está construido y verificado en vivo
1. **Draft Inteligente** (`server/src/engines/draftEngine.ts`)
   - Evalúa AD/AP, Frontline, CC, Scaling y recomienda Top 3 del pool del usuario.
   - Botón **Sincronizar mis mains de LoL como Champion Pool** (`POST /api/lcu/sync-pool`) conectado a maestrías reales del LCU.
   - Importación de runas al cliente (`Prio - <Campeón>`).
2. **Gameplan de 30s + Modo Zen** (`server/src/engines/gameplanEngine.ts`)
   - 3 tarjetas tácticas + filtrado anti-tilt de winrates negativos.
3. **Calculadora de Próximo Back en Vivo** (`server/src/engines/adaptiveBuildEngine.ts`)
   - Lee `:2999`, detecta amenazas fedeades, Cortacuras, Penetración, orden adaptativo y barra `AD % / AP %` exacto al `100%`.
   - Icono de *Guardabrazo del Buscador* corregido a ID oficial `2420` (en `16.24.1`, `3191` daba 403).
   - Controles `+300g` / `+800g` / `1350g` en modo Simulador.
4. **Autopsia Post-Partida + LP Guard** (`server/src/engines/timelineEngine.ts`)
   - Los 2 Turning Points (`mm:ss` copiable), gráfico SVG de Fuga de Oro, mapa SVG de muertes, **1 Misión** rastreada en vivo y detector de tilt.
5. **Conexión real con la cuenta abierta en LoL (sin necesitar API Key)** (`server/src/connectors/lcu.ts`)
   - Arranca directo en **LIVE LoL** cuando detecta el cliente abierto.
   - Muestra Riot ID real, rango (`Oro I · 69 LP`), últimas partidas reales y LP Guard real (`source: 'lcu_local'`).
   - Separación limpia: **LIVE LoL** nunca muestra la demo simulada de Ahri.

## Backlog acordado (Sprints 1–4)
- **Sprint 1 — Diseño Único + Perfil Real + 173 Campeones**
  - Elegir estilo visual con el usuario (**A** Telemetría F1, **B** Obsidian con Splash-Art vivo, **C** Alto Contraste tipo Valorant, o **A+B** combinado).
  - Historial clicable de las últimas 20 partidas (abrir Autopsia de cualquiera).
  - Estadísticas reales por campeón (WR/KDA/CS) conectadas al Draft Engine.
  - Cobertura inteligente de los 173 campeones (hoy ~50 curados).
- **Sprint 2 — Motor En Vivo Nivel Pro**
  - Descuento exacto de componentes ya comprados en inventario (`:2999`).
  - Reloj de Tempo de Recall (Dragón/Heraldo/Barón).
  - LCU WebSocket instantáneo (reemplazar polling de 2.5s).
  - Sets de ítems directo en la tienda de LoL + Auto-Accept opcional.
- **Sprint 3 — App Nativa Windows + Mini-Overlay**
  - Empaquetado `.exe` con bandeja del sistema + mini-overlay opcional para 1 monitor.
- **Sprint 4 — Inteligencia Avanzada & Meta**
  - Coach IA real bajo demanda por partida/timeline + pipeline de estadísticas de parche si se publica.

## Próximo paso inmediato
Esperar que el usuario elija el estilo visual (**A / B / C / A+B**) para arrancar el **Sprint 1**.
