# SPRINT 1 — Especificación técnica y de experiencia

> **Autor:** Claude Code (arquitectura) · **Ejecuta:** Antigravity (diseño visual e implementación)
> **Fecha:** 2026-12-30 · **Parche de referencia:** 16.24.1 · **Base:** commit `61b3740`

**DEBE** = obligatorio. **PUEDE** = decisión libre de Antigravity. Si algo no se puede cumplir, se anota en `HANDOFF.md`; no se simula ni se rellena con datos inventados.

## 0. Resumen

Al terminar el sprint, el usuario abre Prio y ve su perfil real, abre la Autopsia de cualquier partida guardada con un clic, recibe picks que consideran cómo le va con cada campeón, y ningún campeón del roster cae en un consejo genérico equivocado.

**Principio rector:** Prio nunca muestra una suposición como si fuera un dato. Todo número es real, dice "estimado" o no se muestra.

### Orden de trabajo (un commit por fase)

| Fase | Contenido | Depende de |
|---|---|---|
| **F0** | Seguridad y confianza (sección 1) | — |
| **F1** | Cobertura de 173 campeones (sección 4) | F0 |
| **F2** | Historial, perfil y Autopsia por partida: servidor (sección 3) | F0 |
| **F3** | Draft Engine con estadísticas y variantes (sección 3.6) | F1, F2 |
| **F4** | Interfaz completa (sección 2) | F2, F3 |

### Fuera de alcance
Overlay, `.exe`, Auto-Accept, relojes de objetivos, WebSocket del LCU, sets de ítems, descuento de componentes ya comprados, coach IA y winrates globales por parche.

### Hechos comprobados que condicionan el diseño

| Hecho | Consecuencia |
|---|---|
| En el cliente del usuario, el historial LCU **ignora `begIndex`/`endIndex`**: siempre devolvió 11 partidas | Llegar a 20 exige **guardar partidas en disco** o usar Riot API Key |
| La lista LCU trae **solo al jugador local**; el detalle por `gameId` trae a los 10 | Rival y equipos solo se conocen al abrir el detalle |
| LCU marcó `JUNGLE/NONE` una partida **sin Castigo**; en el detalle revisado, dos jugadores por equipo salían como jungla | No confiar en `lane` a secas (sección 3.3) |
| El timeline LCU trae oro de los 10 y eventos de kills, monstruos y edificios | La Autopsia puede comparar con el **rival de línea real** |
| La lista trae daño físico y mágico a campeones | Se puede detectar si el usuario juega Shaco AD o AP |
| Hay **51 campeones curados y faltan 122**, entre ellos Shaco, Teemo, Shen y Heimerdinger | F1 es prioritaria |
| `npm run dev` falla: `scripts/dev.mjs` contiene sintaxis TypeScript | Se corrige en F0 |

---

## 1. Fase 0 — Seguridad y confianza

1. **Runas: no borrar nunca páginas del usuario** (`lcu.ts`, `importRunePageToLcu`). Hoy, sin página "Prio -" y con 2 o más editables, borra una del usuario.
   - Solo se puede reemplazar una página cuyo nombre empiece por `Prio - `.
   - Si no existe, crear una. Si el cliente la rechaza por falta de espacio, devolver `code: 'NO_SLOT'` y el mensaje "No tienes espacio para otra página. Borra una en LoL y vuelve a intentarlo."
   - Si se borró la página de Prio y falla la creación, volver a crear la anterior.
2. **Proteger la API Key.** `cors()` está abierto y `/api/state` y `/ws` incluyen `riotApiKey`: cualquier web abierta en el navegador podría leerla.
   - Quitar `cors()` (Vite ya usa proxy) y la dependencia.
   - Rechazar con 403 las peticiones REST y conexiones WS cuyo `Origin` exista y no sea `http://127.0.0.1:4747`, `http://localhost:4747`, `http://127.0.0.1:5173` o `http://localhost:5173`.
   - Rechazar con 403 un `Host` distinto de `127.0.0.1` o `localhost` (con cualquier puerto).
   - No enviar nunca la clave al cliente: usar `PublicUserConfig`.
3. **Carpeta de datos única.** `DATA_DIR` DEBE ser `<raíz>/data` tanto en `tsx` como compilado. Buscar hacia arriba el `package.json` con `"name": "prio"`. Permitir `PRIO_DATA_DIR` para tests.
   - Migración: si falta `data/config.json` y existe `server/dist/data/config.json`, **copiarlo**. No borrar el original.
4. **Runa inexistente.** En `RUNES_ELECTROCUTE`, cambiar `8138` por `8140` (Recuerdos Macabros).
5. **Ítems no vigentes.** `6701` no es comprable y `3191` no existe:
   - Zed: `coreItems: [3142, 6697, 6694, 3026]`.
   - Pyke: `coreItems: [3142, 3179, 3026, 3156]`.
   - Fallback genérico: `3191` → `2420`.
6. **`scripts/dev.mjs`.** Quitar las anotaciones de tipo para que `npm.cmd run dev` arranque.
7. **Nunca atribuir partidas ajenas.** `normalizeLcuGame` convierte al participante 0 en el usuario si no lo encuentra. DEBE hacerlo solo cuando la lista trae **un único participante**; si no, devolver `null`. Eliminar también el campeón por defecto `'Ahri'`.

---

## 2. Dirección de diseño: "Prioridad Uno"

### 2.1 Idea central
Prio significa prioridad, y eso debe verse. **Cada pantalla tiene una sola pieza clara sobre fondo oscuro: la Losa.** Contiene lo único que el jugador debe hacer ahora. Todo lo demás es telemetría silenciosa.

- **La Losa es la firma visual.** Fondo claro, texto oscuro, exactamente una por pantalla.
- **El color solo significa datos.** No hay color de marca decorativo: naranja es AD, azul es AP, amarillo es oro. El Splash Art aporta el resto.
- **El splash marca los momentos de calma**: Perfil, Draft, Plan y Autopsia. En Vivo no lleva splash.

Así se evita el azul marino con dorado y turquesa habitual en apps de LoL, y la pared de tarjetas iguales.

### 2.2 Paleta (contraste calculado sobre `fondo`)

| Token | Hex | Uso exclusivo | Contraste |
|---|---|---|---|
| `fondo` | `#101314` | Base de la app | — |
| `superficie` | `#181D1F` | Zonas agrupadas y filas activas | — |
| `linea` | `#2C3437` | Divisores | — |
| `texto` / `losa` | `#E9EEEC` | Texto principal y fondo de la Losa | 15.9 |
| `texto-2` | `#9BA8A8` | Texto secundario | 7.6 |
| `oro` | `#E9B949` | Solo oro del juego | 10.2 |
| `ad` | `#F0803C` | Solo daño físico | 7.0 |
| `ap` | `#6AA8F7` | Solo daño mágico | 7.6 |
| `bien` | `#58BD90` | Victoria, objetivo cumplido | 8.1 |
| `peligro` | `#F0646A` | Derrota, amenaza extrema | 6.0 |

