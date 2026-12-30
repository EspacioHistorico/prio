# SPRINT 2 — Tiempo real, importación en 1 clic y app de escritorio

> **Autor:** Claude Code (arquitectura) · **Ejecuta:** Antigravity
> **Fecha:** 2026-12-30 · **Parche de referencia:** 16.24.1 · **Base:** commit `746d432`

**DEBE** = obligatorio. **PUEDE** = decisión libre. Si algo no se puede cumplir, se anota en `HANDOFF.md`; no se simula ni se rellena con datos inventados.
**[VERIFICAR]** = no se pudo comprobar sin el cliente abierto. Se prueba en LoL real antes de dar la fase por terminada.

## 0. Resumen

Al terminar, el usuario abre Prio desde un icono. Al fijar campeón, un clic (o cero, si lo activa) deja listas sus runas, hechizos y tienda. La calculadora de Back descuenta lo que ya compró, y un panel pequeño muestra su plan sobre LoL.

**Principios rectores**
1. **Prio prepara; el jugador decide.** Nunca elige, banea, acepta, compra ni pulsa nada en partida.
2. **Nunca se pierde nada del usuario**: ni páginas de runas, ni sets de ítems, ni hechizos elegidos a mano.
3. Se mantiene el del Sprint 1: ningún número inventado.

### Orden de trabajo (un commit por fase)

| Fase | Contenido | Depende de |
|---|---|---|
| **S2-F0** | Correcciones de la auditoría (sección 1) | — |
| **S2-F1** | LCU WebSocket (sección 3) | F0 |
| **S2-F2** | Calculadora de Back con descuento exacto (sección 4) | F0 |
| **S2-F3** | Importación: runas, hechizos y tienda (sección 5) | F1, F2 |
| **S2-F4** | App de escritorio con Electron (sección 6) | F1 |
| **S2-F5** | Mini-Overlay (sección 7) | F2, F4 |

### Fuera de alcance
Auto-Accept, auto-pick, auto-ban, relojes de objetivos o de enemigos, backend en la nube, actualización automática, firma de código, coach IA y soporte de ARAM/Arena.

`HANDOFF.md` proponía "Auto-Accept opcional" y un "Reloj de Tempo de Recall (Dragón/Heraldo/Barón)". **Ambos quedan descartados** para no arriesgar la aprobación (sección 2).

---

## 1. Auditoría del Sprint 1 y Fase S2-F0

**Estado:** `typecheck` limpio y 39/39 tests en verde. Los 173 campeones resuelven a ítems comprables en la Grieta, y las 10 páginas de runas distintas son válidas según `runesReforged.json` 16.24.1. Las protecciones de `Origin`, API Key y runas del usuario están bien resueltas.

**Alcance:** se leyó completo el servidor de conexión, datos, draft, plan y build. De `timelineEngine.ts` y de la interfaz solo se revisó una parte, y no se hizo revisión visual.

### 1.1 Bugs que DEBEN corregirse en S2-F0

| # | Gravedad | Problema | Evidencia | Corrección |
|---|---|---|---|---|
| A1 | **Alta** | **Rival de línea falso.** `mapPosition('')` devuelve `MIDDLE` (`lcu.ts`). Si el cliente no informa la posición enemiga, los 5 rivales quedan como mid y el Plan compara contra el primero de la lista | Reproducido: con Aatrox, Zac y Zed sin posición, el rival de Ahri mid sale **Aatrox** | `mapPosition` devuelve `Role \| null`. Rival según 1.2 |
| A2 | **Alta** | **Rol propio falso** en partidas sin posición asignada: siempre `MIDDLE`, ignorando `primaryRole` | Mismo código | Usar `config.primaryRole` si viene vacío |
| A3 | **Alta** | **El Plan desaparece en la pantalla de carga.** `pollLoop` borra `cachedLiveChampSelect` al llegar a `InProgress` | Lectura de `index.ts`. El momento exacto del cambio de fase es [VERIFICAR] | Conservarlo hasta `EndOfGame`, `Lobby`, `None` o una nueva `ChampSelect` |
| A4 | **Alta** | **Historial oculto sin LoL abierto.** Al arrancar se cargan partidas del disco, pero no su cuenta. Con API Key y LoL cerrado, sincronizar cambia a otra cuenta vacía | Reproducido: el historial pasa de 1 partida a **0**, y la Autopsia da `LCU_OFFLINE` **sin intentar la API** | 1.3 |
| A5 | **Alta** | **Build completa mal leída.** Con 6 ítems legendarios, recomienda comprar otro | Reproducido: Ahri con 6 slots llenos recibe "Maldad, 2700" | Sección 4.4 |
| A6 | Media | **Botas mejoradas no reconocidas.** Con `3175`, vuelve a sugerir Botas | Reproducido | Un ítem también cuenta como poseído si se tiene una mejora suya (sección 4.2) |
| A7 | Media | **En Vivo ignora la variante.** Shaco AP recibe build AD (Youmuu) | Reproducido | Guardar la variante elegida en Champ Select y aplicarla en Plan y En Vivo. Sin dato, usar `selectChampionVariant` |
| A8 | Media | **Componente ya cubierto.** Con Guardabrazo, sugiere otra Armadura de Tela | Reproducido | Sección 4 |
| A9 | Baja | **Demo siempre muestra Ahri en el Plan**, aunque el pool empiece por otro campeón | Reproducido con Shaco: se cambia el nombre, pero no `championId` | Resolver el pool y escribir ambos campos |
| A10 | Baja | Si no elegiste campeón, el Plan habla de `championPool[0]` como si fuera tu pick | Lectura | Mostrar el estado de espera |
| A11 | Baja | Todo fallo al crear runas se informa como "sin espacio" | Lectura | `NO_SLOT` solo si el cliente lo indica; el resto, `INTERNAL` |
| A12 | Baja | `config.json` corrupto se sobrescribe con valores por defecto, API Key incluida | Lectura | Renombrar a `.corrupt` y guardar de forma atómica, como `matchStore` |
| A13 | Baja | `start-prio.bat` solo compila si falta `dist`: tras actualizar, puede abrir una versión vieja | Lectura | Se resuelve en S2-F4 |

