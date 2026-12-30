import type { Role } from '../../../shared/types.js';
import type { DDragonChampionInfo } from '../ddragon.js';
import { BUILD_TEMPLATES, RUNES_BY_PRESET, type BuildTemplateId } from './championBase.js';
import type { ChampionMeta, ChampTag } from './championMeta.js';

const HARD_CC_PATTERN = /aturd|inmoviliz|lanzar por el aire|suprim|provoc|encant|aterroriz/i;

function countTag(html: string, tag: string): number {
  const re = new RegExp(`<${tag}>`, 'gi');
  return (html.match(re) || []).length;
}

function countHardCCStatuses(html: string): number {
  const matches = html.match(/<status>[\s\S]*?<\/status>/gi) || [];
  let count = 0;
  for (const m of matches) {
    if (HARD_CC_PATTERN.test(m)) count += 1;
  }
  return count;
}

function inferRole(tags: string[]): Role {
  if (tags.includes('Marksman')) return 'BOTTOM';
  if (tags[0] === 'Support') return 'UTILITY';
  if (tags[0] === 'Mage' || tags[0] === 'Assassin') return 'MIDDLE';
  return 'TOP';
}

function pickTemplate(tags: string[], damageType: 'AD' | 'AP' | 'MIXED'): BuildTemplateId {
  if (tags.includes('Tank')) return tags[0] === 'Support' ? 'engage' : 'tank';
  if (tags[0] === 'Support') return damageType === 'AD' ? 'ad_assassin' : 'enchanter';
  if (tags.includes('Marksman')) return damageType === 'AP' ? 'ap_onhit' : 'ad_crit';
  if (tags[0] === 'Assassin') return damageType === 'AP' ? 'ap_assassin' : 'ad_assassin';
  if (tags[0] === 'Mage') return 'mage_mana';
  return damageType === 'AP' ? 'ap_bruiser' : 'ad_bruiser';
}

export function classifyChampionAuto(champ: DDragonChampionInfo): ChampionMeta {
  const tags = champ.tags || [];
  const combinedHtml = [
    ...(champ.spellsTooltipHtml || []),
    champ.passiveDescHtml || '',
  ].join(' ');

  const attack = champ.info?.attack ?? 0;
  const magic = champ.info?.magic ?? 0;
  const range = champ.attackRange ?? 0;

  let physicalScore = countTag(combinedHtml, 'physicalDamage');
  if (tags[0] === 'Marksman' && range >= 450) physicalScore += 2;
  if (attack > magic) physicalScore += 1;

  let magicScore = countTag(combinedHtml, 'magicDamage');
  if (magic > attack) magicScore += 1;

  const total = physicalScore + magicScore;
  let damageType: 'AD' | 'AP' | 'MIXED' = 'MIXED';
  if (total > 0) {
    const ratio = magicScore / total;
    if (ratio >= 0.65) damageType = 'AP';
    else if (ratio <= 0.35) damageType = 'AD';
    else damageType = 'MIXED';
  }

  const metaTags: ChampTag[] = [];
  if (countHardCCStatuses(combinedHtml) >= 2) metaTags.push('heavyCC');
  if (tags.includes('Tank')) metaTags.push('frontline');
  if (tags.includes('Assassin')) metaTags.push('assassin');

  const role = inferRole(tags);
  const templateId = pickTemplate(tags, damageType);
  const template = BUILD_TEMPLATES[templateId];
  const baseRunes = RUNES_BY_PRESET[template.runePreset];

  const ultLabel = champ.ultimateName ? `R (${champ.ultimateName})` : 'Definitiva (R)';
  const enemyTip = champ.enemytips?.[0]?.trim();

  return {
    id: champ.id,
    key: champ.key,
    name: champ.name,
    roles: [role],
    damageType,
    archetype: template.archetype,
    tags: metaTags,
    coverage: 'auto',
    powerspike: 'Nivel 6 y primer ítem completo',
    keyThreatSpell: ultLabel,
    tradeTip:
      enemyTip ||
      'Juega alrededor de sus cooldowns y respeta la visión del jungla enemigo.',
    defaultRunes: {
      ...baseRunes,
      reason: 'Estimado automáticamente por Prio.',
    },
    coreItems: [...template.coreItems],
    bootsItem: template.bootsItem,
    antiHealItem: template.antiHealItem,
    antiHealComponent: template.antiHealComponent,
    armorDefItem: template.armorDefItem,
    armorDefComponent: template.armorDefComponent,
    mrDefItem: template.mrDefItem,
    mrDefComponent: template.mrDefComponent,
    penItem: template.penItem,
    firstComponent: template.firstComponent,
  };
}
