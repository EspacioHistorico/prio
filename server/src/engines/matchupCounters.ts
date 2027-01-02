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
  akshan: [
    { champion: 'Yasuo', roles: ['MIDDLE', 'TOP'], reason: 'Tu Muro de Viento bloquea su Q, su R y frenas su gancho (E).', counterItemIds: [3047, 3091] },
    { champion: 'Irelia', roles: ['MIDDLE', 'TOP'], reason: 'Cortas su balanceo y ganas el all-in directo al nivel 3 y 6.', counterItemIds: [3047, 3153] },
    { champion: 'Malphite', roles: ['TOP', 'MIDDLE'], reason: 'Armadura temprana + E anula su daño de básicos en línea.', counterItemIds: [3047, 3110] },
  ],
  ambessa: [
    { champion: 'Renekton', roles: ['TOP'], reason: 'Tu W empoderada rompe su escudo de W y ganas el intercambio corto.', counterItemIds: [3047, 3071] },
    { champion: 'Poppy', roles: ['TOP', 'JUNGLE'], reason: 'Tu W interrumpe cada uno de sus desplazamientos de pasiva.', counterItemIds: [3047, 3075] },
    { champion: 'Malphite', roles: ['TOP'], reason: 'Frenas su velocidad y aguantas su burst físico con armadura.', counterItemIds: [3047, 3110] },
  ],
  anivia: [
    { champion: 'Kassadin', roles: ['MIDDLE'], reason: 'Tu Q cancela su R y escalas con mucha más movilidad.', counterItemIds: [3111, 3102] },
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Tu E salta su muro y esquivas su Q fácilmente.', counterItemIds: [3157, 3152] },
    { champion: 'Xerath', roles: ['MIDDLE', 'UTILITY'], reason: 'La desgastas fuera del rango de su R y E.', counterItemIds: [3020, 6653] },
  ],
  annie: [
    { champion: 'Orianna', roles: ['MIDDLE'], reason: 'Mayor rango de poke y escudo para mitigar su burst de Tibbers.', counterItemIds: [3111, 3102] },
    { champion: 'Syndra', roles: ['MIDDLE'], reason: 'La empujas antes de que entre en rango de R+Destello.', counterItemIds: [3111, 3102] },
    { champion: 'Galio', roles: ['MIDDLE'], reason: 'Tu escudo mágico anula su combo completo de nivel 6.', counterItemIds: [3111, 3152] },
  ],
  aphelios: [
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Castigas su poca movilidad desde nivel 1 con burst alto.', counterItemIds: [3006, 3031] },
    { champion: 'Caitlyn', roles: ['BOTTOM'], reason: 'Ventaja de rango constante y presión de placas temprana.', counterItemIds: [3006, 3031] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'Iniciación directa sobre su falta de escapes.', counterItemIds: [3047, 3190] },
  ],
  aurelionsol: [
    { champion: 'Kassadin', roles: ['MIDDLE'], reason: 'Tu Q interrumpe su aliento de fuego y su vuelo al instante.', counterItemIds: [3111, 3102] },
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Lo presionas en early antes de que acumule polvo estelar.', counterItemIds: [3157, 3152] },
    { champion: 'Zed', roles: ['MIDDLE'], reason: 'Snowball temprano mientras su línea es vulnerable.', counterItemIds: [3158, 3142] },
  ],
  aurora: [
    { champion: 'Galio', roles: ['MIDDLE'], reason: 'Tu provocación la atrapa incluso cuando se oculta en su W.', counterItemIds: [3111, 3152] },
    { champion: 'Syndra', roles: ['MIDDLE'], reason: 'Mayor rango de hostigamiento y burst desde lejos.', counterItemIds: [3111, 3102] },
    { champion: 'Malphite', roles: ['TOP'], reason: 'Poke seguro con Q y enganche imparable al nivel 6.', counterItemIds: [3111, 2504] },
  ],
  azir: [
    { champion: 'Xerath', roles: ['MIDDLE', 'UTILITY'], reason: 'Lo desgastas desde más allá del alcance de sus soldados.', counterItemIds: [3020, 6653] },
    { champion: 'Viktor', roles: ['MIDDLE'], reason: 'Igualas su limpieza de oleadas y superas su poke en línea.', counterItemIds: [3020, 6653] },
    { champion: 'Kassadin', roles: ['MIDDLE'], reason: 'Mitigas su poke mágico y lo alcanzas fácilmente al nivel 6.', counterItemIds: [3111, 3102] },
  ],
  bard: [
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Castigas su poco rango en línea y al ADC cuando Bardo hace roaming.', counterItemIds: [3111, 3190] },
    { champion: 'Leona', roles: ['UTILITY'], reason: 'All-in fuerte en 2v2 cada vez que gasta su Q.', counterItemIds: [3047, 3190] },
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Escudo Negro anula su stun de Q y su R en momentos clave.', counterItemIds: [3158, 3157] },
  ],
  belveth: [
    { champion: 'Rammus', roles: ['JUNGLE'], reason: 'Tu W y provocación derriten su enorme velocidad de ataque.', counterItemIds: [3047, 3075] },
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Tu W detiene sus 4 desplazamientos de Q en seco.', counterItemIds: [3047, 3075] },
    { champion: 'Jax', roles: ['JUNGLE', 'TOP'], reason: 'Tu E bloquea todo su combo rápido de E y básicos.', counterItemIds: [3047, 3143] },
  ],
  braum: [
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Escudo Negro frena su pasiva de aturdimiento y su R.', counterItemIds: [3158, 3157] },
    { champion: 'Brand', roles: ['UTILITY', 'MIDDLE'], reason: 'Daño mágico en área que desgasta su línea desde lejos.', counterItemIds: [3020, 6653] },
    { champion: 'Zyra', roles: ['UTILITY'], reason: 'Tus plantas superan su poke y bloquean su avance en línea.', counterItemIds: [3020, 6653] },
  ],
  briar: [
    { champion: 'Rammus', roles: ['JUNGLE'], reason: 'Armadura + Cota de Espinas + provocación la obligan a pegarse sola.', counterItemIds: [3047, 3075] },
    { champion: 'Jax', roles: ['TOP', 'JUNGLE'], reason: 'Bloqueas toda su frenesí de W con tu E y la aturdes.', counterItemIds: [3047, 3143] },
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Tu W frena su salto y la sacas de pelea cuando activa W.', counterItemIds: [3047, 3075] },
  ],
  cassiopeia: [
    { champion: 'Orianna', roles: ['MIDDLE'], reason: 'Mayor rango de control para castigarla sin recibir su veneno.', counterItemIds: [3111, 3102] },
    { champion: 'Xerath', roles: ['MIDDLE', 'UTILITY'], reason: 'Fuera de su rango de E durante toda la fase de líneas.', counterItemIds: [3020, 6653] },
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Esquivas su Q/R con tu E y la eliminas rápido al 6.', counterItemIds: [3157, 3152] },
  ],
  corki: [
    { champion: 'Yasuo', roles: ['MIDDLE', 'BOTTOM'], reason: 'Tu Muro de Viento bloquea sus cohetes y ganas los all-ins.', counterItemIds: [3047, 3091] },
    { champion: 'Tristana', roles: ['BOTTOM', 'MIDDLE'], reason: 'Presión temprana y salto agresivo cuando gasta su W.', counterItemIds: [3006, 3031] },
    { champion: 'Ahri', roles: ['MIDDLE'], reason: 'Movilidad para esquivar su Q/R y presión de roaming.', counterItemIds: [3020, 3118] },
  ],
  elise: [
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Sobrevives a su burst temprano y dominas los duelos 1v1.', counterItemIds: [3111, 3065] },
    { champion: 'Morgana', roles: ['UTILITY', 'MIDDLE'], reason: 'Escudo Negro neutraliza completamente su capullo (E).', counterItemIds: [3158, 3157] },
    { champion: 'Olaf', roles: ['JUNGLE', 'TOP'], reason: 'Tu R anula su CC y la derrotas en peleas extendidas.', counterItemIds: [3111, 3053] },
  ],
  galio: [
    { champion: 'Yasuo', roles: ['MIDDLE', 'TOP'], reason: 'Tu daño físico y movilidad ignoran su escudo antimágico.', counterItemIds: [3047, 3091] },
    { champion: 'Tristana', roles: ['MIDDLE', 'BOTTOM'], reason: 'Daño físico constante y empuje rápido que lo ata a Mid.', counterItemIds: [3006, 3031] },
    { champion: 'Sylas', roles: ['MIDDLE', 'TOP'], reason: 'Robas su R global y ganas trades largos con curación.', counterItemIds: [3111, 3152] },
  ],
  gangplank: [
    { champion: 'Tryndamere', roles: ['TOP'], reason: 'Tu R ignora su burst de barriles y lo presionas bajo torre.', counterItemIds: [3047, 3031] },
    { champion: 'Irelia', roles: ['TOP', 'MIDDLE'], reason: 'Destruyes sus barriles con facilidad y entras sobre él.', counterItemIds: [3047, 3153] },
    { champion: 'Lucian', roles: ['MIDDLE', 'TOP'], reason: 'Tu doble tiro rompe barriles al instante y ganas el trade.', counterItemIds: [3047, 3031] },
  ],
  gnar: [
    { champion: 'Irelia', roles: ['TOP'], reason: 'Cierras distancia en Mini-Gnar y lo castigas antes de su Mega.', counterItemIds: [3047, 3153] },
    { champion: 'Malphite', roles: ['TOP'], reason: 'Armadura + E reduce su poke y tienes mejor enganche al 6.', counterItemIds: [3047, 3110] },
    { champion: 'Yasuo', roles: ['TOP', 'MIDDLE'], reason: 'Bloqueas su bumerán (Q) con Muro de Viento.', counterItemIds: [3047, 3143] },
  ],
  gragas: [
    { champion: 'Sylas', roles: ['MIDDLE', 'TOP'], reason: 'Robas su definitiva explosiva y ganas los intercambios largos.', counterItemIds: [3111, 3152] },
    { champion: 'Mordekaiser', roles: ['TOP', 'JUNGLE'], reason: 'Sustain y daño constante que superan su combo corto.', counterItemIds: [3111, 3116] },
    { champion: 'Morgana', roles: ['UTILITY', 'MIDDLE'], reason: 'Escudo Negro frena su barrigazo (E) y su R.', counterItemIds: [3158, 3157] },
  ],
  graves: [
    { champion: 'Rammus', roles: ['JUNGLE'], reason: 'Armadura pura + provocación neutralizan sus escopetazos.', counterItemIds: [3047, 3075] },
    { champion: 'Amumu', roles: ['JUNGLE'], reason: 'Daño mágico + CC en área que no se frena por su armadura de E.', counterItemIds: [3047, 3068] },
    { champion: 'Evelynn', roles: ['JUNGLE'], reason: 'Burst mágico que atraviesa su resistencia física.', counterItemIds: [3020, 4645] },
  ],
  gwen: [
    { champion: 'Jax', roles: ['TOP', 'JUNGLE'], reason: 'Tu E bloquea sus básicos y entras dentro de su niebla (W).', counterItemIds: [3111, 3078] },
    { champion: 'Fiora', roles: ['TOP'], reason: 'Superas sus duelos 1v1 respondiendo su R y Q con W.', counterItemIds: [3111, 3074] },
    { champion: 'Tryndamere', roles: ['TOP'], reason: 'Presión temprana fuerte y tu R sobrevive a su burst de tijeras.', counterItemIds: [3111, 3031] },
  ],
  hecarim: [
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Tu W detiene su carga (E) en seco y arruina su enganche.', counterItemIds: [3047, 3075] },
    { champion: 'Trundle', roles: ['JUNGLE', 'TOP'], reason: 'Tu pilar corta su ritmo y le robas resistencias en duelo.', counterItemIds: [3047, 3075] },
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Ganas cada 1v1 temprano con sustain y miedo.', counterItemIds: [3047, 3074] },
  ],
  hwei: [
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Esquivas su miedo y combos con E y lo eliminas al 6.', counterItemIds: [3157, 3152] },
    { champion: 'Zed', roles: ['MIDDLE'], reason: 'Poca movilidad defensiva contra tu all-in con sombras.', counterItemIds: [3158, 3142] },
    { champion: 'Yasuo', roles: ['MIDDLE'], reason: 'Bloqueas sus proyectiles de QQ/EQ con Muro de Viento.', counterItemIds: [3111, 3091] },
  ],
  irelia: [
    { champion: 'Jax', roles: ['TOP', 'JUNGLE'], reason: 'Tu E bloquea sus básicos con pasiva cargada y ganas el duelo.', counterItemIds: [3047, 3078] },
    { champion: 'Poppy', roles: ['TOP', 'JUNGLE'], reason: 'Tu W interrumpe por completo sus saltos de Q.', counterItemIds: [3047, 3075] },
    { champion: 'Malphite', roles: ['TOP'], reason: 'Reduces su velocidad de ataque y apilas armadura fácil.', counterItemIds: [3047, 3110] },
  ],
  ivern: [
    { champion: 'Rengar', roles: ['JUNGLE', 'TOP'], reason: 'Usas sus propios arbustos de W para saltar gratis sobre él.', counterItemIds: [3111, 3142] },
    { champion: 'Lee Sin', roles: ['JUNGLE'], reason: 'Lo invades temprano y castigas su baja vida en duelos.', counterItemIds: [3111, 3071] },
    { champion: 'Khazix', roles: ['JUNGLE'], reason: 'Lo aíslas fácilmente lejos de su equipo y borras a Daisy.', counterItemIds: [3111, 3142] },
  ],
  janna: [
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Un solo gancho la elimina antes de que pueda reaccionar.', counterItemIds: [3111, 3190] },
    { champion: 'Soraka', roles: ['UTILITY'], reason: 'Superas su desgaste con curación sostenida en línea.', counterItemIds: [3158, 6617] },
    { champion: 'Sona', roles: ['UTILITY'], reason: 'Escalas más fuerte en 5v5 contra su juego pasivo.', counterItemIds: [3158, 6617] },
  ],
  jarvaniv: [
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Tu W corta su combo de bandera (E+Q) en el aire.', counterItemIds: [3047, 3075] },
    { champion: 'Graves', roles: ['JUNGLE'], reason: 'Tu E sale de su cráter y ganas los duelos tempranos.', counterItemIds: [3047, 3142] },
    { champion: 'Vayne', roles: ['BOTTOM', 'TOP'], reason: 'Sales de su R con voltereta y lo empujas contra su propio muro.', counterItemIds: [3006, 3153] },
  ],
  jayce: [
    { champion: 'Malphite', roles: ['TOP'], reason: 'Armadura temprana + escudo pasivo anulan su poke de Q.', counterItemIds: [3047, 3110] },
    { champion: 'Irelia', roles: ['TOP', 'MIDDLE'], reason: 'Te lanzas sobre él apenas gasta su forma de martillo.', counterItemIds: [3047, 3153] },
    { champion: 'Ornn', roles: ['TOP'], reason: 'Resistes su poke y tienes all-in superior desde nivel 6.', counterItemIds: [3047, 3068] },
  ],
  jhin: [
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Ganas todos los trades largos mientras Jhin recarga.', counterItemIds: [3006, 3031] },
    { champion: 'Lucian', roles: ['BOTTOM'], reason: 'Burst rápido antes de que prepare su 4ª bala.', counterItemIds: [3006, 3031] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'CC directo sobre su falta de movilidad natural.', counterItemIds: [3047, 3190] },
  ],
  kalista: [
    { champion: 'Ashe', roles: ['BOTTOM'], reason: 'Tu ralentización continua reduce drásticamente la velocidad de sus saltos.', counterItemIds: [3006, 3031] },
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Superas su daño en trades tempranos 2v2.', counterItemIds: [3006, 3031] },
    { champion: 'Poppy', roles: ['UTILITY', 'TOP'], reason: 'Tu W detiene sus saltos de pasiva y frena su enganche.', counterItemIds: [3047, 3075] },
  ],
  karma: [
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Castigas su poca vida base en cuanto falla su Q.', counterItemIds: [3111, 3190] },
    { champion: 'Soraka', roles: ['UTILITY'], reason: 'Anulas su poke constante curando a tu ADC.', counterItemIds: [3158, 6617] },
    { champion: 'Pyke', roles: ['UTILITY'], reason: 'All-in agresivo y movilidad superior en línea y río.', counterItemIds: [3111, 3179] },
  ],
  karthus: [
    { champion: 'Soraka', roles: ['UTILITY'], reason: 'Tu R contrarresta directamente su definitiva global.', counterItemIds: [3158, 6617] },
    { champion: 'Khazix', roles: ['JUNGLE'], reason: 'Lo invades y eliminas aislado fácilmente en su jungla.', counterItemIds: [3111, 3142] },
    { champion: 'Lee Sin', roles: ['JUNGLE'], reason: 'Presión temprana fuerte antes de que farmee sus ítems.', counterItemIds: [3111, 3071] },
  ],
  kassadin: [
    { champion: 'Zed', roles: ['MIDDLE'], reason: 'Daño físico alto que ignora su pasiva antimágica y su escudo Q.', counterItemIds: [3158, 3142] },
    { champion: 'Tristana', roles: ['MIDDLE', 'BOTTOM'], reason: 'Empuje total y presión de torre desde nivel 2.', counterItemIds: [3006, 3031] },
    { champion: 'Talon', roles: ['MIDDLE', 'JUNGLE'], reason: 'Ganas early y rotas antes de que llegue al nivel 11.', counterItemIds: [3158, 3142] },
  ],
  kayle: [
    { champion: 'Jax', roles: ['TOP'], reason: 'La presionas desde temprano y tu E bloquea sus básicos al 6.', counterItemIds: [3111, 3078] },
    { champion: 'Irelia', roles: ['TOP', 'MIDDLE'], reason: 'Congelas la ola y la eliminas cada vez que intenta farmear.', counterItemIds: [3111, 3153] },
    { champion: 'Malphite', roles: ['TOP'], reason: 'Poke con Q y all-in letal en nivel 6 antes de que escale.', counterItemIds: [3111, 2504] },
  ],
  kennen: [
    { champion: 'Malphite', roles: ['TOP'], reason: 'Poke seguro con Q y enganche superior al nivel 6.', counterItemIds: [3111, 2504] },
    { champion: 'Ornn', roles: ['TOP'], reason: 'Resistencia mágica + sustain para ignorar su desgaste.', counterItemIds: [3111, 2504] },
    { champion: 'Janna', roles: ['UTILITY'], reason: 'Tu R lo empuja fuera de tu equipo apenas inicia con R.', counterItemIds: [3158, 3107] },
  ],
  khazix: [
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Tu W corta su salto (E) y eres muy difícil de aislar.', counterItemIds: [3047, 3075] },
    { champion: 'Rammus', roles: ['JUNGLE'], reason: 'Armadura alta que anula por completo su burst aislado.', counterItemIds: [3047, 3075] },
    { champion: 'Lee Sin', roles: ['JUNGLE'], reason: 'Revelas su invisibilidad con Q/E y ganas duelos tempranos.', counterItemIds: [3047, 3071] },
  ],
  kindred: [
    { champion: 'Lee Sin', roles: ['JUNGLE'], reason: 'Tu R la saca de su propia definitiva (R) al instante.', counterItemIds: [3047, 3071] },
    { champion: 'Gragas', roles: ['JUNGLE', 'TOP'], reason: 'Tu R expulsa a todo su equipo fuera del refugio de Kindred.', counterItemIds: [3047, 3152] },
    { champion: 'Rammus', roles: ['JUNGLE'], reason: 'Armadura + provocación frenan su DPS y niegan marcas.', counterItemIds: [3047, 3075] },
  ],
  kogmaw: [
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Castigas su total falta de escapes en fase de líneas.', counterItemIds: [3006, 3031] },
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Objetivo inmóvil ideal para asegurar pulls en bot.', counterItemIds: [3111, 3190] },
    { champion: 'Caitlyn', roles: ['BOTTOM'], reason: 'Presión temprana fuerte antes de sus 2 ítems on-hit.', counterItemIds: [3006, 3031] },
  ],
  ksante: [
    { champion: 'Fiora', roles: ['TOP'], reason: 'Daño verdadero por vida máxima que ignora sus resistencias.', counterItemIds: [3047, 3074] },
    { champion: 'Gwen', roles: ['TOP'], reason: 'Derrites su barra de vida con tijeras en peleas largas.', counterItemIds: [3111, 3115] },
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Daño verdadero constante y kiteo fácil ante su poca distancia.', counterItemIds: [3047, 3153] },
  ],
  leblanc: [
    { champion: 'Galio', roles: ['MIDDLE'], reason: 'Escudo antimágico + provocación que la castiga al volver de W.', counterItemIds: [3111, 3152] },
    { champion: 'Lissandra', roles: ['MIDDLE'], reason: 'Tu W y R la detienen en seco apenas se lanza con W.', counterItemIds: [3157, 3111] },
    { champion: 'Vex', roles: ['MIDDLE'], reason: 'Tu miedo interrumpe automáticamente su W y R.', counterItemIds: [3157, 3118] },
  ],
  lillia: [
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Tu Q/R la alcanzan pese a su velocidad de movimiento.', counterItemIds: [3111, 3065] },
    { champion: 'Master Yi', roles: ['JUNGLE'], reason: 'Tu R ignora sus ralentizaciones y esquivas su W con Q.', counterItemIds: [3111, 3153] },
    { champion: 'Vi', roles: ['JUNGLE'], reason: 'Tu R es punto-y-clic y anula su movilidad por completo.', counterItemIds: [3111, 3071] },
  ],
  lissandra: [
    { champion: 'Syndra', roles: ['MIDDLE'], reason: 'Mayor rango de poke y presión constante antes del nivel 6.', counterItemIds: [3111, 3102] },
    { champion: 'Orianna', roles: ['MIDDLE'], reason: 'Controlas el carril desde lejos sin exponerte a su W.', counterItemIds: [3111, 3102] },
    { champion: 'Kassadin', roles: ['MIDDLE'], reason: 'Escalas más fuerte y tu Q frena su desgaste temprano.', counterItemIds: [3111, 3102] },
  ],
  locke: [
    { champion: 'Galio', roles: ['MIDDLE'], reason: 'Mitigas su burst mágico y frenas sus entradas con provocación.', counterItemIds: [3111, 3152] },
    { champion: 'Lissandra', roles: ['MIDDLE'], reason: 'CC instantáneo para castigar sus inmersiones.', counterItemIds: [3157, 3111] },
    { champion: 'Vex', roles: ['MIDDLE'], reason: 'Tu miedo castiga cualquier desplazamiento hacia tu línea.', counterItemIds: [3157, 3118] },
  ],
  lucian: [
    { champion: 'Caitlyn', roles: ['BOTTOM'], reason: 'Ventaja de rango clara para castigarlo antes de su E.', counterItemIds: [3006, 3031] },
    { champion: 'Ashe', roles: ['BOTTOM'], reason: 'Lo mantienes a distancia con W y lo castigas cuando gasta E.', counterItemIds: [3006, 3031] },
    { champion: 'Braum', roles: ['UTILITY'], reason: 'Tu escudo E bloquea gran parte de su combo y de su R.', counterItemIds: [3047, 3190] },
  ],
  lulu: [
    { champion: 'Sona', roles: ['UTILITY'], reason: 'Escalas más fuerte en curaciones de área para tu equipo.', counterItemIds: [3158, 6617] },
    { champion: 'Brand', roles: ['UTILITY', 'MIDDLE'], reason: 'Mucho daño en área que atraviesa su escudo único.', counterItemIds: [3020, 6653] },
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Obligas a jugar defensivo y castigas pasos en falso.', counterItemIds: [3111, 3190] },
  ],
  malzahar: [
    { champion: 'Orianna', roles: ['MIDDLE'], reason: 'Limpias sus vacíos y su oleada desde rango seguro.', counterItemIds: [3020, 3102] },
    { champion: 'Xerath', roles: ['MIDDLE', 'UTILITY'], reason: 'Lo desgastas a distancia sin acercarte a su R.', counterItemIds: [3020, 6653] },
    { champion: 'Sivir', roles: ['BOTTOM'], reason: 'Tu escudo E absorbe su R y limpias sus vacíos rápido.', counterItemIds: [3006, 3031] },
  ],
  maokai: [
    { champion: 'Mordekaiser', roles: ['TOP', 'JUNGLE'], reason: 'Daño mágico sostenido y R que lo aísla de su equipo.', counterItemIds: [3111, 3116] },
    { champion: 'Olaf', roles: ['TOP', 'JUNGLE'], reason: 'Tu R ignora por completo su W, Q y definitiva.', counterItemIds: [3111, 3053] },
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Escudo Negro anula su agarre de W y su R.', counterItemIds: [3158, 3157] },
  ],
  mel: [
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Evitas su poke y la eliminas cuerpo a cuerpo al nivel 6.', counterItemIds: [3157, 3152] },
    { champion: 'Galio', roles: ['MIDDLE'], reason: 'Resistencia mágica alta y control cercano sin proyectiles reflejables.', counterItemIds: [3111, 3152] },
    { champion: 'Kassadin', roles: ['MIDDLE'], reason: 'Escalas más fuerte mitigando su daño mágico en línea.', counterItemIds: [3111, 3102] },
  ],
  milio: [
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Un gancho lo liquida antes de que limpie el CC con R.', counterItemIds: [3111, 3190] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'Presión de all-in fuerte con CC en cadena en línea.', counterItemIds: [3047, 3190] },
    { champion: 'Pyke', roles: ['UTILITY'], reason: 'Ejecutas antes de que su curación pueda estabilizar.', counterItemIds: [3111, 3179] },
  ],
  monkeyking: [
    { champion: 'Malphite', roles: ['TOP'], reason: 'Armadura alta + E que anulan su burst de Q y ataques.', counterItemIds: [3047, 3110] },
    { champion: 'Mordekaiser', roles: ['TOP', 'JUNGLE'], reason: 'Daño mágico constante que ignora su armadura pasiva.', counterItemIds: [3047, 3116] },
    { champion: 'Poppy', roles: ['TOP', 'JUNGLE'], reason: 'Tu W corta su E y lo alejas cuando activa su R.', counterItemIds: [3047, 3075] },
  ],
  naafiri: [
    { champion: 'Irelia', roles: ['MIDDLE', 'TOP'], reason: 'Cargas toda tu pasiva gratis eliminando sus perros con Q.', counterItemIds: [3047, 3153] },
    { champion: 'Vex', roles: ['MIDDLE'], reason: 'Miedo automático cada vez que salta con W/E sobre ti.', counterItemIds: [3157, 3118] },
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Tu W corta su embestida de W en seco.', counterItemIds: [3047, 3075] },
  ],
  nami: [
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Muy frágil en línea ante cualquier gancho limpio.', counterItemIds: [3111, 3190] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'All-in agresivo que castiga su poco aguante.', counterItemIds: [3047, 3190] },
    { champion: 'Leona', roles: ['UTILITY'], reason: 'Superas sus intercambios entrando directo al objetivo.', counterItemIds: [3047, 3190] },
  ],
  neeko: [
    { champion: 'Xerath', roles: ['MIDDLE', 'UTILITY'], reason: 'Mayor rango para desgastarla fuera de su E y R.', counterItemIds: [3020, 6653] },
    { champion: 'Syndra', roles: ['MIDDLE'], reason: 'La alejas con E cuando intenta entrar con su definitiva.', counterItemIds: [3111, 3102] },
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Escudo Negro anula su inmovilización de E y su R.', counterItemIds: [3158, 3157] },
  ],
  nidalee: [
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Dominas los duelos 1v1 en río y aguantas su burst.', counterItemIds: [3111, 3065] },
    { champion: 'Vi', roles: ['JUNGLE'], reason: 'CC directo que la frena en forma de puma.', counterItemIds: [3111, 3071] },
    { champion: 'Nocturne', roles: ['JUNGLE'], reason: 'Tu escudo W bloquea su lanza y la persigues fácilmente.', counterItemIds: [3111, 3071] },
  ],
  nilah: [
    { champion: 'Xayah', roles: ['BOTTOM'], reason: 'Tu E y R la frenan en seco cuando entra cuerpo a cuerpo.', counterItemIds: [3006, 3031] },
    { champion: 'Caitlyn', roles: ['BOTTOM'], reason: 'Enorme ventaja de rango en los primeros niveles.', counterItemIds: [3006, 3031] },
    { champion: 'Ashe', roles: ['BOTTOM'], reason: 'Kiteo continuo que impide que se acerque con E.', counterItemIds: [3006, 3031] },
  ],
  nunu: [
    { champion: 'Morgana', roles: ['UTILITY', 'MIDDLE'], reason: 'Escudo Negro frena su bola de nieve y su inmovilización.', counterItemIds: [3158, 3157] },
    { champion: 'Anivia', roles: ['MIDDLE'], reason: 'Tu muro (W) detiene su bola de nieve y tu Q corta su R.', counterItemIds: [3111, 3157] },
    { champion: 'Trundle', roles: ['JUNGLE', 'TOP'], reason: 'Tu pilar corta su W y su R, y le robas resistencias.', counterItemIds: [3111, 3075] },
  ],
  olaf: [
    { champion: 'Kled', roles: ['TOP'], reason: 'Tu Q corta su curación y tienes gran presión temprana.', counterItemIds: [3047, 3071] },
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Kiteas fuera de su rango de básicos mientras dura su R.', counterItemIds: [3047, 3153] },
    { champion: 'Trundle', roles: ['TOP', 'JUNGLE'], reason: 'Tu pilar lo frena y ganas el duelo 1v1 con R.', counterItemIds: [3047, 3075] },
  ],
  pantheon: [
    { champion: 'Malphite', roles: ['TOP'], reason: 'Armadura temprana + escudo pasivo anulan su poke y salto.', counterItemIds: [3047, 3110] },
    { champion: 'Ornn', roles: ['TOP'], reason: 'Aguantas su early y lo superas en escalado y peleas 5v5.', counterItemIds: [3047, 3068] },
    { champion: 'Poppy', roles: ['TOP', 'JUNGLE', 'UTILITY'], reason: 'Tu W corta por completo su stun de W en el aire.', counterItemIds: [3047, 3075] },
  ],
  poppy: [
    { champion: 'Trundle', roles: ['TOP', 'JUNGLE'], reason: 'Le robas toda su armadura y MR con tu R.', counterItemIds: [3047, 3075] },
    { champion: 'Darius', roles: ['TOP'], reason: 'Daño verdadero y curación que superan su aguante.', counterItemIds: [3047, 3071] },
    { champion: 'Mordekaiser', roles: ['TOP'], reason: 'Daño mágico constante y buen sustain en peleas largas.', counterItemIds: [3047, 3116] },
  ],
  qiyana: [
    { champion: 'Malphite', roles: ['TOP', 'MIDDLE'], reason: 'Armadura temprana bloquea su combo completo de letalidad.', counterItemIds: [3047, 3110] },
    { champion: 'Vex', roles: ['MIDDLE'], reason: 'Miedo automático cada vez que salta con E o W.', counterItemIds: [3157, 3118] },
    { champion: 'Lissandra', roles: ['MIDDLE'], reason: 'CC inmediato para castigar sus entradas con R.', counterItemIds: [3157, 3047] },
  ],
  quinn: [
    { champion: 'Malphite', roles: ['TOP'], reason: 'Poke con Q + armadura + all-in imparable al nivel 6.', counterItemIds: [3047, 3110] },
    { champion: 'Irelia', roles: ['TOP', 'MIDDLE'], reason: 'Cierras distancia rápido y ganas el duelo tras nivel 3.', counterItemIds: [3047, 3153] },
    { champion: 'Poppy', roles: ['TOP', 'JUNGLE'], reason: 'Tu W interrumpe su salto (E) cuando intenta alejarse.', counterItemIds: [3047, 3075] },
  ],
  rakan: [
    { champion: 'Poppy', roles: ['UTILITY', 'TOP'], reason: 'Tu W corta su W y su E en el aire al instante.', counterItemIds: [3047, 3075] },
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Escudo Negro anula su levantamiento y su encanto.', counterItemIds: [3158, 3157] },
    { champion: 'Thresh', roles: ['UTILITY'], reason: 'Tu E (Desollar) cancela su salto de W.', counterItemIds: [3111, 3190] },
  ],
  rammus: [
    { champion: 'Trundle', roles: ['JUNGLE', 'TOP'], reason: 'Le robas toda su armadura acumulada de W con tu R.', counterItemIds: [3111, 3075] },
    { champion: 'Mordekaiser', roles: ['TOP', 'JUNGLE'], reason: 'Daño mágico constante que ignora su armadura y Cota.', counterItemIds: [3111, 3116] },
    { champion: 'Lillia', roles: ['JUNGLE', 'TOP'], reason: 'Daño verdadero/mágico continuo y velocidad para kitearlo.', counterItemIds: [3111, 6653] },
  ],
  reksai: [
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Tu W frena su túnel (E) y ganas duelos cortos.', counterItemIds: [3047, 3075] },
    { champion: 'Trundle', roles: ['JUNGLE', 'TOP'], reason: 'Dominas los intercambios prolongados con sustain y R.', counterItemIds: [3047, 3075] },
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Sustain superior en escaramuzas tempranas de río.', counterItemIds: [3047, 3074] },
  ],
  rell: [
    { champion: 'Poppy', roles: ['UTILITY', 'TOP'], reason: 'Tu W interrumpe su salto (W) en el aire con facilidad.', counterItemIds: [3047, 3075] },
    { champion: 'Janna', roles: ['UTILITY'], reason: 'Tu Q/R la expulsan antes de que pueda enganchar.', counterItemIds: [3158, 3107] },
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Escudo Negro neutraliza su combo de control.', counterItemIds: [3158, 3157] },
  ],
  renata: [
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Poca movilidad para esquivar ganchos en fase de líneas.', counterItemIds: [3111, 3190] },
    { champion: 'Brand', roles: ['UTILITY', 'MIDDLE'], reason: 'Mayor alcance y desgaste constante en 2v2.', counterItemIds: [3020, 6653] },
    { champion: 'Xerath', roles: ['UTILITY', 'MIDDLE'], reason: 'Poke muy superior fuera del rango de su Q.', counterItemIds: [3020, 6653] },
  ],
  rengar: [
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Tu W detiene por completo sus saltos desde arbustos y R.', counterItemIds: [3047, 3075] },
    { champion: 'Rammus', roles: ['JUNGLE'], reason: 'Armadura alta que refleja su combo de salto en segundos.', counterItemIds: [3047, 3075] },
    { champion: 'Jax', roles: ['TOP', 'JUNGLE'], reason: 'Tu E bloquea sus Q potenciadas y ganas el 1v1.', counterItemIds: [3047, 3143] },
  ],
  riven: [
    { champion: 'Renekton', roles: ['TOP'], reason: 'Tu W rompe su escudo y dominas el early con CC directo.', counterItemIds: [3047, 3071] },
    { champion: 'Poppy', roles: ['TOP', 'JUNGLE'], reason: 'Tu W corta sus saltos de Q y E al instante.', counterItemIds: [3047, 3075] },
    { champion: 'Malphite', roles: ['TOP'], reason: 'Armadura temprana + E vuelven irrelevante su burst físico.', counterItemIds: [3047, 3110] },
  ],
  rumble: [
    { champion: 'Galio', roles: ['MIDDLE', 'TOP'], reason: 'Escudo antimágico natural y control para frenar su Q.', counterItemIds: [3111, 3152] },
    { champion: 'Darius', roles: ['TOP'], reason: 'Ganas los intercambios prolongados si lo jalas con E.', counterItemIds: [3111, 3053] },
    { champion: 'Ornn', roles: ['TOP'], reason: 'Resistencia mágica alta y trades seguros en línea.', counterItemIds: [3111, 2504] },
  ],
  ryze: [
    { champion: 'Cassiopeia', roles: ['MIDDLE'], reason: 'Superas su DPS sostenido y lo castigas por su corto rango.', counterItemIds: [3111, 3116] },
    { champion: 'Orianna', roles: ['MIDDLE'], reason: 'Mayor rango de poke y control de oleadas en línea.', counterItemIds: [3111, 3102] },
    { champion: 'Syndra', roles: ['MIDDLE'], reason: 'Lo desgastas y eliminas antes de que entre en rango de W.', counterItemIds: [3111, 3102] },
  ],
  sejuani: [
    { champion: 'Trundle', roles: ['JUNGLE', 'TOP'], reason: 'Le robas todas las resistencias de su pasiva con tu R.', counterItemIds: [3111, 3075] },
    { champion: 'Olaf', roles: ['JUNGLE', 'TOP'], reason: 'Tu R ignora por completo su E y su definitiva.', counterItemIds: [3111, 3053] },
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Escudo Negro neutraliza su E y su iniciación de R.', counterItemIds: [3158, 3157] },
  ],
  senna: [
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Muy frágil cuando se queda quieta recolectando almas.', counterItemIds: [3111, 3190] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'CC en cadena directo sobre su poca vida base.', counterItemIds: [3047, 3190] },
    { champion: 'Pyke', roles: ['UTILITY'], reason: 'Presión letal y flanqueos rápidos en bot lane.', counterItemIds: [3111, 3179] },
  ],
  seraphine: [
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Inmóvil y fácil de atrapar si se adelanta a pokear.', counterItemIds: [3111, 3190] },
    { champion: 'Pyke', roles: ['UTILITY'], reason: 'Burst rápido que castiga sus largos enfriamientos.', counterItemIds: [3111, 3179] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'Iniciación fiable que la fuerza a gastar hechizos.', counterItemIds: [3047, 3190] },
  ],
  shen: [
    { champion: 'Mordekaiser', roles: ['TOP'], reason: 'Tu daño mágico atraviesa su W y castigas cada R global con placas.', counterItemIds: [3047, 3116] },
    { champion: 'Gangplank', roles: ['TOP'], reason: 'Escalas gratis y limpias su W/R con presión de barriles.', counterItemIds: [3047, 3078] },
    { champion: 'Darius', roles: ['TOP'], reason: 'Ganas los trades largos y niegas su farmeo temprano.', counterItemIds: [3047, 3071] },
  ],
  shyvana: [
    { champion: 'Trundle', roles: ['JUNGLE', 'TOP'], reason: 'Ganas los duelos tempranos y le robas armadura/MR en forma dragón.', counterItemIds: [3111, 3075] },
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Dominas el río antes de nivel 6 y castigas su early.', counterItemIds: [3111, 3074] },
    { champion: 'Lee Sin', roles: ['JUNGLE'], reason: 'Fuerte presión temprana que impide su farmeo tranquilo.', counterItemIds: [3047, 3071] },
  ],
  sion: [
    { champion: 'Darius', roles: ['TOP'], reason: 'Cortas su Q cargada con E y ganas cada pelea extendida.', counterItemIds: [3047, 3071] },
    { champion: 'Mordekaiser', roles: ['TOP'], reason: 'Interrumpes su Q con E y derrites su vida máxima.', counterItemIds: [3047, 3116] },
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Daño verdadero porcentual que ignora toda su vida acumulada.', counterItemIds: [3006, 3153] },
  ],
  sivir: [
    { champion: 'Vayne', roles: ['BOTTOM'], reason: 'Superas su daño en 1v1 y escalas con mejor movilidad.', counterItemIds: [3006, 3153] },
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Trades explosivos en early que no dependen de un hechizo bloqueable.', counterItemIds: [3006, 3031] },
    { champion: 'Twitch', roles: ['BOTTOM'], reason: 'La superas en alcance y burst con tu R en teamfights.', counterItemIds: [3006, 3153] },
  ],
  skarner: [
    { champion: 'Trundle', roles: ['JUNGLE', 'TOP'], reason: 'Le robas sus resistencias y superas su daño en duelo.', counterItemIds: [3047, 3075] },
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Daño verdadero por vida máxima para derretir su armadura.', counterItemIds: [3047, 3153] },
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Escudo Negro anula su E y su supresión de R.', counterItemIds: [3158, 3157] },
  ],
  smolder: [
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Presión temprana fuerte antes de sus 225 cargas.', counterItemIds: [3006, 3031] },
    { champion: 'Caitlyn', roles: ['BOTTOM'], reason: 'Lo zonas de la ola con rango y cobras placas rápido.', counterItemIds: [3006, 3031] },
    { champion: 'Kassadin', roles: ['MIDDLE'], reason: 'Lo castigas en Mid apenas escala su nivel 6.', counterItemIds: [3111, 3102] },
  ],
  sona: [
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Una de las soportes más frágiles del juego frente a ganchos.', counterItemIds: [3111, 3190] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'All-in agresivo con CC en cadena antes de su escalado.', counterItemIds: [3047, 3190] },
    { champion: 'Pyke', roles: ['UTILITY'], reason: 'Burst rápido y presión letal desde nivel 2.', counterItemIds: [3111, 3179] },
  ],
  tahmkench: [
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Daño verdadero porcentual que atraviesa su escudo gris.', counterItemIds: [3111, 3153] },
    { champion: 'Mordekaiser', roles: ['TOP'], reason: 'Daño mágico sostenido y buena resistencia en duelos largos.', counterItemIds: [3111, 3116] },
    { champion: 'Gwen', roles: ['TOP'], reason: 'Derrites su enorme barra de vida con facilidad.', counterItemIds: [3111, 3115] },
  ],
  taliyah: [
    { champion: 'Zed', roles: ['MIDDLE'], reason: 'Te saltas su E/W y la eliminas rápido al nivel 6.', counterItemIds: [3158, 3142] },
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Tu E ignora sus rocas y el combo de nivel 6 la borra.', counterItemIds: [3157, 3152] },
    { champion: 'Kassadin', roles: ['MIDDLE'], reason: 'Mitigas su poke mágico y rotas a la par con tu R.', counterItemIds: [3111, 3102] },
  ],
  taric: [
    { champion: 'Brand', roles: ['UTILITY', 'MIDDLE'], reason: 'Alto poke en área que lo desgasta antes de acercarse.', counterItemIds: [3020, 6653] },
    { champion: 'Zyra', roles: ['UTILITY'], reason: 'Control de espacio constante que niega su pelea cuerpo a cuerpo.', counterItemIds: [3020, 6653] },
    { champion: 'Morgana', roles: ['UTILITY'], reason: 'Escudo Negro frena su stun (E) en trades 2v2.', counterItemIds: [3158, 3157] },
  ],
  tristana: [
    { champion: 'Poppy', roles: ['UTILITY', 'TOP'], reason: 'Tu W detiene su salto (W) en seco tanto ofensivo como defensivo.', counterItemIds: [3047, 3075] },
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Castigas su rango corto en early con trades más fuertes.', counterItemIds: [3006, 3031] },
    { champion: 'Lulu', roles: ['UTILITY'], reason: 'Tu polimorfar (W) frena su bomba y su velocidad de ataque.', counterItemIds: [3158, 6617] },
  ],
  trundle: [
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Lo kiteas con facilidad fuera de su rango cuerpo a cuerpo.', counterItemIds: [3047, 3153] },
    { champion: 'Jax', roles: ['TOP', 'JUNGLE'], reason: 'Tu E bloquea por completo sus básicos y mordiscos.', counterItemIds: [3047, 3078] },
    { champion: 'Teemo', roles: ['TOP'], reason: 'Ciegas su Q y lo mantienes alejado con veneno y setas.', counterItemIds: [3009, 3116] },
  ],
  twistedfate: [
    { champion: 'Yasuo', roles: ['MIDDLE'], reason: 'Tu Muro de Viento bloquea incluso su carta dorada.', counterItemIds: [3111, 3091] },
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Esquivas su carta dorada con E y lo eliminas al 6.', counterItemIds: [3157, 3152] },
    { champion: 'Sivir', roles: ['BOTTOM'], reason: 'Tu escudo E absorbe su carta dorada gratis.', counterItemIds: [3006, 3031] },
  ],
  twitch: [
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Dominas por completo su débil fase de líneas.', counterItemIds: [3006, 3031] },
    { champion: 'Rammus', roles: ['JUNGLE'], reason: 'Cuando abre su R se derrota a sí mismo contra tu W.', counterItemIds: [3047, 3075] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'CC inmediato en cuanto sale del sigilo.', counterItemIds: [3047, 3190] },
  ],
  udyr: [
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Kiteo continuo que impide que te alcance nunca.', counterItemIds: [3047, 3153] },
    { champion: 'Anivia', roles: ['MIDDLE'], reason: 'Ralentizaciones y muro que anulan su estilo de persecución.', counterItemIds: [3111, 3157] },
    { champion: 'Trundle', roles: ['JUNGLE', 'TOP'], reason: 'Tu pilar lo frena y ganas duelos con tu definitiva.', counterItemIds: [3047, 3075] },
  ],
  urgot: [
    { champion: 'Mordekaiser', roles: ['TOP'], reason: 'Aguantas su burst y lo superas en peleas extendidas al 6.', counterItemIds: [3047, 3116] },
    { champion: 'Vayne', roles: ['TOP', 'BOTTOM'], reason: 'Esquivas su E con voltereta y lo derrites con daño verdadero.', counterItemIds: [3047, 3153] },
    { champion: 'Malphite', roles: ['TOP'], reason: 'Armadura alta + E que frenan su presión física en línea.', counterItemIds: [3047, 3110] },
  ],
  varus: [
    { champion: 'Lucian', roles: ['BOTTOM'], reason: 'Esquivas su Q con tu E y ganas los all-ins cercanos.', counterItemIds: [3006, 3031] },
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Cero movilidad natural para escapar de un gancho.', counterItemIds: [3111, 3190] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'Iniciación agresiva que castiga su fragilidad.', counterItemIds: [3047, 3190] },
  ],
  velkoz: [
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Esquivas su E y lo borras cuerpo a cuerpo con facilidad.', counterItemIds: [3157, 3152] },
    { champion: 'Zed', roles: ['MIDDLE'], reason: 'Alta movilidad para esquivar todo su kit de skillshots.', counterItemIds: [3158, 3142] },
    { champion: 'Pyke', roles: ['UTILITY'], reason: 'Presión de enganche constante y corta su R.', counterItemIds: [3111, 3179] },
  ],
  vex: [
    { champion: 'Viktor', roles: ['MIDDLE'], reason: 'Mayor rango de poke y no dependes de dashes.', counterItemIds: [3111, 3102] },
    { champion: 'Orianna', roles: ['MIDDLE'], reason: 'Controlas el carril a distancia sin activar su pasiva.', counterItemIds: [3111, 3102] },
    { champion: 'Syndra', roles: ['MIDDLE'], reason: 'Superas su burst desde fuera de su rango de W.', counterItemIds: [3111, 3102] },
  ],
  vi: [
    { champion: 'Morgana', roles: ['UTILITY', 'MIDDLE'], reason: 'Escudo Negro frena tanto su Q como su R.', counterItemIds: [3158, 3157] },
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Tu W corta su embestida (Q) en seco.', counterItemIds: [3047, 3075] },
    { champion: 'Sivir', roles: ['BOTTOM'], reason: 'Tu escudo E bloquea su R si lo activas a tiempo.', counterItemIds: [3006, 3031] },
  ],
  vladimir: [
    { champion: 'Malzahar', roles: ['MIDDLE'], reason: 'Supresión de R y presión de oleada constante antes de su pico.', counterItemIds: [3020, 3165] },
    { champion: 'Kassadin', roles: ['MIDDLE'], reason: 'Mitigas su poke y escalas a la par con mucha más movilidad.', counterItemIds: [3111, 3165] },
    { champion: 'Anivia', roles: ['MIDDLE'], reason: 'Lo empujas a base temprano y limitas su movilidad.', counterItemIds: [3111, 3165] },
  ],
  xayah: [
    { champion: 'Caitlyn', roles: ['BOTTOM'], reason: 'Mayor rango de ataque para desgastarla fuera de sus plumas.', counterItemIds: [3006, 3031] },
    { champion: 'Ashe', roles: ['BOTTOM'], reason: 'Poke de W constante y buen control de línea.', counterItemIds: [3006, 3031] },
    { champion: 'Varus', roles: ['BOTTOM'], reason: 'La desgastas a distancia sin regalar trades en sus plumas.', counterItemIds: [3006, 3153] },
  ],
  xinzhao: [
    { champion: 'Jax', roles: ['TOP', 'JUNGLE'], reason: 'Tu E bloquea sus 3 golpes rápidos de Q y ganas el duelo.', counterItemIds: [3047, 3078] },
    { champion: 'Poppy', roles: ['JUNGLE', 'TOP'], reason: 'Tu W corta su salto (E) en pleno vuelo.', counterItemIds: [3047, 3075] },
    { champion: 'Warwick', roles: ['JUNGLE'], reason: 'Superas su sustain temprano en duelos prolongados.', counterItemIds: [3047, 3074] },
  ],
  yunara: [
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Presión temprana fuerte antes de que complete sus ítems de crítico.', counterItemIds: [3006, 3031] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'CC directo para frenar su posicionamiento en 2v2.', counterItemIds: [3047, 3190] },
    { champion: 'Caitlyn', roles: ['BOTTOM'], reason: 'Ventaja de rango constante durante toda la fase de líneas.', counterItemIds: [3006, 3031] },
  ],
  yuumi: [
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'Abusas del 2v1 agresivo en línea sobre su tirador aislado.', counterItemIds: [3047, 3190] },
    { champion: 'Leona', roles: ['UTILITY'], reason: 'All-in constante con ventaja de cuerpo y CC.', counterItemIds: [3047, 3190] },
    { champion: 'Blitzcrank', roles: ['UTILITY'], reason: 'Un gancho sobre el ADC castiga toda su fase de líneas.', counterItemIds: [3111, 3190] },
  ],
  zaahen: [
    { champion: 'Poppy', roles: ['TOP', 'JUNGLE'], reason: 'Tu W frena sus desplazamientos y resistes sus duelos.', counterItemIds: [3047, 3075] },
    { champion: 'Malphite', roles: ['TOP'], reason: 'Armadura temprana + E frenan su presión física en Top.', counterItemIds: [3047, 3110] },
    { champion: 'Jax', roles: ['TOP', 'JUNGLE'], reason: 'Bloqueas sus ataques básicos con E y superas su escalado.', counterItemIds: [3047, 3078] },
  ],
  zeri: [
    { champion: 'Draven', roles: ['BOTTOM'], reason: 'Castigas su débil fase de líneas antes de sus 2 ítems.', counterItemIds: [3006, 3031] },
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'CC directo que impide que se deslice con E y R.', counterItemIds: [3047, 3190] },
    { champion: 'Caitlyn', roles: ['BOTTOM'], reason: 'Ventaja clara de rango y presión de placas.', counterItemIds: [3006, 3031] },
  ],
  ziggs: [
    { champion: 'Yasuo', roles: ['MIDDLE', 'BOTTOM'], reason: 'Tu Muro de Viento bloquea todas sus bombas de Q/E/W.', counterItemIds: [3111, 3091] },
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Esquivas su combo con E y lo eliminas al nivel 6.', counterItemIds: [3157, 3152] },
    { champion: 'Zed', roles: ['MIDDLE'], reason: 'Alta movilidad para castigar su fragilidad en línea.', counterItemIds: [3158, 3142] },
  ],
  zilean: [
    { champion: 'Morgana', roles: ['UTILITY', 'MIDDLE'], reason: 'Escudo Negro anula su doble bomba (Q+W+Q).', counterItemIds: [3158, 3157] },
    { champion: 'Sivir', roles: ['BOTTOM'], reason: 'Tu escudo E absorbe gratis sus bombas.', counterItemIds: [3006, 3031] },
    { champion: 'Soraka', roles: ['UTILITY'], reason: 'Sostienes el poke y silencias su combo en pelea.', counterItemIds: [3158, 6617] },
  ],
  zoe: [
    { champion: 'Morgana', roles: ['UTILITY', 'MIDDLE'], reason: 'Escudo Negro anula su burbuja dormilona (E).', counterItemIds: [3158, 3157] },
    { champion: 'Yasuo', roles: ['MIDDLE'], reason: 'Tu Muro de Viento detiene tanto su Q como su E.', counterItemIds: [3111, 3091] },
    { champion: 'Fizz', roles: ['MIDDLE'], reason: 'Esquivas su burbuja con E y la castigas en su retorno de R.', counterItemIds: [3157, 3152] },
  ],
  zyra: [
    { champion: 'Brand', roles: ['UTILITY', 'MIDDLE'], reason: 'Tu daño en área limpia sus plantas y rebota entre ellas.', counterItemIds: [3020, 6653] },
    { champion: 'Xerath', roles: ['UTILITY', 'MIDDLE'], reason: 'La desgastas fuera del alcance de sus plantas y su E.', counterItemIds: [3020, 6653] },
    { champion: 'Pyke', roles: ['UTILITY'], reason: 'Castigas su total fragilidad con enganches rápidos.', counterItemIds: [3111, 3179] },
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

function resolveCounterKey(enemyName: string): string {
  const direct = norm(enemyName);
  if (COUNTERS_BY_ENEMY[direct]) return direct;
  const resolved = resolveChampion(enemyName, { warn: false });
  if (resolved) {
    const byId = norm(resolved.id);
    if (COUNTERS_BY_ENEMY[byId]) return byId;
    const byName = norm(resolved.name);
    if (COUNTERS_BY_ENEMY[byName]) return byName;
  }
  return direct;
}

export function hasCuratedCounters(enemyRef: string): boolean {
  const key = resolveCounterKey(enemyRef);
  return Boolean(COUNTERS_BY_ENEMY[key] && COUNTERS_BY_ENEMY[key].length > 0);
}

export function getBestCountersForEnemy(enemyName: string, role?: Role): CounterEntry[] {
  const list = COUNTERS_BY_ENEMY[resolveCounterKey(enemyName)] || [];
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
    const counters = COUNTERS_BY_ENEMY[resolveCounterKey(focus)] || [];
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
  const list = COUNTERS_BY_ENEMY[resolveCounterKey(enemyName)];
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
