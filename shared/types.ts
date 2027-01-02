export type QueueGroup = 'ranked_solo' | 'ranked_flex' | 'normal' | 'aram' | 'arena' | 'other';
export type DataSource = 'riot_api' | 'lcu_local' | 'simulator';
export type SampleQuality = 'insufficient' | 'low' | 'ok';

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

export interface LpHistoryPoint {
  recordedAt: string;
  tier: string;
  division: string | null;
  lp: number;
  score: number;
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
  lpHistory?: LpHistoryPoint[];
}

export interface MatchListResponse {
  ok: true;
  matches: MatchSummary[];
  totalStored: number;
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

export type AppMode = 'live' | 'simulator';

export type SimulatorScenario =
  | 'champ_select'
  | 'loading_gameplan'
  | 'live_in_game'
  | 'post_game_autopsy';

export type ClientPhase =
  | 'Disconnected'
  | 'None'
  | 'Lobby'
  | 'Matchmaking'
  | 'ReadyCheck'
  | 'ChampSelect'
  | 'GameStart'
  | 'InProgress'
  | 'Reconnect'
  | 'WaitingForStats'
  | 'PreEndOfGame'
  | 'EndOfGame'
  | 'TerminatedInError';

export type LcuTransport = 'ws' | 'rest' | 'offline';

export type Role = 'TOP' | 'JUNGLE' | 'MIDDLE' | 'BOTTOM' | 'UTILITY';

export type RiotRegion = 'LA1' | 'LA2' | 'BR1' | 'NA1' | 'EUW1' | 'KR';

export interface DamageProfile {
  ad: number;
  ap: number;
  trueDmg: number;
}

export type FlashKey = 'D' | 'F' | null;
export type LoadoutPart = 'runes' | 'spells' | 'itemSet';

export interface ImportPartsConfig {
  runes: boolean;
  spells: boolean;
  itemSet: boolean;
}

export interface PartResult {
  part: LoadoutPart;
  status: 'applied' | 'unchanged' | 'skipped' | 'error';
  code?: ApiErrorCode;
  message: string;
}

export interface LoadoutSpellInfo {
  id: number;
  name: string;
  iconUrl: string;
  key: 'D' | 'F';
}

export interface LoadoutPreview {
  championId: number;
  championName: string;
  championKey: string;
  role: Role;
  locked: boolean;
  supportedMap: boolean;
  flashKey: FlashKey;
  runePage: RunePagePayload;
  spells: {
    d: LoadoutSpellInfo;
    f: LoadoutSpellInfo;
    pair: [number, number];
    alternatives: [number, number][];
    warning?: string;
  } | null;
  itemSet: {
    title: string;
    blocks: {
      title: string;
      items: { itemId: number; name: string; count: number; iconUrl: string }[];
    }[];
  };
}

export interface LoadoutExecutionState {
  sessionKey: string;
  championId: number;
  results: PartResult[];
  auto: boolean;
}

export type OverlayAnchor = 'left-center' | 'bottom-left' | 'bottom-right' | 'top-left' | 'custom';
export type TabHudMode = 'soloq' | 'team';

export interface OverlayConfig {
  enabled: boolean;
  liveBack: boolean;
  stayVisible: boolean;
  tabHudEnabled: boolean;
  tabHudMode: TabHudMode;
  tabHudScale: number; // 0.8..1.3
  anchor: OverlayAnchor;
  hotkey: string;
  opacity: number; // 0.6..1
  scale: number; // 0.7..1.25
  locked: boolean;
  autoFocusChampSelect: boolean;
  positions: Record<string, { x: number; y: number }>;
}

export interface ChampionComboGuide {
  championKey: string;
  championName: string;
  identity: string;
  comboLv3: string;
  comboLv6: string;
  comboTeamfight: string;
  bronzeToPlatTip: string;
}

export type LiveCoachAlertKind =
  | 'repeated_killer'
  | 'enemy_item_spike'
  | 'early_deaths'
  | 'cs_drop'
  | 'level6_spike'
  | 'item_spike_ally'
  | 'practice_mode';

export interface LiveCoachAlert {
  id: string;
  kind: LiveCoachAlertKind;
  severity: 'urgent' | 'warn' | 'tip';
  title: string;
  detail: string;
  action: string;
  championName?: string;
  iconUrl?: string;
}

export interface TabEnemyCounter {
  championName: string;
  iconUrl: string;
  kda: string;
  level: number;
  threatLevel: 'EXTREMA' | 'ALTA' | 'MEDIA' | 'BAJA';
  damageType: 'AD' | 'AP' | 'MIXED';
  counterTip: string;
  recommendedItem?: string;
  signatureSpell?: string;
  punishWindow?: string;
  killedPlayerCount?: number;
  completedItemsCount?: number;
}

export type BrainLevel = 'off' | 'context' | 'options';
export type GamePhaseLabel = 'early' | 'mid' | 'late';
export type WinConditionPivot = 'ally_carry' | 'pure1v9' | 'protect_carry' | 'stabilize';

export type PlayId =
  | 'defend_base'
  | 'give_ground'
  | 'close_game'
  | 'convert_baron'
  | 'convert_dragon'
  | 'convert_tower'
  | 'elder_push'
  | 'baron_lanes'
  | 'deny_soul'
  | 'secure_soul'
  | 'setup_objective'
  | 'cross_map'
  | 'side_farm'
  | 'hunt_streak'
  | 'guard_streak'
  | 'scale_safe'
  | 'force_tempo'
  | 'late_second_wave'
  | 'play_carry'
  | 'close_lanes'
  | 'tempo_waves'
  | 'vision_first';

export type PlayFamily =
  | 'defensa'
  | 'numeros'
  | 'objetivo'
  | 'cierre'
  | 'mapa'
  | 'economia'
  | 'caza'
  | 'carry';

export interface MacroPlay {
  id: PlayId;
  family: PlayFamily;
  title: string;
  reason: string;
}

export interface BrainAlert {
  kind:
    | 'numbers_down'
    | 'enemy_baron'
    | 'enemy_elder'
    | 'enemy_soul_point'
    | 'base_open'
    | 'enemy_streak'
    | 'ally_baron'
    | 'ally_elder';
  tone: 'danger' | 'good';
  text: string;
}

export interface TacticalBrainSnapshot {
  level: Exclude<BrainLevel, 'off'>;
  mode: TabHudMode;
  gamePhase: GamePhaseLabel;
  gameState: 'ahead' | 'even' | 'behind';
  momentumScore: number;
  numbers: {
    allyAlive: number;
    enemyAlive: number;
    label: string;
    windowBucketSec: number | null;
  } | null;
  pivot: { kind: WinConditionPivot; championName: string | null; iconUrl: string | null };
  primaryPlay: MacroPlay | null;
  alternatives: MacroPlay[];
  alert: BrainAlert | null;
  playerDead: boolean;
  dataQuality: 'full' | 'partial';
}

export interface TabHudSnapshot {
  phase: ClientPhase;
  enabled: boolean;
  mode: TabHudMode;
  liveAllowed: boolean;
  opacity: number;
  tabHudScale: number;
  gameTimeSec: number;
  gameState: 'ahead' | 'even' | 'behind';
  scoreSummary: {
    allyKills: number;
    enemyKills: number;
    allyDragons: number;
    enemyDragons: number;
    allyTowers: number;
    enemyTowers: number;
    allyBarons: number;
    enemyBarons: number;
    epicKnown?: boolean;
  };
  brain?: TacticalBrainSnapshot | null;
  formation?: { code: string; name: string; roleDuty: string } | null;
  comboGuide?: ChampionComboGuide | null;
  liveAlerts?: LiveCoachAlert[];
  epicTimers?: EpicObjectiveTimer[];
  enemySpellTimers?: EnemySpellTimer[];
  practiceCoach?: {
    championName: string;
    level: number;
    stageLabel: string;
    activeCombo: string;
    bronzeToPlatTip: string;
  } | null;
  macroPlan: {
    badge: string;
    phaseLabel: string;
    headline: string;
    directives: string[];
    enemyDamageSplit: DamageProfile;
  };
  allySynergy: {
    winConditionTitle: string;
    pure1v9: boolean;
    carryHighlight: {
      championName: string;
      iconUrl: string;
      kda: string;
      isPlayer: boolean;
      note: string;
    } | null;
    tips: string[];
  };
  enemyCounters: {
    threats: TabEnemyCounter[];
    exploitableEnemy: {
      championName: string;
      iconUrl: string;
      kda: string;
      level: number;
      note: string;
    } | null;
    compAlerts: string[];
  };
  personalBack: {
    championName: string;
    championIconUrl: string;
    currentGold: number;
    buildComplete: boolean;
    buildTrack: {
      itemId: number;
      name: string;
      iconUrl: string;
      status: 'owned' | 'next' | 'planned';
    }[];
    topOption: {
      label: string;
      totalSpend: number;
      buys: { itemId: number; name: string; iconUrl: string; discount: number }[];
    } | null;
    nextTarget: {
      itemId: number;
      name: string;
      payNow: number;
      iconUrl: string;
    } | null;
    mission: {
      title: string;
      statusText: string;
      onTrack: boolean;
    } | null;
  } | null;
}

export interface OverlayHint {
  windowMode: number | null;
  needsBorderless: boolean;
}

export interface OverlaySnapshot {
  phase: ClientPhase;
  enabled: boolean;
  liveBack: boolean;
  stayVisible: boolean;
  hotkey: string;
  liveAllowed: boolean;
  opacity: number;
  scale: number;
  locked: boolean;
  gameTimeSec: number;
  plan: {
    championName: string;
    championIconUrl: string;
    confirmedEnemy: string | null;
    laneRule: string;
    coreItems: { itemId: number; name: string; iconUrl: string }[];
    bootsItem: { itemId: number; name: string; iconUrl: string } | null;
    situationalItem: { itemId: number; name: string; iconUrl: string } | null;
    missionTitle: string | null;
  } | null;
  liveBackData: {
    currentGold: number;
    buildComplete: boolean;
    discountAvailable: boolean;
    goldNeededForSpike: number;
    spikeItemName: string;
    buildTrack: {
      itemId: number;
      name: string;
      iconUrl: string;
      status: 'owned' | 'next' | 'planned';
    }[];
    defaultTrack?: {
      itemId: number;
      name: string;
      iconUrl: string;
      status: 'owned' | 'next' | 'planned';
    }[];
    adaptiveTrack?: {
      itemId: number;
      name: string;
      iconUrl: string;
      status: 'owned' | 'next' | 'planned';
      pivoted?: boolean;
      tag?: string;
    }[];
    adaptiveTag?: string;
    nextTarget: {
      itemId: number;
      name: string;
      payNow: number;
      cost: number;
      iconUrl: string;
    } | null;
    defaultNextTarget?: {
      itemId: number;
      name: string;
      payNow: number;
      cost: number;
      iconUrl: string;
    } | null;
    adaptiveNextTarget?: {
      itemId: number;
      name: string;
      payNow: number;
      cost: number;
      iconUrl: string;
    } | null;
    options: {
      id: 'spike' | 'respuesta' | 'flexible';
      label: string;
      buys: {
        itemId: number;
        name: string;
        payNow: number;
        cost: number;
        discount: number;
        iconUrl: string;
      }[];
      totalSpend: number;
    }[];
  } | null;
}

export type AppThemeId = 'hextech' | 'noxus' | 'piltover' | 'void' | 'ionia';
export type LicenseTier = 'free' | 'plus' | 'founder';

export interface LicenseStatus {
  tier: LicenseTier;
  active: boolean;
  holderEmail?: string | null;
  keyMasked?: string | null;
  validatedAt?: string | null;
  source?: 'polar' | 'lemon_squeezy' | 'founder_local' | 'free';
}

export interface UserConfig {
  lolInstallPath: string;
  riotApiKey: string;
  region: RiotRegion;
  summonerName: string; // Formato "Nombre#TAG"
  primaryRole: Role;
  championPool: string[];
  zenMode: boolean;
  targetElo: string;
  flashKey: FlashKey;
  autoImportOnLock: boolean;
  importParts: ImportPartsConfig;
  spellsByRole: Record<Role, [number, number]>;
  spellsByChampion: Record<string, [number, number]>;
  overlay: OverlayConfig;
  theme?: AppThemeId;
  animatedBackground?: boolean;
  seasonalEffects?: boolean;
  license?: LicenseStatus;
}

export interface RunePagePayload {
  name: string;
  primaryStyleId: number;
  subStyleId: number;
  selectedPerkIds: number[];
  keystoneName: string;
  secondaryName: string;
  reason: string;
}

export interface ChampSlot {
  championId: number;
  championName: string;
  role: Role | null;
  isPlayer?: boolean;
  summonerName?: string;
  recentWinrate?: number;
  recentGames?: number;
  streak?: number; // positivo = victorias, negativo = derrotas
}

export interface ChampSelectState {
  phase: string;
  subPhase?: 'PLANNING' | 'BAN' | 'PICK' | 'FINALIZATION';
  isMyTurn?: boolean;
  myTurnType?: 'ban' | 'pick' | null;
  /** Id de la acción propia en curso (necesario para marcar un campeón en LoL). */
  myActionId?: number | null;
  /** Campeones baneados por tu equipo / por el rival (ids), incluye baneos completados en acciones. */
  myTeamBanIds?: number[];
  theirTeamBanIds?: number[];
  hoveredChampionId?: number;
  playerRole: Role;
  roleAssignedByClient?: boolean;
  allies: ChampSlot[];
  enemies: ChampSlot[];
  bans: string[];
  sessionKey: string;
  timerEndsAt?: number;
  timerRemainingSec?: number;
  playerSpells: { d: number; f: number } | null;
  playerLock: { championId: number; locked: boolean };
}

export interface BanRecommendation {
  champId: number;
  champName: string;
  championKey: string;
  iconUrl: string;
  tag: 'COUNTER A TU PICK' | 'META DEL ROL';
  reason: string;
}

export interface RecommendedSpellPair {
  d: { id: number; name: string; iconUrl: string; key: 'D' };
  f: { id: number; name: string; iconUrl: string; key: 'F' };
  reason: string;
}

export interface CompAnalysis {
  adPct: number;
  apPct: number;
  frontlineScore: number; // 0..100
  ccScore: number; // 0..100
  scalingScore: number; // 0..100
  warnings: string[];
}

export type ChampionCoverage = 'curated' | 'base' | 'auto';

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

export interface MatchupCounterSummary {
  enemyName: string;
  reason: string;
  counterItems: { itemId: number; name: string; iconUrl: string }[];
}

export interface DraftBuildPreviewItem {
  itemId: number;
  name: string;
  iconUrl: string;
}

export type BuildOptionCategory = 'meta' | 'winrate' | 'matchup' | 'pro' | 'otp' | 'riot_live';

export interface DraftBuildOption {
  id: string;
  label: string;
  category: BuildOptionCategory;
  badge: string; // ej. 'META', 'WR+', 'PRO', 'OTP', 'VS MALPHITE', 'RIOT LIVE', 'EN VIVO'
  subtitle: string; // ej. 'Statikk + Liandry · Empuje Top'
  proTag?: string; // ej. 'Faker · T1 LCK' o 'iPav · NA OTP'
  region?: string; // ej. 'KR', 'EUW', 'NA', 'CN', 'LCK', 'LEC'
  damageType: 'AD' | 'AP' | 'MIXED';
  runePage: RunePagePayload;
  coreItems: DraftBuildPreviewItem[];
  bootsItem: DraftBuildPreviewItem | null;
  starters: DraftBuildPreviewItem[];
  situational: DraftBuildPreviewItem[];
  recommendedSpellPair?: [number, number];
  isLiveMatch?: boolean;
  kda?: string;
  win?: boolean;
  enemyName?: string;
  playedAt?: string;
  sourceLabel?: string;
}

export interface LiveProMatchBuild {
  id: string;
  player: string;
  region: string;
  championId: number;
  championKey: string;
  role: Role;
  enemyChampion: string | null;
  kda: string;
  win: boolean;
  playedAt: string;
  patch: string;
  coreItems: number[];
  bootsItem: number;
  runePage: RunePagePayload;
  spellPair?: [number, number];
  source: 'Riot Match-V5' | 'Cloud Feed';
}

export interface ProSyncStatus {
  updatedAt: string | null;
  totalRecords: number;
  championsCovered: number;
  source: 'riot_api' | 'cloud_feed' | 'local';
  patch: string;
  syncing: boolean;
  lastMessage?: string;
}

export interface DraftWinProbability {
  allyWinPct: number;
  enemyWinPct: number;
  confidence: 'low' | 'medium' | 'high';
  factors: { label: string; delta: number; side: 'ally' | 'enemy' | 'even' }[];
  summary: string;
  lobbyChatText: string;
}

export interface ScoutTacticalTag {
  label: string;
  tone: 'good' | 'warn' | 'info' | 'duo';
}

export interface GpiAxis {
  id: 'farming' | 'vision' | 'fighting' | 'objectives' | 'survivability' | 'consistency';
  label: string;
  score: number;
  detail: string;
}

export interface GpiProfile {
  overall: number;
  tierLabel: string;
  axes: GpiAxis[];
  strongest: string;
  weakest: string;
  sampleSize: number;
}

export interface TierListEntry {
  championId: number;
  championKey: string;
  championName: string;
  iconUrl: string;
  role: Role;
  tier: 'S+' | 'S' | 'A' | 'B';
  damageType: 'AD' | 'AP' | 'MIXED';
  archetype: string;
  keystoneName: string;
  coreItems: DraftBuildPreviewItem[];
  buildsCount: number;
  proCount: number;
  tag: string;
  winRate?: number;
  pickRate?: number;
  sampleGames?: number;
}

export interface LiveBenchmarks {
  csPerMin: number;
  targetCsPerMin: number;
  csStatus: 'ahead' | 'on_track' | 'behind';
  playerItemsGold: number;
  enemyLanerName: string | null;
  enemyItemsGold: number | null;
  itemGoldDiff: number | null;
  wardReminder: string;
}

export interface MobileCompanionStatus {
  enabled: boolean;
  port: number;
  ip: string | null;
  pin: string | null;
  url: string | null;
  qrSvg: string | null;
  connectedClients: number;
}

export interface DraftBuildPreview {
  starters: DraftBuildPreviewItem[];
  core: DraftBuildPreviewItem[];
  boots: DraftBuildPreviewItem | null;
  situational: DraftBuildPreviewItem[];
  metaPatch?: string;
}

export interface DraftRecommendation {
  champId: number;
  champName: string;
  championKey: string;
  splashUrl: string;
  coverage: ChampionCoverage;
  score: number; // 0..100
  inUserPool: boolean;
  laneFit: string;
  teamNeedFilled: string;
  rationale: string;
  winConditionTag: string;
  runePage: RunePagePayload;
  iconUrl: string;
  personal: ChampionPersonalStats | null;
  personalBonus: number;
  variantId?: string;
  activeBuildId?: string;
  buildCatalog?: DraftBuildOption[];
  variants: {
    id: string;
    label: string;
    playstyle?: string;
    bootsItem?: DraftBuildPreviewItem | null;
    corePreview?: DraftBuildPreviewItem[];
    isLiveRiot?: boolean;
    runePage: RunePagePayload;
  }[];
  damageType?: 'AD' | 'AP' | 'MIXED';
  tags?: string[];
  counterVs?: MatchupCounterSummary;
  buildPreview?: DraftBuildPreview;
  recommendedSpells?: RecommendedSpellPair | null;
}

export interface DraftBoardChamp {
  champId: number;
  champName: string;
  championKey: string;
  iconUrl: string;
  role?: Role | null;
  isPlayer?: boolean;
}

/** Mesa del draft: baneos y picks de ambos equipos (como en Blitz). */
export interface DraftBoard {
  myBans: DraftBoardChamp[];
  theirBans: DraftBoardChamp[];
  allyPicks: DraftBoardChamp[];
  enemyPicks: DraftBoardChamp[];
}

export interface DraftAnalysisResult {
  draftBoard?: DraftBoard;
  compAnalysis: CompAnalysis;
  enemyCompAnalysis?: CompAnalysis;
  winProbability?: DraftWinProbability;
  detectedEnemyLaner?: {
    champId: number;
    champName: string;
    championKey: string;
    iconUrl: string;
  } | null;
  enemyLanerManual?: boolean;
  recommendedBans?: BanRecommendation[];
  hoveredPick?: DraftRecommendation | null;
  recommendations: DraftRecommendation[];
  availableForRole?: DraftRecommendation[];
  lockedPick: DraftRecommendation | null;
  summary: string;
}

export interface ScoutPlayerCard {
  championName: string;
  championKey: string;
  iconUrl: string;
  summonerName?: string;
  role: string;
  isPlayer?: boolean;
  isLaneOpponent?: boolean;
  damageType: 'AD' | 'AP' | 'MIXED';
  powerspike: string;
  keyThreat?: string;
  threatLevel?: 'ALTA' | 'MEDIA' | 'BAJA';
  tag: string;
  statText: string;
  tip?: string;
  hiddenByZen: boolean;
  tacticalTags?: ScoutTacticalTag[];
}

export type CompArchetype = 'front_to_back' | 'dive' | 'pick' | 'poke_siege' | 'splitpush';

export interface CompIdentity {
  scores: Record<CompArchetype, number>;
  primary: CompArchetype | 'mixed';
  secondary: CompArchetype | null;
  curve: { early: number; mid: number; late: number };
  resolvedChampions: number;
}

export interface CompMatchup {
  ally: CompIdentity;
  enemy: CompIdentity;
  edge: number;
  scaleDelta: number;
  clock: 'favors_ally' | 'neutral' | 'favors_enemy';
  headline: string;
  plan: { early: string; mid: string; close: string };
  confidence: 'high' | 'low';
}

export interface GameplanAlert {
  severity: 'high' | 'medium' | 'info';
  title: string;
  detail: string;
}

export interface Gameplan30s {
  patch: string;
  playerChampion: string;
  playerChampionKey: string;
  playerIconUrl: string;
  enemyLaner: string | null;
  enemyLanerConfidence: 'confirmed' | 'likely' | null;
  enemyChampionKey: string | null;
  enemyIconUrl: string | null;
  laneBriefing: {
    powerspike: string;
    enemyPowerspike: string;
    keyThreat: string;
    playTip: string;
    tradeRule: string;
  };
  teamWinCondition: {
    headline: string;
    allyStyle: string;
    enemyStyle: string;
    detail: string;
  };
  criticalAlerts: GameplanAlert[];
  zenFilteredAllies: {
    championName: string;
    role: string;
    iconUrl: string;
    tag: string;
    statText: string; // ocultado si zenMode y es negativo
    hiddenByZen: boolean;
  }[];
  scoutingBoard?: {
    allies: ScoutPlayerCard[];
    enemies: ScoutPlayerCard[];
  };
  compIdentity?: CompMatchup | null;
  zenModeActive: boolean;
}

export interface LiveItem {
  itemId: number;
  name: string;
  cost: number;
  count?: number;
  slot?: number;
  iconUrl?: string;
}

export type TeleportAccess = 'spell' | 'role_possible' | 'none';
export type LaneId = 'TOP' | 'MID' | 'BOT';
export type TurretTier = 'outer' | 'inner' | 'inhibitor' | 'nexus';
export type DragonKind =
  | 'fire'
  | 'water'
  | 'air'
  | 'earth'
  | 'hextech'
  | 'chemtech'
  | 'elder'
  | 'unknown';
export type TeamSide = 'ally' | 'enemy';

export interface LiveStructureLoss {
  owner: TeamSide;
  lane: LaneId | null;
  tier: TurretTier | null;
  time: number;
}

export interface LiveTelemetry {
  epicFeed: 'seen' | 'unseen';
  dragons: { by: TeamSide | null; kind: DragonKind; stolen: boolean; time: number }[];
  barons: { by: TeamSide | null; stolen: boolean; time: number }[];
  heralds: { by: TeamSide | null; time: number }[];
  hordes: { by: TeamSide | null; time: number }[];
  turretsLost: LiveStructureLoss[];
  inhibitorsLost: LiveStructureLoss[];
  aces: { by: TeamSide | null; time: number }[];
  kills: {
    killerName: string | null;
    victimName: string;
    by: TeamSide | null;
    time: number;
  }[];
  allyWardScore: number | null;
}

export interface LivePlayer {
  championName: string;
  summonerName: string;
  team: 'ORDER' | 'CHAOS';
  position: string;
  level: number;
  kills: number;
  deaths: number;
  assists: number;
  creepScore: number;
  items: LiveItem[];
  isActivePlayer?: boolean;
  iconUrl?: string;
  isDead?: boolean;
  respawnTimer?: number;
  wardScore?: number;
  teleport?: TeleportAccess;
  hasSmite?: boolean;
}

export interface LiveGameState {
  gameTime: number; // segundos
  gameMode: string;
  activePlayer: {
    championName: string;
    summonerName: string;
    level: number;
    currentGold: number;
    kills: number;
    deaths: number;
    assists: number;
    cs: number;
    csPerMin: number;
    items: LiveItem[];
    deathTimes: number[];
    iconUrl?: string;
  };
  allies: LivePlayer[];
  enemies: LivePlayer[];
  events: { eventName: string; eventTime: number; details?: string }[];
  objectives?: {
    allyDragons: number;
    enemyDragons: number;
    allyTowers: number;
    enemyTowers: number;
    allyBarons: number;
    enemyBarons: number;
  };
  telemetry?: LiveTelemetry;
}

export interface ConsumedItemRef {
  itemId: number;
  name: string;
  iconUrl: string;
}

export interface RecommendedBuy {
  itemId: number;
  name: string;
  cost: number; // precio completo
  payNow: number;
  discount: number;
  consumes: ConsumedItemRef[];
  reason: string;
  iconUrl: string;
  urgent?: boolean;
}

export interface BackOption {
  id: 'spike' | 'respuesta' | 'flexible';
  label: string;
  buys: RecommendedBuy[];
  totalSpend: number; // suma de payNow
  remainingGold: number;
}

export interface EnemyThreat {
  championName: string;
  kda: string;
  level: number;
  threatScore: number; // 0..100
  threatLevel: 'EXTREMA' | 'ALTA' | 'MEDIA' | 'BAJA';
  damageType: 'AD' | 'AP' | 'MIXED';
  coverage: ChampionCoverage;
  reason: string;
  keyItems: LiveItem[];
  iconUrl: string;
}

export interface AdaptiveItemSlot {
  slot: number;
  itemId: number;
  name: string;
  cost: number;
  payNow: number;
  discount: number;
  reason: string;
  status: 'owned' | 'next' | 'planned';
  pivoted?: boolean;
  iconUrl: string;
}

export interface ActiveMissionProgress {
  title: string;
  current: number;
  target: number;
  unit: string;
  onTrack: boolean;
  statusText: string;
}

export interface AdaptiveBuildAdvice {
  nextBack: {
    currentGold: number;
    recommendedBuys: RecommendedBuy[];
    totalSpend: number;
    remainingGold: number;
    goldNeededForSpike: number;
    spikeItemName: string;
    buildComplete: boolean;
    discountAvailable: boolean;
    options: BackOption[];
    urgentPivot?: string;
  };
  enemyThreats: EnemyThreat[];
  enemyDamageSplit: DamageProfile;
  antiHealNeeded: boolean;
  antiHealReason?: string;
  penetrationNeeded: boolean;
  penetrationReason?: string;
  adaptiveItemOrder: AdaptiveItemSlot[];
  defaultItemOrder?: AdaptiveItemSlot[];
  adaptiveSummary?: string;
  activeMissionProgress: ActiveMissionProgress;
  liveBenchmarks?: LiveBenchmarks;
}

export interface TurningPoint {
  timestampSec: number;
  timeFormatted: string;
  title: string;
  impact: 'negative' | 'positive';
  goldSwing: number | null;
  detail: string;
}

export interface GoldLeakPoint {
  minute: number;
  playerGold: number;
  referenceGold: number;
  diff: number;
}

export interface DeathMarker {
  x: number; // 0..14870
  y: number; // 0..14870
  timestampSec: number;
  timeFormatted: string;
  kind: 'execution' | 'solo_kill' | 'gank' | 'teamfight';
  avoidable: boolean;
  reason: string;
  killer?: string;
}

export interface MissionCard {
  id: string;
  title: string;
  target: number;
  unit: string;
  why: string;
  category: 'cs' | 'survival' | 'vision' | 'tempo';
  untilSec?: number;
  sourceGameId?: string;
}

export interface TiltAnalysis {
  status: 'optimal' | 'caution' | 'tilt_risk';
  recentStreak: number; // positivo victorias, negativo derrotas
  winrateAfterLoss: number | null; // 0..100, null si < 5 muestras
  winrateOptimal: number | null; // 0..100, null si < 5 muestras
  gamesAfterLoss: number;
  gamesAfterWin: number;
  lpGuardMessage: string;
  insights: string[];
}

export type MacroFindingKind =
  | 'death_before_objective'
  | 'lead_thrown'
  | 'missed_trade'
  | 'baron_unused'
  | 'numbers_unused'
  | 'good_conversion'
  | 'good_trade';

export interface MacroFinding {
  kind: MacroFindingKind;
  impact: 'negative' | 'positive';
  timestampSec: number;
  timeFormatted: string;
  title: string;            // <= 48 caracteres
  detail: string;           // <= 160 caracteres
  goldSwing: number | null; // oro de EQUIPO; null si no se puede medir
  involvesPlayer: boolean;
}

export type MacroVerdict = 'solid' | 'review' | 'critical' | 'no_data';

export interface MacroAutopsy {
  coverage: { teamGold: boolean; structures: boolean; objectives: boolean };
  verdicts: { objectives: MacroVerdict; leads: MacroVerdict; trades: MacroVerdict };
  findings: MacroFinding[];                                   // máx. 6, orden cronológico
  teamGoldDiff: { minute: number; diff: number }[];           // [] si !coverage.teamGold
  takeaway: string;                                           // <= 120 caracteres
}

export interface TimelineAutopsy {
  matchId: string;
  championKey: string;
  championName: string;
  championIconUrl: string;
  queueGroup: QueueGroup;
  playedAt: string;
  role: Role | null;
  result: 'WIN' | 'LOSS' | 'REMAKE';
  durationSec: number;
  kda: string;
  cs: number;
  csPerMin: number;
  targetElo: string;
  hasTimeline: boolean;
  referenceKind: 'lane_opponent' | 'estimate' | 'none';
  referenceChampion: string | null;
  turningPoints: TurningPoint[];
  goldLeak: GoldLeakPoint[];
  deaths: DeathMarker[];
  nextMission: MissionCard;
  tiltAnalysis: TiltAnalysis;
  macro?: MacroAutopsy | null;
  source: DataSource;
}

export interface ConnectionStatus {
  lcuConnected: boolean;
  lcuTransport?: LcuTransport;
  liveClientConnected: boolean;
  riotApiConfigured: boolean;
  patchVersion: string;
  lastError?: string;
  summonerDisplay?: string;
  rankedSummary?: string;
  summonerLevel?: number;
  topMasteryChampions?: string[];
}

export type ApiErrorCode =
  | 'LCU_OFFLINE'
  | 'NO_PROFILE'
  | 'MATCH_NOT_FOUND'
  | 'MATCH_UNAVAILABLE'
  | 'INVALID_INPUT'
  | 'NO_SLOT'
  | 'FORBIDDEN'
  | 'NOT_IN_CHAMP_SELECT'
  | 'NOT_LOCKED'
  | 'UNSUPPORTED_MAP'
  | 'FLASH_KEY_REQUIRED'
  | 'ITEM_SETS_UNSAFE'
  | 'INTERNAL';

export interface ApiError {
  ok: false;
  code: ApiErrorCode;
  message: string;
}

export type PublicUserConfig = Omit<UserConfig, 'riotApiKey'> & { riotApiKeySet: boolean };

export interface UpdateConfigRequest extends Partial<UserConfig> {
  clearRiotApiKey?: boolean;
}

export type ProFormationId =
  | 'lane_control_112'
  | 'lane_stabilize_safe'
  | 'split_140'
  | 'split_131'
  | 'group_50_objective'
  | 'baron_push_131'
  | 'crossmap_comeback'
  | 'base_defense_05';

export interface FormationLaneSlot {
  lane: 'TOP' | 'MID' | 'BOT' | 'JUNGLE';
  alliesCount: number;
  label: string;
  isPlayerHere: boolean;
}

export interface PhasePlaybookCard {
  phase: GamePhaseLabel;
  timeRange: string;
  title: string;
  objectiveFocus: string;
  wavesRule: string;
  mapRule: string;
  fightRule: string;
  roleDuty: string;
}

export type AllyPlayVerdict = 'STRONGSIDE' | 'ESTABLE' | 'WEAKSIDE' | 'NO_FORZAR';

export interface AllyCoachEvaluation {
  championName: string;
  iconUrl: string;
  roleLabel: string;
  kda: string;
  level: number;
  cs: number;
  verdict: AllyPlayVerdict;
  badgeText: string;
  advice: string;
}

export interface LiveCoachMomentCall {
  windowLabel: string;
  headline: string;
  action: string;
  why: string;
  proPrinciple: string;
  urgency: 'high' | 'medium' | 'info';
}

export interface ProStrategistSnapshot {
  activePhase: GamePhaseLabel;
  gameMinutes: number;
  gameState: 'ahead' | 'even' | 'behind';
  mode: TabHudMode;
  role: Role;
  stateVerdict: string;
  formation: {
    id: ProFormationId;
    code: string;
    name: string;
    why: string;
    lanes: FormationLaneSlot[];
  };
  currentPlaybook: PhasePlaybookCard;
  allPhases: {
    early: PhasePlaybookCard;
    mid: PhasePlaybookCard;
    late: PhasePlaybookCard;
  };
  nextPhasePreview: string;
  proCoachTip: string;
  allyEvaluations?: AllyCoachEvaluation[];
  liveMomentCall?: LiveCoachMomentCall;
  teamCallSummary?: string;
}

export interface EpicObjectiveTimer {
  id: 'dragon' | 'grubs' | 'herald' | 'baron' | 'elder';
  label: string;
  status: 'alive' | 'respawning' | 'upcoming' | 'gone';
  remainingSec: number;
  nextSpawnSec: number;
}

export interface EnemySpellTimer {
  championName: string;
  spell: 'flash' | 'tp' | 'ignite';
  label: 'F' | 'TP' | 'IG';
  expiresAtGameSec: number;
  remainingSec: number;
  readyClock: string;
}

export interface AramBuildGuide {
  championId: number;
  championKey: string;
  championName: string;
  iconUrl: string;
  patch: string;
  playstyleTag: string;
  spells: { d: LoadoutSpellInfo & { key: 'D' }; f: LoadoutSpellInfo & { key: 'F' }; reason: string };
  runePage: RunePagePayload;
  starters: { itemId: number; name: string; iconUrl: string }[];
  boots: { itemId: number; name: string; iconUrl: string } | null;
  core: { itemId: number; name: string; iconUrl: string }[];
  situational: { itemId: number; name: string; iconUrl: string }[];
  aramTips: string[];
}

export interface ArenaAugmentRec {
  name: string;
  tier: 'S+' | 'S' | 'A';
  rarity: 'Prismático' | 'Oro' | 'Plata';
  why: string;
}

export interface ArenaBuildGuide {
  championId: number;
  championKey: string;
  championName: string;
  iconUrl: string;
  patch: string;
  archetypeLabel: string;
  prismaticItems: { name: string; why: string }[];
  core: { itemId: number; name: string; iconUrl: string }[];
  augments: ArenaAugmentRec[];
  bestDuos: { championKey: string; championName: string; iconUrl: string; synergy: string }[];
  arenaTips: string[];
}

export interface AppSnapshot {
  mode: AppMode;
  simulatorScenario: SimulatorScenario;
  phase: ClientPhase;
  connection: ConnectionStatus;
  config: PublicUserConfig;
  champSelect: ChampSelectState | null;
  draftAnalysis: DraftAnalysisResult | null;
  gameplan: Gameplan30s | null;
  liveGame: LiveGameState | null;
  adaptiveBuild: AdaptiveBuildAdvice | null;
  autopsy: TimelineAutopsy | null;
  activeMission: MissionCard | null;
  profile: PlayerProfile | null;
  loadout: LoadoutExecutionState | null;
  tacticalBrain?: TacticalBrainSnapshot | null;
  proStrategist?: ProStrategistSnapshot | null;
  liveCoachAlerts?: LiveCoachAlert[];
  playerComboGuide?: ChampionComboGuide | null;
  epicTimers?: EpicObjectiveTimer[];
  enemySpellTimers?: EnemySpellTimer[];
  overlayHint?: OverlayHint;
  historyRevision: number;
  lastUpdated: string;
  lastToast?: { id: number; type: 'success' | 'info' | 'error'; message: string };
}
