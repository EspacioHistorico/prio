# Prio — Documento de Cumplimiento (Riot Games Developer Portal)

> **Versión:** `0.1.0` · **Parche de referencia:** `16.24.1` · **Fecha:** `2026-12-30`

## 1. Arquitectura y principios de seguridad
- **Cero lectura de memoria**, cero inyección de DLL, cero enganches a DirectX y cero Overwolf.
- **Cero publicidad** en partida, pantalla de carga o cliente.
- **Cero automatización de juego**: no existe auto-pick, auto-ban, auto-accept, autocompra ni envío de teclas/clics al juego.
- **Sin seguimiento de enfriamientos rivales:** no se rastrean definitivas ni hechizos enemigos. Prio usa el tiempo de reaparición que entrega la API oficial, visible en el marcador, redondeado a 5 s. Los tiempos de objetivos se calculan internamente a partir de eventos públicos y no se muestran como cuenta atrás.
- **Cero identificación de jugadores ocultos**: no se leen ni muestran nombres de aliados en Champ Select.
- **Overlay no intrusivo**: ventana nativa de Windows transparente, `setIgnoreMouseEvents(true)`, `focusable: false`, `showInactive()`. Por defecto muestra **únicamente el plan estático previo a la partida (Nivel 1)** y se oculta automáticamente al minuto `1:30`.
- **Panel táctico al mantener `Tab` (Tab HUD)**: ventana transparente a pantalla completa que enmarca el marcador oficial de LoL **únicamente** mientras el jugador mantiene pulsado `Tab` dentro de la ventana de League of Legends. Usa un proceso lector pasivo (`tab-watcher.exe`) que solo consulta `GetAsyncKeyState(VK_TAB)` y el título de la ventana activa (`GetForegroundWindow` / `GetWindowText`): **cero hooks de teclado, cero intercepción, cero inyección** y se desactiva también con `OVERLAY_LIVE_ALLOWED`.
- **Interruptor de seguridad**: la constante `OVERLAY_LIVE_ALLOWED` en `shared/overlayPolicy.ts` permite desactivar el Nivel 2 (datos en vivo en el overlay y en el Tab HUD) sin rehacer la aplicación. Además, `BRAIN_LIVE_LEVEL` en `shared/overlayPolicy.ts` regula el Cerebro Táctico en el servidor mediante `resolveBrainLevel()` con tres niveles: `options` (hechos + opción + alternativas), `context` (solo hechos como `5v4` o bufo activo, recomendado para publicación pública hasta respuesta de Riot) y `off` (desactivado por completo).

---

## 2. Endpoints leídos

