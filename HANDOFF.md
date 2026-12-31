# HANDOFF.md — Libreta de relevo (Antigravity ⇄ Claude Code)

> Última actualización: **2026-12-31** por **Antigravity**

## Sprint 15 — **COMPLETO** (Instalador Hextech 1-Clic + Splash Screen SSS Animada + Compra Directa en `Prio+` · Edición 2027)
- **Instalador Windows Hextech 1-clic (`desktop/electron-builder.yml`, `desktop/build/installer.nsh`, `desktop/assets/installerSidebar.bmp`, `desktop/assets/installerHeader.bmp`):**
  - Arte 24-bit BMP Hextech obsidiana generado con emblema PRIO, **`EDICIÓN 2027`**, **`0% ADS · 173 PRO`** y barra cian→oro.
  - `oneClick: true` + `runAfterFinish: true` (adiós al viejo asistente gris `< Atrás | Siguiente >`).
- **Splash Screen SSS sin bordes animada (`desktop/assets/splash.html`, `desktop/src/main.ts`):** ventana `560×330` oscura con fondo Hextech, emblema pulsante, partículas 60fps y barra energética cian→oro que aparece al instante mientras inicia el servidor local y se cierra suavemente en `ready-to-show`.
- **Compra Directa dentro de `Prio+` (`server/src/index.ts`, `client/src/components/PrioPlusView.tsx`):**
  - Proxy local `GET /api/cloud/site-config` conectado a Railway.
  - Botones de compra en las 3 tarjetas (**`$1.99/mes`**, **`$14.99/año`**, **`$19 Fundador`**) + tira de métodos globales (**Visa · Mastercard · Apple Pay · Google Pay · PayPal** vía Lemon Squeezy).
  - Si los links de Lemon Squeezy están activos en Railway abre el checkout directo; si aún no están configurados abre un modal frosted glass dentro de la app con guía de 3 pasos, link al portal oficial y salto rápido a activar clave.
- **Verificación:** `typecheck` + `desktop:typecheck` 0 errores · `219/219` tests · `desktop:build` (`Prio Setup 0.1.0.exe`, `verify-pack.mjs` OK).

## Sprint 14 — **COMPLETO** (Motor de Fondos Vivos 60fps + Auto-Pausa en Partida + Pase 3D `Prio+` + Licencias Lemon Squeezy)
- **Motor de Fondos Vivos SSS (`client/src/components/AmbientBackdrop.tsx`):** Canvas 60fps ultraligero con chispas Hextech y fuegos artificiales discretos en márgenes (ventana Año Nuevo dic 28 – ene 3). **Auto-pausa automática al entrar en partida (`0 FPS` de impacto)**, en `document.hidden` y con `prefers-reduced-motion`.
- **5 Temas Vivos SSS (`shared/types.ts`, `server/src/config.ts`, `server/src/security.ts`, `PrioPlusView.tsx`):** `Hextech Obsidiana`, `Noxus Carmesí`, `Arcane Piltover`, `Vacío Púrpura` y `Jonia Esmeralda`, con toggles en vivo (`Partículas 60fps` y `Evento de temporada`) y cuenta regresiva de Año Nuevo en `StatusBar.tsx`.
- **Pase 3D Ondeante `PRIO+ PASS` + Precios anti-Blitz (`PrioPlusView.tsx` + web `#precios`):**
  - **Prio Gratis (\$0):** 173/173 Builds Pro/OTP libres (lo que Blitz cobra \$3.99/mes).
  - **Prio+ Mensual (\$1.99/mes)** · **Anual (\$1.25/mes · \$14.99/año)** · **Pase Fundador (\$19 pago único)**.
- **Licencias globales Lemon Squeezy en vivo (`cloud-meta-worker/index.mjs`, `server/src/index.ts`):**
  - Railway `POST /api/license/verify` conectado en vivo a `https://api.lemonsqueezy.com/v1/licenses/validate` + soporte `PRIO_FOUNDER_KEYS` y checkout URLs en `/api/site-config.json`.
  - Cliente local: `POST /api/license/activate` y `POST /api/license/deactivate` (con protección en `security.ts` contra manipulación directa de `license` en `/api/config`).
- **Web oficial actualizada en vivo:** `https://cloud-meta-worker-production.up.railway.app/#precios` (Canvas 60fps + Pase 3D + 3 planes + hooks de checkout).
- **Verificación:** `typecheck` + `desktop:typecheck` 0 errores · `219/219` tests (`sprint14-living-plus.test.ts` 2/2 + `s2-f1.test.ts` 11/11 en solitario) · Railway `/api/license/verify` verificado `HTTP 200` · instalador `Prio Setup 0.1.0.exe`.

## Sprint 13 — **COMPLETO** (Web Oficial SSS de Prio + Portal de Noticias LoL en Vivo · **\$0 Extra en Railway**)
- **URL pública en vivo:** `https://cloud-meta-worker-production.up.railway.app`
- **Portal de Noticias diario (`GET /api/news.json`):** agrega noticias reales de **League of Legends** en español (notas de parche, esports, meta y novedades) con clasificación automática y splash arts de Data Dragon.
- **Data Dragon vivo + `by-puuid` Scout (`cloud-meta-worker/index.mjs`):** enriquece `/tier-list.json` y `/pro-builds.json` con `championKey`, `championName` e `iconUrl` oficiales, actualiza `/api/scout` a `league/v4/entries/by-puuid`, y añade `/riot.txt` (`RIOT_VERIFY_TOKEN`) y `/api/site-config.json` (`PRIO_DOWNLOAD_URL`).
- **Landing Page SSS (`cloud-meta-worker/public/`):** `index.html`, `styles.css`, `app.js`, `prio-sss-backdrop.jpg`, `icon.png` — diseño frosted glass Hextech Cyber-Obsidian, Tier List interactivo, feed de partidas Challenger reales, comparativa, tarjeta de descarga y disclaimer oficial de Riot Games.
- **Verificación:** **6/6 PASS** en navegador real (`1440×900`, `100/100` imágenes cargadas, `50/50` requests HTTP OK, `0` errores de consola). Limpieza de `&nbsp;` en RSS aplicada.

## Sprint 12 — **COMPLETO** (Prio Cloud 24/7 en Railway + Conexión Real del Cliente)
- **Servicio desplegado en vivo en Railway (Plan Hobby \$5/mes):**
  - **Proyecto:** `prio-cloud-meta` (`d4206ad5-c20e-41a9-8aca-e1297a5150f2`)
  - **Servicio:** `cloud-meta-worker` (`7b8534d7-a8f7-4760-9ef1-c7edb7aead29`)
  - **Entorno:** `production` (`98e76744-c96e-4222-8fa5-b5ea68678dd5`)
  - **URL pública HTTPS:** `https://cloud-meta-worker-production.up.railway.app` (`HTTP 200` verificado en `/health`, `/pro-builds.json`, `/tier-list.json` y `/api/scout`)
  - **Dashboard:** `https://railway.com/project/d4206ad5-c20e-41a9-8aca-e1297a5150f2/service/7b8534d7-a8f7-4760-9ef1-c7edb7aead29`
- **Integración automática en el cliente (`0` API keys para jugadores):**
  - `server/src/services/cloudMetaClient.ts`: `DEFAULT_PRIO_CLOUD_URL` apuntando a Railway, `syncCloudTierStats()`, `scoutPlayersViaCloud()` con caché de 5 min y fallback silencioso offline.
  - `server/src/services/proSyncService.ts`: normalizador de registros compactos de Cloud Worker v2 a `LiveProMatchBuild` con `runePage` de 9 perks (`Prio - ...`) y auto-sync silencioso al arrancar.
  - `server/src/engines/tierListEngine.ts` + `client/src/components/TierListView.tsx`: muestra `WR%` real cuando Cloud tiene muestras.
  - Nuevas rutas locales: `GET /api/cloud/status` y `GET /api/cloud/scout`.
- **Único paso pendiente del usuario:** abrir el Dashboard de Railway → pestaña **Variables** → añadir `RIOT_API_KEY` (usando `docs/RIOT_COMPLIANCE.md` para pedir la Production Key gratuita a Riot). En cuanto la agregue, Railway se redespliega solo y todos los clientes de Prio reciben builds Pro reales, Tier List con WR% real y Scouting 9 jugadores en vivo.
- **Verificación:** `typecheck` + `desktop:typecheck` 0 errores · `sprint12-cloud.test.ts` 4/4 · suite completa + `desktop:build` (`Prio Setup 0.1.0.exe`).

## Sprint 11 — **COMPLETO** (Super-Pack Local + Cloud Meta Worker v2)
- **Activador 1-clic de Sin Bordes (`server/src/connectors/gameCfg.ts`, `App.tsx`, `SettingsModal.tsx`):** `enableLolBorderlessMode` respalda `Config/game.cfg.prio-backup` (una sola vez, nunca sobrescribe), cambia `WindowMode=2` de forma atómica (`POST /api/system/enable-borderless`, rechazando con `409` si hay partida en vivo).
- **Timers legales de Objetivos Épicos + Tracker clicable de Hechizos Enemigos (`server/src/engines/epicTimersEngine.ts`, `LiveCoachView.tsx`, `TabHudView.tsx`, `MobileDeckView.tsx`):**
  - `Dragón / Anciano`, `Larvas`, `Heraldo`, `Barón` desde `:2999`.
  - Botones `F / TP / IG` por enemigo (`POST` / `DELETE /api/live/spell-timer`) + **`Copiar al chat`**, tira compacta dentro de la columna lateral izquierda de `TabHudView`, y botones de 1 toque + alerta `ReadyCheck` con vibración en **Android QR (`MobileDeckView`)**.
  - **0 palabras prohibidas** y `lcuWrite.ts` 100% intacto (sin riesgo con Riot Vanguard).
- **Modos ARAM y Arena 2v2v2v2 para los 173/173 campeones (`server/src/engines/gameModesEngine.ts`, `GameModesCockpit.tsx`, `DraftView.tsx`):**
  - Selector **`Grieta | ARAM | Arena`** en `Draft` (tanto en Explorador como en Champ Select/Demo).
  - **ARAM:** `GET /api/modes/aram/:ref` — Bola de Nieve / hechizos (`D`/`F`), runas importables (`Prio - ARAM ...`), build completa y 3 tips.
  - **Arena:** `GET /api/modes/arena/:ref` — 6 Aumentos (`S+/S/A`, `Prismático/Oro/Plata`), 3 ítems Prismáticos, 3 mejores dúos con retrato y 3 tips.
