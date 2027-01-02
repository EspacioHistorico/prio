import type { BanRecommendation, Role } from '../../../shared/types.js';
import { getChampionIconUrl } from '../ddragon.js';
import { getChampionsForRole, resolveChampion } from './championMeta.js';

export interface CounterEntry {
  champion: string;
  roles: Role[];
  reason: string;
  counterItemIds: number[];
}

export interface MatchupCounterInfo {
  isCounter: boolean;
  reason: string;
  counterItemIds: number[];
}

function norm(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Base curada de counterpicks reales (parche 16.24.1) con motivo táctico
 * e ítems anti-matchup comprables en la Grieta del Invocador.
 */
const COUNTERS_BY_ENEMY: Record<string, CounterEntry[]> = {
  tryndamere: [
    {
      champion: 'Kled',
      roles: ['TOP'],
      reason: 'Castiga su early con Q anti-curación, aguanta su R con desmonte de Skaarl y gana los duelos cortos.',
      counterItemIds: [3047, 3143, 3075],
    },
    {
      champion: 'Malphite',
      roles: ['TOP'],
      reason: 'Reduce su velocidad de ataque con E y apila armadura: Tryndamere no puede matarte en línea.',
      counterItemIds: [3047, 3110, 3143],
    },
    {
      champion: 'Jax',
      roles: ['TOP', 'JUNGLE'],
      reason: 'Tu E bloquea todos sus ataques básicos y ganas cada intercambio prolongado.',
      counterItemIds: [3047, 3143, 3078],
    },
    {
      champion: 'Teemo',
      roles: ['TOP'],
      reason: 'El cegado de Q anula su burst de críticos y controlas la línea con rango.',
      counterItemIds: [3047, 3157, 3116],
    },
    {
      champion: 'Shen',
      roles: ['TOP'],
      reason: 'Tu W bloquea sus básicos y puedes impactar otras líneas con R mientras frenas su split.',
      counterItemIds: [3047, 3143, 3068],
    },
    {
      champion: 'Poppy',
      roles: ['TOP', 'JUNGLE'],
      reason: 'Tu W detiene su giro (E) y tu R lo saca de la pelea cuando activa la inmortalidad.',
      counterItemIds: [3047, 3143, 3075],
    },
  ],
  darius: [
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Kiteas con Q/E y niegas sus 5 cargas.', counterItemIds: [3009, 3153] },
    { champion: 'Kayle', roles: ['TOP'], reason: 'Juegas seguro hasta nivel 6 y superas su escalado.', counterItemIds: [3009, 3115] },
    { champion: 'Kled', roles: ['TOP'], reason: 'Tu Q reduce su curación de Q y evitas su borde exterior con E.', counterItemIds: [3047, 3071] },
    { champion: 'Teemo', roles: ['TOP'], reason: 'El rango y la ceguera impiden que te alcance.', counterItemIds: [3009, 3116] },
  ],
  garen: [
    { champion: 'Teemo', roles: ['TOP'], reason: 'Desactivas su pasiva con poke constante y ciegas su Q.', counterItemIds: [3009, 3116] },
    { champion: 'Camille', roles: ['TOP'], reason: 'Trades cortos con escudo pasivo y escapas de su E.', counterItemIds: [3047, 3078] },
    { champion: 'Kayle', roles: ['TOP'], reason: 'Superas su rango y niegas su combo con tu R.', counterItemIds: [3009, 3115] },
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Empujas con E cada vez que corre hacia ti.', counterItemIds: [3009, 3153] },
  ],
  aatrox: [
    { champion: 'Kled', roles: ['TOP'], reason: 'Tu Q aplica Heridas Graves integrada y entras dentro de su Q1/Q2.', counterItemIds: [3047, 3071] },
    { champion: 'Fiora', roles: ['TOP'], reason: 'Respondes su Q3/W con tu W y ganas cada duelo.', counterItemIds: [3047, 3074] },
    { champion: 'Irelia', roles: ['TOP', 'MIDDLE'], reason: 'Te mueves entre súbditos esquivando sus bordes de Q.', counterItemIds: [3047, 3153] },
    { champion: 'Malphite', roles: ['TOP'], reason: 'Armadura + Chaleco de Zarzas anula su robo de vida.', counterItemIds: [3047, 3075] },
  ],
  mordekaiser: [
    { champion: 'Olaf', roles: ['TOP', 'JUNGLE'], reason: 'Tu R rompe su Reino de la Muerte al instante.', counterItemIds: [3111, 3053] },
    { champion: 'Fiora', roles: ['TOP'], reason: 'Bloqueas su E/R con tu W y derrites su vida.', counterItemIds: [3111, 3074] },
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Esquivas su Q y E dentro de su R fácilmente.', counterItemIds: [3111, 3153] },
    { champion: 'Gangplank', roles: ['TOP'], reason: 'Tu W elimina su definitiva inmediatamente.', counterItemIds: [3111, 3078] },
  ],
  sett: [
    { champion: 'Renekton', roles: ['TOP'], reason: 'Tu W empoderada rompe por completo el escudo de su W.', counterItemIds: [3047, 3071] },
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Nunca permites que te agarre ni cargue su W.', counterItemIds: [3009, 3153] },
    { champion: 'Malphite', roles: ['TOP'], reason: 'Pokéas con Q y escalas con armadura para teamfights.', counterItemIds: [3047, 3110] },
    { champion: 'Ornn', roles: ['TOP'], reason: 'Ganas trades cortos y superas su utilidad en peleas 5v5.', counterItemIds: [3047, 3068] },
  ],
  jax: [
    { champion: 'Malphite', roles: ['TOP'], reason: 'Reduces su velocidad de ataque y ganas control de oleada con E.', counterItemIds: [3047, 3110] },
    { champion: 'Poppy', roles: ['TOP', 'JUNGLE'], reason: 'Cortas su salto (Q) con tu W y lo expulsas de la pelea.', counterItemIds: [3047, 3068] },
    { champion: 'Gragas', roles: ['TOP', 'JUNGLE'], reason: 'Tu E interrumpe su salto y tienes sustain superior.', counterItemIds: [3047, 3152] },
    { champion: 'Garen', roles: ['TOP'], reason: 'Tu E sigue haciendo daño incluso mientras él bloquea básicos.', counterItemIds: [3047, 3071] },
  ],
  teemo: [
    { champion: 'Malphite', roles: ['TOP'], reason: 'Poke con Q + Cometa lo desgasta y tu R lo liquida al 6.', counterItemIds: [3111, 2504] },
    { champion: 'Ornn', roles: ['TOP'], reason: 'Sobre-sostenes en línea y tienes all-in letal desde nivel 6.', counterItemIds: [3111, 2504] },
    { champion: 'Sion', roles: ['TOP'], reason: 'Limpias oleadas a distancia con E/Q sin recibir ceguera.', counterItemIds: [3111, 2504] },
    { champion: 'Mordekaiser', roles: ['TOP'], reason: 'Al nivel 6 lo atrapas y el daño de habilidades ignora su Q.', counterItemIds: [3111, 3116] },
  ],
  malphite: [
    { champion: 'Sylas', roles: ['TOP', 'MIDDLE'], reason: 'Robas su R y escalas con mucho mejor pelea y sustain.', counterItemIds: [3111, 3152] },
    { champion: 'Mordekaiser', roles: ['TOP'], reason: 'Daño mágico constante y curación superan su poke de Q.', counterItemIds: [3111, 3116] },
    { champion: 'Sion', roles: ['TOP'], reason: 'Resistes su poke con W y tienes mejor empuje de oleadas.', counterItemIds: [3111, 2504] },
    { champion: 'Ornn', roles: ['TOP'], reason: 'Daño porcentual mágico y mejoras de equipo superiores.', counterItemIds: [3111, 2504] },
  ],
  kled: [
    { champion: 'Fiora', roles: ['TOP'], reason: 'Bloqueas su agarre de Q con tu W y aturdes fácilmente.', counterItemIds: [3047, 3074] },
    { champion: 'Jax', roles: ['TOP'], reason: 'Anulas sus 4 golpes rápidos de W con tu E.', counterItemIds: [3047, 3078] },
    { champion: 'Shen', roles: ['TOP'], reason: 'Tu W bloquea el combo de W de Kled en cada trade.', counterItemIds: [3047, 3068] },
    { champion: 'Poppy', roles: ['TOP'], reason: 'Tu W corta su E y frenas su desmonte.', counterItemIds: [3047, 3068] },
  ],
  illaoi: [
    { champion: 'Mordekaiser', roles: ['TOP'], reason: 'Tu R la saca lejos de sus tentáculos al instante.', counterItemIds: [3047, 3116] },
    { champion: 'Teemo', roles: ['TOP'], reason: 'Esquivas su E y castigas cada intento de acercarse.', counterItemIds: [3009, 3116] },
    { champion: 'Kayle', roles: ['TOP'], reason: 'Escalas gratis a distancia y anulas su combo con R.', counterItemIds: [3009, 3115] },
  ],
  nasus: [
    { champion: 'Darius', roles: ['TOP'], reason: 'Lo zonas del farm desde nivel 1 y castigas cada Q.', counterItemIds: [3009, 3071] },
    { champion: 'Teemo', roles: ['TOP'], reason: 'Ciegas su Q cuando intenta farmear súbditos.', counterItemIds: [3009, 3116] },
    { champion: 'Kled', roles: ['TOP'], reason: 'Snowball temprano agresivo antes de que acumule cargas.', counterItemIds: [3047, 3071] },
  ],
  yasuo: [
    { champion: 'Renekton', roles: ['TOP', 'MIDDLE'], reason: 'Tu W rompe su escudo pasivo y lo borras en un combo.', counterItemIds: [3047, 3143] },
    { champion: 'Malphite', roles: ['TOP', 'MIDDLE'], reason: 'Armadura + E reduce su velocidad de ataque por completo.', counterItemIds: [3047, 3143] },
    { champion: 'Annie', roles: ['MIDDLE'], reason: 'Tu Q/W con stun ignora su Muro de Viento.', counterItemIds: [3157, 3118] },
    { champion: 'Vex', roles: ['MIDDLE'], reason: 'Su pasiva castiga cada uno de sus dashes.', counterItemIds: [3157, 3118] },
  ],
  yone: [
    { champion: 'Renekton', roles: ['TOP', 'MIDDLE'], reason: 'Stun instantáneo + rompe escudos en cada trade.', counterItemIds: [3047, 3143] },
    { champion: 'Vex', roles: ['MIDDLE'], reason: 'Miedo automático cada vez que usa E o R hacia ti.', counterItemIds: [3157, 3118] },
    { champion: 'Kled', roles: ['TOP', 'MIDDLE'], reason: 'Peleas tempranas muy superiores antes de sus 2 ítems.', counterItemIds: [3047, 3071] },
    { champion: 'Jax', roles: ['TOP'], reason: 'Bloqueas sus Q y básicos mientras lo castigas.', counterItemIds: [3047, 3143] },
  ],
  zed: [
    { champion: 'Lissandra', roles: ['MIDDLE'], reason: 'Tu W y R anulan por completo su definitiva en línea y 5v5.', counterItemIds: [3157, 3047] },
    { champion: 'Malphite', roles: ['TOP', 'MIDDLE'], reason: 'Armadura temprana vuelve irrelevante su letalidad.', counterItemIds: [3047, 3110] },
    { champion: 'Ahri', roles: ['MIDDLE'], reason: 'Tu E detrás de ti al salir de su R gana el intercambio.', counterItemIds: [3157, 3118] },
  ],
  katarina: [
    { champion: 'Galio', roles: ['MIDDLE'], reason: 'Cortas su R al instante con W/E y eres inmune a su burst.', counterItemIds: [3111, 3152] },
    { champion: 'Vex', roles: ['MIDDLE'], reason: 'Tu miedo interrumpe cada salto de su E y su definitiva.', counterItemIds: [3157, 3118] },
    { champion: 'Lissandra', roles: ['MIDDLE'], reason: 'CC inmediato que frena sus resets en peleas.', counterItemIds: [3157, 3118] },
  ],
  ahri: [
    { champion: 'Yasuo', roles: ['MIDDLE'], reason: 'Tu Muro de Viento bloquea su Q y su E por completo.', counterItemIds: [3111, 3091] },
    { champion: 'Syndra', roles: ['MIDDLE'], reason: 'Mayor rango de poke y burst superior en nivel 6.', counterItemIds: [3111, 3102] },
    { champion: 'Galio', roles: ['MIDDLE'], reason: 'Mitigas su daño mágico y rotas más rápido con tu R.', counterItemIds: [3111, 3152] },
  ],
  lux: [
    { champion: 'Yasuo', roles: ['MIDDLE'], reason: 'Bloqueas Q y E con tu Muro de Viento.', counterItemIds: [3111, 3091] },
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Esquivas su Q con E y la borras al nivel 6.', counterItemIds: [3157, 3152] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'Enganche directo sobre su inmovilidad en bot lane.', counterItemIds: [3111, 3190] },
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Castiga cada paso en falso de Lux con Q+E.', counterItemIds: [3111, 3190] },
    { champion: 'Pyke', roles: ['UTILITY'], reason: 'Flanquea y entra sobre su poca vida base.', counterItemIds: [3111, 3179] },
    { champion: 'Morgana', roles: ['UTILITY', 'MIDDLE'], reason: 'Escudo Negro anula por completo su Q.', counterItemIds: [3111, 3157] },
  ],
  syndra: [
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Tu E esquiva su R y su combo de empuje.', counterItemIds: [3157, 3152] },
    { champion: 'Ekko', roles: ['MIDDLE', 'JUNGLE'], reason: 'Sobrevives a su burst con tu R y ganas los flancos.', counterItemIds: [3111, 3152] },
  ],
  viktor: [
    { champion: 'Sylas', roles: ['MIDDLE'], reason: 'Escalas con engages cortos antes de que mejore sus habilidades.', counterItemIds: [3111, 3152] },
    { champion: 'Ahri', roles: ['MIDDLE'], reason: 'Presión de oleada y roaming antes de su pico de 2 ítems.', counterItemIds: [3111, 3118] },
  ],
  leesin: [
    { champion: 'Amumu', roles: ['JUNGLE'], reason: 'Superas su utilidad en peleas 5v5 y resistes su burst temprano.', counterItemIds: [3047, 3068] },
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Tu W detiene su Q2 y su W al instante.', counterItemIds: [3047, 3075] },
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Ganas todos los duelos 1v1 en el río por tu sustain.', counterItemIds: [3047, 3074] },
  ],
  viego: [
    { champion: 'Amumu', roles: ['JUNGLE'], reason: 'CC en área que impide sus resets en teamfights.', counterItemIds: [3047, 3075] },
    { champion: 'Rammus', roles: ['JUNGLE'], reason: 'Armadura + provocación lo borra al instante.', counterItemIds: [3047, 3075] },
    { champion: 'Poppy', roles: ['JUNGLE'], reason: 'Anulas sus saltos y lo sacas de los objetivos.', counterItemIds: [3047, 3075] },
  ],
  kayn: [
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Detienes su Q y tienes ventaja de duelos antes de su forma.', counterItemIds: [3047, 3075] },
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Castigas su early débil invadiendo con ventaja.', counterItemIds: [3047, 3075] },
    { champion: 'Amumu', roles: ['JUNGLE'], reason: 'CC inmediato que frena tanto a Rhaast como al Asesino.', counterItemIds: [3047, 3075] },
  ],
  amumu: [
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Dominas los duelos 1v1 y lo invades antes de nivel 6.', counterItemIds: [3111, 3091] },
    { champion: 'Olaf', roles: ['JUNGLE', 'TOP'], reason: 'Tu R ignora por completo su Q y su definitiva.', counterItemIds: [3111, 3053] },
  ],
  warwick: [
    { champion: 'Amumu', roles: ['JUNGLE'], reason: 'Frenas su avance en peleas y aplicas mejor utilidad 5v5.', counterItemIds: [3047, 3075] },
    { champion: 'Trundle', roles: ['JUNGLE', 'TOP'], reason: 'Le robas sus resistencias y ganas el duelo prolongado.', counterItemIds: [3047, 3075] },
  ],
  nocturne: [
    { champion: 'Amumu', roles: ['JUNGLE'], reason: 'Proteges a tus carries cuando apaga las luces con tu R.', counterItemIds: [3047, 3075] },
    { champion: 'Rammus', roles: ['JUNGLE'], reason: 'Reflejas su velocidad de ataque en segundos.', counterItemIds: [3047, 3075] },
  ],
  jinx: [
    { champion: 'Caitlyn', roles: ['BOTTOM'], reason: 'Dominas el rango desde nivel 1 y cobras placas.', counterItemIds: [3006, 3031] },
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Trades explosivos que impiden que escale gratis.', counterItemIds: [3006, 3031] },
    { champion: 'Jhin', roles: ['BOTTOM'], reason: 'Castigas su falta de movilidad con W/R a distancia.', counterItemIds: [3009, 3031] },
  ],
  kaisa: [
    { champion: 'Caitlyn', roles: ['BOTTOM'], reason: 'Ventaja clara de rango en fase de líneas.', counterItemIds: [3006, 3031] },
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Ganas cada intercambio antes de que evolucione su Q.', counterItemIds: [3006, 3031] },
  ],
  caitlyn: [
    { champion: 'Jhin', roles: ['BOTTOM'], reason: 'Igualas su poke y aportas mayor utilidad desde lejos.', counterItemIds: [3009, 3031] },
    { champion: 'Ezreal', roles: ['BOTTOM'], reason: 'Farm seguro con Q y esquivas sus trampas con E.', counterItemIds: [3158, 3078] },
  ],
  ezreal: [
    { champion: 'Vayne', roles: ['BOTTOM'], reason: 'Escalas más fuerte si evitas su poke en línea.', counterItemIds: [3006, 3153] },
    { champion: 'Kai\'Sa', roles: ['BOTTOM'], reason: 'Igualas movilidad y tienes mejor burst aislado.', counterItemIds: [3006, 3124] },
  ],
  vayne: [
    { champion: 'Caitlyn', roles: ['BOTTOM'], reason: 'Dominas el early con +100 de rango y trampas.', counterItemIds: [3006, 3031] },
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Castigas cada intento de farmear.', counterItemIds: [3006, 3031] },
  ],
  thresh: [
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Tu Escudo Negro (E) anula completamente su gancho (Q).', counterItemIds: [3158, 3157] },
    { champion: 'Sivir', roles: ['BOTTOM'], reason: 'Tu escudo de hechizos bloquea su enganche gratis.', counterItemIds: [3006, 3031] },
  ],
  nautilus: [
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Tu E evita su gancho y su pasiva de aturdimiento.', counterItemIds: [3158, 3157] },
    { champion: 'Alistar', roles: ['UTILITY'], reason: 'Respondes su enganche protegiendo a tu ADC.', counterItemIds: [3047, 3190] },
  ],
  blitzcrank: [
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Bloqueas su gancho con Escudo Negro al instante.', counterItemIds: [3158, 3157] },
    { champion: 'Alistar', roles: ['UTILITY'], reason: 'Si te jala a ti, te entrega un combo gratis sobre su ADC.', counterItemIds: [3047, 3190] },
    { champion: 'Leona', roles: ['UTILITY'], reason: 'Conviertes su gancho en un all-in favorable.', counterItemIds: [3047, 3190] },
  ],
  leona: [
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'El Escudo Negro niega su E y Q en línea.', counterItemIds: [3158, 3157] },
    { champion: 'Thresh', roles: ['UTILITY'], reason: 'Tu E (Desollar) cancela su E en pleno vuelo.', counterItemIds: [3111, 3190] },
  ],
  soraka: [
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Su inmovilidad la vuelve objetivo fácil de ganchos.', counterItemIds: [3117, 3190] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'All-in con CC + Heridas Graves la elimina rápido.', counterItemIds: [3047, 3075] },
    { champion: 'Pyke', roles: ['UTILITY'], reason: 'Presión letal y ejecutas antes de que cure.', counterItemIds: [3158, 3179] },
  ],
  swain: [
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Evitas su gancho de E con tu Escudo Negro.', counterItemIds: [3158, 3157] },
    { champion: 'Lux', roles: ['UTILITY', 'MIDDLE'], reason: 'Lo desgastas fuera del alcance de su E.', counterItemIds: [3020, 3165] },
  ],
  fiddlesticks: [
    { champion: 'Lee Sin', roles: ['JUNGLE'], reason: 'Lo invades temprano y cortas su W y R con tu patada.', counterItemIds: [3111, 3071] },
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Cortas su W con E/R y dominas los duelos 1v1 en río.', counterItemIds: [3111, 3065] },
    { champion: 'Janna', roles: ['UTILITY'], reason: 'Tu R/Q expulsan a Fiddlesticks apenas salta con su Tormenta de Cuervos.', counterItemIds: [3158, 3107] },
  ],
  drmundo: [
    { champion: 'Kled', roles: ['TOP'], reason: 'Heridas Graves integrada en Q y presión fuerte antes de nivel 11.', counterItemIds: [3047, 3071] },
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Tu W ignora toda su vida máxima y lo kiteas fácil.', counterItemIds: [3009, 3153] },
    { champion: 'Gwen', roles: ['TOP'], reason: 'Daño verdadero porcentual que derrite a Mundo.', counterItemIds: [3111, 3115] },
  ],
  chogath: [
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Daño verdadero por vida máxima y esquivas su Q con voltereta.', counterItemIds: [3009, 3153] },
    { champion: 'Fiora', roles: ['TOP'], reason: 'Devuelves su Q con W y castigas su vida con vitales.', counterItemIds: [3047, 3074] },
  ],
  volibear: [
    { champion: 'Jax', roles: ['TOP', 'JUNGLE'], reason: 'Bloqueas su stun de Q y ataques con tu E.', counterItemIds: [3047, 3078] },
    { champion: 'Teemo', roles: ['TOP'], reason: 'Ciegas su Q y lo desgastas fuera de su rango.', counterItemIds: [3009, 3116] },
  ],
  fiora: [
    { champion: 'Malphite', roles: ['TOP'], reason: 'Armadura temprana + E frenan su burst de vitales.', counterItemIds: [3047, 3075] },
    { champion: 'Poppy', roles: ['TOP', 'JUNGLE'], reason: 'Tu W corta su Q al instante y la peleas pegado a tu muro.', counterItemIds: [3047, 3075] },
    { champion: 'Jax', roles: ['TOP'], reason: 'Bloqueas sus golpes de E/Q y escalas a la par.', counterItemIds: [3047, 3078] },
  ],
  camille: [
    { champion: 'Jax', roles: ['TOP'], reason: 'Bloqueas su Q2 con E y ganas cada duelo prolongado.', counterItemIds: [3047, 3078] },
    { champion: 'Renekton', roles: ['TOP'], reason: 'Rompes su escudo pasivo con W potenciada.', counterItemIds: [3047, 3071] },
    { champion: 'Poppy', roles: ['TOP'], reason: 'Detienes su gancho de E en seco con tu W.', counterItemIds: [3047, 3075] },
  ],
  renekton: [
    { champion: 'Malphite', roles: ['TOP'], reason: 'Sobrevives a su early y lo superas en peleas 5v5.', counterItemIds: [3047, 3110] },
    { champion: 'Ornn', roles: ['TOP'], reason: 'Trades seguros con W y mayor utilidad de equipo.', counterItemIds: [3047, 3068] },
    { champion: 'Illaoi', roles: ['TOP'], reason: 'Castigas cada E agresiva con tu espíritu.', counterItemIds: [3047, 3071] },
  ],
  ornn: [
    { champion: 'Fiora', roles: ['TOP'], reason: 'Bloqueas su W/R2 y lo derrites con daño verdadero.', counterItemIds: [3111, 3074] },
    { champion: 'Mordekaiser', roles: ['TOP'], reason: 'Ganas peleas largas con daño sostenido y curación.', counterItemIds: [3111, 3116] },
  ],
  singed: [
    { champion: 'Teemo', roles: ['TOP'], reason: 'Lo desgastas a distancia sin perseguir su veneno.', counterItemIds: [3009, 3116] },
    { champion: 'Garen', roles: ['TOP'], reason: 'Limpia oleadas rápido y su Q quita la ralentización de Rylai.', counterItemIds: [3009, 3071] },
  ],
  heimerdinger: [
    { champion: 'Syndra', roles: ['MIDDLE'], reason: 'Lanzas sus propias torretas fuera de línea con W.', counterItemIds: [3020, 3118] },
    { champion: 'Xerath', roles: ['MIDDLE', 'UTILITY'], reason: 'Limpias sus torretas desde rango máximo sin riesgo.', counterItemIds: [3020, 6653] },
  ],
  yorick: [
    { champion: 'Jax', roles: ['TOP'], reason: 'Bloqueas los golpes de ghouls y ganas el 1v1.', counterItemIds: [3047, 3078] },
    { champion: 'Irelia', roles: ['TOP'], reason: 'Cargas toda tu pasiva gratis matando sus ghouls con Q.', counterItemIds: [3047, 3153] },
  ],
  shaco: [
    { champion: 'Lee Sin', roles: ['JUNGLE'], reason: 'Tu Q/E revelan a Shaco en invisibilidad.', counterItemIds: [3111, 3071] },
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Tu rastro W identifica al Shaco real y lo superas en duelo.', counterItemIds: [3047, 3074] },
  ],
  evelynn: [
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Invades su early débil y tu miedo frena su entrada.', counterItemIds: [3111, 3065] },
    { champion: 'Lee Sin', roles: ['JUNGLE'], reason: 'Presión temprana fuerte antes de que llegue al nivel 6.', counterItemIds: [3111, 3156] },
  ],
  masteryi: [
    { champion: 'Rammus', roles: ['JUNGLE'], reason: 'Armadura + provocación lo eliminan en segundos.', counterItemIds: [3047, 3075] },
    { champion: 'Amumu', roles: ['JUNGLE'], reason: 'Doble CC en área que lo congela al salir de Q.', counterItemIds: [3047, 3075] },
    { champion: 'Jax', roles: ['TOP', 'JUNGLE'], reason: 'Bloqueas todos sus básicos con tu E.', counterItemIds: [3047, 3143] },
  ],
  ekko: [
    { champion: 'Kassadin', roles: ['MIDDLE'], reason: 'Escalas más fuerte y tu Q mitiga su burst mágico.', counterItemIds: [3111, 3102] },
    { champion: 'Galio', roles: ['MIDDLE'], reason: 'Aguantas su combo y cortas su movilidad con W.', counterItemIds: [3111, 3152] },
  ],
  diana: [
    { champion: 'Galio', roles: ['MIDDLE'], reason: 'Mitigas su daño mágico y frenas su R con provocación.', counterItemIds: [3111, 3152] },
    { champion: 'Mordekaiser', roles: ['TOP', 'JUNGLE'], reason: 'Ganas cada intercambio prolongado al 6.', counterItemIds: [3111, 3116] },
  ],
  zac: [
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Tu W detiene su Honda Elástica (E) en pleno vuelo.', counterItemIds: [3111, 3075] },
    { champion: 'Janna', roles: ['UTILITY'], reason: 'Tu Q/R lo frenan en el aire antes de que toque a tu equipo.', counterItemIds: [3158, 3107] },
  ],
  fizz: [
    { champion: 'Lissandra', roles: ['MIDDLE'], reason: 'Tu R anula su R y lo castigas cuando gasta su E.', counterItemIds: [3157, 3111] },
    { champion: 'Galio', roles: ['MIDDLE'], reason: 'Resistencia mágica alta y control inmediato.', counterItemIds: [3111, 3152] },
  ],
  akali: [
    { champion: 'Galio', roles: ['MIDDLE'], reason: 'Tu provocación en área la golpea dentro de su nube.', counterItemIds: [3111, 3152] },
    { champion: 'Vex', roles: ['MIDDLE'], reason: 'Tu miedo castiga cada dash de R y E.', counterItemIds: [3157, 3118] },
  ],
  orianna: [
    { champion: 'Syndra', roles: ['MIDDLE'], reason: 'Mayor burst y rango para amenazar su posición.', counterItemIds: [3111, 3102] },
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Esquivas su R con E y la borras al nivel 6.', counterItemIds: [3157, 3152] },
  ],
  veigar: [
    { champion: 'Katarina', roles: ['MIDDLE'], reason: 'Saltas fuera de su jaula con E y lo castigas temprano.', counterItemIds: [3111, 3152] },
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Tu E atraviesa el borde de su jaula sin recibir stun.', counterItemIds: [3157, 3152] },
  ],
  brand: [
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Esquivas su combo con E y lo eliminas rápido.', counterItemIds: [3157, 3152] },
    { champion: 'Xerath', roles: ['MIDDLE', 'UTILITY'], reason: 'Lo desgastas mucho antes de que entre en rango.', counterItemIds: [3020, 6653] },
  ],
  xerath: [
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Esquivas su E y entras sobre él con facilidad.', counterItemIds: [3157, 3152] },
    { champion: 'Zed', roles: ['MIDDLE'], reason: 'Lo alcanzas con W/R y no tiene defensa cuerpo a cuerpo.', counterItemIds: [3158, 3142] },
  ],
  talon: [
    { champion: 'Malphite', roles: ['TOP', 'MIDDLE'], reason: 'Armadura temprana bloquea todo su combo de letalidad.', counterItemIds: [3047, 3110] },
    { champion: 'Lissandra', roles: ['MIDDLE'], reason: 'CC instantáneo apenas aparece sobre ti.', counterItemIds: [3157, 3047] },
  ],
  sylas: [
    { champion: 'Vex', roles: ['MIDDLE'], reason: 'Miedo automático cada vez que salta con E2 o W.', counterItemIds: [3157, 3165] },
    { champion: 'Malzahar', roles: ['MIDDLE'], reason: 'Tu R le corta la curación y es fácil de presionar.', counterItemIds: [3020, 3165] },
  ],
  missfortune: [
    { champion: 'Braum', roles: ['UTILITY'], reason: 'Tu escudo E bloquea por completo su R Balacera.', counterItemIds: [3047, 3190] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'Cortas su R al instante con Q/R.', counterItemIds: [3047, 3190] },
  ],
  ashe: [
    { champion: 'Sivir', roles: ['BOTTOM'], reason: 'Tu escudo E absorbe su flecha de R gratis.', counterItemIds: [3006, 3031] },
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Ganas los intercambios tempranos con claridad.', counterItemIds: [3006, 3031] },
  ],
  draven: [
    { champion: 'Caitlyn', roles: ['BOTTOM'], reason: 'Ventaja de rango y trampas bajo donde caen sus hachas.', counterItemIds: [3006, 3031] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'CC directo que le impide recoger sus hachas.', counterItemIds: [3047, 3190] },
  ],
  samira: [
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'Tu básico pasivo y R cortan su R en seco.', counterItemIds: [3047, 3190] },
    { champion: 'Alistar', roles: ['UTILITY'], reason: 'Tu Q/W interrumpen su giro al instante.', counterItemIds: [3047, 3190] },
  ],
  pyke: [
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Tu Escudo Negro bloquea su gancho Q y su E.', counterItemIds: [3158, 3157] },
    { champion: 'Alistar', roles: ['UTILITY'], reason: 'Aguantas su burst y castigas cada intento de enganche.', counterItemIds: [3047, 3190] },
  ],
  morgana: [
    { champion: 'Lux', roles: ['UTILITY', 'MIDDLE'], reason: 'Rompes su Escudo Negro a distancia con E y la desgastas.', counterItemIds: [3020, 3165] },
    { champion: 'Soraka', roles: ['UTILITY'], reason: 'Ganas trades de sustain frente a su poco daño continuo.', counterItemIds: [3158, 6617] },
  ],
  alistar: [
    { champion: 'Janna', roles: ['UTILITY'], reason: 'Tu Q detiene su W en el aire impidiendo el combo.', counterItemIds: [3158, 3107] },
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Escudo Negro anula completamente su W+Q.', counterItemIds: [3158, 3157] },
  ],
};

