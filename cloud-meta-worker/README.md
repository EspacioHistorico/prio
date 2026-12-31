# Prio Cloud Meta Worker (Feed Central Automático)

Micro-servidor opcional para que **ningún jugador de Prio** necesite jamás una Riot API Key.

## Cómo funciona
1. Se despliega **una sola vez** (ej. en Railway) con **tu** variable `RIOT_API_KEY`.
2. Cada 30 minutos consulta **Riot Challenger-V4 + Match-V5** en `KR`, `EUW`, `NA`, `LAS` y `BR`.
3. Expone `GET /live-pro-builds.json` para que todas las apps de escritorio de Prio se actualicen solas en segundo plano.

## Variables de entorno
- `RIOT_API_KEY` — Tu clave de Riot Games Developer (solo vive en el servidor, nunca en la app del jugador).
- `PORT` — Puerto HTTP (default `8080`).

## Conexión desde la app de escritorio
Configurar `PRIO_META_FEED_URL=https://tu-worker.up.railway.app/live-pro-builds.json`.
