import type { Role } from '../../../shared/types.js';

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
    { champion: 'Nautilus', roles: ['UTILITY'], reason: 'Enganche directo sobre su inmovilidad.', counterItemIds: [3111, 3190] },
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
};

export function getBestCountersForEnemy(enemyName: string, role?: Role): CounterEntry[] {
  const list = COUNTERS_BY_ENEMY[norm(enemyName)] || [];
  if (!role) return list;
  const matched = list.filter((e) => e.roles.includes(role));
  return matched.length > 0 ? matched : list;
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