const META_BANS_BY_ROLE: Record<Role, { champion: string; reason: string }[]> = {
  TOP: [
    { champion: 'Aatrox', reason: 'Fuerte presión en línea y mucha curación en escaramuzas.' },
    { champion: 'Darius', reason: 'Castiga muy duro errores tempranos y domina trades largos.' },
    { champion: 'Fiora', reason: 'Excelente duelista difícil de frenar en presión lateral.' },
    { champion: 'Tryndamere', reason: 'Presión lateral constante y R difícil de castigar en Solo Q.' },
    { champion: 'Mordekaiser', reason: 'Aísla al carry o jungla en objetivos clave.' },
    { champion: 'Illaoi', reason: 'Alta capacidad de ganar peleas 1v2 en línea.' },
    { champion: 'Jax', reason: 'Escala muy fuerte y domina duelos contra básicos.' },
    { champion: 'Kled', reason: 'Snowball agresivo en juego temprano.' },
  ],
  JUNGLE: [
    { champion: 'Fiddlesticks', reason: 'Emboscadas con R desde muros sin visión muy difíciles de evitar.' },
    { champion: 'Viego', reason: 'Resets explosivos en peleas desordenadas de Solo Q.' },
    { champion: 'Kayn', reason: 'Gran presión en muros y escalado fuerte al transformarse.' },
    { champion: 'Nocturne', reason: 'Castiga cualquier rotación aislada con su R global.' },
    { champion: 'Master Yi', reason: 'Cierra peleas fácilmente si falta CC coordinado.' },
    { champion: 'Evelynn', reason: 'Presión invisible constante a partir de nivel 6.' },
    { champion: 'Shaco', reason: 'Muy molesto en early y emboscadas en río.' },
    { champion: 'Warwick', reason: 'Control temprano muy alto de objetivos y duelos 1v1.' },
  ],
  MIDDLE: [
    { champion: 'Zed', reason: 'Gran amenaza de burst y roaming en Solo Q.' },
    { champion: 'Yasuo', reason: 'Muro de Viento anula habilidades clave y escala fuerte.' },
    { champion: 'Yone', reason: 'Presión lateral y entrada peligrosa en peleas de grupo.' },
    { champion: 'Katarina', reason: 'Resets rápidos en peleas de río si consigue ventaja temprana.' },
    { champion: 'Ahri', reason: 'Movilidad segura y pick confiable con Encanto.' },
    { champion: 'Fizz', reason: 'Esquiva habilidades clave con E y domina el nivel 6.' },
    { champion: 'Sylas', reason: 'Alta curación en peleas y roba las mejores R.' },
    { champion: 'Syndra', reason: 'Control fuerte de línea y ejecución desde rango seguro.' },
  ],
  BOTTOM: [
    { champion: 'Caitlyn', reason: 'Dominio temprano por rango y presión de placas.' },
    { champion: 'Draven', reason: 'Snowball muy agresivo desde los primeros niveles.' },
    { champion: 'Jinx', reason: 'Hiper-carry con resets de velocidad en teamfights.' },
    { champion: "Kai'Sa", reason: 'Gran burst aislado y supervivencia en mid/late.' },
    { champion: 'Samira', reason: 'Muy peligrosa con soporte de enganche y resets de R.' },
    { champion: 'Vayne', reason: 'Daño verdadero difícil de contener en juego tardío.' },
    { champion: 'Miss Fortune', reason: 'R decisiva en pasillos de Dragón y Barón.' },
    { champion: 'Ashe', reason: 'Iniciación global con R y ralentización constante.' },
  ],
  UTILITY: [
    { champion: 'Blitzcrank', reason: 'Un solo gancho decide la fase de líneas o una pelea tardía.' },
    { champion: 'Nautilus', reason: 'CC encadenado muy confiable sobre carries.' },
    { champion: 'Thresh', reason: 'Gran capacidad de pick y salvación con linterna.' },
    { champion: 'Pyke', reason: 'Roaming letal y oro compartido con ejecuciones.' },
    { champion: 'Leona', reason: 'Iniciación agresiva y mucho aguante en línea.' },
    { champion: 'Soraka', reason: 'Sostiene peleas enteras si falta cortacuras temprano.' },
    { champion: 'Morgana', reason: 'Escudo Negro anula composiciones de control.' },
    { champion: 'Lux', reason: 'Mucho desgaste y presión constante en línea.' },
  ],
};