| Origen | Endpoint / Tema | Motivo |
|---|---|---|
| LCU REST | `GET /lol-gameflow/v1/gameflow-phase` | Detectar fase del cliente (`Lobby`, `ChampSelect`, `InProgress`, etc.) |
| LCU REST | `GET /lol-gameflow/v1/session` | Comprobar `mapId === 11` (solo Grieta del Invocador) |
| LCU REST | `GET /lol-summoner/v1/current-summoner` | Mostrar Riot ID propio y separar historiales por cuenta |
| LCU REST | `GET /lol-ranked/v1/current-ranked-stats` | Mostrar rango propio en Perfil |
| LCU REST | `GET /lol-champion-mastery/v1/local-player/champion-mastery` | Ofrecer sincronización opcional del champion pool propio |
| LCU REST | `GET /lol-champ-select/v1/session` | Leer fase, picks, bans, rol propio, hechizos propios y confirmación de pick |
| LCU REST | `GET /lol-perks/v1/pages` | Comprobar si existe una página propia `Prio - ` antes de actualizar |
| LCU REST | `GET /lol-item-sets/v1/item-sets/{summonerId}/sets` | Leer sets existentes para respaldar y fusionar sin borrar ninguno ajeno |
| LCU REST | `GET /lol-match-history/v1/products/lol/current-summoner/matches` | Historial propio para Perfil y estadísticas personales |
| LCU REST | `GET /lol-match-history/v1/games/{gameId}` | Detalle de partida propia para Autopsia |
| LCU REST | `GET /lol-match-history/v1/game-timelines/{gameId}` | Timeline propio para Autopsia |
| LCU WAMP | `OnJsonApiEvent_lol-gameflow_v1_gameflow-phase` | Cambio de fase instantáneo (no se usa `OnJsonApiEvent` global) |
| LCU WAMP | `OnJsonApiEvent_lol-champ-select_v1_session` | Actualización de Champ Select instantánea |
| LCU WAMP | `OnJsonApiEvent_lol-summoner_v1_current-summoner` | Cambio de cuenta local |
| Live Client (`:2999`) | `GET /liveclientdata/allgamedata` | Oro propio, ítems propios, CS, objetivos (dragones, torres, barones), tiempo de partida en curso, `isDead`, `respawnTimer`, `scores.wardScore` (solo aliados), `summonerSpells` (solo posesión) y eventos `DragonKill`, `BaronKill`, `HeraldKill`, `HordeKill`, `TurretKilled`, `InhibKilled`, `Ace`, `ChampionKill` |
| API local Prio | `GET /api/tab-hud/state`, `WS /ws?view=tab-hud` | Estrategia macro, sinergias aliadas y contramedidas mientras se mantiene `Tab` (regido por `OVERLAY_LIVE_ALLOWED`) |
| Win32 (solo lectura) | `GetAsyncKeyState(VK_TAB)`, `GetForegroundWindow` | Detectar pasivamente cuándo se mantiene `Tab` dentro de LoL para mostrar el panel táctico |
| Riot Web API | `GET /riot/account/v1/accounts/by-riot-id/{gameName}/{tagLine}` | Resolver PUUID de API (solo si el usuario aporta su clave) |
| Riot Web API | `GET /lol/match/v5/matches/by-puuid/{puuid}/ids` | Completar hasta 20 partidas recientes |
| Riot Web API | `GET /lol/match/v5/matches/{matchId}` | Resumen de partida para Perfil |
| Riot Web API | `GET /lol/match/v5/matches/{matchId}/timeline` | Timeline para Autopsia |
| DataDragon CDN | `versions.json`, `championFull.json`, `item.json`, `summoner.json`, imágenes | Nombres localizados (`es_MX`), recetas, iconos y splash arts oficiales |
| Disco local | `Config/game.cfg` (solo lectura) | Avisar si `WindowMode !== 2` (pantalla completa impide ver el overlay) |

---

## 3. Endpoints escritos (puerta única `server/src/connectors/lcuWrite.ts`)

Toda escritura pasa por una lista blanca estricta verificada por pruebas automáticas:

| Método | Ruta | Condición estricta | Motivo |
|---|---|---|---|
| `POST` | `/lol-perks/v1/pages` | Nombre empieza por `Prio - ` | Importar página de runas elegida por el jugador |
| `PUT` | `/lol-perks/v1/pages/{id}` | Nombre empieza por `Prio - ` y estructura válida | Actualizar página de runas en su lugar (sin borrar páginas ni mostrar límite lleno) |
| `DELETE` | `/lol-perks/v1/pages/{id}` | ID verificado como página `Prio - ` | Respaldo para reemplazar solo la página anterior de Prio |
| `PATCH` | `/lol-champ-select/v1/session/my-selection` | **Solo** `spell1Id` y `spell2Id` | Colocar hechizos de invocador respetando la tecla de Destello (`D` / `F`) |
| `PUT` | `/lol-item-sets/v1/item-sets/{summonerId}/sets` | Fusión validada + respaldo previo + relectura | Añadir/actualizar un único set `Prio - ` conservando intactos todos los sets ajenos |

---

## 4. Preguntas para enviar a Riot Games en el Developer Portal

1. ¿Se acepta un cálculo aritmético con el oro y los ítems propios durante la partida?
2. ¿Se aceptan el radar de amenazas y la ruta adaptativa de En Vivo?
3. ¿Se acepta importar runas, hechizos y sets al fijar campeón, con activación previa del usuario?
4. ¿Se acepta mostrar 2–3 opciones macro no imperativas en vivo, calculadas con datos del marcador?
5. Si no, ¿se acepta mostrar solo hechos (ventaja numérica, bufo activo)?
6. ¿Se acepta que ese panel aparezca solo al mantener Tab?

---

## 5. Vista previa del Mini-Overlay

![Vista previa del Mini-Overlay de Prio](overlay-preview.png)