### 1.2 Rival de línea (A1)
1. Con posición enemiga informada, usarla.
2. Si no, solo dar rival cuando **exactamente un** enemigo tenga tu rol en `ChampionMeta.roles`. Se muestra "Rival probable".
3. En otro caso, `enemyLaner = null` y el texto actual de "Rival aún no confirmado".
4. Con `:2999` activo, `position` manda y se quita "probable".

Añadir `enemyLanerConfidence: 'confirmed' | 'likely' | null` a `Gameplan30s`. La alerta "Gank temprano" sigue la misma regla.

### 1.3 Identidad de cuenta (A4)
- `ProfileStoreData` añade `accountKey?: string`; se escribe al guardar y se restaura al arrancar. Los archivos antiguos sin ese campo siguen siendo válidos.
- Añadir `riotApiPuuid?: string`. Los PUUID de la Web API se cifran por clave, así que **no se asume** que coincidan con el del LCU. La API DEBE usar siempre el suyo, también para reconocer al jugador en el detalle.
- Unir ambas identidades solo si el Riot ID completo (`Nombre#TAG`) coincide sin distinguir mayúsculas. Si no coincide, no mezclar partidas.
- Si cambia la API Key, borrar `riotApiPuuid` y volver a consultarlo.

---

## 2. Límites de Riot

### 2.1 Lo que dicen las fuentes oficiales
Consultadas el 2026-12-30:

| Regla de Riot | Fuente | Qué implica para Prio |
|---|---|---|
| No quitar decisiones; se pueden resaltar decisiones importantes y dar **varias opciones** | [Políticas generales][pol] | Toda recomendación ofrece 2 o más caminos cuando existan |
| No se aprueban apps que **dicten decisiones** | [Docs LoL][lol] | Sin auto-pick ni auto-ban; textos en tono de opción, no de orden |
| Se aprueban overlays con **datos estáticos disponibles antes de la partida** | [Docs LoL][lol] | El overlay por defecto solo muestra el plan previo |
| Es problema **sacar conclusiones por ti durante la partida** y actuar en tu nombre | [Apps de terceros][tpa] | Los datos en vivo del overlay van apagados (sección 7.3) |
| Prohibido rastrear definitivas enemigas, también a mano | [Docs LoL][lol] | Sin temporizadores enemigos de ningún tipo |
| Prohibido identificar a jugadores ocultos | [Políticas generales][pol] | No leer ni mostrar nombres de aliados en Champ Select |
| Prohibida la publicidad en partida, carga y cliente | [Políticas generales][pol] | Cero anuncios |
| La LCU API no tiene soporte oficial; hay que **registrar la app y declarar los endpoints usados** | [Docs LoL][lol] | Sección 2.3 |
| Desde el 6 de octubre de 2026 se bloquea el acceso a memoria a apps desconocidas | [Aviso de Riot][mem] | Prio no lee memoria. El aviso no menciona LCU ni `:2999` |

[pol]: https://developer.riotgames.com/policies/general
[lol]: https://developer.riotgames.com/docs/lol
[tpa]: https://support.riotgames.com/riot/events/third-party-applications
[mem]: https://support.riotgames.com/en-us/riot/performance/game-memory-access-removed-for-third-party-apps

> **Importante:** cumplir esta spec reduce el riesgo, pero **no garantiza la aprobación**: esa decisión es de Riot. El punto más dudoso no es nuevo: es la pantalla En Vivo del Sprint 1, que interpreta amenazas y recomienda compras durante la partida. Hay que consultarlo antes del lanzamiento público.

### 2.2 Puerta única de escritura al LCU
Toda escritura DEBE pasar por `lcuWrite()` en `server/src/connectors/lcuWrite.ts`. Rechaza cualquier combinación fuera de esta lista:

| Método | Ruta | Cuerpo permitido |
|---|---|---|
| `POST` | `/lol-perks/v1/pages` | Página cuyo nombre empiece por `Prio - ` (o restauración de una de Prio) |
| `DELETE` | `/lol-perks/v1/pages/{id}` | Solo un `id` comprobado como página de Prio |
| `PATCH` | `/lol-champ-select/v1/session/my-selection` | **Solo** `spell1Id` y `spell2Id` |
| `PUT` | `/lol-item-sets/v1/item-sets/{summonerId}/sets` | Resultado de la fusión de 5.4 |

