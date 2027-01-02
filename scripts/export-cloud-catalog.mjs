import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const { getAllDDragonChampions, initDDragonFromDisk } = await import(
  '../server/dist/server/src/ddragon.js'
);
const { resolveChampion } = await import(
  '../server/dist/server/src/engines/championMeta.js'
);
const { getBestCountersForEnemy } = await import(
  '../server/dist/server/src/engines/matchupCounters.js'
);
const { CHAMPION_DEFAULT_SPELLS, sanitizeRoleSpellPair } = await import(
  '../server/dist/server/src/engines/spellsEngine.js'
);

initDDragonFromDisk();

const allRaw = getAllDDragonChampions();
const seenKeys = new Set();
const catalog = {};

const ROLE_DEFAULT_SPELLS = {
  TOP: [4, 12],
  JUNGLE: [4, 11],
  MIDDLE: [4, 14],
  BOTTOM: [4, 21],
  UTILITY: [4, 14],
};

for (const raw of allRaw) {
  const numKey = Number(raw.key);
  if (!Number.isFinite(numKey) || seenKeys.has(numKey)) continue;
  seenKeys.add(numKey);

  const meta = resolveChampion(numKey, { warn: false });
  if (!meta) continue;

  const counters = getBestCountersForEnemy(meta.id)
    .slice(0, 3)
    .map((c) => {
      const cMeta = resolveChampion(c.champion, { warn: false });
      return {
        champion: cMeta?.name || c.champion,
        championId: cMeta?.id || c.champion,
        roles: c.roles,
        reason: c.reason,
        counterItemIds: c.counterItemIds,
      };
    });

  const defaultSpellsByRole = {};
  for (const role of ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']) {
    const curated = CHAMPION_DEFAULT_SPELLS[meta.key]?.[role]?.pair;
    if (curated) {
      defaultSpellsByRole[role] = sanitizeRoleSpellPair(curated, role);
    } else if (role === 'JUNGLE') {
      defaultSpellsByRole[role] = [4, 11];
    } else if (role === 'TOP') {
      defaultSpellsByRole[role] = meta.tags.includes('earlyDominant') || meta.archetype === 'assassin'
        ? [4, 14]
        : [4, 12];
    } else if (role === 'MIDDLE') {
      defaultSpellsByRole[role] = meta.archetype === 'assassin'
        ? [4, 14]
        : meta.archetype === 'mage' && meta.tags.includes('poke')
          ? [4, 21]
          : meta.archetype === 'mage' && meta.tags.includes('scaling')
            ? [4, 12]
            : [4, 14];
    } else if (role === 'BOTTOM') {
      defaultSpellsByRole[role] = [4, 21];
    } else if (role === 'UTILITY') {
      defaultSpellsByRole[role] = meta.archetype === 'enchanter' ? [4, 3] : [4, 14];
    } else {
      defaultSpellsByRole[role] = ROLE_DEFAULT_SPELLS[role];
    }
  }

  catalog[meta.id.toLowerCase()] = {
    id: meta.id,
    key: meta.key,
    name: meta.name,
    roles: meta.roles,
    damageType: meta.damageType,
    archetype: meta.archetype,
    tags: meta.tags,
    powerspike: meta.powerspike,
    keyThreatSpell: meta.keyThreatSpell,
    tradeTip: meta.tradeTip,
    coreItems: meta.coreItems,
    bootsItem: meta.bootsItem,
    antiHealItem: meta.antiHealItem,
    armorDefItem: meta.armorDefItem,
    mrDefItem: meta.mrDefItem,
    penItem: meta.penItem,
    defaultRunes: {
      style: meta.defaultRunes.primaryStyleId === 8000
        ? 'Precisión'
        : meta.defaultRunes.primaryStyleId === 8100
          ? 'Dominación'
          : meta.defaultRunes.primaryStyleId === 8200
            ? 'Brujería'
            : meta.defaultRunes.primaryStyleId === 8300
              ? 'Inspiración'
              : 'Valor',
      keystone: meta.defaultRunes.keystoneName,
      perkIds: meta.defaultRunes.selectedPerkIds,
    },
    defaultSpellsByRole,
    counters,
  };
}

const outPath = path.join(ROOT, 'cloud-meta-worker', 'champion-intel.json');
const sortedKeys = Object.keys(catalog).sort();
const ordered = {};
for (const k of sortedKeys) ordered[k] = catalog[k];

fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      totalChampions: sortedKeys.length,
      champions: ordered,
    },
    null,
    2
  ),
  'utf8'
);

console.log(`[export-cloud-catalog] Exportados ${sortedKeys.length} campeones a ${outPath}`);