export function getBestCountersForEnemy(enemyName: string, role?: Role): CounterEntry[] {
  const list = COUNTERS_BY_ENEMY[norm(enemyName)] || [];
  if (list.length > 0) {
    if (!role) return list;
    const matched = list.filter((e) => e.roles.includes(role));
    return matched.length > 0 ? matched : list;
  }

  // Fallback inteligente cuando el rival no está en la tabla curada
  const enemyMeta = resolveChampion(enemyName, { warn: false });
  if (!enemyMeta) return [];
  const targetRole: Role = role || enemyMeta.roles[0] || 'MIDDLE';
  const rolePool = getChampionsForRole(targetRole).filter((m) => m.key !== enemyMeta.key);
  const picks = rolePool.filter((m) => {
    if (enemyMeta.tags.includes('heavyHeal')) return m.tags.includes('earlyDominant') || m.tags.includes('heavyCC');
    if (enemyMeta.archetype === 'assassin' || enemyMeta.tags.includes('dive')) return m.tags.includes('heavyCC') || m.tags.includes('frontline');
    if (enemyMeta.tags.includes('frontline')) return m.tags.includes('antiTank') || m.tags.includes('scaling');
    return true;
  });
  const chosen = (picks.length >= 3 ? picks : rolePool).slice(0, 3);
  return chosen.map((c) => ({
    champion: c.name,
    roles: [targetRole],
    reason: enemyMeta.tags.includes('heavyHeal')
      ? `Control y burst contra la curación de ${enemyMeta.name}.`
      : enemyMeta.archetype === 'assassin' || enemyMeta.tags.includes('dive')
        ? `CC y aguante para frenar la entrada de ${enemyMeta.name}.`
        : `Buen encaje de rol para disputar línea contra ${enemyMeta.name}.`,
    counterItemIds: [c.bootsItem, enemyMeta.damageType === 'AP' ? c.mrDefItem : c.armorDefItem].filter((id) => id > 0),
  }));
}

