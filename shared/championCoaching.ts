import type { ChampionComboGuide } from './types.js';

export interface ChampionCounterplayEntry {
  signatureSpell: string;
  howToAvoid: string;
  punishWindow: string;
  repeatedDeathAdvice: string;
  spikeItemHint: string;
}

interface ComboEntry {
  identity: string;
  comboLv3: string;
  comboLv6: string;
  comboTeamfight: string;
  bronzeToPlatTip: string;
}

function normKey(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
}

const CURATED_COMBOS: Record<string, ComboEntry> = {
  fiddlesticks: {
    identity: 'Emboscada AoE y miedo desde zonas sin visión',
    comboLv3: 'Q (miedo) → E (silencio) → W (drenar completo)',
    comboLv6: 'R desde muro sin visión → Q al carry → E → W en el centro',
    comboTeamfight: 'Esperar detrás de muro con visión limpiada y entrar cuando el rival gaste CC.',
    bronzeToPlatTip: 'Cada R desde visión oculta aplica miedo en área; limpia wards antes de canalizar.',
  },
  ahri: {
    identity: 'Movilidad, pick seguro y control de oleada',
    comboLv3: 'E (encanto) → Q → W → básico (Electrocutar)',
    comboLv6: 'R para abrir ángulo → E → Q → W → R para reposicionar',
    comboTeamfight: 'Cazar al carry aislado con E desde flanco o proteger al tirador con E defensiva.',
    bronzeToPlatTip: 'Conviene aguantar la E tras la primera R para asegurar el impacto y no fallar el trade.',
  },
  zed: {
    identity: 'Asesino de ráfaga y presión lateral',
    comboLv3: 'W → E (ralentiza) → doble Q → básico si queda rango',
    comboLv6: 'R → W diagonal de escape → E → triple Q → volver a W',
    comboTeamfight: 'Entrar segundo cuando el rival gasta su CC duro; buscar al tirador o mago sin Zhonya.',
    bronzeToPlatTip: 'Colocar la sombra W antes de salir de R asegura escape instantáneo y más energía.',
  },
  yasuo: {
    identity: 'Duelista móvil que castiga errores de posición',
    comboLv3: 'E en súbdito → Q → básico → E de salida hacia atrás',
    comboLv6: 'Tornado Q3 → R → básico extra mientras cae → Q → E',
    comboTeamfight: 'Guardar W (muro) para el proyectil clave rival y no entrar solo sin levantamiento.',
    bronzeToPlatTip: 'El escudo pasivo decide trades cortos; pelear solo con pasiva lista gana la línea.',
  },
  yone: {
    identity: 'Escaramuzador de doble pico y entrada en área',
    comboLv3: 'E → Q3 (levantar) → W (escudo) → básicos → volver con E',
    comboLv6: 'E → Q3 → R → W → Q → básicos → retorno seguro con E',
    comboTeamfight: 'Buscar 2+ objetivos en línea con R después de que tu frontline absorba el primer CC.',
    bronzeToPlatTip: 'Usar E antes de Q3 permite limpiar el poke recibido y cancelar CC al volver.',
  },
  tryndamere: {
    identity: 'Duelista de presión lateral y all-in prolongado',
    comboLv3: 'Furia alta → E sobre el rival → básicos → W si intenta huir',
    comboLv6: 'All-in con furia llena → E → básicos → R justo al borde de caer',
    comboTeamfight: 'Rinde más presionando línea lateral; en pelea frontal entrar tarde al backline.',
    bronzeToPlatTip: 'Permanecer con más de 50% de furia sube el crítico y cambia por completo los trades.',
  },
  kled: {
    identity: 'Iniciador agresivo de trades con segunda barra de vida',
    comboLv3: 'E → Q (trampa) → 4 golpes de W → E2 para salir',
    comboLv6: 'R para cerrar distancia en río o línea → Q → E → W',
    comboTeamfight: 'Entrar sobre el carry sin movilidad y desmontar solo si puedes recargar coraje.',
    bronzeToPlatTip: 'No gastar la W en súbditos justo antes de buscar pelea: la W decide tu daño.',
  },
  lux: {
    identity: 'Maga de control, pick a rango y limpieza rápida',
    comboLv3: 'E → básico (pasiva) → Q si se acerca → E detona',
    comboLv6: 'Q (raíz) → E → R → detonar E y básico si está en rango',
    comboTeamfight: 'Jugar siempre al máximo rango detrás de aliados; guardar Q contra saltos.',
    bronzeToPlatTip: 'Usar E para asegurar oleadas y poke constante antes de gastar la Q ofensiva.',
  },
  malphite: {
    identity: 'Tanque anti-AD con iniciación decisiva en área',
    comboLv3: 'Q para desgastar → esperar escudo pasivo → E + W en trade corto',
    comboLv6: 'R (imparable) → E (reduce vel. ataque) → W → Q',
    comboTeamfight: 'Paciencia en el flanco hasta que 2+ carries rivales se junten sin salida.',
    bronzeToPlatTip: 'En línea basta farnear seguro y castigar con Q cuando sube el escudo pasivo.',
  },
  teemo: {
    identity: 'Hostigamiento en línea y control de zona con setas',
    comboLv3: 'Básico → Q (ciega justo al empezar su golpe) → básico → W',
    comboLv6: 'Setas en salidas de río y alrededor del objetivo 40 s antes',
    comboTeamfight: 'Cegar al tirador o luchador dependiente de básicos y pelear sobre tus setas.',
    bronzeToPlatTip: 'Las setas en caminos de objetivo ganan peleas antes de que empiecen.',
  },
  singed: {
    identity: 'Presión de oleadas y disrupción constante en peleas',
    comboLv3: 'Q activa → E (lanzar atrás al veneno) → básico en el aire',
    comboLv6: 'R + W (pegar en el suelo) → E para enraizar en el charco',
    comboTeamfight: 'Correr en diagonal partiendo al equipo rival y sacar al carry de su zona segura.',
    bronzeToPlatTip: 'La combinación W + E inmoviliza al rival y garantiza kills en ganks.',
  },
  swain: {
    identity: 'Luchador de área que escala con almas y peleas largas',
    comboLv3: 'E (ida y vuelta) → W donde cae → Q a corto rango',
    comboLv6: 'R activa → E → W → Q cada pocos segundos para sostener curación',
    comboTeamfight: 'Mantener al menos un rival cerca del círculo de R mientras tus carries pegan atrás.',
    bronzeToPlatTip: 'Colocar la W ligeramente detrás del rival tras acertar E asegura ambos impactos.',
  },
  amumu: {
    identity: 'Tanque de iniciación simple y muy efectivo en equipo',
    comboLv3: 'Q → E → W activa → básico para aplicar maldición',
    comboLv6: 'Q → R en grupo rival → E → Q2 si alguno intenta salir',
    comboTeamfight: 'Acompañar siempre a un carry aliado con daño para rematar tu doble CC.',
    bronzeToPlatTip: 'Ahorrar la segunda Q permite cortar escapes o volver a stunear al objetivo clave.',
  },
  alistar: {
    identity: 'Iniciador/protector con control de masas confiable',
    comboLv3: 'W → Q durante el desplazamiento (levantamiento en área)',
    comboLv6: 'W+Q al frente → R al recibir CC → E para stun extra',
    comboTeamfight: 'Elegir entre iniciar al carry rival o expulsar con W al asesino que salta al tuyo.',
    bronzeToPlatTip: 'Dominar W+Q sin fallar y no usar R demasiado pronto mejora el winrate al instante.',
  },
  heimerdinger: {
    identity: 'Control de zona y presión constante de torre',
    comboLv3: '3 torretas en triángulo → E (granada) → W (disparo rayo)',
    comboLv6: 'E (stun) → R+W sobre el objetivo quieto o R+Q para aguantar dive',
    comboTeamfight: 'Preparar torretas en la entrada del objetivo antes de que llegue el equipo rival.',
    bronzeToPlatTip: 'Colocar las torretas separadas evita que un solo hechizo en área las limpie juntas.',
  },
  viego: {
    identity: 'Reset de posesiones en escaramuzas y peleas',
    comboLv3: 'W (cargar stun) → básico → Q → básico (doble golpe)',
    comboLv6: 'E para camuflar → W → Q → R para rematar y encadenar posesión',
    comboTeamfight: 'No iniciar primero; entrar sobre el primer enemigo con poca vida para iniciar cadena.',
    bronzeToPlatTip: 'Tras cada posesión usar sus habilidades básicas rápido y volver a R si peligras.',
  },
  jinx: {
    identity: 'Tiradora hiper-carry con resets de velocidad al matar',
    comboLv3: 'E (trampas tras CC aliado) → W → básicos con minigun',
    comboLv6: 'Q cohete a rango máximo → R a objetivo bajo de vida para reset',
    comboTeamfight: 'Pegar al objetivo más cercano seguro hasta activar la pasiva ¡A toda marcha!',
    bronzeToPlatTip: 'Cambiar a ametralladora en 1v1 corto y cohetes en grupo maximiza el DPS.',
  },
  thresh: {
    identity: 'Cazador de picks con linterna de salvación para carries',
    comboLv3: 'E hacia ti → Q garantizada por la ralentización → básico',
    comboLv6: 'Q → Q2 → E hacia dentro de los muros de R',
    comboTeamfight: 'Dejar la linterna W en la espalda del carry antes de caminar hacia delante.',
    bronzeToPlatTip: 'Empezar con E en rango corto es mucho más fácil de acertar que lanzar Q a ciegas.',
  },
  aatrox: {
    identity: 'Luchador de curación basado en el filo de sus tres Q',
    comboLv3: 'Q1 + E adelante → W → Q2 al centro → Q3 cuando W lo jala',
    comboLv6: 'R para velocidad/curación → Q1+E → W → Q2 → Q3',
    comboTeamfight: 'Apuntar siempre a la zona dulce del filo de Q; allí reside todo su daño y curación.',
    bronzeToPlatTip: 'Combinar Q+E en el último instante dificulta que el rival esquive el filo.',
  },
  zac: {
    identity: 'Iniciador de largo alcance desde ángulos inesperados',
    comboLv3: 'E desde arbusto → W → Q a súbdito + básico al rival → recoger mocos',
    comboLv6: 'E cargado → R (rebotar hacia tus carries) → W constante',
    comboTeamfight: 'Saltar desde detrás de muros para sorprender a los carries sin movilidad.',
    bronzeToPlatTip: 'Recoger cada glóbulo cura y reduce el enfriamiento de W para duelos largos.',
  },
  kaisa: {
    identity: 'Tiradora versátil de ráfaga y reposicionamiento rápido',
    comboLv3: 'Aislado: Q completa → básicos → W cuando tiene 3+ cargas',
    comboLv6: 'W → R al costado seguro → Q aislada → E para invisibilidad',
    comboTeamfight: 'Evolucionar Q y E rápido; usar R para esquivar el golpe grande, no para regalar vida.',
    bronzeToPlatTip: 'Evitar lanzar la Q cuando el rival está rodeado de súbditos: aislada hace mucho más daño.',
  },
  soraka: {
    identity: 'Curación sostenida y silencio en área contra iniciaciones',
    comboLv3: 'Q sobre el rival → W al aliado (transfiere regeneración gratis)',
    comboLv6: 'E bajo los pies del enemigo que salta → Q → W → R en momento clave',
    comboTeamfight: 'Mantener distancia detrás de la frontline y cortar combos con la E instantánea.',
    bronzeToPlatTip: 'Acertar Q antes de curar con W reduce el coste de vida y mantiene presión en línea.',
  },
  darius: {
    identity: 'Luchador de línea dominante que castiga peleas largas',
    comboLv3: 'E → básico → W (cancela animación) → Q en el borde',
    comboLv6: 'Acumular 5 sangrados (E+AA+W+Q) → R para remate y reset',
    comboTeamfight: 'Anotar 5 cargas sobre el tanque más cercano para activar pasiva y repartir R.',
    bronzeToPlatTip: 'Golpear con el filo exterior de Q cura un gran porcentaje de vida y da ventaja real.',
  },
  garen: {
    identity: 'Ejecutor simple, aguante en línea y castigo a mal posicionados',
    comboLv3: 'Básico → Q (quita ralentización) → E pegado al rival',
    comboLv6: 'Q (silencio) → E → R cuando el rival baja de un tercio de vida',
    comboTeamfight: 'Correr con Q hacia el carry o silenciar al asesino que entra sobre tu equipo.',
    bronzeToPlatTip: 'Usar W justo antes de recibir el stun rival reduce muchísimo el daño y su duración.',
  },
  mordekaiser: {
    identity: 'Coloso que aísla al objetivo más importante con R',
    comboLv3: 'E → Q (activa pasiva rápido) → básicos',
    comboLv6: 'E → R al objetivo sin movilidad o jungla enemigo antes del objetivo',
    comboTeamfight: 'Encerrar al jungla rival durante Barón/Dragón para garantizar el objetivo gratis.',
    bronzeToPlatTip: 'La Q aislada sobre un solo blanco pega muchísimo más que en medio de súbditos.',
  },
  illaoi: {
    identity: 'Especialista de pelea 1v2 alrededor de sus tentáculos',
    comboLv3: 'E (espíritu) → Q golpeando espíritu y campeón → W al espíritu',
    comboLv6: 'E al enemigo → esperar a que se acerquen → R → spam de W',
    comboTeamfight: 'Peleas forzadas sin E conectada pierden fuerza; buscar emboscadas con tentáculos.',
    bronzeToPlatTip: 'Acertar E antes de usar R crea un tentáculo extra que multiplica el daño y la curación.',
  },
  renekton: {
    identity: 'Dominador de early con stun garantizado',
    comboLv3: '50+ furia → E → básico → W potenciada → Q → E2 atrás',
    comboLv6: 'R al inicio del trade para furia constante → E → W → Q → E2',
    comboTeamfight: 'Flanquear al carry o cortar con W potenciada escudos grandes como Sett o Lulu.',
    bronzeToPlatTip: 'Conseguir ventaja antes del min 14 y convertirla en placas y Heraldos define la partida.',
  },
  nasus: {
    identity: 'Escalado infinito de Q y presión de torres en lateral',
    comboLv3: 'Farmear con Q; en trade usar E (quita armadura) → W → Q',
    comboLv6: 'W → R → E → Q cada 2 segundos sin parar',
    comboTeamfight: 'Enfriar al tirador enemigo con W mientras se destruye la frontline con Q.',
    bronzeToPlatTip: 'En los primeros 10 minutos vale más sobrevivir y sumar cargas que pelear sin ítem.',
  },
  yorick: {
    identity: 'Amo de la presión lateral capaz de tirar torres solo',
    comboLv3: 'Levantar 3–4 tumbas → E (marca) → W para encerrar',
    comboLv6: 'R (Dama) atrás → E → W → dejar que la Dama y ghouls desgasten',
    comboTeamfight: 'Presionar el lado opuesto al próximo objetivo obliga a 2 rivales a responder.',
    bronzeToPlatTip: 'Ahorrar las tumbas en el suelo para lanzarlas juntas tras impactar E.',
  },
  blitzcrank: {
    identity: 'Pick instantáneo con gancho de largo alcance',
    comboLv3: 'W para acercar → E (knockup garantizado) → Q al escapar',
    comboLv6: 'Q → R (rompe escudos y silencia) → E',
    comboTeamfight: 'A veces caminar hacia delante con W asusta más que lanzar el gancho sin ángulo.',
    bronzeToPlatTip: 'Usar R antes del combo en enemigos con escudos grandes (Sett, Karma, Sterak).',
  },
  nautilus: {
    identity: 'CC encadenado imposible de esquivar en nivel 6',
    comboLv3: 'Q → básico (pasiva raíz) → E (ralentiza) → W (reinicia básico)',
    comboLv6: 'R al carry → Q → básico → E',
    comboTeamfight: 'Asegurar la R sobre el tirador enemigo o proteger a tu carry con básicos pasivos.',
    bronzeToPlatTip: 'La pasiva enraíza al primer básico sobre cada rival: repartir golpes ayuda en peleas.',
  },
  leona: {
    identity: 'Iniciación agresiva y tanque de peleas en línea',
    comboLv3: 'E → Q (stun) → W (escudo) → básicos',
    comboLv6: 'R desde lejos → E → Q → W para encadenar más de 3 s de CC',
    comboTeamfight: 'Entrar sobre el objetivo sin escapatoria cuando tus aliados ya están en rango.',
    bronzeToPlatTip: 'Activar W antes de entrar minimiza el daño recibido mientras esperas seguimiento.',
  },
  pyke: {
    identity: 'Asesino soporte con ejecuciones y oro compartido',
    comboLv3: 'Q (cargar o tap) → E cruzando al rival → básicos',
    comboLv6: 'Q → E → R en forma de X sobre enemigos bajos',
    comboTeamfight: 'Rotar con W en río y esperar al borde de la pelea para encadenar ejecuciones.',
    bronzeToPlatTip: 'En mid/late la fuerza está en picks de visión y R, no en iniciar de frente.',
  },
  morgana: {
    identity: 'Anti-CC con Escudo Negro y prisión de larga duración',
    comboLv3: 'Q → W bajo el enemigo → E al aliado cuando lancen CC',
    comboLv6: 'R → Q justo al terminar la cadena para mantener quieto 5 s',
    comboTeamfight: 'El Escudo Negro (E) sobre el carry en el momento exacto gana peleas enteras.',
    bronzeToPlatTip: 'Guardar E exclusivamente para bloquear ganchos/stuns en lugar de poke mágico.',
  },
  leesin: {
    identity: 'Jungla temprano de gran movilidad y jugada Insec',
    comboLv3: 'Q1 → W a aliado → E1 → básico → Q2',
    comboLv6: 'Q1 → Q2 → ward detrás → W → R hacia tu equipo',
    comboTeamfight: 'Antes del min 20 dominar escaramuzas; en late proteger al carry o buscar ángulo R.',
    bronzeToPlatTip: 'Alternar 2 básicos entre cada habilidad mantiene energía llena y limpia más rápido.',
  },
  kayn: {
    identity: 'Dos formas adaptativas: Sombra (asesino) o Darkin (luchador)',
    comboLv3: 'Q → W → básicos en campamentos y ganks',
    comboLv6: 'W → Q → R para esquivar el CC grande → salir con Q',
    comboTeamfight: 'Contra 3+ blandos elegir Sombra; contra tanques y peleas largas elegir Rhaast.',
    bronzeToPlatTip: 'Usar R para ganar tiempo y esperar enfriamientos antes de volver a Q.',
  },
  masteryi: {
    identity: 'Duelista de escala que limpia peleas si entra segundo',
    comboLv3: 'E activa → básicos → Q para esquivar el CC enemigo',
    comboLv6: 'R + E → básicos → Q para seguir saltos → W para cortar burst',
    comboTeamfight: 'Esperar siempre a que el primer stun se gaste antes de entrar en la pelea.',
    bronzeToPlatTip: 'Usar Q para esquivar habilidades en vez de abrir pelea con Q sube mucho la supervivencia.',
  },
  nocturne: {
    identity: 'Cazador global que castiga a jugadores aislados en lateral',
    comboLv3: 'Q → E (miedo) → W para bloquear el CC de respuesta',
    comboLv6: 'R → Q en vuelo → E → W sobre la habilidad defensiva rival',
    comboTeamfight: 'Apagar la visión con R en objetivos y volar sobre el objetivo más aislado.',
    bronzeToPlatTip: 'Cada vez que R está disponible buscar un objetivo o pick rápido en línea lateral.',
  },
  evelynn: {
    identity: 'Presión invisible constante a partir de nivel 6',
    comboLv3: 'W → E → Q1..Q4 para full clear saludable',
    comboLv6: 'W desde sombra → Q o E para encanto → R de remate y salida',
    comboTeamfight: 'Rodear al equipo enemigo desde atrás para eliminar al carry antes de la pelea.',
    bronzeToPlatTip: 'No forzar peleas largas tras gastar R; volver a invisibilidad para recuperar vida.',
  },
  shaco: {
    identity: 'Trampas, emboscadas y presión psicológica desde early',
    comboLv3: 'Q por espalda → caja W detrás de su salida → básico → E',
    comboLv6: 'Q → R para esquivar golpe fuerte → caja → E para rematar',
    comboTeamfight: 'Si vas AD, eliminar al carry por la espalda; si vas AP, llenar de cajas la zona de objetivo.',
    bronzeToPlatTip: 'Colocar cajas 40 s antes en entradas de río asegura control total del objetivo.',
  },
  katarina: {
    identity: 'Asesina de resets explosivos en peleas desordenadas',
    comboLv3: 'E → W → Q → recoger daga W → E fuera o Q dagger',
    comboLv6: 'Q → E a daga → W → R → E al siguiente reset',
    comboTeamfight: 'Entrar solo cuando ya gastaron el CC principal y haya un blanco bajo de vida.',
    bronzeToPlatTip: 'Priorizar farm seguro hasta primer ítem y buscar rotaciones en río con ventaja.',
  },
  akali: {
    identity: 'Asesina ágil de trades cortos alrededor de su nube',
    comboLv3: 'Q → básico pasiva → W para recuperar energía → Q → E',
    comboLv6: 'R1 → E1 → E2 → Q → básico → R2 para rematar',
    comboTeamfight: 'Moverse dentro de la nube W para dividir la atención del backline rival.',
    bronzeToPlatTip: 'La mayoría de su daño viene del básico potenciado tras cada Q: no omitirlo.',
  },
  fizz: {
    identity: 'Ráfaga cuerpo a cuerpo e invulnerabilidad con E',
    comboLv3: 'Q → básico + W (Electrocutar) → E para salir sin daño',
    comboLv6: 'R desde rango medio → Q → W → E sobre su respuesta',
    comboTeamfight: 'Flanquear al mago o tirador sin movilidad y guardar E para salir vivo.',
    bronzeToPlatTip: 'Conviene ceder súbditos peligrosos niveles 1–2 para llegar con toda la vida al nivel 3.',
  },
  syndra: {
    identity: 'Maga de control con stun a larga distancia y ejecución',
    comboLv3: 'Q → E (empujar esfera) → W → básico',
    comboLv6: 'Q → W → Q → E → R con 5+ esferas sobre el objetivo',
    comboTeamfight: 'Usar E con esferas ya en el suelo para aturdir a 2+ enemigos a la vez.',
    bronzeToPlatTip: 'Juntar fragmentos pasivos priorizando trades cortos y cañones acelera el pico de R.',
  },
  orianna: {
    identity: 'Control de zona y pelea 5v5 con bola sobre el iniciador',
    comboLv3: 'Q → W → E de regreso para escudo + trade limpio',
    comboLv6: 'Q o E sobre un diver aliado → R → W → Q',
    comboTeamfight: 'Poner la bola E sobre tu tanque/iniciador te regala ángulos de R sin arriesgar vida.',
    bronzeToPlatTip: 'Dejar la bola quieta en la entrada del objetivo impide que el rival avance gratis.',
  },
  viktor: {
    identity: 'Mago de escalado con enorme limpieza y daño sostenido',
    comboLv3: 'Q → básico potenciado → E → salir con velocidad',
    comboLv6: 'Q → W bajo sus pies → E → R que persigue al rival',
    comboTeamfight: 'Colocar W encima de tus pies contra asesinos y repartir E evolucionada desde lejos.',
    bronzeToPlatTip: 'Evolucionar la E primero limpia oleadas completas y acelera todo tu oro de mid-game.',
  },
  veigar: {
    identity: 'Escalado infinito y jaula capaz de decidir peleas',
    comboLv3: 'Farmear con Q (doble súbdito si se puede) → W solo en trade seguro',
    comboLv6: 'E (borde de jaula) → W → Q → R para ejecutar',
    comboTeamfight: 'Poner la E cortando pasillos estrechos alrededor de Dragón o Barón.',
    bronzeToPlatTip: 'Colocar el borde de la jaula sobre la salida del rival funciona mejor que encerrarlo al centro.',
  },
  brand: {
    identity: 'Daño en área porcentual muy fuerte contra tanques y grupos',
    comboLv3: 'E → Q (stun en objetivo quemado) → W bajo el stun',
    comboLv6: 'E → Q → W → R en grupo junto de enemigos',
    comboTeamfight: 'Soltar R sobre 2+ objetivos juntos antes de caer maximiza el impacto de la pasiva.',
    bronzeToPlatTip: 'La combinación E+Q asegura el stun rápido si ya aplicaste quemadura previa.',
  },
  xerath: {
    identity: 'Artillería de largo alcance para desgaste previo a objetivos',
    comboLv3: 'W (ralentizar) → Q garantizada → básico para recuperar maná',
    comboLv6: 'E (stun) → W → Q → R para rematar desde lejos',
    comboTeamfight: 'Desgastar 30 s antes de que empiece la pelea por el objetivo.',
    bronzeToPlatTip: 'Mantenerse cerca del límite máximo de alcance impide que divers te alcancen gratis.',
  },
  caitlyn: {
    identity: 'Dominio temprano por rango y trampas bajo control aliado',
    comboLv3: 'Trampa W tras stun aliado → disparo cabeza → Q → E',
    comboLv6: 'E → Q rápida en el salto → disparo cabeza → R al que escapa',
    comboTeamfight: 'Llenar de trampas W la entrada de la torre o el borde de la pelea.',
    bronzeToPlatTip: 'Aprender el combo E+Q+básico multiplica tu daño cuando un luchador se acerca.',
  },
  ezreal: {
    identity: 'Poke seguro con gran movilidad si aciertas Q',
    comboLv3: 'W → Q (detona W) → E solo para escapar o rematar seguro',
    comboLv6: 'R a la oleada/pelea → W → Q → básicos entre habilidades',
    comboTeamfight: 'Sumar básicos entre cada Q en vez de solo lanzar hechizos duplica tu DPS.',
    bronzeToPlatTip: 'Guardar la E defensiva evita morir ante ganks y asesinos en mid-game.',
  },
  missfortune: {
    identity: 'Presión de línea con Q y pelea explosiva con R en área',
    comboLv3: 'Q rebote en súbdito muerto → E → básicos con velocidad W',
    comboLv6: 'E (ralentizar) → R en pasillo o sobre CC de tu equipo',
    comboTeamfight: 'Posicionarse detrás de un muro o lejos del CC antes de canalizar R completa.',
    bronzeToPlatTip: 'La Q de rebote en un súbdito bajo hace crítico y gana líneas en segundos.',
  },
  ashe: {
    identity: 'Iniciación global con R y ralentización constante',
    comboLv3: 'W → básicos → Q al completar cargas de enfoque',
    comboLv6: 'R para abrir pick → E para visión → W → Q',
    comboTeamfight: 'Mantener distancia con W y kitear sin dejar que el rival llegue a rango cuerpo a cuerpo.',
    bronzeToPlatTip: 'Usar la E hacia el jungla enemigo revela su ruta y protege a todo tu equipo.',
  },
  draven: {
    identity: 'Snowball temprano agresivo guiando dos hachas',
    comboLv3: 'Q x2 → W → E para cortar dashes → básicos guiando hachas',
    comboLv6: 'W → E → R ida y vuelta para cobrar la pasiva de oro',
    comboTeamfight: 'Jugar paciente al borde y recoger hachas hacia atrás mientras kiteas.',
    bronzeToPlatTip: 'Cobrar tu pasiva sin morir vale más que perseguir una kill dudosa.',
  },
  samira: {
    identity: 'Tiradora all-in que brilla subiendo rango S',
    comboLv3: 'Básico → Q → básico → E cuando aliado conecta CC',
    comboLv6: 'AA → Q → E+Q → W (bloquea proyectil) → R estilo S',
    comboTeamfight: 'Entrar cuando tu soporte o tanque inicie y ya hayan salido los stuns rivales.',
    bronzeToPlatTip: 'Alternar básico y habilidad distinta es la única forma de cargar rango S en 2 s.',
  },
  vayne: {
    identity: 'Duelista anti-tanques de gran movilidad en late',
    comboLv3: 'Básico → Q → básico (activa 3 cargas W)',
    comboLv6: 'R → Q (invisibilidad 1 s para reposicionar) → E al muro',
    comboTeamfight: 'Alinear la E hacia un muro en lugar de empujar lejos al rival.',
    bronzeToPlatTip: 'En línea buscar farm limpio y trades rápidos de 3 golpes sin alargar demasiado.',
  },
  ekko: {
    identity: 'Escaramuzas rápidas, stun de zona y salida segura con R',
    comboLv3: 'E1 → Q → E2 → básico (3 cargas pasiva) → salir rápido',
    comboLv6: 'W desde sombra → E → Q → R si el rival agrupa cerca de tu clon',
    comboTeamfight: 'Vigilar la posición del clon de R; pasar por encima de 2 rivales hace burst enorme.',
    bronzeToPlatTip: 'La pasiva de 3 golpes da mucha velocidad: entrar, activar y salir es tu ciclo.',
  },
  diana: {
    identity: 'Salto rápido y pelea 5v5 explosiva con R',
    comboLv3: 'Q → E (se resetea) → W → básicos → E2',
    comboLv6: 'Q → E → W → R en grupo enemigo → Zhonya',
    comboTeamfight: 'Asegurar que Q golpee antes de E para conservar el reset de movilidad.',
    bronzeToPlatTip: 'Si vas por delante, Zhonya te permite entrar primero con R sin explotar.',
  },
  talon: {
    identity: 'Asesino de roaming rápido por muros',
    comboLv3: 'W ida y vuelta → Q rango corto → básico (pasiva sangrado)',
    comboLv6: 'W → R → Q cuerpo a cuerpo → básico para detonar sangrado',
    comboTeamfight: 'Usar muros con E para llegar desde ángulos donde el rival no tiene visión.',
    bronzeToPlatTip: 'Empujar línea rápido con W y rotar con jungla genera ventajas tempranas enormes.',
  },
  sylas: {
    identity: 'Luchador de curación que roba las mejores R rivales',
    comboLv3: 'E1 → Q → E2 (stun) → básico → W (curación) → básico',
    comboLv6: 'Robar R clave enemiga → E1 → R → E2 → W baja de vida',
    comboTeamfight: 'Elegir la R enemiga más impactante (Malphite, Amumu, Alistar, Swain) antes de pelear.',
    bronzeToPlatTip: 'Reservar W para cuando bajas del 40% de vida aumenta muchísimo su curación.',
  },
  irelia: {
    identity: 'Duelista de movilidad infinita sobre súbditos bajos',
    comboLv3: 'Q en 3 súbditos (4 cargas pasiva) → E → Q → básicos → Q',
    comboLv6: 'R → Q → E → Q → básicos → W para bloquear burst',
    comboTeamfight: 'Buscar llegar siempre con la pasiva cargada y entrar sobre carries sin movilidad.',
    bronzeToPlatTip: 'Usar W para absorber la habilidad más fuerte del rival en lugar de solo poke.',
  },
  riven: {
    identity: 'Luchadora de combos rápidos y movilidad constante',
    comboLv3: 'Q1 → AA → Q2 → AA → Q3 → W → E para salir',
    comboLv6: 'R1 → E → W → Q → R2 para ejecutar',
    comboTeamfight: 'Flanquear al backline o frenar al diver aliado con W y Q3.',
    bronzeToPlatTip: 'Dar un básico entre cada Q aumenta enormemente tu daño sin gastar más recursos.',
  },
  camille: {
    identity: 'Aislamiento del carry rival y daño verdadero con Q2',
    comboLv3: 'Q1 en súbdito → E al muro → E2 stun → básico → Q2',
    comboLv6: 'E al carry → R (encierra) → W → Q2 con daño verdadero',
    comboTeamfight: 'Esperar 1.5 s entre Q1 y Q2 es el secreto para convertir todo el daño en verdadero.',
    bronzeToPlatTip: 'Pelear alrededor del escudo pasivo gana intercambios cortos gratis en top.',
  },
  fiora: {
    identity: 'La mejor duelista 1v1 contra tanques y bruisers',
    comboLv3: 'Q al punto vital → W sobre su CC → E → básicos',
    comboLv6: 'R → golpear vitales rápido rodeando al enemigo para activar curación',
    comboTeamfight: 'Aportar mucha presión lateral en mid/late obligando a 2 enemigos a defenderte.',
    bronzeToPlatTip: 'Usar W justo contra el stun del rival da la vuelta al duelo en el acto.',
  },
  jax: {
    identity: 'Duelista anti-básicos que escala fuerte a 2–3 ítems',
    comboLv3: 'E activa → Q salto → básico + W (reinicio) → stun E',
    comboLv6: 'Preparar 2 golpes en súbdito → Q → básico (R) + W → E',
    comboTeamfight: 'Saltar sobre el tirador o peleador de básicos y activar R para aguantar el enfoque.',
    bronzeToPlatTip: 'Permanecer con E disponible para cortar ataques y escapar ante ganks.',
  },
  warwick: {
    identity: 'Cazador temprano de curación explosiva',
    comboLv3: 'E1 (reducción de daño) → Q sostenida (pasa detrás) → E2 (miedo)',
    comboLv6: 'R desde lejos sobre objetivo bajo → E → Q → básicos',
    comboTeamfight: 'Aguantar el foco con E mientras las Q y básicos sostienen la barra de vida.',
    bronzeToPlatTip: 'Mantener pulsada Q para seguir dashes o atravesar al rival cortando su huida.',
  },
  volibear: {
    identity: 'Luchador de dive y presión constante de early',
    comboLv3: 'E delante del rival → Q (stun dentro de E) → W → básicos',
    comboLv6: 'E → Q → W → R (desactiva torres) para dive limpio',
    comboTeamfight: 'Lanzar la segunda W sobre el mismo blanco marcado para curar fuerte.',
    bronzeToPlatTip: 'Acertar el rayo E justo donde cae el stun de Q garantiza escudo y burst.',
  },
  sett: {
    identity: 'Luchador de castigo que devuelve el daño recibido con W',
    comboLv3: 'E (stun si hay súbdito detrás) → 2 básicos → Q → W al máximo',
    comboLv6: 'R con el tanque rival hacia sus carries → E → W llena',
    comboTeamfight: 'Lanzar con R al tanque más grande del rival directamente sobre su backline.',
    bronzeToPlatTip: 'Guardar W hasta tener la barra amarilla alta convierte un mal trade en victoria.',
  },
  ornn: {
    identity: 'Tanque de utilidad que mejora ítems del equipo',
    comboLv3: 'Q → E (golpe contra pilar) → W → básico (rompe frágil)',
    comboLv6: 'R1 → Q → R2 de regreso → W → básico frágil',
    comboTeamfight: 'Iniciar con R desde rango seguro y usar la mejora de ítems en tus aliados en nivel 14+.',
    bronzeToPlatTip: 'Detonar la marca frágil con básico después de W hace daño porcentual masivo.',
  },
  drmundo: {
    identity: 'Tanque regenerador que castiga equipos con poco cortacuras',
    comboLv3: 'Q para farmear seguro → E (empuja súbdito) → W ante burst',
    comboLv6: 'Activar R al bajar del 50% de vida → Q constante → E',
    comboTeamfight: 'Poner el cuerpo delante de los carries y absorber el primer CC con la pasiva.',
    bronzeToPlatTip: 'Recoger el frasco de la pasiva reduce el enfriamiento y ahorra mucha vida en línea.',
  },
  chogath: {
    identity: 'Tanque gigante con ejecución verdadera de objetivos',
    comboLv3: 'Q bajo los pies → W (silencio) → E (ralentización)',
    comboLv6: 'Q → W → E → R cuando el indicador rojo aparece sobre el rival',
    comboTeamfight: 'Combinar R con Castigo o asegurar objetivos épicos cuando bajan de 1000+ vida.',
    bronzeToPlatTip: 'Comer súbditos o monstruos temprano cuando R no se va a usar pronto suma vida gratis.',
  },
};