Sobre la Losa: texto `#101314` (15.9), secundario `#4A5658` (6.5) y peligro `#B4232A` (5.6).

El color nunca es la única señal: victoria y derrota llevan `V`/`D`, y AD/AP llevan su texto.

### 2.3 Tipografía
**Sofia Sans** para texto y **Sofia Sans Extra Condensed** para cifras y titulares. Son de la misma familia, con licencia OFL. Servirlas en local con `@fontsource-variable/sofia-sans` y `@fontsource-variable/sofia-sans-extra-condensed`, y quitar Google Fonts de `index.html`.

| Rol | Familia | Tamaño / peso |
|---|---|---|
| Cifra principal | Extra Condensed | 72 px / 700 (56 px bajo 900 px) |
| Titular de Losa | Extra Condensed | 40 px / 700 |
| Título de sección | Sofia Sans | 18 px / 650 |
| Cuerpo | Sofia Sans | 15 px / 400, interlineado 1.5 |
| Dato en tabla | Sofia Sans | 15 px / 550, `tabular-nums` |
| Mínimo absoluto | Sofia Sans | **13 px** |

Sin rótulos en mayúsculas espaciadas: títulos en frase normal ("Tus campeones").

### 2.4 Composición
- Contenedor máximo de 1280 px. Escala de espacio: 4, 8, 12, 16, 24, 40, 64.
- Agrupar con espacio y divisores. Borde completo solo en campos y botones. Sin tarjetas dentro de tarjetas.
- Radio: 4 px en controles e iconos, 0 en la Losa y el splash. Sin sombras, brillos ni degradados decorativos.
- DEBE funcionar sin scroll horizontal a 1280, 900 y 420 px (ventana estrecha en segundo monitor).

### 2.5 Splash Art
- URL: `https://ddragon.leagueoflegends.com/cdn/img/champion/centered/{id}_0.jpg`, sin versión.
- **Excepción:** Fiddlesticks usa `FiddleSticks_0.jpg` en `centered`. Con eso responden los 173.
- Si falla: probar `splash/{id}_0.jpg`; si también falla, fondo liso. Nunca un icono roto.
- Tratamiento: a sangre en la cabecera, 320 px de alto, posición `center 25%`, con velo hacia `fondo` suficiente para que el texto mantenga contraste 4.5.
- Al cambiar de campeón, fundido de 250 ms. Con `prefers-reduced-motion`, sin animación.

### 2.6 Navegación
Pestañas: **Perfil · Draft · Plan · En Vivo · Autopsia**. Perfil es la pantalla inicial.

El cambio automático ocurre **solo al cambiar de fase**, no en cada actualización: ChampSelect → Draft, GameStart → Plan, InProgress → En Vivo, EndOfGame → Autopsia de la última partida. Si el usuario navega a mano, se respeta hasta la siguiente fase.

### 2.7 Pantallas

**Perfil**
```
┌ splash del campeón más jugado ──────────────────────────────┐
│ Nombre#TAG     Oro I · 69 LP      14 V – 11 D en SoloQ      │
└─────────────────────────────────────────────────────────────┘
█ LOSA: Tu misión: máximo 5 muertes            [Ver por qué] █

Tus campeones                      Partidas  [SoloQ ▾] [Campeón ▾]
Swain    4 partidas  2–2           V  Heimerdinger  5/3/9   6.5 CS
         KDA 3.1 · 1.9 CS/min      D  Amumu         2/7/14  hace 1 d
                                   11 de 20 guardadas
```
(Las cifras del boceto son ilustrativas.)
- Cada partida es un `<button>` de fila completa: icono, V/D, campeón, KDA, CS/min, duración, cola y fecha relativa.
- Clic en un campeón filtra las partidas.
- Con menos de 20: "Tienes N partidas guardadas. LoL solo entrega las más recientes; Prio irá sumando las nuevas."

**Draft**
- Losa: pick número 1, por qué, récord personal y botón **Importar runas**.
- Debajo, los otros 2 picks con el mismo nivel de detalle. Siempre se muestran alternativas; el texto sugiere, no ordena.
- Composición en una franja: barra AD/AP, Frontline, CC y Scaling.
- Si el campeón tiene variantes (Shaco AD/AP), un selector dentro de la recomendación.

**Plan**
- Splash de ambos campeones enfrentados. Losa: la regla de línea. Después, amenaza clave, powerspikes y win condition.

**En Vivo** (debe leerse en 2 segundos)
```
█ LOSA: COMPRA   [icono] Guardabrazo del Buscador   1600   █
█ Zed va 5/1 con daño físico                               █

1 720 oro       faltan 1 530 para Zhonya
AD ████████████░░░░ AP 68 / 32
Zed 5/1/2   EXTREMA   [ítems]
```
- Solo Losa, oro, daño enemigo y la mayor amenaza por encima del pliegue a 900 × 700. Ruta de ítems, otras amenazas y misión van debajo.
- Si faltan ítems comprables: "Sigue farmeando: te faltan N de oro para X".

**Autopsia**
- Cabecera con splash, resultado, KDA, CS/min y selector para pasar a la partida anterior o siguiente.
- Losa: la misión sugerida y el botón **Usar como mi misión**.
- Gráfico de oro a todo el ancho: usuario contra rival de línea, con los puntos de quiebre y las muertes marcados sobre la misma línea de tiempo. El hover o foco en un punto resalta la muerte en el mapa.
- Mapa: `https://ddragon.leagueoflegends.com/cdn/{parche}/img/map/map11.png`.
- LP Guard como franja breve, no como alarma permanente.

### 2.8 Estados obligatorios

| Estado | Comportamiento |
|---|---|
| Cargando | Esqueleto con la forma final; sin saltos de contenido |
| LoL cerrado, con datos | Historial guardado y "LoL está cerrado. Datos del {fecha}." |
| LoL cerrado, sin datos | "Abre LoL para leer tus partidas." y botón **Ver demo** |
| Sin timeline | Resumen de la partida y "LoL no guardó el minuto a minuto de esta partida." |
| Error | Qué pasó, qué hacer y botón **Reintentar** |
| Demo | Franja fija "Demo: estos datos no son tuyos" |

Accesibilidad: foco visible, todo operable con teclado, `alt` en iconos con significado y objetivos táctiles de al menos 36 px. Pie de Ajustes con el aviso legal que exige Riot; copiar el texto vigente de `developer.riotgames.com/policies/general`.

---

## 3. Fases 2 y 3 — Perfil, historial, Autopsia y Draft

### 3.1 Fuentes

