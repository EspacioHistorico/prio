# PRO_MACRO_RESEARCH.md — Investigación Estratégica para el "Cerebro de Prio" (Sprint 3)

> **Autor:** Antigravity (Investigación Pro-Macro & Cumplimiento)
> **Audiencia:** Claude Code (Arquitecto de `SPRINT_3_BRAIN_SPEC.md`)
> **Fecha:** 2026-12-30 · **Parche de referencia:** `16.24.1` · **Base Git:** `7daa068`

---

## 1. Objetivo de Sprint 3 — El "Pro-Playbook Brain" de Prio

Construir el cerebro táctico más potente y confiable posible para **League of Legends** en 2 capas sin depender de un LLM lento o caro en mitad de una pelea:

1. **Capa 1 — Motor Táctico Determinista Local (`< 5 ms`, \$0 por usuario):**
   - Clasifica las **2 composiciones 5v5** en tiempo real (identidad macro + curva de poder `early / mid / late`).
   - Evalúa el **estado real de la partida** (`TacticalStateGraph`) usando telemetría 100% oficial y legal de `:2999`.
   - Selecciona la **jugada macro de mayor valor esperado** de los próximos 60–90 segundos (Cross-Map, Cierre 1-4 / 1-3-1, Caza de Bounty, Stop Bleeding, Control de Alma/Barón, Pivote de Win-Condition).
   - Se adapta automáticamente al modo del jugador: **`Equipo / Flex` (LCK/LEC)** vs **`Solo Q (1v9)` (Challenger Solo Q)**.

2. **Capa 2 — Coach Profundo Pre-Partida y Post-Partida:**
   - **Pre-Partida (`Plan`):** explica la guerra de identidades de composición (`Tu Front-to-Back vs su Splitpush`), el plan de los primeros 15 min y cómo cerrar o remontar si el draft escala peor.
   - **Post-Partida (`Autopsia Macro Pro`):** audita el timeline completo (muertes antes de objetivos, throws de Barón, cross-maps perdidos, fugas de oro y momentum de equipo) — 100% seguro ante Riot y extensible en el futuro con un LLM BYOK opcional.

---

## 2. Telemetría Real Legal en `:2999` (`Live Client Data API`)

### 2.1 Lo que `liveClient.ts` YA lee vs lo que aún NO aprovecha

El endpoint oficial `https://127.0.0.1:2999/liveclientdata/allgamedata` entrega legalmente campos que **Prio hoy descarta** y que multiplican la inteligencia del cerebro:

| Campo oficial `:2999` | Estado actual en Prio | Valor estratégico para el Cerebro |
|---|---|---|
| `allPlayers[].isDead` | ❌ No se lee | Detecta ventajas numéricas exactas (`5v4`, `5v3`, `4v2`) y si el **jungla rival está muerto** (ventana de Barón/Dragón). |
| `allPlayers[].respawnTimer` | ❌ No se lee | Calcula cuánto dura la ventana de ventaja real (`35 s` → alcanza para Torre T2 / Barón vs `8 s` → solo oleada y reset). |
| `allPlayers[].scores.wardScore` | ❌ No se lee | Compara control real de visión de tu equipo vs rival (detecta déficit de visión antes de pelear objetivos). |
| `allPlayers[].summonerSpells` | ❌ No se lee | Detecta **quién tiene Teleport** en ambos equipos → habilita `1-4` / `1-3-1` real en el carril opuesto al objetivo. |
| `events.Events[].DragonType` | ❌ No se lee | Distingue `Fire / Water / Air / Earth / Hextech / Chemtech / Elder` y si fue `Stolen` → sabe si el próximo dragón es **Punto de Alma (3.º)** o **Alma (4.º)** o **Ancestral**. |
| `events.Events[].HordeKill` / `HeraldKill` | ❌ No se lee | Rastrea Larvas del Vacío y Heraldo de la Grieta para calcular presión real de torres en early/mid. |
| `events.Events[].BaronKill` | ⚠️ Solo contador total | Guardar `EventTime` del último Barón permite detectar la **ventana activa de 180 s de bufo de Barón** (modo asedio 1-4 / 3-2). |
| `events.Events[].TurretKilled` | ⚠️ Solo contador total | El identificador exacto (`Turret_T1_L_03`, etc.) indica **carril (Top/Mid/Bot) y tier (T1/T2/T3/Nexo)** → permite saber qué líneas están abiertas para cross-map o splitpush. |
| `events.Events[].InhibKilled` | ❌ No se lee | Rastrea inhibidores caídos y súper súbditos activos (fuerza al rival a defender base o permite cerrar). |
| `events.Events[].Ace` / `Multikill` | ❌ No se lee | Detecta swings bruscos de momentum y ventanas libres de presión. |