const CURATED_COUNTERPLAY: Record<string, ChampionCounterplayEntry> = {
  fiddlesticks: {
    signatureSpell: 'R — Tormenta de Cuervos (salto desde muros sin visión)',
    howToAvoid: 'Coloca visión detrás de los muros de río y picuchillos; evita pelear pegado a paredes oscuras.',
    punishWindow: 'Cortar su W (Drenar) con cualquier CC lo deja sin daño ni curación.',
    repeatedDeathAdvice: 'Fiddlesticks te está cazando con R desde muros sin visión: juega por el lado abierto del carril, lleva Centinela de Control en muros y prioriza Zhonya o Velo.',
    spikeItemHint: 'Con Malignidad/Zhonya su R vuelve mucho antes y se vuelve invulnerable al saltar.',
  },
  zed: {
    signatureSpell: 'R — Marca de la Muerte (aparece siempre a tu espalda)',
    howToAvoid: 'Apunta tu CC a tu propia espalda cuando salga de R y evita quedarte con poca vida cerca de su W.',
    punishWindow: 'Cuando gasta la sombra W tiene ~18 s sin movilidad ni poke fuerte.',
    repeatedDeathAdvice: 'Zed te ha bajado varias veces: prioriza Armadura/Zhonya temprano, guarda tu defensa para el instante en que aparece detrás y evita avanzar solo por río.',
    spikeItemHint: 'Con primer ítem de letalidad su combo R+W+Q puede bajar a un carry desde el 70% de vida.',
  },
  tryndamere: {
    signatureSpell: 'R — Furia Inmortal (5 s sin poder morir)',
    howToAvoid: 'Usa trades cortos antes de que cargue furia; con su R activa aléjate y espera que termine.',
    punishWindow: 'Sin su R es muy vulnerable a CC, ralentizaciones y ceguera en 2v1.',
    repeatedDeathAdvice: 'Tryndamere te está superando en all-in: busca Punteras de Acero / Presagio o Zhonya, y corta la pelea en cuanto enciende su R.',
    spikeItemHint: 'Con su primer ítem de crítico sus golpes ganan fuerza en trades largos.',
  },
  ahri: {
    signatureSpell: 'E — Encanto (CC clave para iniciar el combo)',
    howToAvoid: 'Mantén súbditos entre tú y Ahri para bloquear su E.',
    punishWindow: 'Si falla la E pierde gran parte de su burst durante 12 s.',
    repeatedDeathAdvice: 'Ahri te está acertando el Encanto: muévete en perpendicular, usa los súbditos como escudo y prioriza Resistencia Mágica ligera.',
    spikeItemHint: 'Con Malignidad tiene R mucho más frecuente para buscar flancos y picks.',
  },
  yasuo: {
    signatureSpell: 'Q3 — Tornado + Muro de Viento (W)',
    howToAvoid: 'Aléjate cuando tenga el tornado listo y no lances tu habilidad clave contra su muro W.',
    punishWindow: 'Sin escudo pasivo y con oleada corta pierde movilidad para escapar.',
    repeatedDeathAdvice: 'Yasuo te está castigando en la oleada: rompe su escudo con un básico antes de tradear y evita pelear cerca de muchos súbditos aliados.',
    spikeItemHint: 'Con 2 ítems de crítico alcanza su pico de daño y necesita respeto en 1v1.',
  },
  yone: {
    signatureSpell: 'E — Espíritu Desatado + Q3 / R',
    howToAvoid: 'Esquiva lateralmente su Q3 y R; no te quedes en línea recta cuando sale de E.',
    punishWindow: 'Cuando gasta E queda sin escape seguro durante varios segundos.',
    repeatedDeathAdvice: 'Yone te está bajando en entradas con E: aguanta tu CC para cuando avanza en línea recta y busca anti-crítico o armadura temprana.',
    spikeItemHint: 'Con 2 ítems de crítico su daño sostenido en peleas largas se dispara.',
  },
  blitzcrank: {
    signatureSpell: 'Q — Agarre Cohete (gancho decisivo)',
    howToAvoid: 'Quédate detrás de súbditos aliados y no camines en pasillos estrechos sin visión.',
    punishWindow: 'Cuando falla la Q queda sin amenaza real durante 18 s.',
    repeatedDeathAdvice: 'Blitzcrank te está enganchando demasiado: juega siempre tras la oleada, evita revisar arbustos oscuros y pide control de visión en el lado de río.',
    spikeItemHint: 'Con botas de movimiento rápido puede rotar a mid y cazar en río fácilmente.',
  },
  nautilus: {
    signatureSpell: 'Q — Ancla + R — Carga de Profundidad',
    howToAvoid: 'No te quedes delante de tus aliados ni pegado a muros cerca del río.',
    punishWindow: 'Si falla el gancho queda expuesto al poke de rango.',
    repeatedDeathAdvice: 'Nautilus te está atrapando con Q/R: usa limpiadores o resistencia mágica/tenacidad y mantén distancia de iniciación en objetivos.',
    spikeItemHint: 'Con Solari/Vow multiplica el aguante de su equipo en 5v5.',
  },
  lux: {
    signatureSpell: 'Q — Hechizo Luminoso (raíz que garantiza R)',
    howToAvoid: 'Muévete siempre en diagonal tras cada básico para evitar su Q y E.',
    punishWindow: 'Cuando gasta Q no tiene defensa contra entradas rápidas.',
    repeatedDeathAdvice: 'Lux te está acertando Q+R: prioriza botas temprano para esquivar mejor y espera a ver su Q fallada antes de comprometer la pelea.',
    spikeItemHint: 'Con Luden/Llamasombría una sola Q+R puede eliminar a un objetivo blando.',
  },
  malphite: {
    signatureSpell: 'R — Fuerza Imparable (iniciación en área)',
    howToAvoid: 'No te agrupes pegado a tus carries en pasillos estrechos cuando Malphite está vivo.',
    punishWindow: 'Es vulnerable a daño mágico sostenido antes de completar Resistencia Mágica.',
    repeatedDeathAdvice: 'Malphite te está atrapando con su R: sepárate unos pasos del resto de tus carries y evalúa Zhonya/Velo de Banshee.',
    spikeItemHint: 'Con armadura completa reduce muchísimo el daño de campeones físicos.',
  },
  darius: {
    signatureSpell: 'E — Atrapar + pasiva de 5 sangrados',
    howToAvoid: 'Evita alargar el intercambio a 5 golpes; métete pegado a él si no puedes salir de la Q.',
    punishWindow: 'Sin E ni botas de velocidad tiene dificultad para alcanzar rangos largos.',
    repeatedDeathAdvice: 'Darius te está ganando trades largos: juega intercambios muy cortos, no le regales 5 cargas y busca apoyo para bajarlo antes.',
    spikeItemHint: 'Con Cortasendas/Botas rápidas puede cerrar distancia mucho más fácil.',
  },
  garen: {
    signatureSpell: 'Q (silencio) + R (ejecución verdadera)',
    howToAvoid: 'Corta trades antes de quedar por debajo del 35% de vida cerca de su R.',
    punishWindow: 'Tras gastar Q y E queda sin herramientas de persecución.',
    repeatedDeathAdvice: 'Garen te está ejecutando con R: resetea cuando bajes de media vida y evita pelear cuerpo a cuerpo sin ventaja clara.',
    spikeItemHint: 'Con Cortasendas su persecución en mid-game sube drásticamente.',
  },
  mordekaiser: {
    signatureSpell: 'R — Reino de la Muerte (1v1 forzado)',
    howToAvoid: 'Esquiva su E lateralmente y no pelees aislado lejos de tus aliados.',
    punishWindow: 'Si falla E y Q pierde casi toda su presión en línea.',
    repeatedDeathAdvice: 'Mordekaiser te está encerrando con R: prioriza Resistencia Mágica y Fajín si eres el blanco clave en objetivos.',
    spikeItemHint: 'Con Rylai cada toque de pasiva te ralentiza y hace imposible escapar.',
  },
  illaoi: {
    signatureSpell: 'E — Prueba de Espíritu',
    howToAvoid: 'Usa súbditos para bloquear su E; si te saca el espíritu y activa R, aléjate unos segundos.',
    punishWindow: 'Sin E acertada pierde gran parte de su daño en pelea.',
    repeatedDeathAdvice: 'Illaoi te está ganando con E+R: no pelees dentro de sus tentáculos y busca apoyo solo cuando ya haya fallado su E.',
    spikeItemHint: 'Con un ítem de luchador su curación en 1v2 se dispara.',
  },
  aatrox: {
    signatureSpell: 'Filos exteriores de Q + W (cadenas)',
    howToAvoid: 'Sal por el costado de la W y acércate o aléjate del borde dulce de cada Q.',
    punishWindow: 'Con cortacuras temprano su curación en peleas largas baja muchísimo.',
    repeatedDeathAdvice: 'Aatrox te está acertando el filo de Q: compra cortacuras (800g) pronto y muévete lateralmente en cada casteo.',
    spikeItemHint: 'Con Eclipse/Cielo Desgarrado se vuelve una amenaza alta en escaramuzas.',
  },
  katarina: {
    signatureSpell: 'Dagas en el suelo + R — Loto Mortal',
    howToAvoid: 'Nunca pises el círculo alrededor de sus dagas en línea o teamfight.',
    punishWindow: 'Cualquier CC duro corta su R al instante.',
    repeatedDeathAdvice: 'Katarina te está sorprendiendo con dagas: mantén distancia de los círculos y guarda tu CC exclusivamente para su R.',
    spikeItemHint: 'Con su primer ítem de burst puede rotar a bot/top y encadenar resets.',
  },
  akali: {
    signatureSpell: 'W — Velo del Crepúsculo + E (shuriken)',
    howToAvoid: 'Aléjate de su nube W mientras esté activa y no te expongas en línea recta a su E.',
    punishWindow: 'Sin nube W y con poca energía queda muy vulnerable.',
    repeatedDeathAdvice: 'Akali te está cazando con E/R: usa los súbditos para bloquear E y no entres a pelear dentro de su nube de humo.',
    spikeItemHint: 'Con Hextech/Llamasombría puede borrar objetivos blandos en un segundo.',
  },
  fizz: {
    signatureSpell: 'R — Carnada de Tiburón + E (invulnerable)',
    howToAvoid: 'Mantén distancia cuando su R está disponible y no lances CC antes de que gaste E.',
    punishWindow: 'Cuando gasta E (el salto del tridente) pierde su único escape.',
    repeatedDeathAdvice: 'Fizz te está borrando con R+Q: prioriza Resistencia Mágica o Zhonya temprana y farmea seguro sin regalar all-in.',
    spikeItemHint: 'Con Perdición del Liche su combo Q+W se vuelve letal.',
  },
  evelynn: {
    signatureSpell: 'W — Seducción (marca invisible) + R',
    howToAvoid: 'Coloca Centinelas de Control en entradas de jungla y retrocede apenas veas el corazón de W.',
    punishWindow: 'Sin su R es frágil y no puede escapar de un focus rápido.',
    repeatedDeathAdvice: 'Evelynn te está cazando invisible: evita avanzar solo sin Centinela de Control y juega pegado a aliados cuando aparezca la marca.',
    spikeItemHint: 'Con Sombrero/Llamasombría elimina incluso a luchadores con una sola entrada.',
  },
  nocturne: {
    signatureSpell: 'R — Paranoia (apagón y salto largo)',
    howToAvoid: 'No te separes solo en línea lateral cuando Nocturne no está visible en el mapa.',
    punishWindow: 'Su escudo W solo bloquea un hechizo: rómpelo con habilidad menor antes del CC.',
    repeatedDeathAdvice: 'Nocturne te está castigando aislado con R: agrupa cerca de tus aliados, lleva defensa contra burst físico o Zhonya.',
    spikeItemHint: 'Con Experimentado/Axiom su R vuelve constantemente para cazar.',
  },
  masteryi: {
    signatureSpell: 'Q — Golpe Fulgurante (esquiva habilidades)',
    howToAvoid: 'Guarda tu CC para el instante en que termina su Q, nunca lo lances antes.',
    punishWindow: 'Un solo CC coordinado tras salir de Q lo frena por completo.',
    repeatedDeathAdvice: 'Master Yi te está pasando por encima: no pelees en solitario sin CC, agrupa y espera a que salga de Q para enfocarlo.',
    spikeItemHint: 'Con Espada del Rey Arruinado + Guinsoo derrite incluso a tanques.',
  },
  kayn: {
    signatureSpell: 'E (cruza muros) + R (se esconde en ti)',
    howToAvoid: 'Vigila muros de jungla y no regales peleas cortas que carguen rápido su forma.',
    punishWindow: 'En juego temprano es más débil que la mayoría de junglas.',
    repeatedDeathAdvice: 'Kayn te está sorprendiendo por muros: respeta las esquinas cercanas a su jungla y compra armadura o cortacuras si es Rhaast.',
    spikeItemHint: 'Al transformarse da un salto brusco de poder en escaramuzas.',
  },
  shaco: {
    signatureSpell: 'Q (invisibilidad) + cajas W en arbustos',
    howToAvoid: 'Coloca Lente del Oráculo y Centinelas de Control antes de avanzar por entradas oscuras.',
    punishWindow: 'No persigas a Shaco hacia sus cajas: fuerza el objetivo en otro lado.',
    repeatedDeathAdvice: 'Shaco te está emboscando por la espalda: cuida tu flanco al empujar y evita seguirlo con poca vida.',
    spikeItemHint: 'Con letalidad o quemadura de cajas castiga mucho las rotaciones descuidadas.',
  },
  leona: {
    signatureSpell: 'E — Hoja Cenit + R — Llamarada Solar',
    howToAvoid: 'Mantén rango fuera de su E y sepárate de tus aliados para no caer dos en su R.',
    punishWindow: 'Si falla E queda expuesta a poke de rango.',
    repeatedDeathAdvice: 'Leona te está encadenando CC: juega al límite de su rango, usa Tenacidad/Botas de Mercurio y espera a que gaste W.',
    spikeItemHint: 'Con Solari resiste muchísimo y protege a su carry en el all-in.',
  },
  pyke: {
    signatureSpell: 'Q (gancho) + R — Muerte de las Profundidades',
    howToAvoid: 'No te quedes con poca vida cerca de su R y bloquea su Q detrás de súbditos.',
    punishWindow: 'Muy frágil si falla el gancho o queda sin E de escape.',
    repeatedDeathAdvice: 'Pyke te está ejecutando con R: resetea antes de quedarte bajo el umbral rojo y prioriza visión en el río.',
    spikeItemHint: 'Con letalidad su velocidad de roaming y umbral de ejecución crecen rápido.',
  },
  amumu: {
    signatureSpell: 'Q (doble venda) + R — Maldición',
    howToAvoid: 'No te agrupes en círculo en río y usa súbditos para bloquear su Q.',
    punishWindow: 'En juego temprano sufre contra invasiones y daño sostenido.',
    repeatedDeathAdvice: 'Amumu te está enganchando con Q+R: juega separado unos pasos de tu equipo y busca Tenacidad o Resistencia Mágica.',
    spikeItemHint: 'Con Quemadura/Malignidad su daño en grupo se vuelve muy peligroso.',
  },
  zac: {
    signatureSpell: 'E — Honda Elástica (salto desde muros)',
    howToAvoid: 'Coloca visión detrás de paredes largas y prepara CC para cortarlo en el aire.',
    punishWindow: 'Si le cortan la E en vuelo queda vendido sin escape.',
    repeatedDeathAdvice: 'Zac te está saltando desde muros sin visión: coloca wards profundos en río y pisa lejos de las paredes.',
    spikeItemHint: 'Con armadura/vida escala muy fuerte como iniciador y aguanta mucho.',
  },
  soraka: {
    signatureSpell: 'W (curación continua) + E (silencio en área)',
    howToAvoid: 'Compra cortacuras temprano y enfoca primero a Soraka si se adelanta en la pelea.',
    punishWindow: 'Es muy blanda si se expone fuera de su backline.',
    repeatedDeathAdvice: 'Soraka está sosteniendo todas las peleas rivales: compra cortacuras (800g) cuanto antes y evita alargar peleas frontales.',
    spikeItemHint: 'Con Renovación de Piedra Lunar multiplica las curaciones del equipo entero.',
  },
  syndra: {
    signatureSpell: 'E — Dispersar a los Débiles (stun con esfera)',
    howToAvoid: 'Camina en diagonal respecto a las esferas en el suelo para no recibir stun.',
    punishWindow: 'Sin E tiene poco escape contra entradas laterales.',
    repeatedDeathAdvice: 'Syndra te está aturdiendo con esferas: no te pares en línea recta detrás de sus orbes y busca Resistencia Mágica.',
    spikeItemHint: 'Al llegar a 100+ fragmentos su R ejecuta objetivos con mucha vida.',
  },
  veigar: {
    signatureSpell: 'E — Horizonte de Sucesos (jaula)',
    howToAvoid: 'No te quedes en el borde de la jaula y espera fuera de rango cuando la lanza.',
    punishWindow: 'Con la jaula en enfriamiento es muy vulnerable a picks rápidos.',
    repeatedDeathAdvice: 'Veigar te está atrapando en la jaula: evalúa Botas de Mercurio/Velo de Banshee y fuerza peleas solo cuando gaste la E.',
    spikeItemHint: 'Con Sombrero Mortal alcanza burst letal incluso con un solo combo.',
  },
  brand: {
    signatureSpell: 'R — Piroclasma (rebota en grupo)',
    howToAvoid: 'Sepárate de tus aliados cuando lance R para cortar los rebotes.',
    punishWindow: 'Sin Q para aturdir es muy blando ante entradas directas.',
    repeatedDeathAdvice: 'Brand te está quemando en área: abre formación en teamfight y prioriza Resistencia Mágica.',
    spikeItemHint: 'Con Tormento de Liandry derrite barras de vida enteras en segundos.',
  },
  warwick: {
    signatureSpell: 'R — Presión Infinita + curación baja de vida',
    howToAvoid: 'No camines con poca vida cerca de su rastro y prioriza cortacuras temprano.',
    punishWindow: 'Fácil de kitear si falla su R.',
    repeatedDeathAdvice: 'Warwick te está cazando bajo de vida: compra cortacuras (800g) pronto y no extiendas la estancia en línea con menos de media vida.',
    spikeItemHint: 'Con Hoja/Fuerza de la Trinidad sus escaramuzas se vuelven muy peligrosas.',
  },
  swain: {
    signatureSpell: 'E (garra de vuelta) + R — Ascensión',
    howToAvoid: 'Esquiva la vuelta de E y aléjate de su círculo rojo cuando activa R para cortarlo.',
    punishWindow: 'Sin enemigos cerca su R se apaga rápido.',
    repeatedDeathAdvice: 'Swain te está curando demasiado en pelea: compra cortacuras (800g) y sal de su círculo de R antes de volver a entrar.',
    spikeItemHint: 'Con Rylai + Malignidad atrapa a todo el equipo dentro de su área.',
  },
  jinx: {
    signatureSpell: 'Pasiva ¡A toda marcha! (reset de velocidad)',
    howToAvoid: 'Evita regalar la primera kill/asistencia en teamfight: sin pasiva no corre.',
    punishWindow: 'Sin movilidad propia es vulnerable a flancos y picks.',
    repeatedDeathAdvice: 'Jinx está tomando resets con su pasiva: prioriza enfocarla con flanco o esperar su E antes de entrar.',
    spikeItemHint: 'Con 2–3 ítems de crítico su alcance de cohetes domina las peleas frontales.',
  },
  kaisa: {
    signatureSpell: 'Q aislada + W de marca + R',
    howToAvoid: 'Mantente cerca de súbditos para dividir el daño de Q y esquiva su W.',
    punishWindow: 'Antes de evolucionar Q su daño es mucho más manejable.',
    repeatedDeathAdvice: 'Kai\'Sa te está borrando aislado: pelea cerca de tus súbditos o aliados y no regales marcas de W gratis.',
    spikeItemHint: 'Cuando evoluciona Q y E su potencial de duelo y supervivencia crece mucho.',
  },
  caitlyn: {
    signatureSpell: 'W (trampas) + Q/pasiva de largo rango',
    howToAvoid: 'Mira el suelo antes de cruzar torres y arbustos para no pisar trampas.',
    punishWindow: 'Su mid-game es más débil antes de completar 3 ítems de crítico.',
    repeatedDeathAdvice: 'Caitlyn te está castigando por rango: cede súbditos peligrosos en nivel 1–3 y evita pisar trampas bajo torre.',
    spikeItemHint: 'Con 3 ítems de crítico sus tiros a la cabeza bajan media barra de vida.',
  },
  draven: {
    signatureSpell: 'Q (hachas giratorias de alto daño temprano)',
    howToAvoid: 'No pelees 2v2 frontal en niveles 1–4 y espera ganks o pico de nivel 6.',
    punishWindow: 'Si pierde sus hachas o muere antes de cobrar pasiva se frena fuerte.',
    repeatedDeathAdvice: 'Draven te está sacando ventaja temprana: protege tu barra de vida, busca armadura barata y espera ayuda de equipo.',
    spikeItemHint: 'Con su primer ítem de crítico/sanguinaria domina trades cortos.',
  },
  vayne: {
    signatureSpell: 'W (daño verdadero cada 3 golpes) + R+Q',
    howToAvoid: 'No te pares junto a muros para evitar el stun de su E.',
    punishWindow: 'Muy débil en early frente a poke de rango y limpieza rápida.',
    repeatedDeathAdvice: 'Vayne te está derritiendo con 3 golpes: castígala lejos de paredes y usa Centinela/Lente para no perderla al rodar con R.',
    spikeItemHint: 'Con Hoja del Rey + Guinsoo elimina incluso a tanques en segundos.',
  },
  samira: {
    signatureSpell: 'R — Gatillo Infernal + W (bloquea proyectiles)',
    howToAvoid: 'Guarda un CC duro para cortar su R al instante.',
    punishWindow: 'Si se corta su R pierde casi todo su daño de teamfight.',
    repeatedDeathAdvice: 'Samira está limpiando peleas con R: reserva tu CC específicamente para cuando gire y prioriza cortacuras.',
    spikeItemHint: 'Con Coleccionista/Filo Infinito puede remontar peleas con una sola R.',
  },
  ornn: {
    signatureSpell: 'R — Llamado del Dios de la Forja',
    howToAvoid: 'Corta el cabeceo de R2 con CC o muévete lateralmente en pasillos.',
    punishWindow: 'Tras gastar Q+W+E pierde daño durante varios segundos.',
    repeatedDeathAdvice: 'Ornn te está iniciando con R+brittle: guarda movilidad para la vuelta de R2 y evita pelear pegado al pilar Q.',
    spikeItemHint: 'Desde nivel 14 mejora los ítems de sus carries y aporta ventaja invisible de oro.',
  },
  sett: {
    signatureSpell: 'W — Golpe de Derecha (escudo + daño verdadero al centro)',
    howToAvoid: 'Esquiva siempre la franja central blanca de su W caminando a un costado.',
    punishWindow: 'Una vez gasta W y E queda muy expuesto.',
    repeatedDeathAdvice: 'Sett te está golpeando con el centro de W: busca trades cortos para no llenarle la barra y sal en diagonal cuando cargue.',
    spikeItemHint: 'Con Cortasendas/Hidra mejora su cierre de distancia y vida máxima.',
  },
  irelia: {
    signatureSpell: 'E (stun) + pasiva de 4 cargas',
    howToAvoid: 'No pelees cuando tenga la pasiva llena ni te quedes junto a súbditos con poca vida.',
    punishWindow: 'Si falla su E o pierde el reset de Q queda muy vulnerable.',
    repeatedDeathAdvice: 'Irelia te está saltando con la pasiva cargada: aléjate de tus súbditos débiles y busca cortacuras o armadura.',
    spikeItemHint: 'Con Hoja del Rey Arruinado gana un pico inmediato enorme en 1v1.',
  },
  camille: {
    signatureSpell: 'Q2 (daño verdadero) + E (gancho desde muro)',
    howToAvoid: 'Mantén distancia de los muros laterales para tener tiempo de esquivar su E.',
    punishWindow: 'Sin E ni escudo pasivo es frágil ante trades sostenidos.',
    repeatedDeathAdvice: 'Camille te está cazando con E+Q2: aléjate de las paredes del carril y busca armadura/vida contra su daño.',
    spikeItemHint: 'Con Fuerza de la Trinidad su Q2 se vuelve devastadora.',
  },
  fiora: {
    signatureSpell: 'W — Réplica (devuelve CC) + vitales',
    howToAvoid: 'Reinicia un vital incómodo saliendo un momento de su visión o pegándote a un muro.',
    punishWindow: 'Sin su W tiene muy poca defensa contra CC.',
    repeatedDeathAdvice: 'Fiora te está ganando duelos con W: amaga tu CC o espera a que gaste Réplica antes de comprometer tu habilidad principal.',
    spikeItemHint: 'Con Hidra Voraz presiona torres muy rápido y cura fuerte.',
  },
  jax: {
    signatureSpell: 'E — Contraataque (bloquea básicos + stun)',
    howToAvoid: 'Aléjate cuando enciende E y no gastes ataques básicos en su giro.',
    punishWindow: 'Sin E es mucho más fácil de castigar durante ~14 s.',
    repeatedDeathAdvice: 'Jax te está venciendo en duelos: sal de rango en cuanto activa E y pelea cuando su Contraataque está en enfriamiento.',
    spikeItemHint: 'Con Fuerza de la Trinidad domina los intercambios y tira torres muy rápido.',
  },
  teemo: {
    signatureSpell: 'Q (ceguera) + R (setas)',
    howToAvoid: 'Lleva Lente del Oráculo para limpiar setas antes de entrar al río.',
    punishWindow: 'Muy blando si lo alcanzan después de que gasta Q.',
    repeatedDeathAdvice: 'Teemo te está desgastando con Q y setas: usa Lente del Oráculo y espera a que gaste ceguera antes de devolver golpes.',
    spikeItemHint: 'Con Maldición/Liandry cada seta quita mucha vida antes de objetivos.',
  },
  heimerdinger: {
    signatureSpell: 'Torretas Q + E (granada stun)',
    howToAvoid: 'Elimina las torretas desde rango antes de acercarte y no avances en línea recta.',
    punishWindow: 'Sin torretas activas pierde casi todo su control.',
    repeatedDeathAdvice: 'Heimerdinger te está castigando con sus torretas: limpia primero las torretas en ángulo y pide apoyo solo con todas sus cargas gastadas.',
    spikeItemHint: 'Con Liandry/Rylai sus torretas ralentizan y desgastan sin parar.',
  },
  singed: {
    signatureSpell: 'Q (veneno) + W+E (inmovilización)',
    howToAvoid: 'Nunca persigas a Singed detrás de su nube de veneno.',
    punishWindow: 'Sin aliados cerca sufre para contestar daño de rango.',
    repeatedDeathAdvice: 'Singed te está bajando al perseguirlo: corta la persecución en cuanto enciende veneno y castiga sus oleadas.',
    spikeItemHint: 'Con Rylai su veneno ralentiza en área y dificulta moverse en peleas.',
  },
  renekton: {
    signatureSpell: 'W potenciada (stun largo + rompe escudos)',
    howToAvoid: 'Vigila su barra roja de furia: con más de 50% evita acercarte sin ventaja.',
    punishWindow: 'Tras gastar E+W+Q queda con largos enfriamientos.',
    repeatedDeathAdvice: 'Renekton te está ganando el early: cede los primeros súbditos si tiene furia llena y busca escalar seguro.',
    spikeItemHint: 'Con Eclipse/Cielo Desgarrado se mantiene peligroso en escaramuzas de mid-game.',
  },
  nasus: {
    signatureSpell: 'W — Marchitar (ralentización fuerte) + Q',
    howToAvoid: 'Castígalo antes del nivel 6 y evita pelear 1v1 en su R.',
    punishWindow: 'Muy débil antes de su primer ítem y sin R.',
    repeatedDeathAdvice: 'Nasus ya escaló en duelo: no lo pelees 1v1 con R activa, mejor fuerza 5v4 en el otro lado del mapa.',
    spikeItemHint: 'Con Fuerza de la Trinidad sus golpes con Q bajan torres y carries muy rápido.',
  },
  yorick: {
    signatureSpell: 'E (marca de ghouls) + W (muro) + Dama',
    howToAvoid: 'Esquiva la E lateralmente y elimina primero los ghouls o la Dama.',
    punishWindow: 'Sin Dama pierde gran parte de su presión.',
    repeatedDeathAdvice: 'Yorick te está encerrando con W+ghouls: guarda tu movilidad para salir de la jaula y prioriza limpiar a sus súbditos.',
    spikeItemHint: 'Con Fuerza de la Trinidad tira torres en segundos si se queda solo.',
  },
  morgana: {
    signatureSpell: 'Q (prisión larga) + E (Escudo Negro)',
    howToAvoid: 'Quédate detrás de súbditos para bloquear Q.',
    punishWindow: 'Cuando gasta E (escudo negro) queda un gran hueco para aplicar CC.',
    repeatedDeathAdvice: 'Morgana te está cazando con Q: juega tras la oleada y evalúa Botas de Mercurio si el CC es constante.',
    spikeItemHint: 'Con Zhonya puede entrar con R en medio de tu equipo sin morir.',
  },
  thresh: {
    signatureSpell: 'Q (sentencia) + W (linterna)',
    howToAvoid: 'Mantén súbditos delante para frenar la Q y cuidado con la E hacia atrás.',
    punishWindow: 'Si falla Q pierde gran parte de su amenaza en línea.',
    repeatedDeathAdvice: 'Thresh te está pescando con Q/E: evita acercarte al río sin visión y usa los súbditos como cobertura.',
    spikeItemHint: 'Con botas rápidas puede coordinar picks de linterna con su jungla.',
  },
  alistar: {
    signatureSpell: 'Combo W+Q + R (reducción de daño)',
    howToAvoid: 'No desperdicies todo tu daño cuando enciende su R.',
    punishWindow: 'Tras usar W+Q tiene enfriamientos largos y poca movilidad.',
    repeatedDeathAdvice: 'Alistar te está levantando con W+Q: respeta su rango de salto y espera a que acabe su R para enfocarlo.',
    spikeItemHint: 'Con Solari/Vow resiste muchísimo como primera línea.',
  },
  xerath: {
    signatureSpell: 'Q/W de rango largo + E (stun)',
    howToAvoid: 'Cambia de dirección constantemente al farmear para dificultar Q y W.',
    punishWindow: 'Muy vulnerable si logran flanquearlo o acercarse.',
    repeatedDeathAdvice: 'Xerath te está desgastando antes de pelear: prioriza botas tempranas y busca flancos rápidos sin quedarte quieto en asedio.',
    spikeItemHint: 'Con Luden/Liandry baja mucha vida antes de que empiece el objetivo.',
  },
  viktor: {
    signatureSpell: 'E evolucionada + W (campo de stun)',
    howToAvoid: 'Aléjate del borde de su E y sal de su W antes de que se cargue.',
    punishWindow: 'Su early es vulnerable antes de evolucionar la E.',
    repeatedDeathAdvice: 'Viktor te está desgastando con E: busca Resistencia Mágica ligera y evita agruparte en línea recta con aliados.',
    spikeItemHint: 'Con 2–3 ítems evolucionados domina peleas largas en equipo.',
  },
  orianna: {
    signatureSpell: 'R — Onda de Choque alrededor de la bola',
    howToAvoid: 'Vigila siempre dónde está su bola antes de caminar cerca de tus aliados.',
    punishWindow: 'Con la bola lejos es vulnerable a ataques rápidos.',
    repeatedDeathAdvice: 'Orianna te está atrapando con su R: sepárate de tus aliados cuando un diver enemigo lleva su bola.',
    spikeItemHint: 'Con 2 ítems de AP su combo Q+W+R decide peleas por objetivo.',
  },
  ezreal: {
    signatureSpell: 'Q (poke largo) + E (salto seguro)',
    howToAvoid: 'Quédate detrás de súbditos para bloquear su Q.',
    punishWindow: 'Cuando gasta la E hacia delante queda sin escape.',
    repeatedDeathAdvice: 'Ezreal te está desgastando con Q: usa la oleada de escudo y castiga cualquier E agresiva.',
    spikeItemHint: 'Con Muramana + Fuerza de la Trinidad alcanza su pico más fuerte.',
  },
  missfortune: {
    signatureSpell: 'Q (rebote) + R — Balacera',
    howToAvoid: 'No te pares detrás de un súbdito aliado con poca vida y guarda CC para cortar su R.',
    punishWindow: 'Quieta mientras canaliza R y sin escape propio.',
    repeatedDeathAdvice: 'Miss Fortune te está castigando con Q/R: sepárate de súbditos bajos y sal lateralmente de su cono de R.',
    spikeItemHint: 'Con letalidad o crítico su R borra objetivos en pasillos estrechos.',
  },
  ashe: {
    signatureSpell: 'R — Flecha de Cristal Encantada',
    howToAvoid: 'Mantén atención a la línea recta en río/mid cuando Ashe no aparece en pantalla.',
    punishWindow: 'Sin movilidad propia es muy vulnerable a flancos.',
    repeatedDeathAdvice: 'Ashe te está cazando con R: evalúa Fajín o Botas de Mercurio y cuida ángulos rectos en objetivos.',
    spikeItemHint: 'Con velocidad de ataque impide escapar sin salto.',
  },
  diana: {
    signatureSpell: 'Q+E (entrada) + R (atrae en grupo)',
    howToAvoid: 'Esquiva su Q para negarle el reset y no te agrupes pegado a aliados.',
    punishWindow: 'Si falla su Q queda sin salida tras saltar.',
    repeatedDeathAdvice: 'Diana te está atrapando con R en grupo: mantén distancia de tus aliados y busca Resistencia Mágica o Zhonya.',
    spikeItemHint: 'Con Diente de Nashor/Zhonya es una amenaza grave en peleas de 5v5.',
  },
  talon: {
    signatureSpell: 'W+Q+R (burst rápido) + E por muros',
    howToAvoid: 'Coloca visión en entradas de jungla y evita avanzar solo cuando desaparece de línea.',
    punishWindow: 'Tras su combo completo pierde gran parte de su daño durante varios segundos.',
    repeatedDeathAdvice: 'Talon te está cazando en rotaciones: respeta su desaparición del mapa y prioriza Armadura/Zhonya.',
    spikeItemHint: 'Con su primer ítem de letalidad limpia olas y rota muy rápido.',
  },
  sylas: {
    signatureSpell: 'W (curación enorme baja de vida) + R robada',
    howToAvoid: 'Compra cortacuras temprano y esquiva la E2 lateralmente.',
    punishWindow: 'Sin W y sin R fuerte del rival baja mucho su poder.',
    repeatedDeathAdvice: 'Sylas te está ganando por curación: prioriza cortacuras (800g) y respeta su entrada con E2.',
    spikeItemHint: 'Con 2 ítems de AP y una buena R robada lidera peleas enteras.',
  },
  ekko: {
    signatureSpell: 'W (stun de área) + R (vuelve atrás y cura)',
    howToAvoid: 'No te pares en su holograma de R ni ignores el círculo de W.',
    punishWindow: 'Antes de nivel 6 es más vulnerable al poke en línea.',
    repeatedDeathAdvice: 'Ekko te está sorprendiendo con W/R: sal de su círculo en cuanto aparece y controla dónde va su fantasma.',
    spikeItemHint: 'Con Perdición del Liche/Protobelt puede borrar objetivos blandos en un combo.',
  },
  riven: {
    signatureSpell: 'Combo Q+W+E (stuns cortos y escudo)',
    howToAvoid: 'Mantén distancia cuando se acerca con Q1/Q2 listas.',
    punishWindow: 'Con Q y E gastadas queda expuesta unos segundos.',
    repeatedDeathAdvice: 'Riven te está ganando trades cortos: prioriza armadura temprana y espera a que gaste sus Q en súbditos.',
    spikeItemHint: 'Con Eclipse/Cielo Desgarrado su burst y movilidad crecen fuerte.',
  },
  volibear: {
    signatureSpell: 'Q (stun) + E (rayo) + R (apaga torres)',
    howToAvoid: 'Aléjate de la marca de E y no te confíes con poca vida bajo torre cuando tiene R.',
    punishWindow: 'Kiteable en peleas abiertas cuando falla Q.',
    repeatedDeathAdvice: 'Volibear te está haciendo dive con R: resetea antes de bajar de media vida bajo torre y esquiva su rayo E.',
    spikeItemHint: 'Con un ítem de vida/daño domina duelos cortos.',
  },
  drmundo: {
    signatureSpell: 'Q (ralentiza) + R (curación masiva)',
    howToAvoid: 'Quédate tras súbditos para bloquear Q y compra cortacuras antes de mid-game.',
    punishWindow: 'Sin cortacuras se vuelve casi imposible de bajar en peleas largas.',
    repeatedDeathAdvice: 'Dr. Mundo está aguantando demasiado: prioriza cortacuras (800g) y daño porcentual.',
    spikeItemHint: 'Con Corazón de Acero escala muchísimo en vida y daño.',
  },
  chogath: {
    signatureSpell: 'Q (levantamiento) + R (ejecución verdadera)',
    howToAvoid: 'Muévete fuera del círculo de Q y no te quedes bajo el umbral de ejecución de R.',
    punishWindow: 'Sin Q le cuesta alcanzar objetivos móviles.',
    repeatedDeathAdvice: 'Cho\'Gath te está ejecutando con R: resetea cuando bajes de ~40% de vida cerca de él y esquiva su Q en diagonal.',
    spikeItemHint: 'A más cargas de R, mayor vida máxima y presión en objetivos épicos.',
  },
};