| Dato | Endpoint LCU | Frecuencia |
|---|---|---|
| Identidad | `/lol-summoner/v1/current-summoner` | Cada sondeo |
| Rango, victorias y derrotas | `/lol-ranked/v1/current-ranked-stats` | Al conectar, tras partida y cada 60 s |
| Maestría | `/lol-champion-mastery/v1/local-player/champion-mastery` | Igual que rango |
| Lista | `/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=19` | Al conectar, tras partida y manual |
| Detalle | `/lol-match-history/v1/games/{gameId}` | Al abrir la Autopsia |
| Timeline | `/lol-match-history/v1/game-timelines/{gameId}` | Al abrir la Autopsia |

La lista viene en `respuesta.games.games`. Tras terminar una partida, reintentar a los 5, 15 y 40 s hasta que aparezca el `gameId` nuevo. No lanzar un sondeo si el anterior sigue en curso.

**Con Riot API Key y Riot ID**, completar hasta 20 con Match v5 (`count=20`), con un máximo de 4 peticiones simultáneas y respetando `Retry-After` en un 429. Usar solo si el PUUID corresponde a la cuenta abierta en LoL, resolviéndolo por Riot ID, ya que los PUUID de LCU y de la API pueden no coincidir. Unificar los ID quitando el prefijo (`LA2_123` y `123` son la misma partida).

### 3.2 Almacenamiento
Archivo nuevo `server/src/store/matchStore.ts`. Guarda `data/profiles/<hash>.json`, con `hash` = primeros 16 caracteres del SHA-256 del PUUID.

- Contenido: `{ schemaVersion: 1, updatedAt, matches: StoredMatch[] }`. Máximo 300 partidas; se descartan las más antiguas.
- Fusión por `gameId`, orden por `playedAt` descendente. Repetir la sincronización no duplica nada.
- Escritura atómica: archivo temporal y renombrado. Si el JSON está dañado, renombrarlo a `.corrupt` y empezar de nuevo.
- Cambiar de cuenta en LoL cambia de archivo; nunca se mezclan.
- **Privacidad:** no guardar nombres ni PUUID de otros jugadores.
- Autopsias calculadas: caché en memoria de las últimas 20.

### 3.3 Normalización
- **Remake:** `gameEndedInEarlySurrender` o duración menor a 300 s. Se muestra, pero no cuenta en estadísticas ni en LP Guard.
- **Cola:** 420 `ranked_solo`; 440 `ranked_flex`; 400, 430, 480 y 490 `normal`; 450 y 2400 `aram`; 1700 y 1710 `arena`; el resto `other`.
- **Rol en la lista**, en este orden:
  1. Fuera del mapa 11 → `null`.
  2. Castigo (hechizo `11`) → `JUNGLE`.
  3. `role` contiene `SUPPORT` → `UTILITY`.
  4. `lane` es `BOTTOM` → `BOTTOM`; `MIDDLE` o `MID` → `MIDDLE`; `TOP` → `TOP`.
  5. `lane` es `JUNGLE` sin Castigo → `TOP`, con `roleConfidence: 'low'`.
  6. En otro caso → `null`.
- **Rol en el detalle:** aplicar las mismas reglas a los 5 aliados. Si queda exactamente un jugador sin rol seguro y un rol libre, asignárselo. Actualizar entonces la partida guardada.
- Match v5 trae `teamPosition`: usarlo directamente.

### 3.4 Fórmulas
- `KDA = (kills + assists) / max(1, deaths)`, sobre los totales, no como promedio de promedios.
- `CS/min = suma de CS / suma de minutos`, con `CS = totalMinionsKilled + neutralMinionsKilled`.
- `winrate = victorias / partidas`; `null` con 0 partidas.
- `adjustedWinrate = (victorias + 5) / (partidas + 10)`. Uso interno; no se muestra.
- `magicShare = daño mágico / (daño mágico + daño físico)` a campeones.
- Muestra: menos de 5 `insufficient`, de 5 a 19 `low`, 20 o más `ok`.
- **Interfaz:** con menos de 5 partidas mostrar el récord ("2–1"), nunca un porcentaje.

### 3.5 Autopsia honesta
1. **Referencia de oro:** el rival con el mismo rol en la misma partida (`lane_opponent`). Si no se identifica, la curva fija actual con `referenceKind: 'estimate'` y la leyenda "Referencia estimada". No volver a rotularla "Curva Esmeralda".
2. **Muertes:** `kind` según el número de rivales (asesino más asistentes): sin asesino campeón `execution`, 1 `solo_kill`, 2 o 3 `gank`, 4 o más `teamfight`. `avoidable` solo es `true` antes del minuto 5. Un 1v1 se describe como "Perdiste el 1v1 contra X", sin llamarlo evitable.
3. **Objetivos:** guardar también `HORDE`, `RIFTHERALD` y el alma o Dragón Ancestral cuando exista `monsterSubType`. Si no se conoce el equipo, omitir el evento; hoy se asume aliado. No asignar oro inventado: `goldSwing` pasa a ser `null` en objetivos.
4. **Misiones por rol:**
   - `UTILITY`: nunca CS. Reducir muertes: objetivo `max(3, muertes − 2)`.
   - `JUNGLE`: CS solo si está bajo 5.0; objetivo máximo 6.0.
   - Resto: reglas actuales.
   - Misión temprana: `untilSec: 360`. Se evalúa con `deathTimes`; morir en el minuto 20 no la incumple.
5. **LP Guard:** solo SoloQ y Flex, sin remakes. Con menos de 5 partidas tras derrota, `winrateAfterLoss` es `null` y se muestra "Aún faltan partidas". Eliminar los valores inventados 50, 52 y 55. La racha se corta si pasan más de 24 h entre dos partidas.
6. **Abrir una partida es solo lectura:** no cambia la misión activa ni la Autopsia más reciente.
7. **Sin timeline o fuera del mapa 11:** `hasTimeline: false`, listas vacías y resumen disponible.

### 3.6 Draft Engine (Fase 3)
Firma nueva: `analyzeDraft(champSelect, config, stats: ChampionPersonalStats[] = [])`. Usar estadísticas de Ranked y normales en la Grieta, preferentemente del rol actual.

```
bonoPersonal = 0                                    si partidas < 5
             = limitar(redondear((adjustedWinrate − 0.5) × 40), −6, +6)
```
- Ejemplos: 6–2 → `+4`; 2–6 → `−4`; 3–0 → `0`; 20–0 → `+6`.
- El máximo de ±6 es menor que el valor de cubrir una carencia del equipo (hasta +16): el historial desempata, no manda.
- Con `zenMode`, un récord negativo del usuario se aplica al puntaje, pero no se muestra.
- La puntuación se presenta como "encaje 84/100", nunca como probabilidad de victoria.
- Comparar baneados y ocupados por **ID numérico**, no por nombre.
- Los huecos del Top 3 se completan con campeones que el usuario haya jugado en ese rol y luego con el catálogo.
- No intentar identificar jugadores que LoL oculta en Champ Select.

---

## 4. Fase 1 — Cobertura de los 173 campeones

### 4.1 Tres niveles

