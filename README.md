# Prio — Prioridad Táctica para League of Legends

**Prio** es un compañero táctico ultraligero para *League of Legends*, diseñado para superar a las apps tradicionales (sin Overwolf, sin anuncios in-game, sin lectura de memoria). Funciona **100% sobre APIs oficiales de Riot Games**:

- **LCU API** (cliente local de LoL): detecta Champ Select e importa páginas de runas en 1 clic.
- **Live Client Data API (`127.0.0.1:2999`)**: alimenta la **Calculadora de Próximo Back** y las builds adaptativas en vivo.
- **Riot Web API v5 (Match + Timeline)**: alimenta la **Autopsia Post-Partida**, tu **1 Misión** y el **LP Guard (Detector de Tilt)**.
- **DataDragon**: descarga y cachea iconos y nombres oficiales en español (`es_MX`) del último parche.

---

## Arranque rápido (Doble clic)

Haz doble clic en **`start-prio.bat`**.  
Se abrirá Prio en una ventana limpia estilo app de escritorio apuntando a `http://127.0.0.1:4747`.

---

## 1. Probar con el Simulador Interactivo (sin abrir LoL)

Por defecto Prio inicia en **Modo Simulador**, con 4 escenarios reales:

1. **Draft:** Tu equipo está full AD (Yasuo / Viego / Jinx / Thresh) contra Aatrox / Zac / Zed / Kai'Sa / Soraka. Prio prioriza tu *champion pool* y explica por qué elegir un mago AP con control.
2. **Gameplan 30s:** Tarjetas limpias para tu línea min 1–10, Win Condition 5v5, alertas críticas y **Modo Zen** (oculta winrates negativos y rachas frías de aliados para proteger tu mental).
3. **En Vivo (Próximo Back):** Zed rival va 5/1 y tienes **1,350g**. Usa los botones `+300g` / `+800g` / `1350g` para ver cómo Prio recalcula en tiempo real tus compras urgentes, Cortacuras y penetración.
4. **Autopsia & LP Guard:** Los 2 *Turning Points* con minuto exacto copiable (`mm:ss`), gráfico de *Gold Leak* vs tu elo objetivo, mapa de muertes en la Grieta, tu **1 Misión** y alertas de tilt.

---

## 2. Probar en LIVE con League of Legends

1. Abre el cliente de **League of Legends**.
2. En Prio, cambia el selector superior a **LIVE LoL** (verás `LCU Conectado`).
3. Para probar la **Calculadora de Próximo Back** sin arriesgar LP, entra a la **Herramienta de Práctica**: cuando cargue la partida, `En Vivo :2999` se pondrá activo y leerá tu oro e ítems reales cada 2.5 segundos.

---

## 3. Activar la Autopsia Post-Partida con tus partidas reales

1. Entra en [developer.riotgames.com](https://developer.riotgames.com/) e inicia sesión con tu cuenta de Riot.
2. Copia tu **Development API Key** gratuita (`RGAPI-...`, dura 24h).
3. En Prio, abre **Ajustes** (ícono de engranaje), pega tu API Key, elige tu región (ej. `LA2` o `LA1`) e ingresa tu Riot ID (`Nombre#TAG`).
4. Guarda y pulsa **Analizar mi última partida real** en la pestaña *Autopsia & LP Guard*.

---

## Comandos para desarrollo

```bat
npm.cmd run dev        :: Levanta servidor (:4747) y Vite (:5173)
npm.cmd run typecheck  :: Verifica tipos de servidor y cliente
npm.cmd test           :: Ejecuta tests unitarios de los 4 motores
npm.cmd run build      :: Compila frontend y backend para producción
```