- **Cloud Meta Worker v2 (`cloud-meta-worker/index.mjs`):** compresión **gzip**, endpoint **`/tier-list.json`** (WR%/PR% real de Challenger) y **`/api/scout`** (caché 5 min) listos para desplegar en **Railway Hobby (\$5/mes)** junto a `espacio-historico-app` (proyección combinada ~\$1.60–\$2.40/mes).
- **Verificación:** `typecheck` + `desktop:typecheck` 0 errores · **`213/213` tests** (`sprint11-superpack.test.ts` 5/5 + `s2-f1.test.ts` 11/11 en solitario) · QA visual en navegador (`PORT=4749`, 5/5 PASS, 0 errores de consola, `tab-hud` centro y base 100% libres) · instalador **`Prio Setup 0.1.0.exe`**.

## Rediseño Visual **SUPERIOR SSS** + **Stitch Design Studio** — **COMPLETO**
- **Stitch Design Studio (en vivo en chat):** proyecto **`Prio — SSS Hextech Masterpiece`** (`https://stitch.google.com/projects/16358048322474268358`) con `DESIGN.md` y 2 pantallas bandera `1440×900` (`Prio SSS — Draft & Pro Builds Cockpit` y `Prio SSS — Centro Táctico En Vivo`).
- **Fondo Hextech Obsidiana a medida:** `client/public/prio-sss-backdrop.jpg` (generado en 16:9: anillos de astrolabio Hextech en latón dorado, energía cian/zafiro y centro obsidiana limpio para cristal esmerilado).
- **Motor Visual SSS (`client/src/`):**
  - `AmbientBackdrop.tsx`: fondo vivo de pantalla completa que alterna entre el wallpaper Hextech obsidiana (`Perfil`, `Solo Q`, `Tier List`) y splash art oficial del campeón con crossfade y aura volumétrica reactiva al rol (`Draft`, `Plan`, `En Vivo`, `Autopsia`), normalizando nombres especiales de Data Dragon (`Wukong`, `Fiddlesticks`, `Kai'Sa`, etc.). **Nunca** se monta en rutas de overlay (`/?view=overlay`, `/?view=tab-hud` siguen 100% transparentes).
  - `CommandPalette.tsx` + `StatusBar.tsx`: buscador global tipo Spotlight **`Ctrl+K`** (píldora siempre visible en la barra superior, incluso en Demo) para saltar en 1 tecla a cualquiera de los 173 campeones, roles, Modo Zen o Ajustes QR. Corregido parsing de array directo de `GET /api/champions` (1 única petición HTTP 200, sin bucle).
  - `index.css` + `PrioritySlab.tsx` + `ProBuildsCockpit.tsx` + `GpiHexagonCard.tsx` + `TierListView.tsx` + `App.tsx`: cristal esmerilado real (`backdrop-filter: blur(18px..22px) saturate(140%)`), bordes especulares, navegación superior con iconos `lucide-react`, banner compacto **SSS Champion Hero Strip** sobre el cockpit de builds, efecto shimmer metálico en CTAs, degradado cian→oro en el hexágono GPI y brillo sutil en tiers `S+ / S`.
- **Verificación:** `typecheck` + `desktop:typecheck` 0 errores · **`208/208` tests pasando** (24 archivos) · QA visual en navegador (`PORT=4749`, 2 pasadas, 0 errores de consola, 1 petición `GET /api/champions`, transparencia intacta en overlays) · instalador **`Prio Setup 0.1.0.exe`**.

## Estado actual: **Sprint 2 COMPLETO + Overlay Pro & Tienda 1-clic** sobre `SPRINT_2_SPEC.md`
- **Carpeta:** `C:\Users\PC\Desktop\Proyecto Prio`
- **Instalador Windows final:** `desktop\release\Prio Setup 0.1.0.exe` (NSIS x64 por usuario, sin firma de código en pruebas)
- **App portable:** `desktop\release\win-unpacked\Prio.exe`
- **Documento para Riot Games:** `docs\RIOT_COMPLIANCE.md`
- **Estado de checks:**
  - `npm.cmd run typecheck` + `npm.cmd run desktop:typecheck` → OK (0 errores en servidor, cliente y escritorio)
  - `npm.cmd test` → **96/96 tests en verde** (`vitest`: 8 F0 + 9 F1 + 10 F2 + 5 F3 + 7 engines + 15 S2-F0 + 11 S2-F1 + 9 S2-F2 + 11 S2-F3 + 3 S2-F4 + 8 S2-F5)
  - `npm.cmd run build` → OK (`client/dist/` + `server/dist/`)
  - `npm.cmd run desktop:build` → OK (`desktop/release/Prio Setup 0.1.0.exe`, `verify-pack.mjs` OK sin `config.json`, `.env`, `.map`, tests ni `RGAPI-`)
- **Parche DataDragon activo:** `16.24.1` (`schemaVersion: 2`, `championFull.json` + `item.json`)

## Master Suite v2 — **COMPLETO (Sprints 8 + 9 + 10 + Rastreo Pro en Tiempo Real)**
- **Rastreo Pro Real (`server/src/services/proSyncService.ts`):** integración oficial con **Riot Challenger-V4 + Match-V5** (`POST /api/pro-builds/sync`) y soporte **`PRIO_META_FEED_URL`** (Cloud Feed comercial sin API Key por usuario). Cachea partidas reales en `data/live-pro-builds.json` con runas exactas de 9 perks, ítems completados, botas, KDA, rival y badge **`EN VIVO`**.
- **Roster Pro/OTP expandido (`proBuildsEngine.ts`):** 4 Pros/OTPs reales en **Aatrox** (`Zeus`, `Naayil`, `Bin`, `Kiin`), **Teemo** (`iPav`, `Alan234`, `Manco1`, `Broxah`), **Darius** (`Dariking`, `Bin`, `RaiderGO`, `Adam`), mínimo **3 builds Pro/OTP en los 173/173 campeones**, y enlaces en vivo a **DPM.lol**, **Onetricks.gg**, **DeepLOL** y **LoLalytics**.
- **Sprint 8 (iTero + Porofessor Anti-Tilt):**
  - `draftWinProbEngine.ts`: barra viva **`Tu equipo X% vs Y% Rival`** + factores + botón **`Copiar para chat`** en `DraftView.tsx`.
  - `gameplanEngine.ts` + `GameplanView.tsx`: **`tacticalTags`** de color en el Scouting 5v5 respetando **Modo Zen** (0 etiquetas negativas en aliados).
- **Sprint 9 (GPI + Tier List 173 + Benchmarks):**
  - `gpiEngine.ts` + `GpiHexagonCard.tsx`: radar SVG hexagonal de 6 ejes en `Perfil`.
  - `tierListEngine.ts` + `TierListView.tsx`: pestaña **`Tier List`** (`S+ / S / A / B`, filtros por rol y búsqueda) conectada en 1 clic a `Draft`.
  - `adaptiveBuildEngine.ts` + `LiveCoachView.tsx`: tira **`Benchmarks en vivo`** (`CS/min`, `Ítems vs rival`, `Visión`).
- **Sprint 10 (Control Remoto Android + QR):**
  - `qrSvg.ts` (generador QR SVG puro TS, 0 dependencias) + `mobileCompanionService.ts` (servidor LAN opcional con PIN de 6 dígitos en puerto `4748`, sin debilitar `127.0.0.1:4747`) + `MobileDeckView.tsx` (`/?view=mobile&token=...`) + `manifest.json` + sección **`Conectar Android (QR)`** en `SettingsModal.tsx`.
- **Verificación:** `typecheck` + `desktop:typecheck` 0 errores · **`208/208` tests pasando** (24 archivos, incluido `master-suite-v2.test.ts`) · QA visual en navegador (`1280×800`, 0 errores de consola, duplicado de QR en Ajustes corregido) · instalador **`Prio Setup 0.1.0.exe`**.

## Sprint 7 — **COMPLETO** (Suite Universal 173/173 Campeones + Builds Pro & OTP Desbloqueadas + Cockpit Compacto Estilo Blitz-Hextech)
- **Motor Universal de Builds (`server/src/engines/proBuildsEngine.ts`, `shared/types.ts`):**
  - **100% de los 173 campeones** tienen mínimo **4–6 builds válidas** en Parche `16.24.1`: **`META`**, **`WR+` (Alternativa)**, **`VS` (Anti-rival)**, **`PRO` / `OTP` (100% desbloqueadas, sin paywall)** y **`RIOT LIVE`**.
  - **Base curada de 55+ campeones icónicos (`SIGNATURE_PRO_BUILDS`):** Faker, Chovy, Zeus, Canyon, Oner, Gumayusi, Viper, Ruler, Keria, Bin, 369, Kiin, ShowMaker, ON, Mikyx, Agurin, iPav, Alan234, Pink Ward, ChaseShaco, Zed99, Onzed, Dariking, Pz Zzang, Dzukill, AloisNL, Thebausffs, xPetu, Makkro, RatIRL, Gosu, HusumLOL, Heisendong, etc. + respaldo automático `KR Challenger` / `OTP Solo Q` para el resto de los 173 campeones.
  - Todos los ítems y runas de las 173 colecciones están validados contra `ddragon-16-24-1.json` y `sanitizeMetaForActivePatch`.
- **API Universal (`server/src/index.ts`, `draftEngine.ts`, `loadoutService.ts`):**
  - Nuevo endpoint `GET /api/champions/:ref/builds?role=...&enemy=...&variant=...` (funciona dentro y fuera de Champ Select para cualquiera de los 173 campeones).
  - Al elegir cualquier build **`PRO` / `OTP` / `WR+` / `VS`**, se actualizan al instante las **Runas**, **Build**, **Hechizos** y el **Set de Tienda de LoL**.