| `coverage` | Origen | Etiqueta en pantalla |
|---|---|---|
| `curated` | Ficha completa: 51 actuales y 4 nuevas | Ninguna |
| `base` | Tabla 4.4 con plantilla de build: 118 | "Guía base" |
| `auto` | Campeón nuevo que no está en ninguna lista | "Estimado" |

51 + 4 + 118 = 173. Archivos: `championBase.ts` (tabla y plantillas), `championClassifier.ts` (automático) y `championMeta.ts` (fichas y resolución).

### 4.2 Resolver nombres
`resolveChampion(ref: string | number)` DEBE aceptar ID numérico, ID de DataDragon y nombre en `es_MX`, ignorando mayúsculas, tildes, espacios y signos. Casos que hoy fallan o son frágiles: Maestro Yi (`MasterYi`), Bardo (`Bard`), Wukong (`MonkeyKing`), Nunu y Willump (`Nunu`), Renata Glasc (`Renata`), Kai'Sa y K'Sante.

- En vivo, usar `rawChampionName` (`game_character_displayname_Shaco`), que no depende del idioma, y `championName` como respaldo.
- Si no se resuelve: devolver `null`, registrar un aviso y excluirlo de los cálculos. **Nunca** suponer que es un mago AP ni mostrar a Ahri.

### 4.3 Clasificador automático (solo campeones nuevos)
Fuente: `championFull.json` en `es_MX`, junto al caché actual. Unir los `tooltip` de las 4 habilidades y la descripción de la pasiva:

```
P = nº de <physicalDamage> + (2 si tags[0] = Marksman y alcance ≥ 450) + (1 si info.attack > info.magic)
M = nº de <magicDamage>    + (1 si info.magic > info.attack)
r = M / (M + P)            → r ≥ 0.65: AP · r ≤ 0.35: AD · resto: MIXED · sin datos: MIXED
```
Contra los 51 curados: **47 aciertos, 4 discrepancias que involucran MIXED y ninguna inversión AD↔AP**. Es buen respaldo, pero no sustituye la tabla.

- `heavyCC`: al menos 2 etiquetas `<status>` con aturdir, inmovilizar, lanzar por el aire, suprimir, provocar, encantar o aterrorizar. Ralentizar no cuenta.
- `frontline`: `tags` incluye `Tank`.
- Rol: `Marksman` → `BOTTOM`; `Support` primero → `UTILITY`; `Mage` o `Assassin` primero → `MIDDLE`; resto → `TOP`.

### 4.4 Tabla base (122 campeones)
Formato: `id | roles | daño | plantilla | etiquetas`. Copiar tal cual. Los 4 marcados `curated` tienen ficha propia en 4.6. Roles, plantillas y etiquetas son criterio editorial, no estadística de Riot; se corrigen aquí si el usuario discrepa.