Un test DEBE comprobar que se rechazan `/session/actions/*`, `/lol-matchmaking/v1/ready-check/*`, cualquier ruta de chat y `selectedSkinId`. Otro test DEBE buscar en `server/src` y fallar si hay escrituras directas con `lcuRequest` fuera de este archivo.

### 2.3 Entregable para Riot
En S2-F5, Antigravity crea `docs/RIOT_COMPLIANCE.md` con: endpoints leídos y escritos, motivo de cada uno, capturas del overlay y estas preguntas:
1. ¿Se acepta un cálculo aritmético con el oro y los ítems propios durante la partida?
2. ¿Se aceptan el radar de amenazas y la ruta adaptativa de En Vivo?
3. ¿Se acepta importar runas, hechizos y sets al fijar campeón, con activación previa del usuario?

El usuario lo envía desde su cuenta del Developer Portal.

### 2.4 Ajuste de tono en En Vivo (S2-F2)
- La Losa pasa de "Compra" a **"Opciones para tu próximo back"**.
- "Prioriza X ya mismo" pasa a "X es una buena respuesta si te preocupa Y".
- Mostrar 2 o 3 opciones cuando existan.

---

## 3. S2-F1 — LCU WebSocket

### 3.1 Conexión
- Archivo `server/src/connectors/lcuSocket.ts`, clase `LcuSocket extends EventEmitter`. Usa `ws`, que ya está instalado.
- URL `wss://127.0.0.1:{puerto}/`, subprotocolo `wamp`, cabecera `Authorization: Basic base64("riot:{password}")` y el agente HTTPS local existente. **Nunca** `NODE_TLS_REJECT_UNAUTHORIZED`.
- Suscripción: `[5, "<tema>"]`. Evento: `[8, "<tema>", { uri, eventType, data }]`. Ignorar mensajes vacíos o mal formados.

| Tema | Uso |
|---|---|
| `OnJsonApiEvent_lol-gameflow_v1_gameflow-phase` | Fase |
| `OnJsonApiEvent_lol-champ-select_v1_session` | Champ Select |
| `OnJsonApiEvent_lol-summoner_v1_current-summoner` | Cambio de cuenta |

No suscribirse a `OnJsonApiEvent` completo: trae chat y datos que Prio no necesita.

### 3.2 Ciclo de vida
```
SIN_LOCKFILE → CONECTANDO → SINCRONIZANDO → EN_VIVO
      ↑             └── fallo: 1, 2, 5, 10 s ──┘ │
      └──── lockfile desaparece ─────────────────┘
```
1. Sin lockfile: comprobar cada 2 s. No depender solo de `fs.watch`.
2. Al abrir: **suscribirse primero y después** hacer los GET iniciales. Así no se pierde un cambio intermedio. Si llega un evento de un recurso durante su GET, gana el evento.
3. Si cambian puerto o contraseña, cerrar y reconectar.
4. Un evento `Delete` de la sesión borra los datos de selección en curso, pero conserva el último Champ Select para el Plan (A3).
5. **Respaldo:** si el WebSocket no está en vivo, vuelve el sondeo REST de 2.5 s. Con él activo, una reconciliación REST cada 15 s.
6. Nunca escribir la contraseña del lockfile en logs, errores ni snapshot.

### 3.3 Estado y rendimiento
- Extraer la normalización de `pollLcu` a `normalizeChampSelect(session, config)`, función pura usada por REST y WebSocket.
- Agrupar emisiones a la interfaz con ventana de 50 ms. Objetivo: **menos de 250 ms** entre el evento del LCU y el envío al cliente, medido con un servidor falso.
- El servidor envía `timerEndsAt` (epoch ms) y la interfaz hace la cuenta atrás. El reloj no debe provocar un envío por segundo.
- `:2999` se consulta cada 1 s solo en `GameStart`, `InProgress` y `Reconnect`. Si el LCU no está conectado, cada 5 s. En otras fases no se consulta.
- `ClientPhase` añade `Reconnect`, `PreEndOfGame` y `TerminatedInError`. Una fase desconocida no debe romper la app.

### 3.4 Datos nuevos de Champ Select
```ts
// ChampSelectState
sessionKey: string;           // gameId si es > 0; si no, un UUID creado al entrar en ChampSelect
timerEndsAt?: number;
playerSpells: { d: number; f: number } | null;   // spell1Id = D, spell2Id = F
playerLock: { championId: number; locked: boolean };
```
`locked` es `true` solo si en `actions` hay una acción con `actorCellId === localPlayerCellId`, `type === 'pick'`, `completed === true` y `championId > 0`. Un campeón solo mostrado (`championPickIntent`) **no** cuenta.

### 3.5 Interfaz
- El indicador de conexión distingue "En vivo", "Conexión lenta" (respaldo REST) y "LoL cerrado".
- Tras fijar campeón, la Losa del Draft pasa de "Sugerencia 1" a **tu campeón fijado**, aunque no estuviera entre los 3 sugeridos. Hoy no hay forma de importar runas para un pick fuera de esa lista.

---

## 4. S2-F2 — Calculadora de Back exacta

