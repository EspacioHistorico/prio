# SPRINT_3_BRAIN_SPEC.md — Cerebro de Prio (Pro-Playbook Brain)

> **Autor:** Claude Code (arquitecto) · **Implementa:** Antigravity, por fases · **Fecha:** 2026-12-30
> **Base Git:** `7ce2d85` · **Base verificada:** `110/110` tests y `typecheck` en verde · **Parche:** `16.24.1`
> **Entrada:** `docs/PRO_MACRO_RESEARCH.md`. Donde esta spec y la investigación difieran, **manda esta spec** (motivos en la sección 0).

**Convenciones.** `[VERIFICAR]` = dato no confirmado en una partida real; el código debe funcionar aunque sea falso. "Tick" = una lectura de `:2999`. Los números de las secciones 3 y 4 salen de un prototipo ejecutado con el `championMeta` real; no son estimaciones a ojo.

---

## 0. Lo que hay que saber antes de programar

### 0.1 Resumen para el usuario (sin tecnicismos)
Prio va a entender qué tipo de composición tiene cada equipo, cómo va la partida y qué opciones de mapa tienen sentido. Lo dirá en una frase corta que no cambia a cada segundo. Al terminar, revisará los momentos donde se escapó la ventaja. Nunca adivina: si LoL no entrega un dato, Prio lo dice o se calla.

### 0.2 Correcciones a la investigación