### 2.2 Lo que está ESTRICTAMENTE PROHIBIDO (Nunca implementar)
- Rastrear o estimar cooldowns exactos de **hechizos de invocador enemigos** o **definitivas (R) enemigas**.
- Leer memoria del juego, inyectar DLL/DirectX o leer paquetes de red.
- Exponer posición de enemigos en **niebla de guerra** o timers ocultos no visibles en la UI oficial.
- Enviar acciones automáticas o macros al cliente de partida.

---

## 3. Taxonomía de Composiciones 5v5 (Identidad de Draft & Win Conditions)

Cada equipo se puntúa sobre las 5 identidades profesionales clásicas (puntuación `0..100`, puede tener identidad **Primaria** + **Secundaria**):

| Arquetipo Pro | Señales del equipo (tags/arquetipos en `championMeta`) | Win Condition | Counter natural |
|---|---|---|---|
| **Front-to-Back (Teamfight Controlado)** | `frontline >= 2` + `scaling` / ADC hipercarry + peel (`heavyCC` o `shieldHeavy`) | Agrupar por objetivos neutrales, proteger backline y ganar peleas 5v5 largas. | **Poke/Siege** (los desgasta antes de pelear) y **Splitpush** (evita el 5v5). |
| **Dive (Asesinato a Backline)** | `dive` + `assassin` >= 2, movilidad/acceso al backline | Saltar sobre carries inmóviles, borrar al DPS rival primero e invalidar a sus tanques. | **Front-to-Back con peel pesado** / anti-dive (`heavyCC` defensivo). |
| **Pick / Catch (Niebla y Aislamiento)** | `heavyCC` puntual + `assassin` / burst + rango de enganche | Dominar visión, cazar a 1 rival aislado y convertir el `5v4` en Torre o Barón. | **Front-to-Back agrupado** (se mueven juntos en bloque). |
| **Poke / Siege (Desgaste y Asedio)** | `poke >= 2` + waveclear seguro + disengage | Bajar barras de vida a distancia antes del objetivo; tomar torres sin iniciar pelea. | **Dive / Engage duro** (los borra si acorta distancia). |
| **Splitpush (1-3-1 / 1-4 Presión Dividida)** | Duelistas laterales fuertes + Teleport / movilidad global + waveclear defensivo | Partir el mapa: si mandan 1 pierde torre; si mandan 2 pierden objetivo opuesto. | **Engage forzado 5v4** (inician rápido contra el grupo pequeño). |

### Curva de Poder (Early / Mid / Late)
Calcular para cada equipo (`0..100`):
- `earlyScore`: densidad de `earlyDominant`, `ganker`, `assassin` (min 0–14).
- `midScore`: pico de 1–2 ítems, `dive`, `pick`, `poke` (min 14–25).
- `lateScore`: densidad de `scaling`, hipercarries, `frontline` + utilidad (min 25+).

El **diferencial de escalado** (`allyLate - enemyLate`) define el reloj estratégico:
- Si **el tiempo juega a tu favor** (`+15` o más): *no coinflipees early, evita peleas innecesarias, cede 1–2 dragones no-alma si hace falta y farmea hasta tu pico*.
- Si **el tiempo juega en tu contra** (`-15` o menos): *acelera el ritmo, fuerza placas, Larvas/Heraldo y busca cerrar antes del minuto 28*.

---

## 4. Playbook Profesional de Torneos (LCK / LEC / LPL / Worlds) → Reglas Computables

### 4.1 Regla de los 90/60 Segundos (Tempo de Objetivos)
- **90 s antes:** preparar estado de oleada (*slow push* en el carril opuesto si quieres presión, o *shove* en el carril cercano para llegar primero).
- **60 s antes:** Jungle + Support establecen línea de visión en el río y accesos (nunca caminar a ciegas con `wardScore` bajo).
- **Reset coordinado:** recordar volver a base ~45–50 s antes para gastar oro antes de la pelea por el objetivo.