### 4.1 Datos de ítems
`DDragonItemInfo` añade:
```ts
baseCost: number;        // gold.base = coste de combinar
from: number[];          // con repetidos: [1052, 1029, 1052]
into: number[];
maxStacks: number;       // stacks, por defecto 1
consumed: boolean;
```
- `DDragonCache` añade `schemaVersion: 2`. **Imprescindible:** `refreshDDragonCache` termina antes de descargar si el parche coincide; sin versión, los usuarios actuales nunca recibirían `from`.
- Una caché antigua se usa mientras se descarga la nueva. Sin red ni `from`, se muestra el precio completo con "sin descuento calculado".
- `normalizeItems` DEBE usar el coste total de DataDragon. No usar `price` de `:2999` para calcular: su significado no está verificado.
- Se comprobó que, en los 254 ítems comprables de la Grieta, la suma de componentes más `gold.base` coincide siempre con `gold.total`.

### 4.2 Algoritmo
Archivo nuevo `server/src/engines/purchaseEngine.ts`, funciones puras.

```ts
function quote(targetId, inventory: Map<number, number>): Quote {
  const inv = new Map(inventory);       // copia: cada unidad se gasta una sola vez
  const consumed: number[] = [];
  let credit = 0;
  let level = [...item(targetId).from];
  while (level.length) {                // por niveles: primero lo más completo
    const next: number[] = [];
    for (const id of level) {
      if ((inv.get(id) ?? 0) > 0) {
        inv.set(id, inv.get(id)! - 1);
        consumed.push(id);
        credit += item(id).cost;        // no bajar a sus componentes
      } else next.push(...item(id).from);
    }
    level = next;
  }
  return { fullCost: item(targetId).cost, credit, payNow: item(targetId).cost - credit, consumed, inventoryAfter: inv };
}
```
- `inventory` respeta `count` y repetidos. Hoy se usa un `Set`, que pierde los duplicados.
- `ownsOrUpgraded(id)`: verdadero si está en el inventario o si un ítem poseído lo contiene en su árbol `from`. Se usa **solo** para objetivos finales y botas, nunca para descartar un componente necesario para otro ítem.
- Protección contra ciclos: máximo 6 niveles.

**Casos obligatorios (parche 16.24.1)**

| Objetivo | Inventario | A pagar |
|---|---|---|
| Zhonya `3157` (3250) | vacío | 3250 |
| Zhonya | Guardabrazo `2420` | **1650** |
| Zhonya | 2 × `1052` + `1029` | **2150** |
| Zhonya | 1 × `1052` | **2850** |
| Eco de Luden `6655` (2750) | `3802` + `3145` | **450** |
| Rabadon `3089` (3500) | 1 × `1058` | **2300** |
| Botas del Hechicero `3020` (1100) | `1001` | **800** |

### 4.3 Compra compuesta
Las compras se simulan en orden sobre un estado `{ oro, inventario }`. Tras cada una se resta `payNow`, se quitan los consumidos y se añade el ítem.

1. **Objetivo** = siguiente ítem de la ruta que no se posea.
2. Si alcanza `payNow`, se propone completo.
3. Si no, recorrer su árbol y proponer el componente asequible de mayor valor que **siga faltando**. Repetir con el oro restante.
4. Generar hasta 3 planes y eliminar los duplicados: `spike` (avanzar tu ítem), `respuesta` (defensa, cortacuras o penetración, si aplica) y `flexible` (botas y visión).
5. `goldNeededForSpike = max(0, payNow − oro)`.

### 4.4 Espacios
- Hay 6 espacios. El amuleto no cuenta. `RawLiveItem` y `LiveItem` añaden `slot`; el índice exacto del amuleto es [VERIFICAR], así que también se detecta por ID (`3340`, `3363`, `3364`).
- Un ítem cabe si hay espacio libre, si consume un componente o si apila hasta `maxStacks`.
- Un plan que no cabe no se propone.
- Con 6 ítems finales, el estado es **"Build completa"**: sin compra ni oro faltante. No sugerir ventas en este sprint.
- Si algún campeón tiene reglas de espacio propias, no asumirlas. Anotar el caso en `HANDOFF.md`.

### 4.5 Contrato
```ts
interface RecommendedBuy {
  // existentes…  cost = precio completo
  payNow: number;
  discount: number;
  consumes: { itemId: number; name: string; iconUrl: string }[];
}
interface BackOption {
  id: 'spike' | 'respuesta' | 'flexible';
  label: string;
  buys: RecommendedBuy[];
  totalSpend: number;      // suma de payNow
  remainingGold: number;
}
// nextBack añade:
options: BackOption[];
buildComplete: boolean;
discountAvailable: boolean;
```
`recommendedBuys`, `totalSpend` y `remainingGold` se mantienen como copia de `options[0]` hasta migrar la interfaz.

**Interfaz:** precio a pagar grande; si hay descuento, debajo "3250 en total · ya tienes 1600". `adaptiveItemOrder` también muestra `payNow`.

---

## 5. S2-F3 — Importación en 1 clic

### 5.1 Experiencia
- Un botón principal en la Losa: **"Preparar partida"**. Importa lo que esté marcado: Runas, Hechizos y Tienda.
- Cada parte muestra su propio resultado: "Listo", "Sin cambios" o el error. **El fallo de una no detiene a las demás.**
- Antes de importar se ve qué se aplicará: runa clave, los dos hechizos con su tecla y los ítems principales.
- El clic sobre una sugerencia no fijada importa sus runas, como hoy. Hechizos y Tienda exigen campeón fijado.