- **Cockpit Compacto de 3 Columnas (`ProBuildsCockpit.tsx`, `DraftView.tsx`, `RuneVisualPanel.tsx`, `usePrio.ts`, `App.tsx`):**
  - Buscador universal de **173 campeones** (disponible incluso en Lobby), selector de Rol y Rival de línea.
  - **Columna Izquierda:** `BUILDS` con insignia **`PRO & OTP LIBRE`**, filtros `TODAS | META | WIN | PRO` y tarjetas clicables con iconos core.
  - **Columna Central:** accesos rápidos de piedra angular + árbol visual de runas en modo `compact` + `ORDEN DE HABILIDADES (1–18)`.
  - **Columna Derecha:** `HECHIZOS` (`D`/`F`), build completa con **`META PARCHE 16.24.1`**, botón `Importar runas` y `COMBOS`.
- **Verificación:** `typecheck` + `desktop:typecheck` 0 errores · **`201/201` tests pasando** (23 archivos, incluido `universal-pro-builds.test.ts` validando los **173/173 campeones**) · QA visual en navegador (`1280×800`, `0` desborde horizontal, `0` errores de consola) · instalador **`Prio Setup 0.1.0.exe`**.

## Sprint 6 — **COMPLETO** (Meta Builds Temporada 2026 Parche 16.24 / 26.24 + Multi-Variantes Estilo Blitz + Hechizos por Campeón + Sincronización Viva LCU)
- **Teemo y 35+ campeones actualizados al meta real de Parche `16.24.1` (`26.24`):**
  - **Teemo Top:** `Ataque Intensificado` (`8005`) + `Navaja de Statikk (3087)` → `El Tormento de Liandry (6653)` → `Maldad (3118)` → `Lumbría (4645)` + `Botas de Rapidez (3009)` + **`Ignición + Destello`** (respetando `Flash` en `F`). Incluye **3 variantes seleccionables estilo Blitz**: `AP / Empuje (Meta)`, `Setas / Cosecha` (`Cosecha Oscura` `8128` + `8140` + `8106`) y `On-Hit / Híbrido` (`Statikk` + `Nashor` + `Ocaso y Alba` `2510`).
  - **Ítems nuevos de Temporada 2026 (`ddragon.ts`, `championBase.ts`, `championMeta.ts`):** `2501` Cota Sangrienta del Soberano, `2510` Ocaso y Alba, `2512` Proyectiles Cazademonios, `2522` Actualizador, `2524` Flautas de Bandle y `3146` Sablepistola Hextech (Akali, Katarina, Ekko), además de 6 nuevos presets de runas (`PTA`, `DARK_HARVEST`, `FLEET`, `PHASE_RUSH`, `HAIL_OF_BLADES`, `GUARDIAN`).
  - **Hechizos predeterminados por campeón (`spellsEngine.ts`):** `CHAMPION_DEFAULT_SPELLS` (`Teemo/Garen/Kled/Sett/Renekton/Riven/Pantheon/Quinn` Top → Ignición; `Darius/Tryndamere/Singed/Olaf` Top → Fantasma; `Hecarim` Jungla → Fantasma + Castigo).
- **Capa Autónoma Anti-Obsolescencia (100% gratuita, 0 API keys):**
  - **`server/src/engines/metaValidator.ts`:** valida cada ítem contra el `DDragonCache` del parche activo y sustituye automáticamente ítems eliminados por Riot en parches futuros.
  - **`server/src/services/liveRuneSyncService.ts`:** consulta en segundo plano `GET /lol-perks/v1/recommended-pages/champion/{id}/position/{pos}/map/11` del cliente de LoL abierto (cacheado en `data/lcu-runes-cache.json`) y ofrece la página oficial del parche como variante `RIOT LIVE`.
- **UI Estilo Blitz (`DraftView.tsx`, `draftEngine.ts`, `index.ts`):** barra selectora de variantes encima del workbench con piedra angular + primeros 2 ítems core, insignia `META PARCHE 16.24.1` y re-importación automática de runas/tienda al cambiar variante en Champ Select (`POST /api/draft/variant`).
- **Verificación:** `typecheck` + `desktop:typecheck` 0 errores · **`197/197` tests pasando** (22 archivos, incluido `meta-builds-2026.test.ts` — 100% ítems y runas válidos en los 173 campeones) · QA visual en navegador (`PORT=4749`, 0 errores de consola) · instalador **`Prio Setup 0.1.0.exe`**.

## Sprint 5 — **COMPLETO** (Draft Pro Ranked: Mejores Baneos + Detección Rival Real + Runas y Hechizos contra-matchup)
- **Sub-fases reales de Ranked (`shared/types.ts`, `lcu.ts`):** `subPhase` (`PLANNING` / `BAN` / `PICK` / `FINALIZATION`), `isMyTurn`, `myTurnType` y `hoveredChampionId`.
- **70+ Counters curados + Respaldo 173 campeones + Mejores Baneos (`matchupCounters.ts`):** `getBestCountersForEnemy` con fallback inteligente por tags y `getRecommendedBans` (5 baneos: counters directos contra tu preselección/mains + amenazas meta del rol, excluyendo baneados y picks de aliados).
- **Hechizos y Runas contra-matchup (`spellsEngine.ts`, `draftEngine.ts`, `loadoutService.ts`):**
  - `detectEnemyLanerMeta`: manual override → posición asignada → rol primario en Ranked (cuando LoL oculta roles enemigos con `assignedPosition: ""`).
  - `chooseMatchupSpellPair`: Ignición vs curación, Barrera vs asesino en Mid/ADC, Purificación vs CC clave en Mid, Extenuación vs all-in en Support, y Castigo obligatorio en Jungla.
  - `adaptRunePageForMatchup`: adapta fragmentos y razón de la página (`Prio - {Champ} vs {Rival}`) antes y después de fijar.
- **API y Estado (`sessionState.ts`, `index.ts`, `usePrio.ts`, `App.tsx`):** `POST /api/draft/enemy` para selección manual del rival de línea (`manualEnemyChampionId`).
- **UI (`DraftView.tsx`):** banner de turno (`¡Tu turno de banear!`/`¡Tu turno de elegir!`), franja **`Mejores baneos`** (5 tarjetas `COUNTER`/`META`), barra clicable **`Rival de línea`** (`Auto` / enemigos), soporte de preselección (*hover*), y tarjeta **`Hechizos recomendados`** (`D` + `F` + razón + botón `Aplicar hechizos`).
- **Verificación:** `typecheck` + `desktop:typecheck` 0 errores · **`191/191` tests pasando** (21 archivos, incluido `ranked-draft.test.ts`) · QA visual en navegador (`1280×800` y `440×800`, `0` errores, `0` desborde) · instalador **`Prio Setup 0.1.0.exe` (117.10 MB)** verificado con `verify-pack.mjs`.