```champs
Akshan | MIDDLE,TOP | AD | ad_crit | earlyDominant
Alistar | UTILITY | AP | engage | heavyCC,frontline,dive
Ambessa | TOP | AD | ad_bruiser | dive,earlyDominant
Anivia | MIDDLE | AP | mage_mana | heavyCC,scaling
Annie | MIDDLE,UTILITY | AP | mage_mana | heavyCC
Aphelios | BOTTOM | AD | ad_crit | scaling
AurelionSol | MIDDLE | AP | mage_dot | scaling
Aurora | MIDDLE,TOP | AP | mage_mana | poke
Azir | MIDDLE | AP | mage_mana | scaling,poke
Bard | UTILITY | AP | engage | heavyCC,ganker
Belveth | JUNGLE | AD | ad_onhit | scaling,dive
Brand | UTILITY,MIDDLE,JUNGLE | AP | mage_dot | poke,antiTank
Braum | UTILITY | AP | engage | heavyCC,frontline,shieldHeavy
Briar | JUNGLE | AD | ad_bruiser | heavyHeal,dive,earlyDominant,ganker
Cassiopeia | MIDDLE | AP | mage_dot | scaling,antiTank
Chogath | TOP | AP | tank | heavyCC,frontline,scaling
Corki | MIDDLE,BOTTOM | MIXED | ad_crit | poke,scaling
Diana | JUNGLE,MIDDLE | AP | ap_assassin | dive,assassin
Draven | BOTTOM | AD | ad_crit | earlyDominant
DrMundo | TOP,JUNGLE | MIXED | tank | heavyHeal,frontline,scaling
Ekko | JUNGLE,MIDDLE | AP | ap_assassin | assassin,dive
Elise | JUNGLE | AP | ap_assassin | earlyDominant,ganker,heavyCC
Evelynn | JUNGLE | AP | ap_assassin | assassin,scaling
Fiddlesticks | JUNGLE,UTILITY | AP | mage_mana | heavyCC,heavyHeal
Fiora | TOP | AD | ad_bruiser | heavyHeal,scaling,antiTank
Fizz | MIDDLE | AP | ap_assassin | assassin,dive
Galio | MIDDLE,UTILITY | AP | ap_bruiser | heavyCC,frontline
Gangplank | TOP | AD | ad_crit | scaling,poke
Gnar | TOP | AD | ad_bruiser | heavyCC,frontline,poke
Gragas | JUNGLE,TOP,UTILITY | AP | ap_bruiser | heavyCC,dive
Gwen | TOP,JUNGLE | AP | ap_bruiser | scaling,antiTank,heavyHeal
Hecarim | JUNGLE | AD | ad_bruiser | dive,ganker,heavyHeal
Heimerdinger | MIDDLE,TOP,UTILITY | AP | curated | poke,heavyCC
Illaoi | TOP | AD | ad_bruiser | heavyHeal,frontline
Irelia | TOP,MIDDLE | AD | ad_onhit | dive,earlyDominant,heavyHeal
Ivern | JUNGLE | AP | enchanter | shieldHeavy,heavyCC
Janna | UTILITY | AP | enchanter | shieldHeavy,heavyCC
Jayce | TOP,MIDDLE | AD | ad_assassin | poke,earlyDominant
Kalista | BOTTOM | AD | ad_onhit | earlyDominant
Karthus | JUNGLE,MIDDLE | AP | mage_dot | scaling
Kassadin | MIDDLE | AP | ap_assassin | scaling,assassin,dive
Kayle | TOP,MIDDLE | AP | ap_onhit | scaling
Kennen | TOP | AP | mage_nomana | heavyCC,poke
Kindred | JUNGLE | AD | ad_onhit | scaling
Kled | TOP | AD | ad_bruiser | dive,earlyDominant
KogMaw | BOTTOM | MIXED | ad_onhit | scaling,antiTank
KSante | TOP | AD | tank | heavyCC,frontline
Lillia | JUNGLE,TOP | AP | mage_dot | scaling,heavyCC
Lissandra | MIDDLE | AP | mage_mana | heavyCC,dive
Locke | MIDDLE | AP | ap_assassin | assassin
Malzahar | MIDDLE | AP | mage_dot | heavyCC
Maokai | UTILITY,JUNGLE,TOP | AP | tank | heavyCC,frontline
MasterYi | JUNGLE | AD | ad_onhit | scaling,dive
Mel | MIDDLE,UTILITY | AP | mage_mana | poke
Milio | UTILITY | AP | enchanter | shieldHeavy,heavyHeal
MonkeyKing | TOP,JUNGLE | AD | ad_bruiser | heavyCC,dive
Morgana | UTILITY,MIDDLE | AP | mage_dot | heavyCC,shieldHeavy
Naafiri | JUNGLE,MIDDLE | AD | ad_assassin | assassin,dive
Nasus | TOP | AD | tank | scaling,frontline
Neeko | MIDDLE,UTILITY | AP | mage_mana | heavyCC
Nidalee | JUNGLE | AP | ap_assassin | poke,earlyDominant,ganker
Nilah | BOTTOM | AD | ad_crit | dive,scaling
Nocturne | JUNGLE | AD | ad_bruiser | dive,ganker
Nunu | JUNGLE | AP | tank | heavyCC,frontline,ganker
Olaf | TOP,JUNGLE | AD | ad_bruiser | heavyHeal,earlyDominant,dive
Pantheon | UTILITY,MIDDLE,TOP,JUNGLE | AD | ad_assassin | earlyDominant,dive,ganker
Poppy | TOP,JUNGLE,UTILITY | AD | tank | heavyCC,frontline
Qiyana | MIDDLE,JUNGLE | AD | ad_assassin | assassin,heavyCC
Quinn | TOP | AD | ad_assassin | earlyDominant,ganker
Rakan | UTILITY | AP | engage | heavyCC,dive
Rammus | JUNGLE | AP | tank | heavyCC,frontline,ganker
RekSai | JUNGLE | AD | ad_bruiser | earlyDominant,ganker,heavyCC
Rell | UTILITY | AP | engage | heavyCC,frontline,dive
Renata | UTILITY | AP | enchanter | heavyCC,shieldHeavy
Renekton | TOP | AD | ad_bruiser | earlyDominant,dive,heavyHeal
Rengar | JUNGLE,TOP | AD | ad_assassin | assassin,dive
Riven | TOP | AD | ad_bruiser | earlyDominant,dive
Rumble | TOP,MIDDLE | AP | mage_nomana | earlyDominant,poke
Ryze | MIDDLE | AP | mage_mana | scaling
Samira | BOTTOM | AD | ad_crit | dive,earlyDominant
Sejuani | JUNGLE | AP | tank | heavyCC,frontline,dive
Senna | UTILITY,BOTTOM | AD | ad_crit | scaling,poke,heavyHeal
Seraphine | UTILITY,MIDDLE,BOTTOM | AP | enchanter | heavyCC,shieldHeavy,scaling
Shaco | JUNGLE,UTILITY | MIXED | curated | assassin,ganker,earlyDominant
Shen | TOP,UTILITY | AP | curated | frontline,heavyCC,shieldHeavy
Shyvana | JUNGLE | AP | ap_bruiser | scaling,dive
Singed | TOP | AP | ap_bruiser | frontline,scaling
Sion | TOP | AD | tank | heavyCC,frontline,scaling
Sivir | BOTTOM | AD | ad_crit | scaling
Skarner | JUNGLE,TOP | AD | tank | heavyCC,frontline
Smolder | BOTTOM,MIDDLE | AD | ad_caster | scaling,poke
Sona | UTILITY | AP | enchanter | heavyHeal,scaling
Swain | UTILITY,MIDDLE,BOTTOM | AP | mage_dot | heavyHeal,heavyCC,frontline
TahmKench | TOP,UTILITY | AP | tank | frontline,heavyHeal,heavyCC
Taliyah | JUNGLE,MIDDLE | AP | mage_mana | poke,ganker
Talon | MIDDLE,JUNGLE | AD | ad_assassin | assassin,ganker
Taric | UTILITY | AP | engage | heavyHeal,heavyCC,frontline
Teemo | TOP,UTILITY,JUNGLE | AP | curated | poke
Tristana | BOTTOM,MIDDLE | AD | ad_crit | scaling,earlyDominant
Trundle | JUNGLE,TOP | AD | ad_bruiser | antiTank,heavyHeal
Tryndamere | TOP | AD | ad_crit | scaling,dive
TwistedFate | MIDDLE | AP | mage_mana | heavyCC,ganker
Twitch | BOTTOM,JUNGLE | AD | ad_onhit | scaling
Udyr | JUNGLE,TOP | MIXED | tank | frontline,heavyHeal
Urgot | TOP | AD | ad_bruiser | frontline,earlyDominant
Varus | BOTTOM | AD | ad_onhit | poke,heavyCC
Velkoz | UTILITY,MIDDLE | AP | mage_mana | poke,antiTank
Vex | MIDDLE | AP | mage_mana | heavyCC
Vladimir | MIDDLE,TOP | AP | mage_nomana | heavyHeal,scaling
Volibear | TOP,JUNGLE | MIXED | ap_bruiser | heavyCC,frontline,dive,heavyHeal
Xayah | BOTTOM | AD | ad_crit | scaling,heavyCC
Xerath | MIDDLE,UTILITY | AP | mage_mana | poke
XinZhao | JUNGLE | AD | ad_bruiser | earlyDominant,ganker,dive
Yorick | TOP | AD | ad_bruiser | scaling,heavyHeal
Yunara | BOTTOM | AD | ad_crit | scaling
Yuumi | UTILITY | AP | enchanter | heavyHeal,scaling,shieldHeavy
Zaahen | TOP,JUNGLE | AD | ad_bruiser | dive,scaling
Zeri | BOTTOM | AD | ad_crit | scaling
Ziggs | BOTTOM,MIDDLE | AP | mage_mana | poke
Zilean | UTILITY,MIDDLE | AP | enchanter | heavyCC,scaling
Zoe | MIDDLE | AP | mage_mana | poke,heavyCC
Zyra | UTILITY | AP | mage_dot | poke,heavyCC
```

### 4.5 Plantillas de build
`anti` = Cortacuras, `arm` = respuesta a AD, `rm` = respuesta a AP; cada una con ítem / componente. `pen: 0` significa que no se recomienda penetración, y el motor DEBE respetarlo.