### 4.2 Cross-Mapping (Intercambio Asimétrico — Firma LCK/LEC)
Regla de oro: **nunca entregues un objetivo gratis**.
- **Condición de disparo:** vas por detrás en kills/nivel/ítems **O** tienes inferioridad numérica **O** pierdes claramente el 5v5, y NO es Punto de Alma/Ancestral.
- **Acción concreta:**
  - *Dragón cedido* → presionar Torre T1/T2 de **Top** + robar campamentos de la jungla superior rival + asegurar Larvas/Heraldo si siguen vivos.
  - *Presión rival en Top* → cobrar Torre de **Bot** o asegurar **Dragón**.
- **Excepción:** si el rival va por **Alma (3→4)** o **Ancestral**, evaluar si existe ventana de *Pick/Trap* o *Robo* (no ceder en silencio si tienes oportunidad de flip).

### 4.3 Formaciones de Cierre (`1-4` vs `1-3-1` + Uso del Barón)
- **Nunca hacer ARAM 5 mid con Barón.**
- **1-4 (Enfoque en objetivo):** 1 jugador con Teleport/presión lateral en el lado *opuesto* al próximo objetivo (Barón o Alma) + 4 jugadores agrupados controlando la fosa y visión.
- **1-3-1 (Asfixia de mapa para cerrar):** solo si vas por delante, tienes T2 enemigas abiertas o caídas, tus 2 solo laners ganan 1v1 y el rival carece de engage duro instantáneo.
- **Con Barón activo (ventana 180 s tras `BaronKill`):** distribuir presión en 2–3 carriles para tirar múltiples inhibidores a la vez; si el enemigo tiene buen waveclear, sincronizar *super-oleadas* con el bufo.
- **Regla de la "Tether Line" (Línea de seguridad):** no empujar más allá del río en lateral sin visión o sin ver amenazas clave en el mapa.
- **El "Turn" en Barón:** si el rival se acerca en fila por el río, detener el daño al Barón y girar 180° para castigar al que entra primero (solo en `team` o ventaja clara).

### 4.4 Playbook de Remontada Pro (Comeback Engine)
1. **Economía de Shutdowns / Bounties:** identificar al enemigo más fed con racha viva (candidato a bounty alto). En vez de peleas frontales 5v5, priorizar emboscadas (`Pick`) 3v1/4v2 para cobrar su recompensa y canalizarla al carry aliado que escala.
2. **No regalar tu propio bounty:** si vas por detrás y estás acumulando farm/CS, **evita morir aislado en laterales sin visión** (un solo error devuelve la ventaja).
3. **Stop Bleeding & Catch-Up XP:** si la diferencia de nivel/kills es alta, absorber XP de oleadas seguras cerca de torre hasta empatar nivel de base antes de forzar peleas.
4. **Trampas defensivas en Niebla de Guerra:** dejar que el equipo en ventaja sea impaciente y fuerce dives o entradas a ciegas en tu lado del mapa (donde aún tienes torres/visión defensiva).
5. **Reclamo de Objective Bounties:** cuando estás muy abajo en torres/oro, priorizar torres aisladas (cross-map) cuando el rival se agrupe en otro lado.

---

## 5. Adaptación Crítica: Pro Play vs Solo Q (1v9)

*Ninguna app existente diferencia esto de verdad — es la ventaja competitiva #1 de Prio.*

| Dimensión | Pro Play (`tabHudMode: 'team'`) | Challenger Solo Q (`tabHudMode: 'soloq'`) |
|---|---|---|
| **Comunicación** | Voz y coordinación instantánea | Solo pings, egos y coordinación parcial |
| **Mid-Game (14–25 min)** | Rotaciones sincronizadas para objetivos | **Evitar la "trampa ARAM"**: farmear oleadas laterales solo (oro + XP sin compartir) |
| **Peleas desde atrás** | Defensa ordenada de zona en 5v5 | **Nunca forzar 5v5 justo** → cazar 5v4 cuando un rival se aísla |
| **Recursos (oro/jungla)** | Canalizar al carry designado en draft | **Priorizar recursos hacia ti** (si eres el carry real o `pure1v9`) |
| **Late Game (25+ min)** | Front-to-back disciplinado | **Regla del "Escudo Humano más cercano"**: si vas 1v9 fed, NO inicies; deja que otro absorba CC y entra a limpiar |
| **Barón Nashor** | Bait / "Turn" / control de corredor | **Evitar el "Barón Coinflip"**: no empezar si el jungla rival sigue vivo y tienes visión nula |
| **Cierre de partida** | 1-3-1 / 1-4 sincronizado | No perseguir kills a la fuente rival: **pegar a inhibidor/torres/nexo** |
| **Pivote de Win Condition** | Basada en el draft | **Dinámica cada 2.5 s:** si el ADC teórico va `0/5`, pivota al aliado realmente fuerte o activa **`pure1v9`** |