## Sprint 4 — **COMPLETO** (Estratega Pro Autónomo `Early / Mid / Late` + Formaciones Profesionales + Mapa Táctico SVG + Fix Ranking Amenazas)
- **Ranking de amenazas (`adaptiveBuildEngine.ts`):** ordena ahora por `rawScore` sin recortar antes del clamp `10..100` (un `Zed 8/1/3` siempre sale #1 sobre un `Aatrox 3/2/3`).
- **`shared/types.ts` y `server/src/engines/proStrategistEngine.ts`:** motor 100% local, autónomo y gratuito (0 API keys) que evalúa fase (`early` / `mid` / `late`), estado (`ahead` / `even` / `behind`), modo (`soloq` / `team`), rol (`TOP/JUNGLE/MIDDLE/BOTTOM/UTILITY`), composición y reloj de objetivos para seleccionar la formación pro (`1-1-2` control/contención, `1-4-0`, `1-3-1`, `1-3-1` Barón, `1-4` Remontada, `5-0` Objetivo/Alma, `0-5` Defensa base).
- **Playbooks por fase y rol:** cada fase incluye `title`, `objectiveFocus`, `wavesRule`, `mapRule`, `fightRule` y `roleDuty` específico por rol, además de `stateVerdict`, `nextPhasePreview` y `proCoachTip`. **0 palabras prohibidas** en las 90 combinaciones (`3×3×5×2`).
- **UI (`ProStrategistPanel.tsx`, `LiveCoachView.tsx`, `TabHudView.tsx`, `usePrio.ts`, `App.tsx`):** stepper interactivo `Early / Mid / Late` con badge **`AHORA`**, **Mapa Táctico SVG** con conteo de aliados por línea y anillo **`TÚ`**, 4 tarjetas estratégicas y botones Demo (`Auto`, `Early 08:00`, `Mid 18:00`, `Late 29:00`). En `TabHudView`, badge compacto de formación (`1-3-1` / `1-4` / `5-0`) + tarea del rol en Tarjeta 1.
- **API Demo (`scenarios.ts`, `index.ts`):** `POST /api/simulator/phase` (`auto | early | mid | late`, `400` en inválido).
- **Verificación:** `typecheck` + `desktop:typecheck` 0 errores · **`185/185` tests pasando** (20 archivos, incluido `pro-strategist.test.ts`) · QA visual en navegador (`0` errores de consola, `Zed 8/1/3` #1, `tab-hud` izq. `y=585px` / der. `y=751px` en `1920×1080`) · instalador **`Prio Setup 0.1.0.exe` (117.10 MB)** verificado con `verify-pack.mjs`.

## Coach Reactivo v2 — **Fases A + B COMPLETAS** (Acoplamiento lateral Champ Select + Combos en vivo + 5 enemigos + Alertas reactivas)
- **Ventana y UX (`desktop/src/main.ts`, `client/src/App.tsx`):** eliminada la fijación forzosa `alwaysOnTop` al entrar a Champ Select; Prio se acopla al borde izquierdo (`showInactive()`) dejando el cliente de LoL 100% libre y restaura su posición al salir. Cambio automático inmediato a **Draft** incluso al abrir Prio ya dentro de Champ Select / Herramienta de Práctica.
- **Base local 100% gratuita (`shared/championCoaching.ts`):** 65+ campeones curados (incluidos **Fiddlesticks**, **Zed**, **Tryndamere**, **Blitzcrank**, **Yasuo**, **Yone**, **Ahri**, **Lux**, **Malphite**, etc.) + respaldo por arquetipo para los **173 campeones** (`comboLv3`, `comboLv6`, `comboTeamfight`, `bronzeToPlatTip`, `signatureSpell`, `howToAvoid`, `punishWindow`, `repeatedDeathAdvice`, `spikeItemHint`). **0 palabras prohibidas**.
- **Motor reactivo (`server/src/engines/liveCoachReactiveEngine.ts`):** detecta en vivo **muertes repetidas contra el mismo campeón enemigo** (ej. *"Fiddlesticks te mató 2 veces"*), picos de ítem completado por rivales, muertes tempranas `< min 10`, ritmo de CS bajo (nunca para Support/Jungla), pico de nivel 6 y **guía de combos en Herramienta de Práctica**.
- **UI actualizada (`TabHudView.tsx`, `LiveCoachView.tsx`, `DraftView.tsx`):**
  - `TabHudView`: muestra los **5 enemigos completos** en la columna derecha (`y = 767px` en `1920×1080`, `313px` libres sobre el minimapa) con su habilidad clave, contrajugada y badge **`Te mató Nx`**; alerta urgente en la columna izquierda; combos en **Modo Práctica** y recordatorio de combo en Card 2.
  - `LiveCoachView`: tarjetas de alertas reactivas (`URGENTE`/`ALERTA`/`COACH`), panel **"Combos y mecánicas"** destacando el tramo de nivel actual y los **5 enemigos** con contrajugadas reales.
  - `DraftView`: tarjeta **"Combos clave"** (`Nv 3`, `Nv 6`, `Teamfight` + `Bronce → Platino`) bajo el orden de habilidades.
- **Verificación:** `typecheck` + `desktop:typecheck` 0 errores · **`178/178` tests pasando** (19 archivos, incluido `reactive-coach.test.ts`) · QA visual en navegador (0 errores de consola) · instalador **`Prio Setup 0.1.0.exe` (117.09 MB)** reconstruido y verificado con `verify-pack.mjs`.
- **Siguiente:** diseñar **Fase C** (100% local y gratuita, sin API keys externas: mapa de calor acumulado de zonas de muerte `(x, y)` + Academia Bronce → Platino) con Claude Code.

## Sprint 3 — **COMPLETO (`S3-F0` a `S3-F7`)** · El Cerebro de Prio
- **`S3-F7` (Cumplimiento Riot + QA visual + Instalador):**
  - `docs/RIOT_COMPLIANCE.md`: actualizadas Sección 1 (tiempos de reaparición redondeados a 5 s y `BRAIN_LIVE_LEVEL`), Sección 2 (`:2999` nuevos campos y eventos) y Sección 4 (preguntas #4, #5, #6 para el Developer Portal).
  - `server/src/engines/tabStrategyEngine.ts`: reescritos `headline` y `directives` antiguos sin palabras imperativas/prohibidas; añadido test de guardrail en `s3-runtime.test.ts`.
  - **Checks finales:** `typecheck` + `desktop:typecheck` → 0 errores · **`172/172` tests pasando** (18 archivos, 110 previos intactos + 62 nuevos S3) · `build` OK.
  - **QA visual en navegador (`PORT=4749`, 0 errores de consola):** verificados **En Vivo** (6 botones Demo en `1280×800` y apilado limpio en `420×800`), **Plan** ("Guerra de composiciones" con barras `Early/Mid/Late`), **Autopsia** ("Autopsia macro" con 3 veredictos, takeaway, curva SVG y hallazgos) y **`/?view=tab-hud`** (`1920×1080`, centro y parte inferior 100% libres).
  - **Instalador Windows reconstruido:** `desktop\release\Prio Setup 0.1.0.exe` (**117.06 MB**, `verify-pack.mjs` OK sin filtraciones).
- **Nota de decisión pública:** `BRAIN_LIVE_LEVEL` en `shared/overlayPolicy.ts` queda en `'options'` para pruebas/uso personal; antes de enviar a Riot se puede cambiar en 1 línea a `'context'` (solo hechos) si se prefiere.
- **Pendiente opcional del usuario:** jugar una partida con bots con `npm.cmd run capture:live` abierto para resolver los `[VERIFICAR]` de torres/épicos en `:2999`.

## Sprint 3 — **S3-F6 COMPLETA** (Autopsia macro pro: `macroAutopsyEngine.ts` + UI + T51–T59)
- **`shared/types.ts`:** añadidos `MacroFindingKind`, `MacroFinding`, `MacroVerdict`, `MacroAutopsy` y `TimelineAutopsy.macro` (sin nota numérica global, solo veredictos cualitativos `solid` / `review` / `critical` / `no_data`).
- **`server/src/engines/macroAutopsyEngine.ts`:** cobertura real (`teamGold`, `structures`, `objectives`), 7 reglas de auditoría (`death_before_objective`, `lead_thrown`, `missed_trade`, `baron_unused`, `numbers_unused`, `good_conversion`, `good_trade`), exclusión de Larvas (`HORDE`) y últimos 60 s, selección máx. 6 / máx. 2 por tipo con 1 puesto reservado para hallazgo positivo, orden cronológico y tono no culpabilizante.
- **`server/src/engines/timelineEngine.ts`:** `RiotTimelineEvent` ampliado con `teamId?`, `laneType?`, `towerType?`; integración de `analyzeMacro` en `try/catch` cuando `hasTimeline && !isRm`.
- **`server/src/simulator/scenarios.ts`:** `buildSimulatedAutopsy` ampliado a 10 participantes con estructuras y eventos para mostrar Autopsia macro real en Demo.
- **`client/src/components/AutopsyView.tsx`:** nueva sección **"Autopsia macro"** con 3 veredictos cualitativos, `takeaway`, curva compacta SVG de diferencia de oro de equipo y lista cronológica de hallazgos.
- **Tests:** `server/src/engines/__tests__/s3-macro.test.ts` (**T51–T59**). **`171/171` tests pasando** (18 archivos), `typecheck` 0 errores, `build` OK.
- **Siguiente:** ejecutar **S3-F7** (Cumplimiento Riot en `docs/RIOT_COMPLIANCE.md`, reescritura de imperativos en `tabStrategyEngine.ts`, QA visual en navegador e instalador Windows `Prio Setup 0.1.0.exe`).

## Sprint 3 — **S3-F5 COMPLETA** ("Guerra de composiciones" y reloj de escalado en `GameplanView`)
- **`server/src/engines/gameplanEngine.ts`:** usa los campeones de `options.liveGame` (y sus Teleports) para `compIdentity` cuando hay partida en vivo.
- **`client/src/components/GameplanView.tsx`:** cuando existe `compIdentity`, reemplaza la tarjeta "Condición de victoria" por **"Guerra de composiciones"** con etiqueta `Estimado` si `confidence === 'low'`, subtítulo por `edge`, reloj de escalado (3 barras dobles `Early`/`Mid`/`Late`) y 3 líneas del plan (`Early`/`Mid`/`Cierre`).
- **Tests:** añadido **T50** en `server/src/engines/__tests__/s3-comp.test.ts` (ambas primarias `dive`, `clock: 'neutral'`). **`162/162` tests pasando**, `typecheck` 0 errores, `build` OK.
- **Siguiente:** implementar **S3-F6** (`macroAutopsyEngine.ts`, integración en `timelineEngine.ts`, Autopsia simulada 10 jugadores, UI "Autopsia macro" en `AutopsyView.tsx`, T51–T59).

## Sprint 3 — **S3-F4 COMPLETA** (Integración del Cerebro en `TabHudView` y `LiveCoachView`)
- **`client/src/components/TabHudView.tsx`:** modificada **solo la Tarjeta 1** manteniendo intacta la geometría de 2 columnas. Si `epicKnown === false`, muestra `Drag –`. Con `data.brain`, reemplaza `headline`/`directives` por fila de hechos (`5v4 · ~35 s` si hay diferencia numérica + alerta o momentum en palabras), título (`17px` bold), motivo (prefijo `"Al reaparecer · "` si `playerDead`) y `"También:"` con alternativas. En `level === 'context'` solo muestra hechos y alerta sin caer en los textos antiguos.
- **`client/src/components/LiveCoachView.tsx`, `usePrio.ts`, `App.tsx`:** tarjeta compacta `.hex-panel` del Cerebro debajo de `PrioritySlab` y encima del Oro gigante (sin segunda Losa), con barra de 6 botones de escenario Demo (`Parejo`, `Ventaja 5v4`, `Remontada`, `Barón activo`, `Alma rival`, `Inferioridad`) conectada a `POST /api/simulator/brain-case`.
- **Checks:** `typecheck` 0 errores, **`161/161` tests pasando**, `build` OK.
- **Siguiente:** implementar **S3-F5** ("Guerra de composiciones" y reloj de escalado en `GameplanView.tsx` + `T50`).

## Sprint 3 — **S3-F3 COMPLETA** (Runtime en servidor, histéresis viva y 6 casos de Demo)
- **`server/src/state/brainRuntime.ts`:** `BrainRuntime` con memoria de histéresis aislada en `tick()`, lectura pura sin efectos `current()` (usada por `buildSnapshot()`), memoización de `CompMatchup` por `rosterKey` y respeto de `resolveBrainLevel()` en servidor. Exporta `computeMatchupForLiveGame`.
- **`server/src/simulator/scenarios.ts`:** `DemoBrainCase` y `applyDemoBrainCase` para los 6 casos (`parejo`, `ventaja_5v4`, `remontada`, `baron_activo`, `alma_rival`, `inferioridad`).
- **`server/src/engines/tabStrategyEngine.ts`:** rellena `scoreSummary.epicKnown`, adjunta `brain` (respetando `liveAllowed`) y sincroniza `gameState` con `brain.gameState`.
- **`server/src/index.ts`:** integra `brainRuntime.tick()` en `pollLiveClientOnce()`, `reset()` al cambiar modo/fase/`tabHudMode`, `tacticalBrain` en `buildSnapshot()`, y endpoint `POST /api/simulator/brain-case` (`400 INVALID_INPUT` para inválidos).
- **Tests:** `server/src/engines/__tests__/s3-runtime.test.ts` (**T42–T44, T46–T49**). **`161/161` tests pasando** (17 archivos), `typecheck` 0 errores, `build` OK.
- **Siguiente:** implementar **S3-F4** (`TabHudView` Tarjeta 1 + `LiveCoachView` tarjeta compacta del Cerebro).

## Sprint 3 — **S3-F2 COMPLETA** (Motor Táctico Puro: `winCondition.ts` + `tacticalBrainEngine.ts` + `overlayPolicy`)
- **Commit de extracción previa (`49d5f2c`):** extraídos `computePowerDiff` y `selectWinCondition` a `server/src/engines/winCondition.ts`, consumidos por `tabStrategyEngine.ts` con sus 7 tests en verde sin tocar lógica.
- **`shared/types.ts` y `shared/overlayPolicy.ts`:** tipos `TacticalBrainSnapshot`, `MacroPlay`, `BrainAlert`, `BrainLevel`, `PlayId`, `PlayFamily`; interruptor por niveles `BRAIN_LIVE_LEVEL` + `resolveBrainLevel()` (`options` / `context` / `off`).
- **`server/src/engines/tacticalBrainEngine.ts`:** motor puro `< 1 ms` con cálculo exacto de ventajas numéricas (`computeNumbers`), pivote estable (20 s), catálogo completo de **22 jugadas**, separación real `soloq` (1v9) vs `team` (pro-play), histéresis de 6 reglas (sin parpadeo), textos congelados con límites de caracteres y **0 palabras imperativas/prohibidas**, y prioridades de alerta.
- **Tests:** `server/src/engines/__tests__/s3-brain.test.ts` (**T20–T41 + T45**, incluyendo barrido determinista de 5.000 estados). **`153/153` tests pasando** (16 archivos), `typecheck` + `desktop:typecheck` 0 errores, `build` OK.
- **Siguiente:** implementar **S3-F3** (Runtime e Histéresis en servidor: `brainRuntime.ts`, integración en `index.ts` / `tabStrategyEngine.ts`, 6 casos de Demo `POST /api/simulator/brain-case`, T42–T44 & T46–T48).

## Sprint 3 — **S3-F1 COMPLETA** (Identidad de Composición 5v5 + Curvas `early/mid/late` + Matriz antisimétrica)
- **`shared/types.ts`:** nuevos tipos opcionales `CompArchetype`, `CompIdentity`, `CompMatchup` y `Gameplan30s.compIdentity`.
- **`server/src/engines/compIdentityEngine.ts`:** 5 arquetipos (`front_to_back`, `dive`, `pick`, `poke_siege`, `splitpush`), conjuntos curados (`DUELISTS`, `WAVECLEAR`, `HOOK_CATCH`, `DISENGAGE`, `GLOBAL`), curvas `early/mid/late`, matriz antisimétrica con pesos a la 4.ª potencia (`edge`), `scaleDelta`/`clock` y planes en español.
- **`server/src/engines/gameplanEngine.ts`:** integra `compIdentity` cuando ambos equipos tienen ≥ 3 campeones resueltos (si no, `null`).
- **Tests:** `server/src/engines/__tests__/s3-comp.test.ts` (**T13–T19**). **`130/130` tests pasando** (15 archivos), `typecheck` + `desktop:typecheck` 0 errores, `build` OK.
- **Siguiente:** implementar **S3-F2** (Motor Táctico Puro: `winCondition.ts` + `tacticalBrainEngine.ts` + `overlayPolicy`, T20–T41 & T45).

## Sprint 3 — **S3-F0 COMPLETA** (Telemetría fiable `:2999` + Reloj interno de objetivos + Captura anonimizada)
- **Spec maestra:** `SPRINT_3_BRAIN_SPEC.md` (diseñada por Claude Code sobre `docs/PRO_MACRO_RESEARCH.md` — 8 fases `S3-F0` a `S3-F7`, 59 escenarios de prueba).
- **Cambios de `S3-F0`:**
  - `shared/types.ts`: nuevos tipos opcionales `LiveTelemetry`, `LiveStructureLoss`, `TeleportAccess`, `LaneId`, `TurretTier`, `DragonKind`, `TeamSide`; campos opcionales en `LivePlayer` (`isDead`, `respawnTimer`, `wardScore` solo aliados, `teleport`, `hasSmite`) y `LiveGameState.telemetry`.
  - `server/src/connectors/liveEvents.ts`: `LiveEventLedger` con deduplicación por contenido (ventanas `1.5s` / `60s` / `Infinity`), acumulación entre ticks, reset al bajar `gameTime` o cambiar `rosterKey`, parsers de torre antiguo y nuevo (`Turret_T2_L_03_A` y `Turret_TChaos_L1_P2_...`), inhibidores, `DragonType` y `Stolen` en texto.
  - `server/src/connectors/liveClient.ts`: refactorizado a `normalizeLiveGame` puro + `pollLiveClient(ledger)`. Corrige los 3 defectos previos (doble conteo de eventos/muertes, torres derribadas por súbditos, y parpadeo ante 1 fallo).
  - `server/src/engines/objectiveClock.ts`: constantes `CLOCK` centralizadas y cálculo interno de `dragonIn`, `baronIn`, bufos activos (cancelados si ≥5 víctimas únicas mueren tras el épico), `epicFeed: 'unseen'` → `null`, inhibidores y punto de alma.
  - `server/src/index.ts`: `liveEventLedger` persistente y tolerancia de `5 s` ante fallos aislados de `:2999`.
  - `scripts/capture-live.mjs` (`npm.cmd run capture:live`): captura local cada 30 s anonimizada (`Jugador1..Jugador10`) en `data/captures/` para resolver los `[VERIFICAR]` en una partida con bots.
  - Tests: `server/src/engines/__tests__/s3-telemetry.test.ts` (**T01–T12** + `objectiveClock`). **123/123 tests pasando** (110 previos intactos + 13 nuevos), `typecheck` + `desktop:typecheck` 0 errores, `build` OK.
- **Siguiente:** implementar **S3-F1** (Identidad de Composición 5v5: `compIdentityEngine.ts` + integración en `gameplanEngine.ts`, T13–T19).

## Sprint 3 — Fase 1 (Investigación Pro-Macro lista para Claude Code)
- **Documento base:** `docs/PRO_MACRO_RESEARCH.md` (creado por Antigravity).
- **Contenido:** arquitectura en 2 capas (Motor Táctico Determinista Local `< 5 ms` + Coach Profundo Pre/Post-partida), campos legales aún sin usar en `:2999` (`isDead`, `respawnTimer`, `wardScore`, `summonerSpells`/TP, `DragonType`, `HordeKill`/`HeraldKill`, ventana 180 s de Barón, `TurretKilled` por carril/tier, `InhibKilled`, `Ace`), taxonomía 5v5 (`Front-to-Back`, `Dive`, `Pick`, `Poke/Siege`, `Splitpush`) con curvas `early/mid/late`, playbook LCK/LEC/Worlds (90/60 s, cross-mapping, 1-4 vs 1-3-1, comeback con bounties/stop bleeding), adaptación real `Solo Q (1v9)` vs `Equipo/Flex` y guardrails Riot Games (`OVERLAY_LIVE_ALLOWED`).
- **Siguiente paso:** Claude Code lee `docs/PRO_MACRO_RESEARCH.md` y diseña `SPRINT_3_BRAIN_SPEC.md` para que Antigravity lo implemente por fases.

## Resumen de rediseño **Hextech Cyber-Obsidian** + Suite Blitz-Killer (0% anuncios) + Icono de escritorio
- **Icono propio Hextech Cyber-Obsidian:** generado y empaquetado en `desktop/assets/icon.png` (`256×256`, 111 KB), `desktop/assets/icon.ico` (multi-res `16/32/48/64/128/256`, 157 KB) y `client/public/favicon.png` (`64×64`). Embebido en `Prio.exe` y en `Prio Setup 0.1.0.exe`.
- **Sistema de diseño Hextech Cyber-Obsidian (`client/src/index.css`, `PrioritySlab.tsx`, `ChampionSplash.tsx`, `StatusBar.tsx`, `App.tsx`, `desktop/src/main.ts`):** fondo obsidiana profundo (`#06090F`) con micro-grilla táctica sutil, paneles de vidrio oscuro (`.hex-panel`), Command Slab con línea energética cian→oro (`.hex-slab`), emblema hexagonal SVG en barra superior y cero texto oscuro sobre oscuro. Transparencia intacta en `?view=overlay` y `?view=tab-hud`.
- **Perfil 4-pestañas (`ProfileView.tsx` + `lpHistory` persistente en `historyService.ts` / `matchStore.ts`):**
  - **Resumen:** tarjeta Ranked Solo con barra LP, mini sparkline de LP, Top 6 rendimiento por campeón, franja de sesión y tarjetas ricas de partidas con ítems reales DataDragon e insignias (`Carreador`, `Inmortal`, `Farm Pro`, `Ojo de Halcón`, `Daño Top`, `Soporte Real`).
  - **Champion Pool:** cuadrícula visual filtrable por rol con WR%, KDA, CS/min y estado (`CORE` / `EN RIESGO` / `ACTIVO`).
  - **Pool Lab:** diagnóstico inteligente (arquetipo de pool, 4 KPIs, campeones Core y 6 tarjetas accionables: `En riesgo`, `Off-Role`, `Tamaño`, `Balance AD/AP`, `Qué añadir`, `Disciplina`).
  - **Historial LP:** curva SVG interactiva con líneas de rango (Oro/Platino/Esmeralda/Diamante/Maestro), persistencia automática de `lpHistory` real en disco y tendencia estimada claramente etiquetada cuando aún hay `< 2` puntos reales.
- **Draft Pro Matchup Cockpit (`matchupCounters.ts`, `shared/skillOrder.ts`, `RuneVisualPanel.tsx`, `SkillOrderMatrix.tsx`, `draftEngine.ts`, `DraftView.tsx`):**
  - Counterpicks reales contra el rival detectado (ej. **Tryndamere** → **Kled**, **Malphite**, **Jax**, **Teemo**, **Shen**, **Poppy**) con badge `COUNTER VS`, razón táctica e ítems anti-matchup.
  - **Árbol de runas visual** (Precisión/Dominación/Brujería/Inspiración/Valor + fragmentos con iconos oficiales de DataDragon).
  - **Build recomendada visual** (Salida, Núcleo, Botas, Situacional/Counter).
  - **Matriz de habilidades `Q → W → E` (niveles 1–18)** para 60+ campeones curados y respaldo automático para los 173.
  - **Barra dual de daño:** `Tu Equipo (AD%/AP%)` vs `Equipo Rival (AD%/AP%)`.
- **Pantalla de Carga · Scouting 5v5 (`gameplanEngine.ts`, `GameplanView.tsx`):** tarjetas lado a lado para los **5 aliados** (incluyendo tus stats reales WR/KDA/CS/m y protección de Modo Zen) y los **5 enemigos** (tipo de daño AD/AP, nivel de amenaza, powerspike, habilidad clave y consejo contra él).
- **Overlays Hextech (`OverlayView.tsx`, `TabHudView.tsx`, `SettingsModal.tsx`):** misma geometría compacta/2 columnas y arrastre directo dentro del juego, ahora con estética Hextech Cyber-Obsidian de alto contraste.
- **Verificación:** `typecheck` + `desktop:typecheck` 0 errores, **`110/110` tests pasando** (13 archivos, incluyendo `matchup-scouting.test.ts`), QA visual en navegador (0 errores de consola, 0 imágenes rotas, 0 desborde horizontal).

## Resumen de mejora post-S2-F5 (Runas sin error de "página llena" + Campeones disponibles por rol + Champ Select al frente + Smite automático + Modo Solo Q 1v9 + Tab HUD 2 columnas)
- **Runas sin error de límite lleno (`lcuWrite.ts`, `lcu.ts`):** añadido `PUT /lol-perks/v1/pages/{id}` (con nombre `Prio - `). Actualiza páginas de Prio in-place y, si todos los slots de runas del usuario están llenos (ej. 2/2), respalda la página original en `data/backups/rune-page-backup.json` y aplica las runas en la página editable activa sin borrar nada ni mostrar "página llena".
- **Campeones disponibles por rol (`championMeta.ts`, `draftEngine.ts`, `DraftView.tsx`):** `getChampionsForRole(role)` y `DraftAnalysisResult.availableForRole` garantizan hasta **12 campeones reales del rol asignado** (sin baneados ni elegidos), incluso si el pool del usuario es de otro rol. Nueva cuadrícula con filtros **`Todos / AD / AP / Tank / CC`** y botón **`Runas`** en 1 clic.
- **Champ Select al frente + Castigo (Smite) obligatorio en Jungla y rol inteligente:**
  - `server/src/engines/spellsEngine.ts`: `sanitizeRoleSpellPair` garantiza que **`JUNGLE` siempre lleve Castigo (`11`)** respetando `D`/`F` de Destello, y que **cualquier otro rol (`TOP/MIDDLE/BOTTOM/UTILITY`) nunca lleve Castigo** (reemplazándolo automáticamente por el hechizo del rol).
  - `server/src/connectors/lcu.ts`, `loadoutService.ts`, `sessionState.ts`, `index.ts`: añade `roleAssignedByClient`; en modos sin posición asignada (Herramienta de Práctica / Personalizada / Blind), `resolveEffectiveLoadoutRole` infiere el rol del campeón elegido (ej. Alistar → `UTILITY` sin Smite, Kayn → `JUNGLE` con Smite). Añade `POST /api/draft/role`, selector rápido de rol en `DraftView.tsx` y dispara `processChampSelectLoadout` también en respaldo REST.
  - `desktop/src/main.ts`, `preload.cts`, `StatusBar.tsx`, `SettingsModal.tsx`: trae Prio automáticamente al frente encima del cliente de LoL al entrar a `ChampSelect` (`overlay.autoFocusChampSelect: true`), lo minimiza al entrar a partida (`GameStart`/`InProgress`) y añade botón rápido **`Encima`** en la barra superior.
- **Modo Solo Q (1v9) y Pestaña `Solo Q`:**
  - `shared/types.ts`, `server/src/config.ts`, `server/src/security.ts`: nuevo `overlay.tabHudMode: 'soloq' | 'team'` (por defecto `'soloq'`).
  - `server/src/engines/tabStrategyEngine.ts`: en modo `soloq`, badges (`SOLO Q · CERRAR 1V9` / `ABRIR BRECHA` / `REMONTAR SOLO`), directivas individuales sin depender de 4 randoms, detección automática de **`pure1v9`** vs **único socio fiable**, reglas según el arquetipo del jugador y tarjeta **`RIVAL EXPLOTABLE`**.
  - `client/src/components/TabHudView.tsx`: pill `SOLO Q` / `EQUIPO`, encabezado dinámico `MODO 1V9 · CARRY INDIVIDUAL` y tarjeta `Rival explotable` en el ala derecha.
  - `client/src/components/SoloQView.tsx` + `App.tsx`: nueva pestaña **`Solo Q`** junto a `Perfil` con diagnóstico real de racha/LP Guard, pool óptimo Top 3 para subir, mayor fuga de LP, guía 1v9 personalizada por rol y switch directo **`Solo Q (1v9)` / `Equipo / Flex`** (también disponible en `SettingsModal.tsx`).
- **Panel Táctico al mantener `Tab` (Tab HUD):**
  - `server/src/connectors/liveClient.ts`: parsea objetivos desde los eventos de `:2999` (`allyDragons`/`enemyDragons`, `allyTowers`/`enemyTowers`, `allyBarons`/`enemyBarons`).
  - `server/src/engines/tabStrategyEngine.ts` + `GET /api/tab-hud/state` + `/ws?view=tab-hud`: calcula estado de partida (`ahead` cerrar / `even` empatado / `behind` remontar), directivas macro por fase (`early`/`mid`/`late`), sinergias del equipo y carry aliado más fuerte, contramedidas contra las 3 amenazas rivales principales (con alertas AD/AP/cortacuras/penetración) y tu próximo back personal. Regido por `OVERLAY_LIVE_ALLOWED`.
  - `desktop/native/TabWatcher.cs` + `desktop/scripts/build-tab-watcher.mjs` + `desktop/src/tabHud.ts`: lector pasivo compilado con `csc.exe` (solo `GetAsyncKeyState(VK_TAB)` + `GetForegroundWindow`, cero hooks, cero intercepción, no se dispara en `Alt+Tab`, empaquetado en `extraResources` como `tab-watcher.exe`). Ventana transparente click-through a pantalla completa pre-creada en `InProgress`/`Reconnect` y mostrada instantáneamente solo mientras se mantiene `Tab`.
  - `client/src/components/TabHudView.tsx` + `SettingsModal.tsx` + `App.tsx`: 4 alas perimetrales que dejan libre el centro del marcador de LoL, toggle **`Panel táctico al mantener Tab`** en Ajustes y aviso descartable de *Sin bordes* al frente de Prio cuando `WindowMode !== 2`.
- **`shared/types.ts` y `shared/overlayPolicy.ts`:**
  - Nuevos campos `OverlayConfig.stayVisible` (por defecto `false`) y `OverlayConfig.anchor` (`'left-center' | 'bottom-left' | 'bottom-right' | 'top-left' | 'custom'`, por defecto `'bottom-left'`).
  - `computeOverlayVisibility` soporta `stayVisible: true` para mantener el overlay visible en partida más allá del minuto `1:30` (el atajo global y el fin de partida siguen mandando).
  - `resolveOverlayAnchorBounds` posiciona el overlay en **Abajo izquierda** (despeja chat/retrato), **Abajo derecha** (despeja minimapa), **Izquierda**, **Arriba izquierda** o posición personalizada con respaldo automático si sale de pantalla.
- **`server/src/engines/overlayBuilder.ts`:**
  - Si Prio se reinicia a mitad de partida sin `gameplan`, resuelve `playerMeta` desde `liveGame.activePlayer.championName` para que el overlay siempre muestre datos.
  - Incluye `championIconUrl`, `bootsItem`, `buildTrack` (ruta propia de hasta 5 ítems con estado `'owned' | 'next' | 'planned'`, cero datos enemigos) y `nextTarget` (próximo componente/ítem con `payNow` y barra de progreso cuando aún no alcanza para comprar).
- **`desktop/src/overlay.ts` y `client/src/components/OverlayView.tsx`:**
  - Rediseño ultracompacto a `276×126` base con escala configurable **`scale` (`70%`–`125%`, por defecto `88%` ≈ `243×111 px`)**, presets rápidos (**Mini 75%**, **Compacto 88%**, **Normal 100%**, **Grande 115%**) y fondo `#101314/[0.94]` de alto contraste.
  - **Posicionamiento libre desbloqueado en cualquier momento** (incluso durante partida / Herramienta de Práctica), accesible desde **Ajustes → `Mover libremente en pantalla`** o desde la bandeja del sistema (**`Mover overlay libremente`**).
  - **Arrastre directo dentro del juego + candado (`overlay.locked`):** la barra superior de `28px` (`⋮⋮`) captura hover vía `setIgnoreMouseEvents(true, { forward: true })` y permite arrastrar el panel con el ratón a cualquier píxel sin robar foco (`setBounds` cada `16 ms`, guardado automático al soltar). La zona de ítems sigue siendo 100% click-through. Candado rápido en el encabezado y en Ajustes.
  - **Tab HUD sin choque con marcador de Riot (2 columnas laterales + escala `80%–130%`):** eliminada el ala superior central (libre para objetivos y marcador de Riot) y el ala inferior (libre para chat, habilidades, vida, retratos y minimapa). Dos columnas laterales legibles (`12.5–14px`), escala configurable **`overlay.tabHudScale` (`80%`–`130%`, def. `105%`)** y **`Vista previa (5 s)`** en Ajustes y `Solo Q`.
  - Refuerzo de capa superior Z-order en Windows 11 (`alwaysOnTop: true`, `setAlwaysOnTop(true, 'screen-saver', 1)`, `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })` y `moveTop()` sin robar foco).
- **`client/src/components/SettingsModal.tsx` y `DraftView.tsx`:**
  - Ajustes añade **"Mantener siempre visible en partida"** y selector rápido de esquina (**Abajo izq.**, **Abajo der.**, **Izquierda**, **Arriba izq.**).
  - Draft añade el toggle **`Auto al fijar (Runas · Hechizos · Tienda)`** junto al selector de Destello (`D`/`F`) y muestra el resumen de los 8 bloques que se escriben en la tienda oficial de Riot.

## Resumen de fase S2-F5 (Mini-Overlay sobre LoL y `docs/RIOT_COMPLIANCE.md`)
- **`shared/overlayPolicy.ts`:** `OVERLAY_LIVE_ALLOWED = true` (interruptor único para retirar Nivel 2 en la versión pública), `validateOverlayHotkey` (exige modificador y rechaza `Alt+Q/W/E/R/D/F/V` y `Alt+1..7`), y `computeOverlayVisibility` (visible en carga hasta `1:30`, oculto después, `manualOverride` hasta fin de partida).
- **`server/src/connectors/gameCfg.ts`:** Lectura estricta (solo lectura) de `Config/game.cfg` → avisa si `WindowMode !== 2` (*Sin bordes*).
- **`server/src/engines/overlayBuilder.ts` y `server/src/index.ts`:** Endpoint `GET /api/overlay/state` y feed dedicado `/ws?view=overlay` que envía **únicamente** `OverlaySnapshot` (Nivel 1: plan previo + 3 ítems núcleo + 1 situacional + título de misión; Nivel 2 apagado por defecto: solo oro propio + hasta 2 opciones con `payNow`; **cero** amenazas, KDA enemigo, ítems enemigos, temporizadores, winrates ni ganks).
- **`desktop/src/overlay.ts` y `main.ts`:** Ventana `320×148` transparente, `setIgnoreMouseEvents(true)`, `focusable: false`, `showInactive()`, `alwaysOnTop('screen-saver')`. Se crea solo en partida y se destruye al salir. Atajo global configurable (`Alt+P` por defecto; registra solo en partida y avisa si hay conflicto). Modo **"Colocar overlay"** bloqueado durante `InProgress`, posición guardada por monitor.
- **`client/src/components/OverlayView.tsx` y `SettingsModal.tsx`:** Una sola Losa `#E9EEEC` ≤ 56 px, telemetría `#101314/82%`, radio `0`, `>= 13px`, límite de actualización de `2 s`. Controles completos en Ajustes (activar, Nivel 2 con aviso Riot, atajo, opacidad 60–100%, colocar overlay, aviso de *Sin bordes*).
- **`docs/RIOT_COMPLIANCE.md`:** Lista completa de endpoints leídos/escritos, garantías de `lcuWrite.ts` y las 3 preguntas para enviar en el Developer Portal de Riot.

### Checklist de prueba real en LoL (pendiente de ejecución por el usuario, sección 8.3)
1. Instalar o abrir `Prio.exe` → en Ajustes elegir Destello (`F` o `D`).
2. En LoL: Ajustes → Video → Modo de ventana → **Sin bordes**.
3. Hacer copia manual de `Config\ItemSets.json` antes de probar la tienda.
4. En **Herramienta de Práctica**, fijar campeón, pulsar **Preparar partida** y comprobar runas, hechizos y set `"Prio - ..."`.
5. Comprar un componente y comprobar que `payNow` coincide con la tienda.
6. Activar el Mini-Overlay, pulsar **`Alt+P`** varias veces y confirmar que alterna **sin abrir la tienda** (`P`). Si abre la tienda, cambiar el atajo a **`Alt+Z`**.
7. Adjuntar captura real del overlay como `docs/overlay-preview.png` y enviar `docs/RIOT_COMPLIANCE.md` a Riot.

## Resumen de fase S2-F4 (App de escritorio con Electron)
- **`server/src/index.ts` y `start.ts`:** Refactorizado a `createPrioServer(options)` (`start()`/`stop()` limpio, sin abrir el puerto al importar). `/api/health` añade `version: "0.1.0"`. `config.ts` compatible con bundle CJS (`esbuild`).
- **`desktop/` (`main.ts`, `serverHost.ts`, `serverEntry.ts`, `windowState.ts`, `preload.cts`):**
  - Electron `45.8.3`, electron-builder `26.18.0`, esbuild `0.28.2`, sin módulos nativos.
  - Servidor empaquetado (`server-bundle.cjs`, `1.6 MB`) ejecutado en `utilityProcess` con reinicio automático (máx. 3 en 1 min) y detección de conflicto de puerto `4747`.
  - Ventana `1100×760` (mín. `420×600`), fondo `#101314`, posición validada en pantalla (`ensureOnScreen`), instancia única, bandeja del sistema (minimizar al cerrar, abrir, iniciar con Windows apagado por defecto, importar datos de carpeta anterior copiando sin mover, salir).
  - Seguridad: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, CSP estricta, permisos denegados, navegación limitada a `127.0.0.1:4747`, sin admin (`asInvoker`).
  - Icono propio **"Prioridad Uno"** (`desktop/assets/icon.png` y `icon.ico`, embebido en `Prio.exe` con `signExecutable: false`).
  - `SettingsModal.tsx` añade sección **"Aplicación de escritorio"** cuando se ejecuta dentro de Electron.
- **A13 (`scripts/check-build.mjs`, `start-prio.bat`):** Recompila automáticamente cuando las fuentes son más nuevas que `dist` y abre `Prio.exe` (manteniendo navegador como respaldo).
- **Mediciones (sección 6.4):**
  - Tamaño del instalador `.exe`: **116.39 MB**
  - Memoria RAM en reposo (3 procesos al arrancar con diálogo de bienvenida): **182.9 MB** (objetivo `< 350 MB`)
  - CPU inicial acumulada: **0.52 s** (medición en partida pendiente en `S2-F5`)
  - Nota: sin firma de código, Windows puede mostrar *"Windows protegió su PC"* al instalar; firmar es requisito del lanzamiento público.

## Resumen de fase S2-F3 (Importación en 1 clic: Runas, Hechizos D/F y Sets de ítems seguros)
- **`server/src/connectors/lcuWrite.ts`:** Puerta única de escritura al LCU con lista blanca estricta (4 operaciones: `POST/DELETE` páginas `Prio - `, `PATCH my-selection` solo con `spell1Id`/`spell2Id`, `PUT item-sets` validado). Verificado con escaneo estático en `s2-f3.test.ts` (0 escrituras directas fuera de `lcuWrite.ts`).
- **`server/src/engines/spellsEngine.ts`:** Los 9 hechizos `CLASSIC` del parche `16.24.1`, `chooseSpellPair`, `resolveSpells` (pide `D`/`F` si `flashKey === null`, respeta teclas existentes sin Destello, avisa jungla sin Castigo), validación `mapId === 11` y relectura tras `PATCH`.
- **`server/src/engines/itemSetBuilder.ts` y `server/src/services/itemSetService.ts`:** 8 bloques ordenados dinámicamente según composición enemiga, 100% ítems comprables en mapa 11. Procedimiento seguro en cola: `GET` → validar (abortar con 0 `PUT` si falla) → respaldo en `data/backups/` (conserva el primero + últimos 5) → fusión respetando sets ajenos (incluido `"Prio - mio"` con otro `uid`) → verificación previa → `PUT` → relectura → restauración automática única si falta algún set ajeno.
- **`server/src/services/loadoutService.ts` y endpoints REST:** `GET /api/loadout/preview`, `POST /api/loadout/import`, `POST /api/item-sets/restore`, `DELETE /api/item-sets/prio`. `LoadoutSessionTracker` (`autoImportOnLock` apagado por defecto, 1 sola vez por `sessionKey+championId`, respeta cambios manuales y re-prepara al intercambiar). En modo Demo **nunca** se escribe en LoL.
- **Interfaz (`DraftView.tsx`, `SettingsModal.tsx`):** Selector visual rápido de **Destello (`D` / `F`)** estilo Blitz/iTero con icono real en **Draft** y en **Ajustes**, botón principal **"Preparar partida"** con checkboxes (`Runas`, `Hechizos`, `Tienda`) y resultado por parte, más controles **"Restaurar mis sets de ítems"** y **"Quitar el set de Prio"**.

### Puntos [VERIFICAR] pendientes en LoL real (S2-F3)
- Confirmar en Herramienta de Práctica que `spell1Id = D` y `spell2Id = F` (8.3 #3).
- Confirmar que el set `"Prio - ..."` aparece en la tienda y verificar el valor `map` (8.3 #4).
- Comprobar que los 9 sets anteriores siguen intactos (8.3 #5). Antes de probar, hacer copia manual de `Config\ItemSets.json`.

## Resumen de fase S2-F2 (Calculadora de Back exacta y tono de opción)
- **`server/src/ddragon.ts` y `liveClient.ts`:** `DDRAGON_SCHEMA_VERSION = 2` con escritura atómica de caché. `initDDragonFromDisk()` conserva `schemaVersion: 1` de cachés antiguas para forzar re-descarga sin inventar descuentos (`isDiscountDataAvailable()`). `normalizeItems` usa siempre el coste total de DataDragon, nunca `price` de `:2999`.
- **`server/src/engines/purchaseEngine.ts`:** Motor puro con `quote()` por niveles (máx. 6 niveles, copia de inventario para no gastar dos veces un componente, duplicados por `count` y por espacio, `payNow + crédito === fullCost` verificado en los **254 ítems comprables de la Grieta**), `ownsOrUpgraded()`, `countUsedSlots()`, `canFitPurchase()`, `planTargetPurchase()` y `buildBackOptions()` (hasta 3 opciones deduplicadas: `Avanzar tu build`, `Respuesta situacional`, `Botas y visión`).
- **`server/src/engines/adaptiveBuildEngine.ts` y `LiveCoachView.tsx`:** La Losa ahora se titula **"Opciones para tu próximo back"** con selector de opciones, precio `payNow` grande y subtítulo `"3250 en total · ya tienes 1600"` (o `"sin descuento calculado"` con caché antigua). Tono ajustado a opción (sección 2.4). `adaptiveItemOrder` muestra `payNow` y `discount`.

### Puntos [VERIFICAR] pendientes en LoL real (S2-F2)
- Comprar un componente en Herramienta de Práctica y comprobar que `payNow` coincide exactamente con la tienda oficial (8.3 #6).

## Resumen de fase S2-F1 (LCU WebSocket en tiempo real)
- **`server/src/connectors/lcuSocket.ts`:** Cliente WAMP sobre `wss://127.0.0.1:{puerto}/` con `localHttpsAgent` (nunca `NODE_TLS_REJECT_UNAUTHORIZED`). Suscripción exclusiva a los 3 temas (`gameflow-phase`, `champ-select/v1/session`, `current-summoner`) **antes** de los GET iniciales (si llega un evento en vuelo, gana el evento). Máquina de estados `SIN_LOCKFILE → CONECTANDO → SINCRONIZANDO → EN_VIVO`, comprobación de lockfile cada 2 s, backoff `1/2/5/10 s`, reconexión si cambian puerto/contraseña y sanitización estricta (`sanitizeLcuText`) para que la contraseña jamás aparezca en logs, errores ni snapshot.
- **`server/src/connectors/lcu.ts`:** `normalizeChampSelect` puro (compartido por REST y WS) con `sessionKey`, `timerEndsAt`, `playerSpells` (`{ d, f }`) y `playerLock` (`locked: true` solo con acción `pick` completada). `normalizeClientPhase` añade `Reconnect`, `PreEndOfGame` y `TerminatedInError`.
- **`server/src/state/sessionState.ts` y `server/src/index.ts`:** Separación `champSelect` vs `planChampSelect` (un evento `Delete` limpia Draft pero conserva el Plan). Emisiones agrupadas en ventana de 50 ms (`createBroadcastCoalescer`). Respaldo REST cada 2.5 s si el WS cae, reconciliación cada 15 s si está en vivo. `:2999` cada 1 s solo en `GameStart`/`InProgress`/`Reconnect`, 5 s si LoL está cerrado, detenido en las demás fases.
- **`server/src/engines/draftEngine.ts`, `StatusBar.tsx`, `DraftView.tsx`:** Indicador de conexión distingue **En vivo / Conexión lenta / LoL cerrado** (`lcuTransport`). Tras fijar campeón, la Losa del Draft pasa a **"Campeón fijado"** con su botón **Importar runas**, aunque no estuviera en el Top 3. Cuenta atrás en cliente desde `timerEndsAt`.
- **Nota de preferencia del usuario:** Destello en **`F`** (se integrará con selector visual `D` / `F` estilo Blitz/iTero en `S2-F3`, tanto en Draft como en Ajustes).

### Puntos [VERIFICAR] pendientes en LoL real (S2-F1)
- Cerrar y abrir LoL con Prio abierto → se reconecta solo (8.3 #1).
- Cambiar el campeón mostrado → actualiza al instante sin importar nada (8.3 #2).

## Resumen de fase S2-F0 (Correcciones de la auditoría A1–A12)
- **A1 / A2 (`lcu.ts`, `gameplanEngine.ts`, `GameplanView.tsx`):** `mapPosition` ahora devuelve `Role | null`. Si no hay posición asignada, tu rol usa `config.primaryRole`. El rival de línea (y la alerta de `Gank temprano`) solo se muestra como `"Rival probable"` (`enemyLanerConfidence: 'likely'`) cuando **exactamente un** enemigo sin posición coincide en rol; con 0 o ≥2 queda `null`. Con `:2999` activo, `position` manda y confirma.
- **A3 (`state/sessionState.ts`, `index.ts`):** El `Plan` y las variantes elegidas en Draft (`manualDraftVariants`) se conservan durante `GameStart`, `InProgress`, `Reconnect` y mientras `:2999` esté activo; se limpian al entrar en `EndOfGame`, `WaitingForStats`, `Lobby`, `None`, o al iniciar un nuevo `ChampSelect`.
- **A4 (`matchStore.ts`, `historyService.ts`, `index.ts`):** `ProfileStoreData` guarda `accountKey`, `riotApiPuuid` y `riotApiKeyHash` (compatible con archivos antiguos sin esos campos). Con LoL cerrado + Riot API Key + mismo Riot ID, sincronizar conserva las partidas del disco y usa `riotApiPuuid` (no el PUUID del LCU) para Autopsia. No mezcla historiales si el Riot ID difiere, y cambiar la API Key borra `riotApiPuuid`.
- **A5 / A6 / A7 / A8 (`ddragon.ts`, `liveClient.ts`, `adaptiveBuildEngine.ts`, `LiveCoachView.tsx`):**
  - **A5:** Con 6 ítems completos (sin contar amuleto por ID ni `slot: 6`), devuelve `buildComplete: true`, sin sugerencias de compra ni oro faltante, respetando slots disponibles.
  - **A6:** `ownsOrUpgraded` recorre el árbol `from` (con respaldo estático para botas/componentes) para reconocer mejoras como `3175` (*Zapatos de Lanzahechizos*) y no volver a sugerir `1001`/`3020`.
  - **A7:** La variante elegida en Draft (ej. Shaco AP) se propaga a `Plan` y `En Vivo` (usando también `inferLiveVariantDamage` y stats si no hay selección manual).
  - **A8:** Con `2420` (*Guardabrazo*) ya comprado, no vuelve a sugerir `1029` (*Armadura de Tela*).
- **A9 / A10 (`simulator/scenarios.ts`, `gameplanEngine.ts`):** El escenario Demo resuelve `championId` y `championName` desde `championPool[0]`. Si el jugador no ha elegido campeón, `generateGameplan30s` devuelve `null` (espera).
- **A11 (`lcu.ts`):** `importRunePageToLcu` solo devuelve `NO_SLOT` cuando el error del LCU indica límite de páginas; el resto devuelve `INTERNAL`.
- **A12 (`config.ts`):** `config.json` corrupto se renombra a `config.json.corrupt` (sin perder la API Key) y `saveConfig` escribe de forma atómica (`.tmp` + rename).
- **A13:** Diferido a `S2-F4` según `SPRINT_2_SPEC.md`.

### Puntos [VERIFICAR] pendientes en LoL real (S2-F0)
- **A3:** Confirmar el momento exacto del cambio de fase del LCU durante la pantalla de carga en una partida real.
- **A5:** Confirmar el índice exacto de `slot` del amuleto en `:2999` (mientras tanto también se detecta por ID `3340/3363/3364/3330`).

## Resumen de fases completadas del Sprint 1
- **F0 — Seguridad y confianza:** Runas seguras (nunca borra páginas del usuario), protección `Host`/`Origin` + `PublicUserConfig` sin exponer Riot API Key, `DATA_DIR` único con migración segura, runa `8140` e ítems vigentes `16.24.1`.
- **F1 — Cobertura de los 173 campeones:** `championBase.ts`, `championClassifier.ts`, 55 `curated` (incl. Shaco AD/AP, Teemo, Shen, Heimerdinger, Ezreal con Manamune, Yasuo con `playTip`), `118 base`, `0 auto`, `GET /api/champions`, `POST /api/draft/variant`, `rawChampionName` y `pen: 0`.
- **F2 — Historial multi-jugador, Perfil real, Stats y Autopsia honesta:** `matchStore.ts` (`data/profiles/<sha256_16>.json`), `statsEngine.ts`, `historyService.ts`, Autopsia contra rival de línea real (`lane_opponent`), `deathTimes` para misión temprana, endpoints REST `/api/profile`, `/api/matches`, `/api/matches/sync`, `/api/matches/:gameId/autopsy`, `/api/mission`, `/api/champions/stats` y anti-ruido WS.
- **F3 — Draft Engine con estadísticas personales y variantes:** Bono personal `[-6, +6]` (`0` con `<5` partidas), variantes automáticas de Shaco (`magicShare`), bans por ID numérico, respeto a `zenMode` y etiqueta `"encaje /100"`.
- **F4 — Diseño único "Prioridad Uno":**
  - Paleta `#101314` / `#181D1F` / `#2C3437`, **1 Losa clara `#E9EEEC` por pantalla**, color semántico puro (`AD #F0803C`, `AP #6AA8F7`, `oro #E9B949`, `bien #58BD90`, `peligro #F0646A`).
  - Tipografía **Sofia Sans** + **Sofia Sans Extra Condensed** servida en local (`@fontsource-variable/*`, sin Google Fonts).
  - **Splash Art dinámico** (`ChampionSplash.tsx` con `absolute inset-0`, fallback `splash/` → fondo liso y excepción `FiddleSticks_0.jpg`) en Perfil, Draft, Plan y Autopsia; sin splash en En Vivo.
  - 5 pestañas: **Perfil (inicial) · Draft · Plan · En Vivo · Autopsia**; cambio automático solo al cambiar de fase.
  - **Autopsia** con `map11.png`, gráfico de oro a todo ancho sincronizado con muertes y puntos de quiebre, botones **Anterior / Siguiente** y **Usar como mi misión**.
  - `SettingsModal` con aviso legal de Riot Games.

## Verificación visual realizada (sección 6.3)
- **5 pantallas revisadas** en Demo a `1280px`, `900px` y `420px`: **0 scroll horizontal** en todos los tamaños.
- **1 Losa por pantalla**, ningún texto `< 13px`, fuentes `.woff2` cargadas localmente (sin `fonts.googleapis.com`).
- **En Vivo a `900×700`**: sin Splash Art; Losa (`Compra`), oro gigante, barra `AD/AP` y mayor amenaza visibles por encima del pliegue.
- **Bugs detectados y corregidos durante QA:**
  1. `ChampionSplash.tsx`: faltaba `absolute inset-0` en el contenedor de imagen (empujaba el texto fuera del hero); corregido y verificado en Perfil, Draft, Plan y Autopsia.
  2. `historyService.ts`: en modo Demo, `getMatchAutopsy` devolvía siempre Ahri; ahora refleja la partida elegida (`Syndra 8/2/9`, `Orianna 3/6/4`, etc.) y `Anterior`/`Siguiente` funcionan.

## Próximo paso sugerido: **Prueba real en LoL y preparación de lanzamiento público**
- Completar la checklist de la sección 8.3 en Herramienta de Práctica y 1 partida normal.
- Enviar `docs/RIOT_COMPLIANCE.md` al Riot Developer Portal para aprobación y Production API Key.
- Luego Sprint 3 (backend ligero en la nube, firma de código Windows, auto-actualizador y página de descarga).