### 5.2 Modo automático
- `autoImportOnLock`, **apagado por defecto**. Texto: "Al fijar tu campeón, Prio prepara runas, hechizos y tienda. Nunca elige ni banea por ti."
- Se dispara en el paso de `locked: false` a `true`, una sola vez por `sessionKey + championId`.
- Si Prio se abre con el campeón ya fijado, no se dispara. Muestra el botón.
- Si cambias de campeón por intercambio, se prepara de nuevo con el nuevo campeón.
- **Respeto a lo manual:** si tras importar cambias runas o hechizos en LoL, Prio no los vuelve a tocar en esa sesión, salvo que pulses el botón.
- En Demo no se escribe nada en LoL, aunque el cliente esté abierto. Esto cambia el comportamiento actual, que en Demo importa las runas si el cliente está conectado.

### 5.3 Hechizos de invocador
Preferencia `flashKey: 'D' | 'F' | null`. Con `null` no se importan hechizos y se pregunta la primera vez: "¿En qué tecla usas Destello?". No suponer una respuesta.

**Elección de la pareja**, en orden:
1. La que guardaste para ese campeón y rol.
2. La predeterminada del rol, editable en Ajustes.

| Rol | Predeterminada | Alternativa visible |
|---|---|---|
| Top | Destello `4` + Teleportación `12` | Ignición `14` |
| Jungla | Destello `4` + Castigo `11` | Fantasma `6` + Castigo |
| Mid | Destello `4` + Ignición `14` | Teleportación `12` |
| ADC | Destello `4` + Barrera `21` | Curación `7` |
| Support | Destello `4` + Ignición `14` | Extenuación `3` |

Son valores iniciales razonables, **no estadísticas**: la interfaz no debe llamarlos "los mejores".

**Colocación** (`resolveSpells`, función pura):
- Con Destello: va a `flashKey` y el otro hechizo a la tecla restante.
- Sin Destello: conservar la tecla de cualquier hechizo que ya esté puesto; el otro ocupa la libre.
- Si la pareja ya es correcta, no escribir: "Sin cambios".

**Validación:** IDs distintos, disponibles en modo `CLASSIC` según `summoner.json` y con nivel suficiente. En jungla, avisar si falta Castigo. Fuera de la Grieta (`mapId` distinto de 11, leído de `/lol-gameflow/v1/session`), no importar hechizos ni tienda.

**Escritura:** `PATCH my-selection` con `{ spell1Id, spell2Id }`, donde 1 = D y 2 = F [VERIFICAR]. Después, leer la sesión y confirmar. Si el tiempo terminó, avisar: "Champ Select ya cerró; cámbialos a mano la próxima vez."

### 5.4 Sets de ítems en la tienda
El `PUT` **reemplaza la lista completa** de sets del usuario. Este usuario ya tiene 9 guardados: un error aquí los borraría todos.

**Procedimiento obligatorio**
1. Obtener `summonerId` del LCU y hacer `GET .../sets`.
2. Validar la respuesta: `itemSets` es un array y existen `accountId` y `timestamp`. Si no, **abortar sin escribir**.
3. Guardar copia en `data/backups/item-sets-<hash>-<fecha>.json`. Conservar las 5 últimas y **siempre** la primera.
4. Fusionar: conservar intactos y en orden todos los sets ajenos, incluidos sus campos desconocidos. Quitar únicamente el que tenga el `uid` guardado por Prio **y** un título que empiece por `Prio - `. Añadir el nuevo.
5. Comprobar antes de enviar que cada `uid` ajeno sigue presente e idéntico.
6. `PUT` del objeto completo y nuevo `GET` para confirmar.
7. Si falta algún set ajeno, restaurar la copia una vez y avisar con error.
8. Operaciones en cola, nunca dos a la vez.

No escribir archivos dentro de la carpeta de LoL. En Ajustes, añadir "Restaurar mis sets de ítems" y "Quitar el set de Prio".

**Formato** (campos confirmados en el esquema del LCU y en el `ItemSets.json` local):
```json
{
  "uid": "<uuid de Prio>", "title": "Prio - Ahri vs Zed",
  "type": "custom", "mode": "any", "map": "any", "startedFrom": "blank", "sortrank": 0,
  "associatedChampions": [103], "associatedMaps": [11], "preferredItemSlots": [],
  "blocks": [{ "type": "Salida", "hideIfSummonerSpell": "", "showIfSummonerSpell": "",
               "items": [{ "id": "1056", "count": 1 }, { "id": "2003", "count": 2 }] }]
}
```
Los `id` son texto. El valor de `map` es [VERIFICAR]: el set local del usuario lo tiene vacío. El `uid` de Prio se guarda en el perfil de la cuenta.

**Bloques**, en este orden; se omiten los vacíos:
1. **Salida** — por rol y arquetipo.
2. **Primer back** — componentes del primer ítem.
3. **Tu núcleo** — `coreItems` de la variante activa.
4. **Botas: elige según la partida** — las del campeón, `3047` y `3111`.
5. **Si te castiga su AD** / **Si te castiga su AP** — `armorDefItem` / `mrDefItem` y componentes.
6. **Contra curación** — solo con al menos un campeón `heavyHeal` visible.
7. **Contra tanques** — solo con `penItem > 0`.
8. **Visión y consumibles** — `2055` y `2003`.