```builds
mage_mana   | core 6655,4645,3157,3089 | botas 3020 | anti 3165/3916 | arm 3157/2420 | rm 3102/1033 | pen 3135 | first 3802 | COMET
mage_dot    | core 2503,6653,3116,3157 | botas 3020 | anti 3165/3916 | arm 3157/2420 | rm 3102/1033 | pen 3135 | first 3802 | COMET
mage_nomana | core 3152,4645,3157,3089 | botas 3020 | anti 3165/3916 | arm 3157/2420 | rm 3102/1033 | pen 3135 | first 3145 | COMET
ap_assassin | core 4646,3100,3157,3089 | botas 3020 | anti 3165/3916 | arm 3157/2420 | rm 3102/1033 | pen 3135 | first 3145 | ELECTROCUTE
ap_bruiser  | core 6653,4633,3157,3116 | botas 3111 | anti 3165/3916 | arm 3157/2420 | rm 8020/1057 | pen 3135 | first 3147 | CONQUEROR
ap_onhit    | core 3115,3124,3089,3157 | botas 3006 | anti 3165/3916 | arm 3157/2420 | rm 3091/1057 | pen 3135 | first 1043 | LT
ad_bruiser  | core 6610,3071,3053,6333 | botas 3047 | anti 6609/3123 | arm 6333/1031 | rm 3156/3155 | pen 6694 | first 3044 | CONQUEROR
ad_assassin | core 3142,6697,6694,3814 | botas 3158 | anti 6609/3123 | arm 3026/1031 | rm 3156/3155 | pen 6694 | first 3134 | ELECTROCUTE
ad_crit     | core 3032,3031,3036,3026 | botas 3006 | anti 3033/3123 | arm 3026/1031 | rm 3156/3155 | pen 3036 | first 1037 | LT
ad_onhit    | core 3153,3124,3302,3091 | botas 3006 | anti 3033/3123 | arm 3026/1031 | rm 3091/1057 | pen 3302 | first 1043 | LT
ad_caster   | core 3078,3004,6694,3026 | botas 3158 | anti 3033/3123 | arm 3026/1031 | rm 3156/3155 | pen 6694 | first 3057 | CONQUEROR
tank        | core 3068,3075,6665,2504 | botas 3047 | anti 3075/3076 | arm 3110/1031 | rm 2504/1057 | pen 0 | first 6660 | GRASP
engage      | core 3190,3109,3050,3075 | botas 3111 | anti 3075/3076 | arm 3109/1029 | rm 3190/1033 | pen 0 | first 1029 | AFTERSHOCK
enchanter   | core 6617,3504,6616,3107 | botas 3158 | anti 3165/3916 | arm 3190/1029 | rm 3222/1033 | pen 0 | first 4642 | AERY
```

Textos de `base` y `auto`: no inventar powerspikes. Usar "Nivel 6 y primer ítem completo", nombrar la definitiva real desde DataDragon y tomar un consejo de `enemytips` si existe.

Los iconos y nombres de ítems salen siempre de DataDragon, nunca escritos a mano en los textos.

### 4.6 Mains del usuario
Builds y runas son propuestas editoriales del arquitecto, con ID vigentes. **El usuario tiene la última palabra.** En todos: `coverage: 'curated'`.

| Campeón | Core | Botas | Anti | Arm | RM | Pen | First | Runas |
|---|---|---|---|---|---|---|---|---|
| **Shaco AD** (`ad`, predeterminada en JUNGLE) | 3142, 6697, 6694, 3814 | 3158 | 6609/3123 | 3026/1031 | 3156/3155 | 6694 | 3134 | `SHACO_AD` |
| **Shaco AP** (`ap`, predeterminada en UTILITY) | 6653, 2503, 4645, 3157 | 3020 | 3165/3916 | 3157/2420 | 3102/1033 | 3135 | 3802 | `SHACO_AP` |
| **Teemo** | 2503, 6653, 4645, 3157 | 3020 | 3165/3916 | 3157/2420 | 3102/1033 | 3135 | 3802 | `AERY` |
| **Shen** | 3068, 3748, 6665, 2502 | 3047 | 3075/3076 | 3143/1031 | 2504/1057 | 0 | 6660 | `GRASP` |
| **Heimerdinger** | 2503, 6653, 3157, 3116 | 3020 | 3165/3916 | 3157/2420 | 3102/1033 | 3135 | 3802 | `COMET` |

```runas
SHACO_AD | 8100 | 8200 | 8112,8126,8140,8106,8233,8236,5008,5008,5001
SHACO_AP | 8100 | 8200 | 8128,8126,8141,8106,8210,8237,5008,5008,5001
```

| Campeón | Powerspike | Amenaza clave | Cómo jugarlo (`playTip`) | Cómo enfrentarlo (`tradeTip`) |
|---|---|---|---|---|
| **Shaco** | Nivel 3 con Q, W y E; luego primer ítem | Q (Engaño) y W (Caja Sorpresa) | Prepara cajas antes de cada pelea y ataca por la espalda para activar la pasiva. | Guarda visión en la entrada de tu jungla y no lo persigas hacia sus cajas. |
| **Teemo** | Nivel 6 (Trampa Nociva) y primer ítem | Q (Dardo Cegador) y R (Trampa Nociva) | Castiga cada last hit con autoataques y deja hongos en rutas y objetivos. | Lleva Lente del Oráculo y pelea cuando haya gastado la Q. |
| **Shen** | Nivel 6 (Unidos) | E (Ataque de Sombra) y R (Unidos) | Empuja la oleada antes de usar la R y revisa el mapa cuando esté lista. | Esquiva la provocación y castiga; avisa cuando pueda usar la R. |
| **Heimerdinger** | Nivel 3 con torretas y nivel 6 | E (Granada CH-2) y Q mejorada con R | Pelea dentro de tus torretas y guarda la E para frenar el gank. | Destruye torretas con la oleada; no pelees dentro de su zona. |

- **Elegir variante de Shaco:** 1) la seleccionada a mano en esa sesión; 2) con 3 o más partidas en ese rol, `ap` si `magicShare ≥ 0.6`, `ad` si no; 3) la predeterminada del rol.
- El daño efectivo de Shaco depende de la variante: `ad` → AD, `ap` → AP. Como rival en vivo, inferirlo de sus ítems; sin ítems claros, `MIXED`.
- **Yasuo:** mantener la ficha; añadir `playTip`: "Acumula Q con la oleada y entra con el tornado; guarda el Muro de Viento para la habilidad clave."
- **Ezreal:** cambiar `coreItems` a `[3078, 3004, 6694, 3026]`; hoy el texto promete Muramana, pero la build no la incluye. `playTip`: "Pega con Q desde detrás de tu frontline y guarda la E para escapar."
- El Gameplan DEBE mostrar el `playTip` del campeón propio y el `tradeTip` del rival, como dos consejos distintos.

---

## 5. Contratos

### 5.1 `shared/types.ts` — añadir