---

## 6. Cumplimiento con Riot Games (Guardrails Obligatorios)

De acuerdo con la política oficial de apps de terceros de Riot (`developer.riotgames.com/policies/general` + cambios Vanguard / anonimato):
- **100% Seguro (sin riesgo):**
  - Toda la inteligencia de **Draft** (composiciones, identidades, curvas de poder, counterpicks).
  - Todo el **Plan Pre-Partida** (Scouting 5v5, plan de primeros 15 min, win condition por arquetipo).
  - Toda la **Autopsia Macro Pro Post-Partida** (auditoría de throws, cross-maps, muertes pre-objetivo, bounties).
- **Zona Vigilada en Vivo (`InProgress`):**
  - Riot penaliza apps que *saquen conclusiones prescriptivas por el jugador en tiempo real* o expongan *información oculta*.
  - Por tanto, en vivo el Cerebro **DEBE**:
    1. Encuadrar sus salidas como **análisis educativo / opciones tácticas** (ej. *"Escenario favorable a intercambio de mapa (Top)"*, *"Cuidado: inferioridad numérica 4v5"*), nunca comandos robotizados ni timers ocultos enemigos.
    2. Permanecer completamente controlado por el interruptor **`OVERLAY_LIVE_ALLOWED`** (`shared/overlayPolicy.ts`) para poder apagar o acotar la capa en vivo al instante si Riot lo solicita en la revisión de la app pública.
    3. Actualizar `docs/RIOT_COMPLIANCE.md` con cualquier nuevo campo leído de `:2999`.

---

## 7. Checklist de Decisiones para Claude Code (`SPRINT_3_BRAIN_SPEC.md`)

Al diseñar la arquitectura del Cerebro, Claude Code debe especificar de forma exacta y sin ambigüedad:

1. **Extensión de `liveClient.ts` y `shared/types.ts`:**
   - Campos exactos nuevos (`isDead`, `respawnTimer`, `wardScore`, `summonerSpells`, `DragonType`, `HordeKill`/`HeraldKill`, `lastBaronKillTime`, `turretsByLaneTier`, `inhibitorsDown`, `lastAceTime`) con retrocompatibilidad 100% para tests y modo Demo.
2. **Motor de Identidad 5v5 (`compIdentityEngine.ts`):**
   - Fórmulas deterministas (`0..100`) para los 5 arquetipos + curva `early / mid / late` + matriz de enfrentamiento entre identidades.
3. **Motor Cerebral Táctico (`tacticalBrainEngine.ts`):**
   - Entrada: `LiveGameState`, `Gameplan30s`, `tabHudMode`, `playerRole`, `compIdentity`.
   - Salida (`TacticalBrainSnapshot`): estado numérico (`5v4`, `4v5`, etc.), `phase`, `momentumScore (-100..+100)`, `winConditionPivot` (`ally_carry` / `pure1v9` / `protect_carry`), **jugada macro principal (`primaryPlay`)** + hasta 2 secundarias (`alternatives`), **alerta crítica (`alert`)** (ej. `inferioridad numérica`, `bounty rival activo`, `bufo de Barón`), y **motivo táctico en 1 línea legible en < 2 s**.
   - Sistema de **histeresis / cooldown** para evitar parpadeos o cambios bruscos de consejo cada 2.5 s.
4. **Autopsia Macro Pro (`macroAutopsyEngine.ts` o extensión de `timelineEngine.ts`):**
   - Auditoría post-partida de: muertes evitables en ventana de 60 s antes de Dragón/Barón, throws de ventaja, oportunidades de cross-map perdidas y evaluación de macro global.
5. **Integración UX mínima y legible (`< 2 s`):**
   - Qué exactamente mostrar en **Tab HUD** (2 columnas laterales, sin tapar Riot), en **En Vivo** (tarjeta táctica compacta encima o junto a amenazas) y en **Plan** (guerra de identidades 5v5 + reloj de escalado).
6. **Plan por fases verificables + 25+ escenarios de prueba:**
   - Remontada extrema con bounty enemigo, `5v4` con jungla rival muerto, ventana activa de Barón 180 s, Alma rival próxima, `pure1v9` vs aliado fed, ARAM trap en mid-game, composiciones opuestas (`Poke vs Dive`, `Splitpush vs Front-to-Back`), `OVERLAY_LIVE_ALLOWED = false`, datos faltantes/incompletos en `:2999`.