El orden de 5, 6 y 7 depende de la composición enemiga visible. El título nombra al rival solo si está confirmado; si no, usa "vs AD", "vs AP" o "vs mixto". Todos los ítems DEBEN ser comprables en la Grieta.

**Salida** (IDs confirmados en 16.24.1)

| Caso | Ítems |
|---|---|
| Mago | `1056` + 2 × `2003` |
| Tirador, asesino o luchador AD | `1055` + `2003` |
| Tanque de línea | `1054` + `2003` |
| Jungla | `1101`, `1102`, `1103` para elegir uno + `2003` |
| Support | `3865` + 2 × `2003` |

**Actualización:** escribir al fijar campeón. Si la composición enemiga cambia después, reescribir solo si cambia el contenido, con 1 s de espera, y una última vez en `FINALIZATION`. No escribir con la partida iniciada. Solo se reescribe si el set ya fue importado en esa sesión. [VERIFICAR] que la partida carga el último cambio.

### 5.5 Configuración y API
```ts
// UserConfig
flashKey: 'D' | 'F' | null;                       // null
autoImportOnLock: boolean;                        // false
importParts: { runes: boolean; spells: boolean; itemSet: boolean };   // true, true, true
spellsByRole: Record<Role, [number, number]>;
spellsByChampion: Record<string, [number, number]>;  // "103:MIDDLE"
```
Añadir todos a `sanitizeConfigUpdate` con validación estricta.

| Ruta | Cuerpo | Respuesta |
|---|---|---|
| `GET /api/loadout/preview` | — | `LoadoutPreview` |
| `POST /api/loadout/import` | `{ parts?: ('runes'\|'spells'\|'itemSet')[] }` | `{ ok, results: PartResult[] }` |
| `POST /api/item-sets/restore` | — | `{ ok, message }` |
| `DELETE /api/item-sets/prio` | — | `{ ok, message }` |

`PartResult = { part, status: 'applied' | 'unchanged' | 'skipped' | 'error', code?, message }`. El servidor calcula el contenido; **el cliente no envía ítems, hechizos ni nombres**. Códigos nuevos: `NOT_IN_CHAMP_SELECT`, `NOT_LOCKED`, `UNSUPPORTED_MAP`, `FLASH_KEY_REQUIRED`, `ITEM_SETS_UNSAFE`.

El snapshot añade `loadout: { sessionKey, championId, results, auto } | null`.

---

## 6. S2-F4 — App de escritorio con Electron

### 6.1 Estructura
```
desktop/
  package.json            electron, electron-builder, esbuild
  src/main.ts             ventana, bandeja, ciclo de vida
  src/serverHost.ts       arranca el servidor en utilityProcess
  src/overlay.ts          ventana del overlay (S2-F5)
  src/preload.cts         puente mínimo
  electron-builder.yml
```
- Versión de referencia consultada: Electron `45.8.3` y electron-builder `26.18.0`. Fijar versiones exactas.
- Sin módulos nativos.
- La web local sigue funcionando sin Electron, para desarrollo.

### 6.2 Servidor
- Separar `index.ts`: `createPrioServer(options)` devuelve `{ start, stop }`; el arranque directo queda en un archivo aparte. Importar el módulo ya no debe abrir el puerto.
- `stop()` cierra temporizadores, `LcuSocket`, WebSockets y HTTP.
- Electron ejecuta el servidor, empaquetado en un archivo con esbuild, dentro de `utilityProcess`. Si se cae, se reinicia hasta 3 veces en 1 minuto.
- Variables: `PRIO_DATA_DIR = app.getPath('userData')/data` y `PRIO_CLIENT_DIR` = interfaz empaquetada. En desarrollo, `PRIO_DATA_DIR` apunta a `<raíz>/data`.
- Primera apertura instalada: si no hay datos, ofrecer "Importar datos de una carpeta anterior". **Copia, nunca mueve.**
- Puerto fijo `4747`, porque la lista de orígenes permitidos depende de él. Si está ocupado, consultar `/api/health`:
  - Si responde `service: 'prio'` con la misma versión, reutilizarlo.
  - Si no, mostrar "Otro programa usa el puerto 4747" y salir sin cerrar procesos ajenos. `/api/health` añade `version`.

### 6.3 Ventana y seguridad
- 1100 × 760, mínimo 420 × 600, fondo `#101314`, sin menú. Recuerda tamaño y posición, y comprueba que sigan dentro de una pantalla.
- `requestSingleInstanceLock`: la segunda apertura enfoca la primera.
- Cerrar minimiza a la bandeja, con aviso la primera vez. Menú: Abrir, Mostrar overlay, Salir. "Salir" cierra todo.
- "Iniciar con Windows": opcional y apagado.
- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`.
- Navegación limitada a `http://127.0.0.1:4747`. Los enlaces `https` se abren en el navegador; todo lo demás se bloquea. Denegar permisos de cámara, micrófono y ubicación.
- El preload expone solo funciones concretas, nunca `ipcRenderer`. El proceso principal valida emisor y argumentos.
- CSP: scripts propios, imágenes propias y de `ddragon.leagueoflegends.com`, conexiones a `127.0.0.1:4747`.
- La app corre **sin permisos de administrador**.

