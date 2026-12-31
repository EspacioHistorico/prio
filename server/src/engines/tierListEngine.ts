import type { Role, TierListEntry } from '../../../shared/types.js';
import { getChampionIconUrl, getItemById, getItemIconUrl, getPatchVersion } from '../ddragon.js';
import { getChampionCatalog, resolveChampion } from './championMeta.js';
import { buildChampionBuildCatalog } from './proBuildsEngine.js';
import { getCloudTierStat } from '../services/cloudMetaClient.js';

const S_PLUS_BY_ROLE: Record<Role, Set<string>> = {
  TOP: new Set(['Aatrox', 'Darius', 'Teemo', 'Garen', 'Malphite', 'Jax', 'Camille', 'Sett']),
  JUNGLE: new Set(['LeeSin', 'Viego', 'Amumu', 'Kayn', 'Shaco', 'JarvanIV', 'Khazix']),
  MIDDLE: new Set(['Ahri', 'Zed', 'Orianna', 'Syndra', 'Viktor', 'Akali', 'Lux']),
  BOTTOM: new Set(['Jinx', 'Kaisa', 'Caitlyn', 'Ezreal', 'Jhin', 'Lucian']),
  UTILITY: new Set(['Thresh', 'Nautilus', 'Leona', 'Lulu', 'Nami', 'Karma']),
};

const S_TIER_EXTRA = new Set([
  'Mordekaiser', 'Ornn', 'Fiora', 'Riven', 'Tryndamere', 'Singed', 'Shen', 'Gwen', 'Kayle',
  'Yasuo', 'Yone', 'Fiddlesticks', 'Diana', 'Ekko', 'Zac', 'Vi', 'Hecarim', 'Katarina',
  'Sylas', 'Leblanc', 'Hwei', 'Swain', 'Heimerdinger', 'Ashe', 'Vayne', 'MissFortune',
  'Twitch', 'Draven', 'Alistar', 'Braum', 'Blitzcrank', 'Pyke', 'Soraka',
]);

const TIER_ORDER: Record<TierListEntry['tier'], number> = {
  'S+': 0,
  S: 1,
  A: 2,
  B: 3,
};

export function buildTierList(roleFilter?: Role | 'ALL'): TierListEntry[] {
  const patch = getPatchVersion();
  const catalog = getChampionCatalog();
  const entries: TierListEntry[] = [];

  for (const c of catalog) {
    const meta = resolveChampion(c.championKey, { warn: false });
    if (!meta) continue;
    const role: Role =
      roleFilter && roleFilter !== 'ALL' && meta.roles.includes(roleFilter)
        ? roleFilter
        : meta.roles[0] || 'MIDDLE';

    if (roleFilter && roleFilter !== 'ALL' && !meta.roles.includes(roleFilter)) {
      continue;
    }

    const builds = buildChampionBuildCatalog({
      rawMeta: meta,
      activeMeta: meta,
      role,
      patch,
    });
    const proCount = builds.filter((b) => b.category === 'pro' || b.category === 'otp').length;
    const cloudStat = getCloudTierStat(meta.key, role);

    let tier: TierListEntry['tier'] = 'B';
    if (cloudStat && cloudStat.games >= 5) {
      tier = cloudStat.tier;
    } else if (S_PLUS_BY_ROLE[role]?.has(meta.id)) {
      tier = 'S+';
    } else if (S_TIER_EXTRA.has(meta.id)) {
      tier = 'S';
    } else if (meta.coverage === 'curated' || meta.coverage === 'base') {
      tier = meta.tags.includes('heavyCC') || meta.tags.includes('earlyDominant') ? 'A' : 'B';
    }

    const tag =
      tier === 'S+'
        ? 'Meta dominante'
        : meta.tags.includes('earlyDominant')
          ? 'Presión early'
          : meta.tags.includes('scaling')
            ? 'Escalado fuerte'
            : meta.tags.includes('heavyCC')
              ? 'Control clave'
              : 'Equilibrado';

    entries.push({
      championId: meta.key,
      championKey: meta.id,
      championName: meta.name,
      iconUrl: getChampionIconUrl(meta.id),
      role,
      tier,
      damageType: meta.damageType,
      archetype: meta.archetype,
      keystoneName: meta.defaultRunes.keystoneName,
      coreItems: meta.coreItems.slice(0, 3).map((id) => ({
        itemId: id,
        name: getItemById(id).name,
        iconUrl: getItemIconUrl(id),
      })),
      buildsCount: builds.length,
      proCount,
      tag,
      winRate: cloudStat?.winRate,
      pickRate: cloudStat?.pickRate,
      sampleGames: cloudStat?.games,
    });
  }

  return entries.sort(
    (a, b) =>
      TIER_ORDER[a.tier] - TIER_ORDER[b.tier] ||
      a.championName.localeCompare(b.championName, 'es')
  );
}