function fallbackComboForArchetype(archetype?: string, playTip?: string): ComboEntry {
  switch (archetype) {
    case 'assassin':
      return {
        identity: 'Ráfaga rápida sobre objetivos aislados',
        comboLv3: 'Entrar cuando gasten su habilidad clave → combo rápido → salir',
        comboLv6: 'Flanco sin visión → todo el combo sobre el carry → salir',
        comboTeamfight: 'Entrar segundo después de que se gaste el primer CC enemigo.',
        bronzeToPlatTip: playTip || 'En líneas laterales vale más sobrevivir y presionar que forzar 1v2.',
      };
    case 'mage':
      return {
        identity: 'Control de oleada y daño a rango',
        comboLv3: 'Poke con habilidad principal → CC si el rival se acerca',
        comboLv6: 'Asegurar CC primero → combo completo → mantener rango',
        comboTeamfight: 'Posicionarse detrás de la frontline y castigar al rival más cercano.',
        bronzeToPlatTip: playTip || 'Empujar oleada antes de rotar te regala ventaja sin riesgo.',
      };
    case 'marksman':
      return {
        identity: 'Daño sostenido desde rango seguro',
        comboLv3: 'Básicos cortos al último golpe rival + habilidad de poke',
        comboLv6: 'Seguir el CC del soporte con básicos continuos y reposicionar',
        comboTeamfight: 'Pegar siempre al blanco más cercano seguro y kitear hacia atrás.',
        bronzeToPlatTip: playTip || 'Tu vida vale más que perseguir una kill en zona oscura.',
      };
    case 'tank':
    case 'engage':
      return {
        identity: 'Iniciación, aguante frontal y control de masas',
        comboLv3: 'Trade corto con CC → volver atrás antes de perder vida extra',
        comboLv6: 'Iniciación en grupo cuando tus carries están en rango de seguir',
        comboTeamfight: 'Elegir entre iniciar al frente o proteger a tu carry más fuerte.',
        bronzeToPlatTip: playTip || 'Iniciar solo sin aliados cerca suele regalar la pelea.',
      };
    case 'enchanter':
      return {
        identity: 'Protección, escudos/curación y control suave',
        comboLv3: 'Poke seguro + escudo/curación antes de recibir el daño',
        comboLv6: 'Guardar R y CC defensivo para el salto enemigo sobre tu carry',
        comboTeamfight: 'Permanecer junto al aliado con más daño de tu equipo.',
        bronzeToPlatTip: playTip || 'Tu valor está en mantener vivo al carry durante toda la pelea.',
      };
    default:
      return {
        identity: 'Luchador de escaramuzas y presión lateral',
        comboLv3: 'Entrar cuando el rival gaste su habilidad clave → trade corto → salir',
        comboLv6: 'All-in con R cuando tengas ventaja de nivel u oleada',
        comboTeamfight: 'Flanquear al carry o absorber el primer CC cerca del objetivo.',
        bronzeToPlatTip: playTip || 'Alternar básicos entre habilidades maximiza tu daño en duelos.',
      };
  }
}