### 6.4 Instalador
- NSIS por usuario, x64, accesos en Escritorio e Inicio. Desinstalar conserva los datos, salvo que el usuario marque borrarlos.
- `npm.cmd run desktop:dev` y `npm.cmd run desktop:build`. El resultado va a `desktop/release/`, añadido a `.gitignore`.
- El paquete DEBE excluir `data/`, `.env*`, tests y mapas de código. Un script revisa el contenido y falla si aparece `config.json` o una cadena `RGAPI-`.
- `start-prio.bat` pasa a recompilar cuando las fuentes sean más nuevas que `dist` y abrir Electron. Mantiene el navegador como respaldo.
- Sin firma de código, Windows puede mostrar "Windows protegió su PC". Es esperable en pruebas; firmar es requisito del lanzamiento público.

**Sobre "ultraligera":** Electron incluye su propio navegador, así que la app pesará bastante más que la web actual. Se mide y se anota en `HANDOFF.md` el tamaño del instalador, la memoria y la CPU en reposo y en partida. Objetivos: CPU media menor al 1 % en partida y memoria total menor a 350 MB. Si se incumplen, se informa; no se ocultan.

---

## 7. S2-F5 — Mini-Overlay

### 7.1 Requisito de pantalla
- LoL DEBE estar en modo **Sin bordes**. El `game.cfg` de este usuario tiene `WindowMode=0`, que corresponde a **Pantalla completa**: así el overlay no se verá.
- Prio **no modifica** `game.cfg`. Lo lee y, si no es `2`, muestra: "Para ver el overlay, en LoL ve a Ajustes → Video → Modo de ventana → Sin bordes."
- Sin inyección, sin enganches a DirectX y sin leer la pantalla. Es una ventana normal de Windows encima de otra.

### 7.2 Ventana
```ts
new BrowserWindow({
  width: 320, height: 148, frame: false, transparent: true, resizable: false,
  focusable: false, skipTaskbar: true, show: false, hasShadow: false,
  webPreferences: { preload, contextIsolation: true, sandbox: true, nodeIntegration: false },
});
overlay.setAlwaysOnTop(true, 'screen-saver');
overlay.setIgnoreMouseEvents(true);     // sin forward: nunca captura el ratón
overlay.showInactive();                 // nunca show() ni focus()
```
- Carga `/?view=overlay`. `main.tsx` monta `OverlayView` con fondo transparente en `html` y `body`; la regla global actual los pinta de `#101314`.
- Usa el mismo WebSocket. No abre otro sondeo ni recibe datos que no muestra.
- **Mover:** desde Ajustes, "Colocar overlay" lo vuelve interactivo durante la colocación. Bloqueado si la fase es `InProgress`. Se guarda por monitor.
- Posición inicial: borde izquierdo, centrado en vertical. No debe cubrir minimapa, barra de habilidades, tienda, chat ni marcador; se comprueba con capturas en 1920 × 1080.

### 7.3 Contenido

**Nivel 1 — Plan (por defecto).** Solo información fijada antes de empezar la partida:
- Tu campeón y rival, si está confirmado.
- Una frase del plan de línea.
- Núcleo de 3 ítems y una alternativa situacional.
- Tu misión, sin progreso en vivo.

**Nivel 2 — Mi próximo back (apagado por defecto).** Solo oro propio, componentes ya comprados y hasta 2 opciones con `payNow`. Se activa en Ajustes con el aviso: "Usa datos de tu partida en vivo. Está pendiente de confirmar con Riot." Una constante `OVERLAY_LIVE_ALLOWED` permite retirarlo en la versión pública sin rehacer nada.

**Nunca en el overlay:** amenazas, KDA o ítems enemigos, temporizadores, definitivas, hechizos enemigos, posiciones, winrates, avisos de gank ni publicidad.

### 7.4 Diseño "Prioridad Uno"
- Una sola Losa `#E9EEEC` de hasta 56 px de alto con lo esencial. Debajo, telemetría sobre `#101314` al 82 %.
- Radio 0, sin sombras, brillos ni splash. Sofia Sans local; mínimo 13 px, título de 22 px en Extra Condensed.
- Sin animaciones salvo una transición de opacidad de 120 ms, desactivada con `prefers-reduced-motion`.
- Sin sonidos ni avisos emergentes. El contenido cambia como máximo una vez cada 2 s.
- Opacidad ajustable entre 60 % y 100 %.

### 7.5 Cuándo aparece
| Momento | Overlay |
|---|---|
| Fuera de partida | Oculto |
| Pantalla de carga hasta el minuto 1:30 | Visible en Nivel 1 |
| Después de 1:30 | Se oculta solo |
| Alt+P | Alterna y manda sobre lo automático hasta el final de la partida |
| Fin de partida o LoL cerrado | Oculto |

"Overlay activado" viene **apagado** y se ofrece una vez, tras la primera partida.

**Limitación aceptada:** sin módulos nativos, Prio no sabe si LoL está en primer plano. Si sales con Alt+Tab, el overlay visible sigue encima del escritorio hasta pulsar Alt+P.

### 7.6 Atajo Alt+P
- `globalShortcut.register('Alt+P', …)`, registrado **solo** con el overlay activado y en fase de partida. Se libera al terminar.
- `P` abre la tienda en LoL (`evtOpenShop=[p]` en el `input.ini` del usuario). [VERIFICAR] que Alt+P no la abre también. **Si la abre, la fase no se aprueba con Alt+P por defecto**: usar `Alt+Z`, previa comprobación, y anotarlo.
- El atajo es configurable: un modificador obligatorio más una tecla. Rechazar los que LoL ya usa con Alt: `Q W E R D F V` y `1–7`.
- Si `register` devuelve `false`, avisar: "Otra aplicación usa ese atajo. Elige otro."
- Prio nunca envía teclas ni clics al juego.