```ts
export type QueueGroup = 'ranked_solo' | 'ranked_flex' | 'normal' | 'aram' | 'arena' | 'other';
export type DataSource = 'riot_api' | 'lcu_local' | 'simulator';
export type SampleQuality = 'insufficient' | 'low' | 'ok';
export type ChampionCoverage = 'curated' | 'base' | 'auto';

export interface MatchSummary {
  gameId: string; // solo dígitos, sin prefijo de región
  playedAt: string; // ISO 8601
  queueId: number;
  queueGroup: QueueGroup;
  mapId: number;
  championId: number;
  championKey: string; // ID de DataDragon, ej. "MonkeyKing"
  championName: string; // es_MX
  championIconUrl: string;
  role: Role | null;
  roleConfidence: 'high' | 'low';
  result: 'WIN' | 'LOSS' | 'REMAKE';
  durationSec: number;
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  csPerMin: number;
  visionScore: number;
  physicalDamageToChampions: number;
  magicDamageToChampions: number;
  itemIds: number[];
  source: DataSource;
}

export interface ChampionPersonalStats {
  championId: number;
  championKey: string;
  championName: string;
  championIconUrl: string;
  role: Role | null; // null = todos los roles
  games: number;
  wins: number;
  losses: number;
  winrate: number | null; // 0..1
  adjustedWinrate: number; // 0..1, uso interno
  kda: number;
  csPerMin: number;
  magicShare: number | null; // 0..1
  sample: SampleQuality;
  lastPlayedAt: string;
}

export interface RankedQueueInfo {
  tier: string; // en español
  division: string | null;
  lp: number;
  wins: number;
  losses: number;
}

export interface PlayerProfile {
  riotId: string;
  level: number | null;
  solo: RankedQueueInfo | null;
  flex: RankedQueueInfo | null;
  splashChampionKey: string | null;
  storedMatches: number;
  lastSyncAt: string | null;
  source: DataSource;
}

export interface MatchListResponse {
  ok: true;
  matches: MatchSummary[];
  totalStored: number; // tras aplicar filtros
  limit: number;
  revision: number;
}

export interface ChampionStatsResponse {
  ok: true;
  stats: ChampionPersonalStats[];
  revision: number;
}

export interface MatchAutopsyResponse {
  ok: true;
  match: MatchSummary;
  autopsy: TimelineAutopsy;
}

export interface SyncResponse {
  ok: true;
  added: number;
  totalStored: number;
  revision: number;
}

export type ApiErrorCode =
  | 'LCU_OFFLINE'
  | 'NO_PROFILE'
  | 'MATCH_NOT_FOUND'
  | 'MATCH_UNAVAILABLE'
  | 'INVALID_INPUT'
  | 'NO_SLOT'
  | 'FORBIDDEN'
  | 'INTERNAL';

export interface ApiError {
  ok: false;
  code: ApiErrorCode;
  message: string; // español, listo para mostrar
}

export interface ChampionCatalogEntry {
  championId: number;
  championKey: string;
  championName: string;
  iconUrl: string;
  splashUrl: string;
  roles: Role[];
  damageType: 'AD' | 'AP' | 'MIXED';
  coverage: ChampionCoverage;
  variants: { id: string; label: string }[];
}

export type PublicUserConfig = Omit<UserConfig, 'riotApiKey'> & { riotApiKeySet: boolean };

export interface UpdateConfigRequest extends Partial<UserConfig> {
  clearRiotApiKey?: boolean;
}
```

### 5.2 `shared/types.ts` — modificar

| Tipo | Cambio |
|---|---|
| `DraftRecommendation` | + `championKey: string`, `splashUrl: string`, `coverage: ChampionCoverage`, `personal: ChampionPersonalStats \| null`, `personalBonus: number`, `variantId?: string`, `variants: { id: string; label: string; runePage: RunePagePayload }[]` |
| `Gameplan30s` | + `playerChampionKey: string`, `enemyChampionKey: string \| null`. `enemyLaner` y `enemyIconUrl` pasan a `string \| null`: si el rival no se conoce, no inventar Zed |
| `Gameplan30s.laneBriefing` | + `playTip: string` |
| `EnemyThreat` | + `coverage: ChampionCoverage` |
| `LiveGameState.activePlayer` | + `deathTimes: number[]` (segundos; eventos `ChampionKill` con `VictimName` del usuario, antes de recortar la lista) |
| `MissionCard` | + `untilSec?: number`, `sourceGameId?: string` |
| `TurningPoint` | `goldSwing: number \| null` |
| `GoldLeakPoint` | `targetEloGold` → `referenceGold: number` |
| `DeathMarker` | + `kind: 'execution' \| 'solo_kill' \| 'gank' \| 'teamfight'` |
| `TiltAnalysis` | `winrateAfterLoss` y `winrateOptimal` → `number \| null`; + `gamesAfterLoss: number`, `gamesAfterWin: number` |
| `TimelineAutopsy` | + `championKey: string`, `queueGroup: QueueGroup`, `playedAt: string`, `hasTimeline: boolean`, `referenceKind: 'lane_opponent' \| 'estimate' \| 'none'`, `referenceChampion: string \| null`; `role: Role \| null`; `result` admite `'REMAKE'` |
| `AppSnapshot` | `config: PublicUserConfig`; + `profile: PlayerProfile \| null`, `historyRevision: number` |

Todos los usos en servidor, cliente, simulador y tests se actualizan en la misma fase.

### 5.3 REST
Errores: siempre `ApiError`. Estados: 400 entrada inválida, 403 origen, 404 no encontrada, 409 sin espacio de runas, 503 LoL cerrado, 500 interno.

| Método y ruta | Entrada | Respuesta | Reglas |
|---|---|---|---|
| `GET /api/profile` | — | `PlayerProfile` | 503 `NO_PROFILE` si nunca se conectó |
| `GET /api/matches` | `queue`, `championId`, `limit` (1–100, por defecto 20) | `MatchListResponse` | Lee del disco: funciona con LoL cerrado |
| `POST /api/matches/sync` | — | `SyncResponse` | Llamadas simultáneas comparten la misma sincronización |
| `GET /api/matches/:gameId/autopsy` | `gameId`: `^\d{1,20}$` | `MatchAutopsyResponse` | **Sin efectos secundarios.** Solo partidas del perfil actual |
| `POST /api/mission` | `{ gameId: string }` | `{ ok: true, activeMission: MissionCard }` | El servidor recalcula la misión; no acepta texto del cliente |
| `GET /api/champions/stats` | `queue`, `role` | `ChampionStatsResponse` | Orden: partidas y luego fecha |
| `GET /api/champions` | — | `ChampionCatalogEntry[]` | 173 en el parche 16.24.1 |
| `POST /api/draft/variant` | `{ championId: number, variantId: string }` | `AppSnapshot` | Válida hasta terminar ese Champ Select |
| `POST /api/config` | `UpdateConfigRequest` | `AppSnapshot` | `riotApiKey` vacía u omitida conserva la actual; `clearRiotApiKey` la borra. Validar con lista de campos permitidos |
| `POST /api/runes/import` | Igual que hoy | `{ ok: true, message }` o `ApiError` | Reglas de la sección 1 |

- `queue` acepta un `QueueGroup`, `ranked` (SoloQ + Flex) o `all`. Por defecto, `all` en partidas y `ranked` en estadísticas.
- `POST /api/riot/analyze-latest` se mantiene por compatibilidad: sincroniza y devuelve la Autopsia más reciente.
- La Autopsia de una partida guardada con LoL cerrado devuelve 503 `LCU_OFFLINE`, salvo que esté en caché o haya API Key.
- En modo simulador, estos endpoints devuelven 20 partidas demo con `source: 'simulator'`. No se escriben en disco.