export function getChampionComboGuide(
  championKeyOrName: string,
  fallback?: { name?: string; archetype?: string; playTip?: string }
): ChampionComboGuide {
  const key = normKey(championKeyOrName);
  const curated = CURATED_COMBOS[key];
  const entry = curated ?? fallbackComboForArchetype(fallback?.archetype, fallback?.playTip);
  return {
    championKey: championKeyOrName,
    championName: fallback?.name || championKeyOrName,
    ...entry,
  };
}

export function getChampionCounterplay(
  championKeyOrName: string,
  fallback?: {
    name?: string;
    archetype?: string;
    tags?: string[];
    damageType?: string;
    keyThreatSpell?: string;
    tradeTip?: string;
  }
): ChampionCounterplayEntry {
  const key = normKey(championKeyOrName);
  const curated = CURATED_COUNTERPLAY[key];
  if (curated) return curated;

  const name = fallback?.name || championKeyOrName;
  const spell =
    fallback?.keyThreatSpell && fallback.keyThreatSpell.trim().length > 0
      ? fallback.keyThreatSpell
      : 'Habilidad principal de control o daño';
  const tags = fallback?.tags || [];
  const howToAvoid =
    fallback?.tradeTip && fallback.tradeTip.trim().length > 0
      ? fallback.tradeTip
      : tags.includes('heavyHeal')
        ? 'Evita peleas largas sin cortacuras y respeta su curación.'
        : tags.includes('assassin') || fallback?.archetype === 'assassin'
          ? 'Mantén visión en flancos y evita caminar solo por zonas oscuras.'
          : 'Respeta su rango de iniciación y juega con la oleada a tu favor.';
  const defHint =
    fallback?.damageType === 'AP'
      ? 'Resistencia Mágica'
      : fallback?.damageType === 'AD'
        ? 'Armadura'
        : 'un ítem defensivo situacional';

  return {
    signatureSpell: spell,
    howToAvoid,
    punishWindow: `Cuando ${name} gasta su habilidad clave queda expuesto unos segundos.`,
    repeatedDeathAdvice: `${name} te ha bajado varias veces: prioriza ${defHint}, juega cerca de aliados y espera a que gaste su habilidad clave.`,
    spikeItemHint: `Con su próximo ítem completo ${name} gana presión en duelos y objetivos.`,
  };
}

export function getAllCuratedCoachingEntries(): {
  combos: Record<string, ComboEntry>;
  counterplay: Record<string, ChampionCounterplayEntry>;
} {
  return { combos: CURATED_COMBOS, counterplay: CURATED_COUNTERPLAY };
}