### 7.7 Configuración
```ts
overlay: {
  enabled: boolean;            // false
  liveBack: boolean;           // false
  hotkey: string;              // "Alt+P"
  opacity: number;             // 0.6..1, por defecto 0.92
  positions: Record<string, { x: number; y: number }>;   // por id de monitor
}
```

---

## 8. Verificación

### 8.1 Tests automáticos (Vitest, sin LoL y sin red)
- **F0:** A1–A12, cada uno con un test que falle en `746d432`. Rival con cero, uno y dos candidatos.
- **WebSocket**, con servidor local falso: suscripción antes del GET; evento durante el GET; reconexión con otra contraseña; JSON roto; paso a REST y vuelta; latencia; contraseña ausente en logs y snapshot.
- **Compras:** la tabla de 4.2; duplicados; ningún componente usado dos veces; `payNow` nunca negativo; botas mejoradas; 6 espacios; build completa; caché sin `schemaVersion`. Propiedad: `payNow + crédito = fullCost` en los 254 ítems.
- **Fijado:** mostrar un campeón no importa; fijarlo importa una vez; eventos repetidos no repiten; un cambio manual se respeta.
- **Hechizos:** Destello en D y F para los 5 roles; sin Destello; `flashKey: null`; el cuerpo contiene solo dos campos.
- **Sets:** 9 ajenos quedan idénticos; campos desconocidos conservados; GET inválido produce **cero** PUT; pérdida detectada produce restauración; doble importación deja un solo set de Prio; un set ajeno titulado `Prio - x` no se borra.
- **Permisos:** los de 2.2.
- **Los 39 tests actuales siguen en verde.** Si uno cambia por un bug corregido, se explica en el commit.

### 8.2 Comandos
```bat
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run desktop:build
```

### 8.3 Comprobación en LoL real
Primero en **Herramienta de Práctica** o partida personalizada. Antes de probar la tienda, copiar a mano `Config\ItemSets.json`.

| # | Prueba | Resultado esperado |
|---|---|---|
| 1 | Cerrar y abrir LoL con Prio abierto | Se reconecta solo |
| 2 | Cambiar el campeón mostrado | Prio cambia al instante; no importa nada |
| 3 | Fijar campeón y pulsar "Preparar partida" | Runas y hechizos correctos; Destello en tu tecla |
| 4 | Abrir la tienda en partida | Aparece "Prio - …" |
| 5 | Revisar los sets en el cliente | Los 9 anteriores siguen iguales |
| 6 | Comprar un componente | El precio de Prio coincide **exactamente** con la tienda |
| 7 | Overlay en Sin bordes | Los clics llegan al juego y LoL no pierde el foco |
| 8 | Alt+P 10 veces | Alterna siempre; la tienda no se abre |
| 9 | Partida completa contra bots | Sin caída visible de FPS; medir con y sin overlay |

Los estados que solo existen en Draft (roles enemigos, intercambios) se comprueban en una partida normal, no clasificatoria.

### 8.4 Prueba del usuario
1. Abre Prio desde el icono. No debe abrirse el navegador.
2. En Ajustes, elige si usas Destello en D o en F.
3. Pon LoL en "Sin bordes".
4. Entra a la Herramienta de Práctica, elige campeón y pulsa "Preparar partida".
5. Mira tus runas, tus hechizos y la tienda.
6. Pulsa Alt+P para mostrar u ocultar el panel.

### 8.5 Terminado
Cada fase se cierra con comandos en verde, sus puntos [VERIFICAR] resueltos y anotados, `HANDOFF.md` actualizado y un commit. Si el usuario no está disponible para probar en LoL, la fase queda como **"pendiente de prueba real"**, no como terminada.

---

## 9. Riesgos

| Riesgo | Respuesta |
|---|---|
| Riot rechaza funciones en vivo | Se pueden apagar sin tocar el resto; preguntar antes de lanzar (2.3) |
| Un parche cambia el LCU, que no tiene soporte oficial | Validar cada respuesta, respaldo REST y mensajes claros |
| Pérdida de sets del usuario | Copia, fusión comprobada, relectura y restauración (5.4) |
| Vanguard y el overlay | Sin memoria ni inyección. No hay garantía escrita de Riot para esta app; probar primero en práctica |
| Más consumo por Electron | Medir y publicar los datos; overlay destruido fuera de partida |
| Builds curadas desactualizadas | El set ofrece alternativas y no las presenta como estadística |

## 10. Decisiones que el usuario puede cambiar

| Decisión | Elegido | Motivo |
|---|---|---|
| Importar al fijar campeón | Apagado al inicio | El usuario debe autorizar cambios en su cliente |
| Tecla de Destello | Se pregunta | Equivocarse arruina una partida |
| Datos en vivo en el overlay | Apagados | Es la zona más dudosa ante Riot |
| Overlay tras 1:30 | Se oculta solo | No molestar |
| Sets de Prio | Uno solo, reemplazable | No llenar la tienda |
| Auto-Accept | Descartado | Actúa en nombre del jugador |