| # | La investigación asume | Lo encontrado | Decisión |
|---|---|---|---|
| H1 | Torres con formato `Turret_T1_L_03` | El [ejemplo oficial](https://static.developer.riotgames.com/docs/lol/liveclientdata_events.json) usa `Turret_T2_L_03_A`. Una librería documenta otro: `Turret_TChaos_L1_P2_2237424422`. El significado de `L0/L1/L2` y `P1..Pn` no está documentado. | Aceptar ambos. El **equipo** se obtiene siempre; **carril y tier** quedan `null` en el formato nuevo hasta tener una captura real. |
| H2 | Los eventos de dragón, Heraldo y Barón llegan siempre | El ejemplo oficial los incluye, pero un [proyecto que midió el feed](https://github.com/muliz2243-prog/scrim-analyzer) (2026-10-20) afirma que hoy **no aparecen**. | `epicFeed: 'seen' \| 'unseen'`. Sin evidencia, el dato es **desconocido**, no `0`. |
| H3 | Cada evento llega una vez | El mismo proyecto midió 206 `ChampionKill` para 51 kills: se reemiten con otro `EventID` y `EventTime` desplazado 0,1–0,3 s; alguno se omite en una lectura. | Libro de eventos con deduplicación por contenido (2.3). |
| H4 | `Stolen` booleano | Es texto: `"False"`. | `String(x).toLowerCase() === 'true'`. |
| H5 | "Consejo cada 2,5 s" | `getLiveClientPollIntervalMs` lee cada **1 s** en partida. | Toda la histéresis usa `gameTime`, no número de ticks. |
| H6 | TP visible = quién puede hacer split | En 2026 la misión de rol da al top acceso a Teleport aunque no lo lleve ([notas 26.1](https://www.leagueoflegends.com/en-us/news/game-updates/patch-26-1-notes/)). | `teleport: 'spell' \| 'role_possible' \| 'none'`. Nunca se afirma "no tiene TP" de un top. |
| H7 | Barón al 25, Atakhan, placas hasta el 14 | Barón sale al **20:00** y Atakhan fue eliminado (26.1). Placas permanentes: probable, `[VERIFICAR]`. | Constantes centralizadas (2.5). Ningún texto menciona "placas antes del 14". |
| H8 | En vivo es seguro si el texto es educativo | La [política de LoL](https://developer.riotgames.com/docs/lol) lista como **no aprobadas** las *"Apps that dictate player decisions"*. [Soporte](https://support.riotgames.com/en-us/riot/events/third-party-applications) objeta *"Drawing conclusions for you during gameplay"*. | El tono ayuda pero **no garantiza** aprobación. Se añade un segundo interruptor por niveles (sección 7). |

### 0.3 Defectos actuales que se corrigen en S3-F0
1. `liveClient.ts` cuenta torres por `startsWith('Turret_T1_')`. Con el formato nuevo depende del `KillerName`, así que **pierde las torres que derriban los súbditos**.
2. No deduplica: con reemisiones, dragones, barones, torres y `deathTimes` se **inflan**. `deathTimes` alimenta la misión de supervivencia.
3. Un solo fallo de lectura pone `liveGame = null` y la interfaz parpadea. Se añade tolerancia de 5 s (4.8).

### 0.4 Principios
- **Puro y determinista:** misma entrada + misma memoria = misma salida. Sin `Date.now()`, sin azar, sin red.
- **Retrocompatible:** todo campo nuevo es **opcional**. Los 110 tests no se editan.
- **Hechos ≠ opciones:** los hechos (`5v4`) se actualizan al instante; las opciones pasan por histéresis.
- **Desconocido es un valor:** `null` nunca se convierte en `0` ni en `false`.
- **Nunca una sola opción:** toda opción principal lleva al menos una alternativa.

### 0.5 Mapa de archivos

| Archivo | Acción |
|---|---|
| `shared/types.ts`, `shared/overlayPolicy.ts` | Ampliar |
| `server/src/connectors/liveClient.ts` | Separar red de normalización |
| `server/src/connectors/liveEvents.ts` | **Nuevo:** libro de eventos y parsers |
| `server/src/engines/objectiveClock.ts` | **Nuevo:** constantes y relojes |
| `server/src/engines/compIdentityEngine.ts` | **Nuevo** |
| `server/src/engines/winCondition.ts` | **Nuevo:** selección de carry extraída de `tabStrategyEngine` |
| `server/src/engines/tacticalBrainEngine.ts` | **Nuevo:** motor puro |
| `server/src/state/brainRuntime.ts` | **Nuevo:** memoria entre ticks |
| `server/src/engines/macroAutopsyEngine.ts` | **Nuevo** |
| `tabStrategyEngine.ts`, `gameplanEngine.ts`, `timelineEngine.ts`, `index.ts`, `scenarios.ts` | Integrar |
| `TabHudView`, `LiveCoachView`, `GameplanView`, `AutopsyView`, `App.tsx` | Integrar |
| `scripts/capture-live.mjs` | **Nuevo:** captura anonimizada |

---

## 1. Contratos de tipos (`shared/types.ts`)

### 1.1 Telemetría en vivo

```ts
export type TeleportAccess = 'spell' | 'role_possible' | 'none';
export type LaneId = 'TOP' | 'MID' | 'BOT';
export type TurretTier = 'outer' | 'inner' | 'inhibitor' | 'nexus';
export type DragonKind =
  | 'fire' | 'water' | 'air' | 'earth' | 'hextech' | 'chemtech' | 'elder' | 'unknown';
export type TeamSide = 'ally' | 'enemy';

export interface LiveStructureLoss {
  owner: TeamSide;            // equipo que PERDIÓ la estructura
  lane: LaneId | null;        // null = formato no descifrado
  tier: TurretTier | null;
  time: number;               // segundos de partida
}

export interface LiveTelemetry {
  epicFeed: 'seen' | 'unseen';
  dragons: { by: TeamSide | null; kind: DragonKind; stolen: boolean; time: number }[];
  barons: { by: TeamSide | null; stolen: boolean; time: number }[];
  heralds: { by: TeamSide | null; time: number }[];
  hordes: { by: TeamSide | null; time: number }[];   // Larvas del Vacío
  turretsLost: LiveStructureLoss[];
  inhibitorsLost: LiveStructureLoss[];
  aces: { by: TeamSide | null; time: number }[];
  kills: {
    killerName: string | null;  // nombre normalizado; null = torre, súbdito o ambiguo
    victimName: string;
    by: TeamSide | null;
    time: number;
  }[];
  allyWardScore: number | null; // null si falta en algún aliado
}
```

**Ampliaciones de `LivePlayer`** (todas opcionales):

```ts
  isDead?: boolean;
  respawnTimer?: number;        // segundos, >= 0
  wardScore?: number;           // SOLO se rellena en aliados (ver 7.3)
  teleport?: TeleportAccess;
  hasSmite?: boolean;
```

**Ampliación de `LiveGameState`:** `telemetry?: LiveTelemetry;`. `objectives` y `events` conservan forma y significado.

### 1.2 Identidad de composición

```ts
export type CompArchetype = 'front_to_back' | 'dive' | 'pick' | 'poke_siege' | 'splitpush';

export interface CompIdentity {
  scores: Record<CompArchetype, number>;          // 0..100 enteros
  primary: CompArchetype | 'mixed';
  secondary: CompArchetype | null;
  curve: { early: number; mid: number; late: number }; // 0..100, 50 = neutro
  resolvedChampions: number;                      // 0..5
}

export interface CompMatchup {
  ally: CompIdentity;
  enemy: CompIdentity;
  edge: number;                                   // -10..+10, + = favorece a tu equipo
  scaleDelta: number;                             // ally.late - enemy.late
  clock: 'favors_ally' | 'neutral' | 'favors_enemy';
  headline: string;                               // <= 48 caracteres
  plan: { early: string; mid: string; close: string }; // <= 90 caracteres c/u
  confidence: 'high' | 'low';
}
```

`Gameplan30s` recibe `compIdentity?: CompMatchup | null;`. `teamWinCondition` se mantiene como respaldo.

### 1.3 Cerebro táctico

```ts
export type BrainLevel = 'off' | 'context' | 'options';
export type GamePhaseLabel = 'early' | 'mid' | 'late';
export type WinConditionPivot = 'ally_carry' | 'pure1v9' | 'protect_carry' | 'stabilize';

export type PlayId =
  | 'defend_base' | 'give_ground' | 'close_game' | 'convert_baron' | 'convert_dragon'
  | 'convert_tower' | 'elder_push' | 'baron_lanes' | 'deny_soul' | 'secure_soul'
  | 'setup_objective' | 'cross_map' | 'side_farm' | 'hunt_streak' | 'guard_streak'
  | 'scale_safe' | 'force_tempo' | 'late_second_wave' | 'play_carry' | 'close_lanes'
  | 'tempo_waves' | 'vision_first';

export type PlayFamily =
  | 'defensa' | 'numeros' | 'objetivo' | 'cierre' | 'mapa' | 'economia' | 'caza' | 'carry';

export interface MacroPlay {
  id: PlayId;
  family: PlayFamily;
  title: string;    // <= 34 caracteres
  reason: string;   // <= 70 caracteres
}

export interface BrainAlert {
  kind: 'numbers_down' | 'enemy_baron' | 'enemy_elder' | 'enemy_soul_point'
      | 'base_open' | 'enemy_streak' | 'ally_baron' | 'ally_elder';
  tone: 'danger' | 'good';
  text: string;     // <= 40 caracteres
}

export interface TacticalBrainSnapshot {
  level: Exclude<BrainLevel, 'off'>;
  mode: TabHudMode;
  gamePhase: GamePhaseLabel;
  gameState: 'ahead' | 'even' | 'behind';
  momentumScore: number;                 // -100..+100
  numbers: {
    allyAlive: number;
    enemyAlive: number;
    label: string;                       // "5v4"
    windowBucketSec: number | null;      // múltiplo de 5; null si no hay ventaja o falta el dato
  } | null;                              // null = :2999 no entregó isDead
  pivot: { kind: WinConditionPivot; championName: string | null; iconUrl: string | null };
  primaryPlay: MacroPlay | null;         // null cuando level === 'context'
  alternatives: MacroPlay[];             // 1..2 si hay primaryPlay; [] en 'context'
  alert: BrainAlert | null;
  playerDead: boolean;
  dataQuality: 'full' | 'partial';       // partial = falta isDead o epicFeed 'unseen'
}
```

Añadir `AppSnapshot.tacticalBrain?: TacticalBrainSnapshot | null` y `TabHudSnapshot.brain?: TacticalBrainSnapshot | null`. Añadir también `epicKnown?: boolean` a `TabHudSnapshot.scoreSummary`.

### 1.4 Autopsia macro

```ts
export type MacroFindingKind =
  | 'death_before_objective' | 'lead_thrown' | 'missed_trade'
  | 'baron_unused' | 'numbers_unused' | 'good_conversion' | 'good_trade';

export interface MacroFinding {
  kind: MacroFindingKind;
  impact: 'negative' | 'positive';
  timestampSec: number;
  timeFormatted: string;
  title: string;            // <= 48 caracteres
  detail: string;           // <= 160 caracteres
  goldSwing: number | null; // oro de EQUIPO; null si no se puede medir
  involvesPlayer: boolean;
}

export type MacroVerdict = 'solid' | 'review' | 'critical' | 'no_data';

export interface MacroAutopsy {
  coverage: { teamGold: boolean; structures: boolean; objectives: boolean };
  verdicts: { objectives: MacroVerdict; leads: MacroVerdict; trades: MacroVerdict };
  findings: MacroFinding[];                                   // máx. 6, orden cronológico
  teamGoldDiff: { minute: number; diff: number }[];           // [] si !coverage.teamGold
  takeaway: string;                                           // <= 120 caracteres
}
```

`TimelineAutopsy` recibe `macro?: MacroAutopsy | null;`. **No hay nota numérica global**: Riot prohíbe alternativas a sus sistemas de clasificación, y un "Macro 73/100" se acerca demasiado.

### 1.5 Regla de retrocompatibilidad
Ningún test existente construye estos campos. Cada motor debe aceptar `undefined`. Sin `tacticalBrain`, `buildTabHudSnapshot` se comporta **exactamente** como hoy.

---

## 2. Extensión de `liveClient.ts`

### 2.1 Separar red de lógica

```ts
export function normalizeLiveGame(raw: RawAllGameData, ledger?: LiveEventLedger): LiveGameState | null; // pura
export async function pollLiveClient(ledger?: LiveEventLedger);  // red + normalizeLiveGame
```

Sin `ledger`, `normalizeLiveGame` crea uno temporal (así los tests no necesitan estado). El servidor mantiene uno solo. Exportar `RawAllGameData` para los fixtures.

### 2.2 Campos crudos nuevos (todos opcionales)

```ts
interface RawLivePlayer {
  isDead?: boolean;
  respawnTimer?: number;
  scores?: { wardScore?: number };          // se suma a los campos actuales
  summonerSpells?: {
    summonerSpellOne?: { displayName?: string; rawDisplayName?: string };
    summonerSpellTwo?: { displayName?: string; rawDisplayName?: string };
  };
}
interface RawLiveEvent {
  EventID?: number; EventName: string; EventTime: number;
  KillerName?: string; VictimName?: string; Assisters?: string[];
  TurretKilled?: string; InhibKilled?: string;
  DragonType?: string; Stolen?: string | boolean;
  Acer?: string; AcingTeam?: 'ORDER' | 'CHAOS'; KillStreak?: number;
}
```

| Campo normalizado | Regla | Si falta |
|---|---|---|
| `isDead` | Copiar solo si `typeof === 'boolean'` | `undefined` |
| `respawnTimer` | `Math.max(0, x)` si es finito | `undefined` |
| `wardScore` | Solo si `team === myTeam` | `undefined` |
| `teleport` | `/SummonerTeleport/i` sobre `rawDisplayName` → `'spell'`; si no, `position === 'TOP'` → `'role_possible'`; si no, `'none'` | `undefined` si no hay `summonerSpells` |
| `hasSmite` | `/Smite/i` sobre `rawDisplayName` | `undefined` |

`displayName` viene traducido: **no usarlo** para detectar hechizos. Se guarda solo la posesión del hechizo, nunca su uso ni su enfriamiento.

### 2.3 `LiveEventLedger` (`connectors/liveEvents.ts`)

```ts
export class LiveEventLedger {
  private accepted: RawLiveEvent[] = [];
  private lastGameTime = -1;
  private rosterKey = '';

  ingest(raw: RawLiveEvent[], gameTime: number, rosterKey: string): RawLiveEvent[] {
    if (rosterKey !== this.rosterKey || gameTime < this.lastGameTime - 5) this.accepted = [];
    this.rosterKey = rosterKey;
    this.lastGameTime = gameTime;
    for (const ev of [...raw].sort((a, b) => a.EventTime - b.EventTime)) {
      const key = eventKey(ev);
      const dup = this.accepted.some(
        (a) => eventKey(a) === key && Math.abs(a.EventTime - ev.EventTime) <= dedupWindow(ev)
      );
      if (!dup) this.accepted.push(ev);
    }
    this.accepted.sort((a, b) => a.EventTime - b.EventTime);
    return this.accepted;
  }
}
```

- `rosterKey`: `team:championName` de los 10 jugadores, ordenado, más el nombre del jugador activo.
- `eventKey`: `EventName | KillerName | VictimName | TurretKilled | InhibKilled | DragonType | AcingTeam | KillStreak`, con `''` si falta.
- `dedupWindow`: `1.5` s por defecto. Torres exteriores, interiores y de inhibidor: `Infinity` (no reaparecen). Nexo o tier desconocido: `60`. Inhibidor: `60` (reaparece a los 5 min).
- El libro **acumula**: si una lectura omite un evento ya visto, no se pierde.
- Descartar eventos sin `EventName` o con `EventTime` no finito.

### 2.4 Atribución y parsers

**Nombres.** `normalizeName(s)`: quitar desde `#`, `trim`, minúsculas. Registrar `summonerName` y `riotIdGameName` de cada jugador. Si el mismo nombre está en ambos equipos, es **ambiguo** → `null`.
**Equipo de un épico:** `KillerName` → si no resuelve, el primer `Assister` que resuelva → si no, `null`. Un épico con `by: null` se guarda, pero no suma en `objectives`.

```ts
const OLD_TURRET = /^Turret_T([12])_([LCR])_(\d{2})(?:_[A-Z])?$/;
const NEW_TURRET = /^Turret_T(Order|Chaos)_L(\d)_P(\d+)_\d+$/i;
const OLD_INHIB  = /^Barracks_T([12])_([LCR])(\d)/;
const NEW_INHIB  = /^Barracks_T(Order|Chaos)_L(\d)/i;   // [VERIFICAR]
```

| Formato antiguo | Carril | Tier |
|---|---|---|
| `L_03` / `L_02` / `L_01` | TOP | outer / inner / inhibitor |
| `R_03` / `R_02` / `R_01` | BOT | outer / inner / inhibitor |
| `C_05` / `C_04` / `C_03` | MID | outer / inner / inhibitor |
| `C_01`, `C_02` | `null` | nexus |
| `C_06` / `C_07` `[VERIFICAR]` | TOP / BOT | inhibitor |

`1`/`Order` = ORDER; `2`/`Chaos` = CHAOS: es el equipo **dueño** de la estructura. En el formato nuevo `L1` → `MID`; `L0`, `L2` y todo `P*` → `null` hasta la captura de F0. Si no encaja ninguna regex: usar el equipo contrario al asesino; si tampoco, descartar y avisar **una vez** por consola con el identificador (sin nombres).

**Dragones.** `Fire, Water, Air, Earth, Hextech, Chemtech, Elder` → minúsculas; otro valor → `'unknown'`.
**Compatibilidad.** `objectives` se recalcula desde la telemetría ya deduplicada. `epicFeed = 'seen'` en cuanto exista un `DragonKill`, `BaronKill`, `HeraldKill` o `HordeKill`.

### 2.5 `objectiveClock.ts`

```ts
export const CLOCK = {
  dragonFirst: 300, dragonRespawn: 300,   // [VERIFICAR] solo en guías, no en fuente oficial
  elderRespawn: 360,                      // [VERIFICAR]
  baronFirst: 1200, baronRespawn: 360,    // 26.1 + wiki
  baronBuff: 180, elderBuff: 150,         // wiki
  inhibitorRespawn: 300,                  // wiki
  soulStacks: 4,
} as const;
```

`dragonIn` / `baronIn` = segundos hasta que esté disponible; `0` = vivo; `null` = desconocido:
1. `gameTime < first` → `first - gameTime` (nadie pudo matarlo aún: es seguro).
2. `epicFeed === 'unseen'` → `null`.
3. Con muerte registrada → `max(0, última + respawn - gameTime)`. Tras el alma se usa `elderRespawn`.
4. Con feed visto pero sin muertes de ese objetivo → `0`.

**Bufo activo:** `resto = duración - (gameTime - kill.time)`. Se anula si todos los que estaban vivos al conseguirlo murieron después (contar víctimas únicas del equipo en `kills`; si son ≥ 5 → 0).
**Inhibidor caído:** pérdida con `gameTime - time < 300`.
**Alma:** un equipo con ≥ 4 dragones no ancestrales con `by` conocido.

Estos valores son internos. **La interfaz no muestra cuentas atrás de objetivos.**

---

## 3. `compIdentityEngine.ts`

```ts
export function computeCompIdentity(champions: string[], opts?: { teleports?: number }): CompIdentity;
export function computeCompMatchup(ally: CompIdentity, enemy: CompIdentity): CompMatchup;
```

### 3.1 Señales por equipo
`sat(x, k) = min(1, x / k)`. Campeones con `resolveChampion(..., { warn: false })`; los no resueltos se ignoran.

| Señal | Definición |
|---|---|
| `F, CC, SC, DV, PK, GA, ED` | Nº de campeones con `frontline, heavyCC, scaling, dive, poke, ganker, earlyDominant` |
| `AS` | `archetype === 'assassin'` o tag `assassin` |
| `EN` | `archetype === 'enchanter'` o tag `shieldHeavy` |
| `MK` | Mejor tirador: `1` si tiene `scaling`, `0.6` si no, `0` si no hay |
| `DCC` | Campeones con `dive` **y** `heavyCC` |
| `DU, WC, HK, DE, GL` | Pertenencia a los conjuntos curados de abajo |
| `TP` | Aliados con `teleport === 'spell'` (`0` antes de la partida) |

Los tags actuales no distinguen duelistas ni limpieza de oleada. Se añaden conjuntos por ID **dentro del motor**, sin tocar `ChampTag`:

```ts
DUELISTS   = Fiora Camille Jax Tryndamere Yorick Gwen Irelia Riven Trundle Nasus Kayle Sion Illaoi Garen Yone Ambessa Quinn Olaf Udyr
WAVECLEAR  = Anivia Ziggs Xerath Hwei Viktor Orianna Azir Sivir Lux Malzahar AurelionSol Smolder Jinx Caitlyn Vex Syndra Ahri Heimerdinger Karthus Veigar Velkoz Taliyah Sion
HOOK_CATCH = Thresh Blitzcrank Nautilus Pyke Morgana Ahri Ashe Elise Zoe TwistedFate Rengar Khazix Evelynn Neeko Lissandra Bard Leona Vi Nocturne
DISENGAGE  = Janna Gragas Poppy Alistar Lulu Milio Braum Anivia Ziggs Xerath Karma Azir Renata Morgana TahmKench Nami Thresh Ezreal
GLOBAL     = Shen TwistedFate Nocturne Galio Pantheon Ryze TahmKench Quinn
```

Un test verifica que cada ID existe (atrapa erratas como `Kha'Zix` → `Khazix`).

### 3.2 Fórmulas (×100, recortadas a 0..100 y redondeadas)

```
front_to_back = .34·sat(F,2) + .22·MK + .20·sat(EN + .5·CC, 2) + .14·sat(SC,3) + .10·(1 − sat(DV,3))
dive          = .45·sat(DV,3) + .25·sat(AS,2) + .15·sat(DCC,1) + .15·sat(ED + GA, 3)
pick          = .35·sat(HK,2) + .25·sat(AS,2) + .25·sat(CC,3) + .15·sat(GA,2)
poke_siege    = .55·sat(PK,3) + .20·sat(WC,2) + .15·sat(DE,1) + .10·(1 − sat(DV,3))
splitpush     = .55·sat(DU,1.5) + .20·sat(GL + TP, 2) + .15·sat(WC,2) + .10·sat(DE,1)
```

- Topes: `PK === 0` → `poke_siege ≤ 35`; `DU === 0` → `splitpush ≤ 35`.
- `primary`: el mayor si es `≥ 45`; si no, `'mixed'`. Empate: orden de la lista de tipos.
- `secondary`: el segundo si es `≥ 45` y está a `≤ 20` del primero.

### 3.3 Curva de poder
Por campeón, base 50 en cada tramo, recortado a 0..100:

| | early | mid | late |
|---|---|---|---|
| `earlyDominant` | +20 | | −12 |
| `ganker` | +8 | | |
| asesino | +5 | +10 | |
| `scaling` | −15 | | +20 |
| `dive` / `poke` | | +8 cada uno | |
| `heavyCC` | | +5 | |
| `frontline` | | | +6 |
| tirador / encantador | | | +8 / +4 |

Equipo: `50 + 1.5 · (media − 50)`, recortado y redondeado. El factor 1.5 evita que promediar cinco campeones aplaste las diferencias.
`scaleDelta ≥ +15` → `favors_ally`; `≤ −15` → `favors_enemy`; resto → `neutral`.

### 3.4 Matriz de enfrentamiento
Fila contra columna; positivo = ventaja para la fila. Es antisimétrica (`M[i][j] = −M[j][i]`).

| | F2B | Dive | Pick | Poke | Split |
|---|---|---|---|---|---|
| **Front-to-Back** | 0 | +6 | +6 | −6 | −6 |
| **Dive** | −6 | 0 | 0 | +10 | +4 |
| **Pick** | −6 | 0 | 0 | +2 | +4 |
| **Poke/Siege** | +6 | −10 | −2 | 0 | 0 |
| **Splitpush** | +6 | −4 | −4 | 0 | 0 |

```
p_i = s_i⁴ / Σ s⁴   (aliado)      q_j = igual (rival)      edge = Σ p_i · q_j · M[i][j]   (1 decimal)
```

La cuarta potencia hace que domine la identidad real; con `s²` todo quedaba en ±1,5. Lectura: `|edge| < 2` parejo, `2..4` ligera, `> 4` clara. Es una heurística de estilo: **no se presenta como probabilidad de victoria**.

### 3.5 Valores de referencia (calculados con el `championMeta` actual)

| Comp | F2B / Dive / Pick / Poke / Split | early / mid / late | Primaria |
|---|---|---|---|
| `f2b`: Ornn, Sejuani, Orianna, Jinx, Lulu | 97 / 30 / 25 / 60 / 25 | 32 / 61 / 81 | front_to_back |
| `dive`: Camille, JarvanIV, Akali, Kai'Sa, Nautilus | 80 / 88 / 63 / 0 / 37 | 57 / 70 / 61 | dive (sec. F2B) |
| `pick`: Shen, Elise, Ahri, Ashe, Blitzcrank | 57 / 58 / 80 / 35 / 18 | 72 / 65 / 43 | pick |
| `poke`: Jayce, Nidalee, Ziggs, Ezreal, Karma | 47 / 40 / 33 / 90 / 18 | 69 / 68 / 49 | poke_siege |
| `split`: Fiora, Nocturne, TwistedFate, Sivir, Janna | 58 / 25 / 67 / 32 / 74 | 46 / 55 / 66 | splitpush (sec. pick) |
| Demo aliada (Ahri) | 63 / 65 / 52 / 53 / 25 | 43 / 63 / 69 | dive (sec. F2B) |
| Demo rival | 85 / 88 / 37 / 0 / 0 | 57 / 63 / 62 | dive (sec. F2B) |

`edge`: poke→dive **−2.7** · f2b→dive **+2.8** · f2b→poke **−4.2** · pick→f2b **−3.8** · split→f2b **+0.8** · f2b→f2b **0**.
`scaleDelta`: f2b−dive **+20** · split−f2b **−15** · demo **+7**.

Los tests usan tolerancia ±3 en puntuaciones y ±0.5 en `edge`, para no romperse si se corrige un tag.

### 3.6 Textos
`headline`: `"{Tu identidad} vs {su identidad}"` (ej. *"Front-to-Back vs Dive"*). `mixed` → *"Composición mixta"*.
`plan.early` y `plan.mid` dependen de `clock`; `plan.close`, de tu primaria:

| `clock` | `early` | `mid` |
|---|---|---|
| `favors_ally` | Escalas mejor: oleadas limpias y pocas peleas sin ventaja. | Cambia objetivos menores por torres hasta tu pico de ítems. |
| `neutral` | Escalado parejo: prioridad de línea y primer reset marcan el río. | Llega antes a la visión y elige peleas con ventaja numérica. |
| `favors_enemy` | El rival escala mejor: tu ventaja está en línea, río y Larvas. | Busca convertir cada baja en torre antes de su pico de ítems. |

| Primaria | `close` |
|---|---|
| F2B | Peleas largas por objetivos, con tu carry detrás de la frontline. |
| Dive | Entradas por flanco sobre su carry, todos a la vez. |
| Pick | Visión negada y ventaja numérica antes de tocar un objetivo. |
| Poke | Desgaste antes del objetivo; evita que te acorten distancia. |
| Split | Presión lateral en el lado opuesto al objetivo. |
| Mixta | Sigue a tu jugador más fuerte y evita peleas parejas sin visión. |

`confidence = 'high'` con los 10 campeones resueltos. Con menos de 3 en algún equipo, la integración devuelve `null` (no se inventa).

---

## 4. `tacticalBrainEngine.ts`

### 4.1 API

```ts
export interface BrainInput {
  live: LiveGameState;
  mode: TabHudMode;
  role: Role;
  matchup: CompMatchup | null;
  level: BrainLevel;
}
export interface BrainMemory { /* 4.6 */ }
export function createBrainMemory(): BrainMemory;
export function evaluateBrain(input: BrainInput, memory: BrainMemory):
  { snapshot: TacticalBrainSnapshot | null; memory: BrainMemory };
```

Devuelve `snapshot: null` si `level === 'off'`, si algún equipo tiene menos de 3 jugadores o si `gameMode` no es `CLASSIC` ni `PRACTICETOOL`. ARAM, Arena y Swiftplay tienen otros tiempos y objetivos.

No importa `gameplanEngine`: `Gameplan30s` puede faltar si Prio se abre a mitad de partida. La identidad se calcula con los campeones vivos en `:2999`, memorizada por `rosterKey`.

### 4.2 Estado y momentum
Se **extrae** la fórmula `powerDiff` de `tabStrategyEngine` a una función compartida para que badge y cerebro no se contradigan:

```
raw = 3·Δkills + 5·Δtorres + 4·Δdragones* + 8·Δbarones* + 0.12·ΔCS_medio + 3·Δnivel_medio
    + 6·Δinhibidores_caídos_ahora
momentumScore = round(100 · tanh(raw / 40))
```

`*` = 0 si `epicFeed === 'unseen'`.
`gameState`: entra en `ahead`/`behind` con `|raw| ≥ 8` (umbral actual) y sale con `|raw| < 5`.
Fase: `< 840 s` early, `< 1500 s` mid, resto late (igual que hoy).
**No se usa oro estimado del rival:** `:2999` no lo entrega.

### 4.3 Ventaja numérica y duración de la ventana

```ts
// Reaparición restante por jugador; 0 = vivo
function computeNumbers(al: number[], en: number[]) {
  const a = al.filter((x) => x <= 0).length;
  const e = en.filter((x) => x <= 0).length;
  const adv = a - e;
  let win = 0;
  if (adv !== 0) {
    for (const t of [...al, ...en].filter((x) => x > 0).sort((x, y) => x - y)) {
      win = t;
      const d = al.filter((x) => x <= t).length - en.filter((x) => x <= t).length;
      if (Math.sign(d) !== Math.sign(adv)) break;   // la ventaja termina aquí
    }
  }
  const pend = [...al, ...en].filter((x) => x > 0);
  return { a, e, adv, win: Math.round(win), stable: adv === 0 ? 0 : Math.round(Math.min(...pend)) };
}
```

- `win`: segundos hasta **perder** la ventaja, contando reapariciones de ambos lados. `stable`: hasta el **primer** cambio.
- Si falta `isDead` en cualquier jugador: `numbers = null` y toda jugada que dependa de `adv` se evalúa con `adv = 0`.
- Muerto sin `respawnTimer`: cuenta como muerto, pero `win = 0` (no habilita conversiones) y `windowBucketSec = null`.
- `windowBucketSec = floor(win / 5) · 5`; `null` si `win < 5`.
- `jgDead`: el rival con `position === 'JUNGLE'` (o `hasSmite` si falta posición) está muerto con ≥ 20 s restantes.

### 4.4 Pivote de condición de victoria (`winCondition.ts`)
Se mueve aquí, **sin cambiar números**, la selección actual de `tabStrategyEngine`; ambos la consumen.

| Modo | Condición | Pivote |
|---|---|---|
| soloq | Hay aliado fiable (`score ≥ 2.5` y `K+A > 1.2·D`) | `ally_carry` |
| soloq | Nadie fiable y `K+A ≥ D` del jugador | `pure1v9` |
| soloq | Nadie fiable y el jugador también va mal | `stabilize` |
| team | Mejor puntuado es tirador, mago o tiene `scaling` | `protect_carry` |
| team | Mejor puntuado de otro tipo | `ally_carry` |

`score` de soloq: `2.2·K + 0.8·A − 1.6·D`. `stabilize` es nuevo: hoy un jugador 0/7 recibe "Modo 1v9". El campo antiguo `allySynergy.pure1v9` no cambia.
**Estabilidad:** el pivote solo cambia si el nuevo candidato se mantiene 20 s de partida.

### 4.5 Catálogo de jugadas
`dr`/`ba` = `dragonIn`/`baronIn` (`null` nunca cumple una condición). `near(x, s)` = `x !== null && x ≤ s`. `Δ` = `scaleDelta`.
Punto de alma: 3 dragones de un equipo y nadie con alma.

| id · familia | Válida si | Utilidad |
|---|---|---|
| `defend_base` · defensa | Barón o Ancestral rival activo, o inhibidor aliado caído | `72` +14 Ancestral +8 Barón +6 (Barón e inhibidor) −22 si `adv ≥ 2`. **Crítica** con bufo rival y `adv < 2` |
| `give_ground` · numeros | `adv ≤ −1` y `win ≥ 8` | `62 + 12·min(2, −adv−1)`. **Crítica** si `adv ≤ −2` |
| `close_game` · cierre | `adv ≥ 3`, `stable ≥ 25`, `t ≥ 1500`, inhibidor rival caído | `98` |
| `convert_baron` · objetivo | `adv ≥ 1`, `near(ba,0)`, ≥ 4 vivos, `win ≥ 30`; en **soloq** además `jgDead` | `70 + 8·(adv−1)` +8 `jgDead` |
| `convert_dragon` · objetivo | `adv ≥ 1`, `near(dr,0)`, `win ≥ 15` | `65 + 6·(adv−1)` +5 `jgDead` +14 alma propia +10 alma rival |
| `convert_tower` · numeros | `adv ≥ 1`, `win ≥ 18` | `66 + 6·(adv−1)` +4 si `win ≥ 35` |
| `elder_push` · cierre | Ancestral aliado ≥ 25 s | `86` |
| `baron_lanes` · cierre | Barón aliado ≥ 30 s | `80` +4 `ahead` −25 si `adv ≤ −2` |
| `deny_soul` · objetivo | Punto de alma rival, `near(dr,90)`, `adv > −2` | `78` |
| `secure_soul` · objetivo | Punto de alma propio, `near(dr,90)`, `adv > −2` | `76` |
| `setup_objective` · objetivo | `near(dr,90)` o `near(ba,90)`, `adv = 0`, sin punto de alma | `60`; `52` si `behind` |
| `cross_map` · mapa | `near(dr,60)` o `near(ba,60)`, **sin** punto de alma rival, `adv > −3`, y (`behind` o `adv < 0`) | `63` +6 si `Δ ≥ 15` +4 si `adv < 0` |
| `side_farm` · economia | mid, `adv = 0`, rol TOP/MIDDLE/BOTTOM, nada a ≤ 60 s | **`61` soloq / `50` team** |
| `hunt_streak` · caza | Rival vivo en racha, `behind`, `adv ≥ 0` | `59` +5 si tu `pick ≥ 60` +3 soloq |
| `guard_streak` · defensa | El jugador en racha, `adv ≤ 0` | `54` +6 `behind` |
| `scale_safe` · economia | `Δ ≥ 15`, no late, no `ahead` | `57` |
| `force_tempo` · mapa | `Δ ≤ −15`, no late, no `behind`, `adv ≥ 0` | `57` |
| `late_second_wave` · carry | late, soloq, `pure1v9`, `adv ≥ 0` | `62` |
| `play_carry` · carry | Pivote `ally_carry` o `protect_carry` | `52` +6 late |
| `close_lanes` · mapa | `ahead`, no early, `adv ≥ 0` | `58` |
| `tempo_waves` · economia | Siempre | `42` |
| `vision_first` · mapa | Siempre | `41` |

**Orden:** utilidad descendente; empate por `id` alfabético.
**Alternativas:** recorrer el resto y tomar hasta 2 de familias distintas entre sí y de la principal. La segunda se descarta si queda a más de 30 puntos. Las dos jugadas "siempre válidas" son de familias distintas, así que **siempre hay al menos una alternativa**.

**En racha:** ≥ 3 kills desde su última muerte según `telemetry.kills`. Si hay menos del 80 % de las kills del marcador en eventos, usar `kills − deaths ≥ 4`. Nunca se muestra oro de recompensa: `:2999` no lo entrega.

### 4.6 Histéresis

```ts
interface BrainMemory {
  active: PlayId | null; since: number;          // jugada mostrada y desde cuándo
  challenger: PlayId | null; challengerSince: number;
  invalidSince: number | null; lastTime: number;
  frozenText: MacroPlay | null;                  // textos congelados mientras dure la jugada
  alternatives: MacroPlay[]; alternativesSince: number;
  gameState: 'ahead' | 'even' | 'behind';
  pivot: WinConditionPivot | null; pivotCandidate: WinConditionPivot | null; pivotSince: number;
}
```

En cada tick, con `top` = mejor jugada y `cur` = la activa si sigue siendo válida:
1. `gameTime < lastTime − 5` → memoria nueva (otra partida).
2. Sin activa → adoptar `top`.
3. `top` crítica y `cur` no crítica → **cambio inmediato**.
4. `cur` inválida → esperar **2 s** (filtra lecturas malas) y adoptar `top`.
5. `top === cur`, o ventaja `< 8` puntos → mantener y olvidar al aspirante.
6. Ventaja `≥ 8`: cambiar solo si la activa lleva **≥ 12 s** y el aspirante **≥ 4 s** seguidos.

Las alternativas se refrescan al cambiar la principal o cada 12 s; nunca pueden incluir la principal. Los textos no llevan segundos ni KDA. Prueba del prototipo: con `gameState` alternando `even`/`behind` cada segundo durante 60 s hubo **0 cambios**.

### 4.7 Textos (`playText(id, ctx)`)

Frases nominales u opciones, sin imperativos. `{obj}` = "Dragón" o "Barón".

| id | `title` | `reason` (team · **soloq** si difiere) |
|---|---|---|
| `defend_base` | Defensa de base y oleadas | Su bufo caduca: limpiar oleadas vale más que pelear fuera. |
| `give_ground` | Inferioridad: ceder y agrupar | Pelear ahora sale caro; tus aliados vuelven pronto. |
| `close_game` | Ventana para cerrar la partida | Base abierta y varios rivales caídos. **Las kills no hacen falta.** |
| `convert_baron` | Barón es una opción real | Ventaja numérica suficiente para la fosa. **Su jungla está caído: poco riesgo de robo.** |
| `convert_dragon` | Dragón con ventaja numérica | Está vivo y el rival llega con menos gente. |
| `convert_tower` | Ventaja numérica: torre | La ventana alcanza para una estructura cercana. |
| `elder_push` | Ancestral activo: forzar base | El bufo dura poco y decide las peleas de frente. |
| `baron_lanes` | Barón activo: repartir líneas | Dos o tres oleadas a la vez rinden más que cinco en medio. |
| `deny_soul` | El rival está a un dragón del alma | Este sí se disputa: visión temprana o emboscada en la entrada. |
| `secure_soul` | Estás a un dragón del alma | Llegar primero a la zona vale más que otra oleada. |
| `setup_objective` | {obj} próximo: visión y reset | Llegar con oro gastado y oleada empujada. |
| `cross_map` | Cambio de mapa en lado opuesto | Si el {obj} está perdido, una torre lejana lo compensa. |
| `side_farm` | Oleada lateral antes de agrupar | Oro sin compartir. **Evita el ARAM en medio: oro y XP para ti.** |
| `hunt_streak` | Rival en racha: buscarlo aislado | Cazarlo 3v1 devuelve más que un 5v5 de frente. |
| `guard_streak` | Tu racha vale: evita ir solo | Caer aislado devuelve la ventaja al rival. |
| `scale_safe` | El tiempo juega a tu favor | Tu composición escala mejor: sin peleas al 50 %. |
| `force_tempo` | El reloj favorece al rival | Tu ventaja está ahora: torres y objetivos tempranos. |
| `late_second_wave` | Entrar segundo en las peleas | Eres el daño: que otro absorba el primer CC. |
| `play_carry` | Jugar alrededor de {campeón} | Es tu aliado más fuerte ahora mismo. |
| `close_lanes` | Ventaja: abrir más torres | Dos líneas con presión obligan al rival a elegir. |
| `tempo_waves` | Oleadas limpias y buen reset | Sin ventana clara: oro y XP seguros. |
| `vision_first` | Visión antes de moverte | Sin información, la rotación es una apuesta. |

- `play_carry` con pivote sobre el propio jugador: título *"Tú eres el carry: posición"*, motivo *"Tu vida vale más que cualquier kill."*
- `cross_map`: si se conoce una torre exterior rival en pie en el lado opuesto, añadir "(Top)" o "(Bot)". Con carril `null`, no nombrarlo.
- Nunca afirmar que un equipo tiene o no visión: Prio no lo sabe.

**Alertas** (una; gana la primera): `enemy_elder` "Ancestral rival activo" → `enemy_baron` "Barón rival activo" → `numbers_down` "Inferioridad {4v5}" → `base_open` "Inhibidor aliado caído" → `enemy_soul_point` "Rival a un dragón del alma" → `enemy_streak` "{campeón} en racha" → `ally_elder` / `ally_baron` (tono `good`).

### 4.8 `brainRuntime.ts` e integración en `index.ts`

> **Regla crítica:** `buildSnapshot()` se ejecuta también en cada `GET /api/state` y en cada conexión. La memoria **solo** avanza en `tick()`. Si avanzara en `buildSnapshot`, abrir otra ventana cambiaría el consejo.

```ts
export class BrainRuntime {
  tick(input: Omit<BrainInput, 'matchup' | 'level'>): void; // una vez por lectura correcta de :2999
  current(): TacticalBrainSnapshot | null;                   // lectura sin efectos
  reset(): void;
}
```

- Llamar a `tick()` en `pollLiveClientOnce`, justo después de asignar `cachedLiveGame`.
- `reset()` al cambiar `tabHudMode`, al cambiar entre Demo y En vivo y cuando la partida termina. El cambio de modo recalcula en el momento.
- **Tolerancia a fallos:** si una lectura falla y la última buena tiene < 5 s, conservar `cachedLiveGame` y `liveClientConnected`. Pasados 5 s, comportamiento actual.
- `buildSnapshot()` añade `tacticalBrain: runtime.current()`. En Demo: `evaluateBrain` con memoria nueva.
- `buildTabHudSnapshot`: con `liveAllowed` y `tacticalBrain`, copiar a `brain` y usar `brain.gameState` como `gameState` antes de elegir el badge. Sin cerebro, nada cambia. Con `liveAllowed === false`, `brain` es `null`.
- Presupuesto: `< 5 ms` por tick (el prototipo tarda ~2 µs en puntuar).

**Casos de Demo.** `POST /api/simulator/brain-case` con `{ case }` ∈ `parejo | ventaja_5v4 | remontada | baron_activo | alma_rival | inferioridad`. Aplica un parche de telemetría sobre `buildSimulatedLiveGame`; valor inválido → `400 INVALID_INPUT`. No cambia `SimulatorScenario`.

### 4.9 `soloq` y `team` son distintos de verdad

| Situación idéntica | `soloq` | `team` |
|---|---|---|
| Mid parejo, sin objetivos | `side_farm` (61) | `play_carry` (52), `side_farm` de alternativa |
| 5v4, Barón vivo, jungla rival **vivo** | `convert_tower`; Barón ni aparece | `convert_baron` (70), torre de alternativa |
| Late, nadie más va fuerte | `late_second_wave` | `play_carry` |
| Rival en racha, vas detrás | `hunt_streak` +3 | `hunt_streak` |
| Pivote | Aliado fiable o tú | Mejor jugador del equipo |

---

## 5. `macroAutopsyEngine.ts`

```ts
export function analyzeMacro(
  match: RiotMatchDetail, timeline: RiotTimelineData, playerId: number
): MacroAutopsy | null;
```

La llama `analyzeTimeline` cuando `hasTimeline && !isRm`; el resultado va en `macro`. Si lanza un error: `macro: null` y la Autopsia actual sigue intacta (`try/catch` con aviso).

### 5.1 Tipos crudos
Añadir como opcionales a `RiotTimelineEvent`: `teamId?`, `laneType?`, `towerType?`, `buildingType?` (ya existe). En `BUILDING_KILL`, `teamId` es el equipo que **perdió** la estructura. El timeline del LCU puede traer menos campos `[VERIFICAR]`.

### 5.2 Cobertura
- `teamGold`: los 10 participantes tienen `totalGold` en ≥ 90 % de los frames.
- `structures`: existe algún `BUILDING_KILL` con `teamId`.
- `objectives`: existe algún `ELITE_MONSTER_KILL` con equipo conocido.
- Sin cobertura, el veredicto es `no_data`, nunca `solid`.

### 5.3 Reglas de auditoría
`T` = momento del evento. `D(t)` = oro aliado − oro rival, interpolado entre frames. "Épico mayor" = dragón, Barón o Heraldo.

| Hallazgo | Regla |
|---|---|
| `death_before_objective` | El rival toma dragón o Barón en `T` y el **jugador** murió en `[T−60, T)`. Se descarta si tu equipo consiguió en `[T−60, T+15]` tantas bajas como sufrió. Una muerte cuenta para un solo objetivo. |
| `lead_thrown` | Ventaja `D ≥ 2000` que cae `≥ 2500` en `≤ 5 min`. Se ancla al evento de mayor peso del tramo: Barón > inhibidor > ≥ 3 muertes aliadas en 20 s > dragón > torre. Tramos solapados: conservar la caída mayor. |
| `missed_trade` | El rival toma un épico mayor en `T` y tu equipo no obtiene estructura ni épico en `[T−45, T+90]`. Se descarta si murieron ≥ 2 aliados en `[T−30, T+15]`: fue una pelea perdida, no un cambio ignorado. |
| `baron_unused` | Barón propio y 0 estructuras en los 180 s siguientes. |
| `numbers_unused` | ≥ 3 rivales muertos en 20 s con ≤ 1 aliado muerto, `T ≥ 840 s`, y nada (estructura o épico) en 60 s. |
| `good_conversion` | Barón propio con ≥ 2 estructuras en 180 s, o ventaja numérica convertida en Barón o inhibidor. |
| `good_trade` | Épico mayor rival y estructura tuya en `[T−45, T+90]`. |

**Exclusiones:** Larvas no generan `missed_trade`. Nada en los últimos 60 s de partida.

### 5.4 Selección y veredictos
Peso: `lead_thrown` 100 · `baron_unused` 80 · `death_before_objective` 75 (Barón) / 60 (dragón) · `numbers_unused` 55 · `missed_trade` 50 · positivos 40. Máximo 6 y 2 por tipo; si existe algún positivo, se reserva **un** puesto. Al final, orden cronológico.

| Veredicto | `critical` | `review` | `solid` |
|---|---|---|---|
| `objectives` (muertes antes de objetivo) | ≥ 3 | 1–2 | 0 |
| `leads` (`lead_thrown`, `baron_unused`, `numbers_unused`) | algún `lead_thrown`, o ≥ 3 | 1–2 | 0 |
| `trades` (`missed_trade`) | ≥ 3 | 1–2 | 0 |

`takeaway`: frase del negativo de mayor peso; sin negativos, la del mejor positivo; sin nada, *"Partida sin errores macro claros en los datos disponibles."*

### 5.5 Tono
- "Para revisar", no "culpa". `DeathMarker.avoidable` no cambia.
- No nombrar a aliados como responsables: *"tu equipo"* o *"tú"*. Vale con y sin Modo Zen.
- Sin oro medible: `goldSwing: null`.
- `nextMission` no cambia en este sprint.
- Sin LLM. `MacroAutopsy` es JSON limpio, así que un BYOK futuro podría leerlo; queda **fuera de alcance**.

---

## 6. Interfaz: legible en menos de 2 segundos

**Presupuesto por tarjeta en vivo:** 1 hecho + 1 título (≤ 34) + 1 motivo (≤ 70) + 1 línea de alternativas. Texto nuevo ≥ 12 px. El color nunca es la única señal.

### 6.1 `TabHudView`
Se modifica **solo la Tarjeta 1**. La geometría de 2 columnas no cambia y la tarjeta **no crece**: el bloque nuevo sustituye a `headline` + `directives`.

```
┌ SOLO Q │ CERRAR 1V9 ─────────── Mid · Min 21 ┐
│ Kills 18–12   Drag 2–1   Torres 4–2          │
├──────────────────────────────────────────────┤
│ 5v4 · ~35 s                      ▲ Ventaja   │  hechos
│ Ventaja numérica: torre                      │  17 px, negrita
│ La ventana alcanza para una estructura.      │  12,5 px
│ También: Oleadas limpias · Visión antes      │  12 px, atenuado
└──────────────────────────────────────────────┘
```

- `alert` ocupa el hueco de `▲ Ventaja` cuando existe (rojo o verde, con icono).
- En 5v5, la fila de hechos muestra solo momentum o alerta. `~35 s` usa `windowBucketSec`.
- Momentum en palabras: `≥ 20` Ventaja · `≤ −20` Desventaja · resto Parejo. El número no se muestra.
- `epicKnown === false` → "Drag –" en vez de "0–0".
- `level === 'context'`: solo hechos y alerta. No se rellena con `headline`/`directives`, que también son prescriptivos.
- `playerDead`: prefijo "Al reaparecer ·" en el motivo.

### 6.2 `LiveCoachView`
Prop nueva `brain?: TacticalBrainSnapshot | null`, desde `App.tsx`. Tarjeta `hex-panel` compacta (≤ 110 px a 1280 px) **debajo de la Losa y encima del oro**. No usa `PrioritySlab`: sigue habiendo una sola Losa por pantalla.
Izquierda: hechos y alerta. Centro: título y motivo. Derecha: "También" con las alternativas. A 420 px se apila.
Sin cerebro, no se renderiza nada. En Demo, fila de 6 botones para los casos de 4.8.

### 6.3 `GameplanView`
Con `compIdentity`, el panel **"Condición de victoria"** pasa a **"Guerra de composiciones"**; sin él, queda el contenido actual.
- Título: `headline`. Debajo: *"Emparejamiento parejo / ligera ventaja / ventaja clara de estilo"* según `edge`.
- **Reloj de escalado:** tres barras dobles (Early, Mid, Late) con el valor de ambos equipos.
- Tres líneas: Early, Mid y Cierre.
- `confidence: 'low'` → etiqueta "Estimado".

`generateGameplan30s` ya calcula `allyMetas` y `enemyMetas`: solo hay que pasar sus IDs. Con `liveGame`, usar sus campeones.

### 6.4 `AutopsyView`
Sección **"Autopsia macro"** bajo los turning points: 3 veredictos en palabras (*Sólido / Para revisar / Crítico / Sin datos*), `takeaway` y lista de hallazgos con minuto. Con `teamGoldDiff`, una curva pequeña de oro de equipo. Con `macro` ausente, no aparece.

---

## 7. Cumplimiento con Riot

### 7.1 Situación real
**Draft, Plan y Autopsia** encajan bien: Riot aprueba datos disponibles antes de la partida y pide analizar después. **La capa en vivo tiene riesgo real de rechazo**, por H8. Las políticas generales permiten *"highlight decisions that are important"* y *"give multiple choices"*; por eso el diseño exige alternativas y evita órdenes. Aun así, **decide Riot**, y toda función nueva debe auditarse en el Developer Portal.

### 7.2 Interruptor por niveles (`shared/overlayPolicy.ts`)

```ts
export const OVERLAY_LIVE_ALLOWED = true;                  // existente: manda siempre
export const BRAIN_LIVE_LEVEL: BrainLevel = 'options';     // nuevo

export function resolveBrainLevel(
  liveAllowed: boolean = OVERLAY_LIVE_ALLOWED,
  level: BrainLevel = BRAIN_LIVE_LEVEL
): BrainLevel {
  return liveAllowed ? level : 'off';
}
```

| Nivel | Muestra | Uso |
|---|---|---|
| `options` | Hechos + opción + alternativas | Desarrollo y uso personal |
| `context` | Solo hechos: `5v4`, bufo activo, marcador | **Recomendado para la versión pública hasta tener respuesta de Riot** |
| `off` | Nada | Si Riot lo pide |

El nivel se aplica **en el servidor**: con `off`, `tacticalBrain` es `null` también en `/api/state`, no solo oculto en pantalla. Con `context`, las opciones no viajan al cliente.

### 7.3 Guardrails verificables
1. **Sin uso ni enfriamiento de hechizos o definitivas rivales.** Solo posesión, visible en el marcador.
2. **Sin posiciones ni niebla.** Ningún texto afirma dónde está un rival.
3. **`wardScore` rival no se lee.** No está confirmado que el marcador lo muestre `[VERIFICAR]`, y no hace falta para ninguna jugada.
4. **Sin cuentas atrás de objetivos** en pantalla. La ventana numérica se redondea a 5 s.
5. **Sin oro ni recompensas estimadas** del rival.
6. **Siempre alternativas** junto a una opción.
7. **Sin nota global** tipo MMR o ELO.
8. **Solo lectura** y solo `127.0.0.1:2999`, con el `https.Agent` local existente.
9. **Test de lenguaje:** ningún texto del cerebro contiene `debes`, `tienes que`, `obligatorio`, `ve a`, `haz`, `ataca`, `flash`, `destello`, `cooldown`, `definitiva` ni `niebla` (palabra completa, sin distinguir mayúsculas).

Los textos antiguos (`headline`, `directives`) sí usan imperativos. Quedan ocultos cuando hay cerebro; reescribirlos para la versión pública va en S3-F7.

### 7.4 Cambios en `docs/RIOT_COMPLIANCE.md` (se aplican en S3-F7)
- **Sección 1**, sustituir "Cero temporizadores enemigos" por:
  > **Sin seguimiento de enfriamientos rivales:** no se rastrean definitivas ni hechizos enemigos. Prio usa el tiempo de reaparición que entrega la API oficial, visible en el marcador, redondeado a 5 s. Los tiempos de objetivos se calculan internamente a partir de eventos públicos y no se muestran como cuenta atrás.
- **Sección 1**, ampliar "Interruptor de seguridad" con `BRAIN_LIVE_LEVEL` y sus tres niveles.
- **Sección 2**, fila `:2999`: añadir `isDead`, `respawnTimer`, `scores.wardScore` (solo aliados), `summonerSpells` (solo posesión) y los eventos `DragonKill`, `BaronKill`, `HeraldKill`, `HordeKill`, `TurretKilled`, `InhibKilled`, `Ace`, `ChampionKill`.
- **Sección 4**, preguntas nuevas:
  4. ¿Se acepta mostrar 2–3 opciones macro no imperativas en vivo, calculadas con datos del marcador?
  5. Si no, ¿se acepta mostrar solo hechos (ventaja numérica, bufo activo)?
  6. ¿Se acepta que ese panel aparezca solo al mantener `Tab`?

---

## 8. Plan de implementación

**Cierre de cada fase:** `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`, actualizar `HANDOFF.md` y un commit. Los 110 tests previos siguen en verde **sin editarlos**.

### S3-F0 — Telemetría fiable
**Hacer:** secciones 1.1 y 2; `scripts/capture-live.mjs` + `npm.cmd run capture:live` (solo GET local; guarda en `data/captures/` cada 30 s con nombres sustituidos por `Jugador1..10`, también dentro de los eventos); tolerancia de 5 s.
**Aceptación:** T01–T12.
**Prueba del usuario:** jugar una partida con bots con la captura abierta y avisar al terminar. Con ese archivo se resuelven los `[VERIFICAR]` de torres y épicos.
**No bloquea:** F1–F3 pueden avanzar sin la captura.

### S3-F1 — Identidad de composición
**Hacer:** secciones 1.2 y 3; `compIdentity` en `gameplanEngine`.
**Aceptación:** T13–T19.

### S3-F2 — Motor táctico puro
**Hacer:** secciones 1.3 y 4.2–4.7; extraer `powerDiff` y `winCondition.ts`; `overlayPolicy` (7.2).
**Aceptación:** T20–T41 y T45.
**Riesgo:** la extracción toca `tabStrategyEngine`. Hacerla en un commit propio, con sus 7 tests en verde **antes** de añadir lógica.

### S3-F3 — Runtime e histéresis en el servidor
**Hacer:** 4.6, 4.8 y casos de Demo.
**Aceptación:** T42–T44, T46–T48.

### S3-F4 — Tab HUD y En Vivo
**Hacer:** 6.1 y 6.2.
**Aceptación:** T49 + revisión visual a 1920×1080, 1280, 900 y 420 px, y escala del HUD 80 % / 105 % / 130 %, sin tapar el marcador.
**Prueba del usuario:** abrir Prio en Demo → **En Vivo** → pulsar los 6 botones. Cada situación debe entenderse de un vistazo.

### S3-F5 — Plan
**Hacer:** 6.3.
**Aceptación:** T50 + revisión visual.
**Prueba del usuario:** Demo → **Plan** → panel "Guerra de composiciones".

### S3-F6 — Autopsia macro
**Hacer:** secciones 1.4, 5 y 6.4; timeline simulado con 10 jugadores.
**Aceptación:** T51–T59.
**Prueba del usuario:** abrir Autopsia de una partida propia y comparar dos hallazgos con la repetición.

### S3-F7 — Cumplimiento y cierre
**Hacer:** 7.4; decidir `BRAIN_LIVE_LEVEL` de la versión pública; reescribir los textos antiguos con imperativos; instalador nuevo; checklist en partida real.
**Aceptación:** suite completa + `npm.cmd run desktop:typecheck` y `npm.cmd run desktop:build`.

**Orden:** F0 → F1 → F2 → F3 → F4. F5 solo depende de F1. F6 es independiente.

---

## 9. Escenarios de prueba

Archivos: `s3-telemetry`, `s3-comp`, `s3-brain`, `s3-runtime`, `s3-macro` (`.test.ts`). Salvo indicación, `epicFeed = 'seen'`, 5v5 y rol MIDDLE. Los resultados T20–T41 marcados con ✔ se obtuvieron en el prototipo.

### Telemetría (F0)
| # | Escenario | Esperado |
|---|---|---|
| T01 | Raw mínimo, sin campos nuevos ni `events` | No lanza; `isDead` `undefined`; `epicFeed: 'unseen'` |
| T02 | El mismo `ChampionKill` 4 veces con ±0,3 s y distinto `EventID` | 1 kill; `deathTimes` con 1 entrada |
| T03 | Dos muertes reales de la misma víctima separadas 40 s | 2 kills |
| T04 | Un evento visto en el tick 1 falta en el tick 2 | Sigue contado |
| T05 | `Turret_T2_L_03_A`, jugador ORDER | Pérdida `enemy`, TOP, outer; `allyTowers: 1` |
| T06 | `Turret_TChaos_L1_P2_2237424422` derribada por un súbdito | `allyTowers: 1`, MID, tier `null` |
| T07 | Identificador desconocido y asesino desconocido | Descartado, sin excepción |
| T08 | `DragonType: 'Elder'`, `Stolen: 'False'` y `'True'` | `elder`; `false` y `true` |
| T09 | `KillerName` vacío y `Assisters` aliado | Atribuido a tu equipo |
| T10 | Mismo nombre en ambos equipos | `by: null`; no suma en `objectives` |
| T11 | `gameTime` baja de 1800 a 10 | Libro vacío |
| T12 | TP por `rawDisplayName` con texto en español; top sin TP; `wardScore` rival presente | `'spell'`; `'role_possible'`; rival `undefined` |

### Identidad (F1)
| # | Escenario | Esperado |
|---|---|---|
| T13 | Las 5 comps de referencia | Primaria correcta; valores ±3 |
| T14 | Poke vs Dive | `edge` ≈ −2.7 |
| T15 | Splitpush vs Front-to-Back | `edge > 0`; `scaleDelta` −15 → `favors_enemy` |
| T16 | Antisimetría en todas las parejas | `edge(a,b) === −edge(b,a)` |
| T17 | Los 173 campeones, de 5 en 5 | Todo en 0..100, sin `NaN` |
| T18 | Todos los IDs de los conjuntos curados | Resuelven con `resolveChampion` |
| T19 | 2 rivales conocidos; luego 0 campeones | Plan con `compIdentity: null`; motor sin excepción |

### Cerebro (F2)
| # | Escenario | Esperado |
|---|---|---|
| T20 ✔ | 27:00, team, 5v4, **jungla rival muerto** 38 s, Barón vivo | `convert_baron`; alternativa `convert_tower` |
| T21 ✔ | Igual, **soloq** y jungla rival **vivo** | `convert_tower`; Barón no aparece en ningún sitio |
| T22 ✔ | 5v4 con solo 8 s | `tempo_waves`; sin conversión |
| T23 ✔ | 3v5 durante 30 s, dragón vivo | `give_ground` crítica; alternativa `cross_map` |
| T24 ✔ | **Barón aliado**, quedan 140 s | `baron_lanes`; alerta `ally_baron` |
| T25 | El mismo Barón 181 s después, o con 5 aliados caídos | Sin `baron_lanes` |
| T26 ✔ | **Barón rival** + inhibidor aliado caído | `defend_base` crítica |
| T27 ✔ | **Alma rival próxima** (3 dragones, 60 s), vas detrás | `deny_soul`; `cross_map` no es válida |
| T28 ✔ | Alma propia próxima | `secure_soul` |
| T29 ✔ | Detrás, dragón normal en 40 s, escalas mejor, team | `cross_map` |
| T30 ✔ | **Trampa ARAM**: 18:00, soloq, parejo | `side_farm` |
| T31 ✔ | Igual en team | `play_carry`; `side_farm` como alternativa |
| T32 ✔ | **Remontada** con rival en racha, soloq | `hunt_streak` |
| T33 ✔ | Late, `pure1v9` | `late_second_wave` |
| T34 ✔ | Late, aliado fuerte | `play_carry` con su nombre |
| T35 ✔ | T20 pero `epicFeed: 'unseen'` | `convert_tower`; `dataQuality: 'partial'` |
| T36 ✔ | 5v2, primer rival vuelve en 35 s, inhibidor rival caído, min 30 | `close_game` |
| T37 ✔ | Min 10, `Δ = +30` y luego `Δ = −30` | `scale_safe`; `force_tempo` |
| T38 | Ventanas: `[0,0,0,0,20]` vs `[10,30,0,0,0]`; `[12,20,0,0,0]` vs todos vivos | `4v3`, 10 s; `3v5`, 20 s |
| T39 | Falta `isDead` en un jugador; otro caso: muerto sin `respawnTimer` | `numbers: null`; ventana `null`, sin conversión |
| T40 | ADC 0/5 y mid aliado 6/1, soloq; jugador 0/7 sin aliados fuertes | `ally_carry` = mid; `stabilize` |
| T41 | Barrido de 5.000 estados generados con semilla fija | Siempre ≥ 1 alternativa, familias distintas, límites de caracteres respetados |

### Runtime y cumplimiento (F2–F4)
| # | Escenario | Esperado |
|---|---|---|
| T42 | `gameState` alterna cada segundo durante 60 s | 0 cambios de jugada |
| T43 | Aparece inferioridad 3v5; después una lectura mala de 1 s | Cambio inmediato; la lectura mala no cambia nada |
| T44 | `buildSnapshot()` 50 veces entre dos ticks | Misma salida y memoria intacta |
| T45 | Guardrail de lenguaje sobre todos los textos | 0 coincidencias |
| T46 | `liveAllowed = false`; nivel `context` | `tacticalBrain` y `brain` `null`; `primaryPlay: null` y `alternatives: []` |
| T47 | ARAM y Swiftplay | `null` |
| T48 | Fallo de 3 s y luego de 6 s; cambio de `tabHudMode` | Conserva; limpia; recalcula al momento |
| T49 | Los 6 casos de Demo por API; caso inválido | Jugada coherente en cada uno; `400` |
| T50 | `Gameplan30s` de Demo | `compIdentity` con ambas primarias `dive` y `clock: 'neutral'` |

### Autopsia macro (F6)
| # | Escenario | Esperado |
|---|---|---|
| T51 | Muerte del jugador 40 s antes de Barón rival | `death_before_objective` |
| T52 | Igual, pero tu equipo cambió 2 por 2 | Sin hallazgo |
| T53 | De +4000 a −500 en 4 min con Barón rival en medio | `lead_thrown` anclado al Barón |
| T54 | Dragón rival sin nada a cambio; variante con torre propia a los 50 s | `missed_trade`; `good_trade` |
| T55 | Dragón rival tras perder a 3 aliados | No es `missed_trade` |
| T56 | Barón propio con 0 y con 3 estructuras | `baron_unused`; `good_conversion` |
| T57 | Timeline con 2 jugadores (simulador actual) | `teamGold: false`; `leads: 'no_data'` si tampoco hay otra señal |
| T58 | Remake, ARAM, sin frames | `macro` ausente o `null`; Autopsia intacta |
| T59 | Más de 6 candidatos | 6 hallazgos, máx. 2 por tipo, ≥ 1 positivo, orden cronológico |

---

## 10. Pendiente de verificar en partida real

| Dato | Si resulta falso |
|---|---|
| ¿Llegan `DragonKill`, `BaronKill`, `HeraldKill`, `HordeKill`? | Sin ellos no hay jugadas de Barón, alma ni dragón tras el min 5. Quedan ventaja numérica, torres, economía y carry. **Es la incógnita que más limita el cerebro.** |
| Significado de `L0/L2` y `P*` en torres | Carril sin nombrar; los conteos siguen bien |
| `Barracks_TOrder_L*` y `C_06`/`C_07` | Inhibidor atribuido por el asesino, o descartado |
| `position` relleno en partidas reales | Se usa `hasSmite` para el jungla |
| Dragón 5:00 / 5 min y Ancestral 6 min | Cambiar una constante en `CLOCK` |
| `laneType` y `teamId` en el timeline del LCU | `structures: false` → veredicto `no_data` |

## 11. Fuera de alcance
LLM en vivo o post-partida, voz, avisos sonoros, seguimiento de enfriamientos, lectura del minimapa, datos de otros jugadores fuera de la partida y cambios en Draft o en la importación.

## 12. Nota para `HANDOFF.md`
> Spec del Sprint 3 lista en `SPRINT_3_BRAIN_SPEC.md`. **Siguiente:** Antigravity implementa **S3-F0**. Leer antes la sección 0: corrige varias suposiciones de la investigación y describe tres defectos actuales de `liveClient.ts`.