### 5.4 WebSocket
- `/ws` sigue enviando `AppSnapshot`. **No** incluye la lista de partidas ni el catálogo.
- `historyRevision` aumenta al cambiar las partidas guardadas o la cuenta. El cliente vuelve a pedir partidas y estadísticas solo cuando cambia.
- Emitir solo si el contenido cambió, sin contar `lastUpdated`. Al conectar, enviar siempre el estado actual.

### 5.5 Archivos

| Nuevo | Responsabilidad |
|---|---|
| `server/src/store/matchStore.ts` | Persistencia de partidas |
| `server/src/services/historyService.ts` | Sincronizar, fusionar fuentes y servir Autopsias |
| `server/src/engines/statsEngine.ts` | Fórmulas de 3.4, funciones puras |
| `server/src/engines/championBase.ts`, `championClassifier.ts` | Sección 4 |
| `server/src/security.ts` | Origen, `Host` y configuración pública |
| `client/src/components/ProfileView.tsx`, `PrioritySlab.tsx`, `ChampionSplash.tsx` | Perfil, Losa y splash |
| `client/src/hooks/useMatches.ts` | Partidas y estadísticas por `historyRevision` |

`index.ts` queda como ensamblaje: rutas y sondeo, sin lógica de historial.

---

## 6. Verificación

### 6.1 Tests automáticos (Vitest, sin LoL y sin red)
Usar fixtures anonimizados: sin nombres, PUUID ni `gameId` reales.

**F0**
- [ ] Con 2 páginas del usuario y ninguna de Prio, importar runas no emite ningún `DELETE`.
- [ ] Si falla la creación tras borrar la página de Prio, se restaura.
- [ ] `JSON.stringify(snapshot)` no contiene la API Key.
- [ ] `Origin: https://ejemplo.com` recibe 403 en REST y es rechazado en `/ws`.
- [ ] `DATA_DIR` es el mismo en desarrollo y compilado; la migración conserva el original.

**F1**
- [ ] Un fixture con los 173 ID: todos se resuelven por ID numérico, ID de DataDragon y nombre `es_MX`.
- [ ] 55 `curated`, 118 `base` y 0 `auto`.
- [ ] Draven, Riven, Tryndamere y Maestro Yi son AD; ninguno cae en un valor genérico.
- [ ] Todo ítem recomendado existe, es comprable y está en el mapa 11; toda runa existe y está en su rama y fila (fixtures reducidos de `item.json` y `runesReforged.json`).
- [ ] Un campeón inventado devuelve `null`, no Ahri.
- [ ] Los 6 mains tienen `playTip`; Shaco elige variante según las 3 reglas.
- [ ] Con `pen: 0` nunca se recomienda penetración.

**F2**
- [ ] Fusionar 11 partidas con otras 11 que comparten 2 deja 20, sin duplicados y en orden.
- [ ] `LA2_123` y `123` son la misma partida.
- [ ] Cambiar de cuenta no mezcla historiales. Un archivo dañado no detiene el servidor.
- [ ] `JUNGLE` sin Castigo no se clasifica como jungla.
- [ ] Los remakes no cuentan en WR ni en LP Guard. ARAM no afecta LP Guard.
- [ ] KDA con 0 muertes, WR con 0 partidas y CS/min dan los valores de 3.4.
- [ ] Abrir una Autopsia no modifica `activeMission`.
- [ ] Un support nunca recibe misión de CS.
- [ ] Una muerte en el minuto 20 no incumple "0 muertes antes del min 6".
- [ ] Sin timeline: `hasTimeline: false` y sin errores.

**F3**
- [ ] El bono cumple los 4 ejemplos de 3.6 y nunca sale de ±6.
- [ ] Sin estadísticas, el orden es igual al de antes del bono.
- [ ] Un campeón baneado nunca aparece, aunque su nombre local sea distinto.

Los 7 tests actuales siguen pasando. Solo se modifican donde cambia un contrato de 5.2.

### 6.2 Comandos
```bat
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```
Al terminar cada fase, los tres sin errores. `npm.cmd run dev` también debe arrancar.

### 6.3 Revisión visual
- [ ] Capturas de las 5 pantallas a 1280, 900 y 420 px, en demo y en vivo.
- [ ] Exactamente una Losa por pantalla, y ningún texto menor a 13 px.
- [ ] Todos los estados de 2.8 vistos al menos una vez.
- [ ] Recorrido completo con teclado y foco visible.
- [ ] Sin conexión a internet la app abre, con fuentes correctas y sin imágenes rotas.
- [ ] Ninguna pantalla dice "Curva Esmeralda" ni muestra un porcentaje con menos de 5 partidas.

### 6.4 Prueba del usuario (lenguaje simple)
1. Abre LoL y luego Prio con `start-prio.bat`. Debe aparecer tu nombre, rango y partidas.
2. Haz clic en tres partidas distintas. Cada una debe abrir su propia Autopsia.
3. Cierra LoL. Tus partidas deben seguir en Perfil.
4. Crea una partida personalizada, elige Shaco y cambia entre AD y AP. Las runas deben cambiar.
5. Importa las runas. Tus otras páginas deben seguir intactas.
6. Juega una partida. Al terminar, debe sumarse sola a la lista.

> `start-prio.bat` solo compila la primera vez. Antigravity DEBE ejecutar `build` y reiniciar el servidor antes de pedir esta prueba.

### 6.5 Terminado
El sprint termina cuando se cumplen 6.1 a 6.3, el usuario confirma 6.4 y `HANDOFF.md` registra lo hecho, lo pendiente y cualquier desvío de esta especificación.

---

## 7. Riesgos

| Riesgo | Respuesta |
|---|---|
| La LCU no tiene soporte oficial para terceros y puede cambiar sin aviso | Aislarla en `connectors/lcu.ts`, tolerar campos ausentes y conservar los datos en disco. Evitar el lema "100 % APIs oficiales" |
| Riot exige registrar los productos que sirven a jugadores | Registrar Prio en el Developer Portal antes de distribuirlo |
| Riot no permite apps que "dicten" decisiones | Mostrar opciones con su porqué y redactar como sugerencia |
| El límite de 11 partidas se observó en una sola cuenta | No fijar 11 en el código; procesar las que lleguen |
| La tabla de campeones envejece con cada parche | Al cambiar el parche, validar ítems y runas; si un ID desaparece, omitirlo y registrar un aviso |

## 8. Decisiones que el usuario puede cambiar
1. ¿Shaco se propone AD en jungla y AP en support, o prefieres otra cosa?
2. ¿Las builds de Teemo, Shen y Heimerdinger coinciden con cómo los juegas?
3. ¿Tu rol principal es support? Tus partidas recientes lo sugieren, pero el valor de fábrica de Prio es mid.

Ninguna bloquea F0, F1 ni F2: se empieza con los valores de este documento.