export function getRecommendedBans(params: {
  role: Role;
  focusChampions: string[];
  unavailableNames: string[];
  allyNames: string[];
}): BanRecommendation[] {
  const { role, focusChampions, unavailableNames, allyNames } = params;
  const blocked = new Set(
    [...unavailableNames, ...allyNames]
      .filter(Boolean)
      .map((n) => norm(n))
  );
  const seen = new Set<string>();
  const result: BanRecommendation[] = [];

  const pushBan = (
    champName: string,
    tag: BanRecommendation['tag'],
    reason: string
  ) => {
    if (result.length >= 5) return;
    const key = norm(champName);
    if (!key || blocked.has(key) || seen.has(key)) return;
    const resolved = resolveChampion(champName, { warn: false });
    if (!resolved) return;
    if (blocked.has(norm(resolved.name)) || blocked.has(norm(resolved.id))) return;
    seen.add(key);
    result.push({
      champId: resolved.key,
      champName: resolved.name,
      championKey: resolved.id,
      iconUrl: getChampionIconUrl(resolved.id),
      tag,
      reason,
    });
  };

  // 1º Counters directos contra tu preselección o mains del rol
  for (const focus of focusChampions.filter(Boolean).slice(0, 2)) {
    const counters = COUNTERS_BY_ENEMY[norm(focus)] || [];
    for (const c of counters) {
      if (result.length >= 3) break;
      pushBan(
        c.champion,
        'COUNTER A TU PICK',
        `Counter contra ${focus}: ${c.reason}`
      );
    }
  }

  // 2º Completar hasta 5 con los baneos más fuertes del rol
  for (const meta of META_BANS_BY_ROLE[role] || []) {
    pushBan(meta.champion, 'META DEL ROL', meta.reason);
  }

  return result;
}

export function getMatchupCounterInfo(
  candidateName: string,
  enemyName: string
): MatchupCounterInfo | null {
  const list = COUNTERS_BY_ENEMY[norm(enemyName)];
  if (!list) return null;
  const candNorm = norm(candidateName);
  const found = list.find((e) => norm(e.champion) === candNorm);
  if (!found) return null;
  return {
    isCounter: true,
    reason: found.reason,
    counterItemIds: found.counterItemIds,
  };
}
