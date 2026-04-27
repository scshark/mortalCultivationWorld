import { entities, locations, realms, skills } from './content';
import {
  ActionResult,
  CharacterProfile,
  GameState,
  LocationState,
  PlayerState,
  SkillId,
  SpiritRoot,
  Temperament,
  WorldEntity,
} from './types';

const rootModifier: Record<SpiritRoot, number> = {
  金: 1.08,
  木: 1.12,
  水: 1.06,
  火: 1.1,
  土: 1.04,
};

const spiritRoots: SpiritRoot[] = ['金', '木', '水', '火', '土'];
const temperaments: Temperament[] = ['谨慎', '果断', '仁厚', '冷厉'];

export function rollCharacter(name = '陆青山'): CharacterProfile {
  const rootCount = randomInt(1, 3);
  const roots = [...spiritRoots].sort(() => Math.random() - 0.5).slice(0, rootCount);
  return {
    name,
    spiritRoots: roots,
    temperament: temperaments[randomInt(0, temperaments.length - 1)],
  };
}

export function createInitialState(profile: CharacterProfile = rollCharacter()): GameState {
  const start = locations.find((location) => location.id === 'green-town') ?? locations[0];
  const rootQuality = Math.max(0, 4 - profile.spiritRoots.length);
  const player: PlayerState = {
    name: profile.name.trim() || '无名散修',
    spiritRoots: profile.spiritRoots,
    temperament: profile.temperament,
    sect: '云岚宗记名弟子',
    realmIndex: 0,
    qi: 0,
    hp: 82 + rootQuality * 4,
    maxHp: 82 + rootQuality * 4,
    attack: 14 + rootQuality * 2,
    defense: 5 + Math.floor(rootQuality / 2),
    life: 18,
    maxLife: realms[0].maxLife,
    pills: 2,
    weapon: '精铁剑',
    locationId: start.id,
    x: start.x,
    y: start.y - 64,
    facing: 'down',
    inventory: {
      灵石: 12,
      凝气草: 3,
      空白符纸: 2,
    },
    storageBags: [],
  };

  return {
    phase: 'playing',
    turn: 1,
    player,
    locations: locations.map((location) => ({ ...location, neighbors: [...location.neighbors] })),
    entities: entities.map((entity) => ({ ...entity, loot: { ...entity.loot } })),
    cooldowns: { sword: 0, fireball: 0, woodbind: 0 },
    log: [
      `${player.name}踏入修仙界，灵根为${player.spiritRoots.join('/')}，性格${player.temperament}。`,
      'WASD 或方向键移动，J/K/L 释放技能，靠近地点可游历、打坐与搜寻。',
    ],
  };
}

export function getPlayerLocation(state: GameState): LocationState {
  const location = state.locations.find((item) => item.id === state.player.locationId);
  if (!location) {
    throw new Error(`Missing location ${state.player.locationId}`);
  }
  return location;
}

export function getRealmLabel(realmIndex: number): string {
  const realm = realms[Math.min(realmIndex, realms.length - 1)];
  return `${realm.name}${realm.stage}`;
}

export function travel(state: GameState, locationId: string): ActionResult {
  const next = cloneState(state);
  const current = getPlayerLocation(next);
  const target = next.locations.find((location) => location.id === locationId);

  if (!target) {
    return withLog(next, ['此地不在地图之上。']);
  }

  if (target.id !== current.id && !current.neighbors.includes(target.id)) {
    return withLog(next, [`从${current.name}无法直接前往${target.name}。`]);
  }

  next.turn += 1;
  next.player.locationId = target.id;
  next.player.x = target.x;
  next.player.y = target.y - 64;
  agePlayer(next, 0.03);

  const messages = [`你抵达${target.name}。${target.description}`];
  const ambush = Math.random() < target.danger * 0.22;
  if (ambush) {
    next.player.hp = Math.max(1, next.player.hp - Math.ceil(5 + target.danger * 14));
    messages.push('途中遭遇凶险，护体灵光被撕开一角。');
  }

  return withLog(next, messages);
}

export function movePlayer(state: GameState, x: number, y: number, facing: PlayerState['facing']): GameState {
  const next = cloneState(state);
  next.player.x = Math.max(96, Math.min(1224, x));
  next.player.y = Math.max(96, Math.min(664, y));
  next.player.facing = facing;

  const nearby = next.locations.find((location) => distance(location.x, location.y, next.player.x, next.player.y) < 92);
  if (nearby) {
    next.player.locationId = nearby.id;
  }

  return next;
}

export function meditate(state: GameState): ActionResult {
  const next = cloneState(state);
  const location = getPlayerLocation(next);
  const rootBonus =
    next.player.spiritRoots.reduce((sum, root) => sum + rootModifier[root], 0) /
    next.player.spiritRoots.length;
  const gain = Math.ceil(18 * location.auraDensity * rootBonus);

  next.turn += 1;
  next.player.qi += gain;
  next.player.hp = Math.min(next.player.maxHp, next.player.hp + Math.ceil(6 * location.auraDensity));
  agePlayer(next, 0.08);

  return withLog(next, [`你在${location.name}打坐吐纳，炼化灵气 ${gain} 点。`]);
}

export function searchArea(state: GameState): ActionResult {
  const next = cloneState(state);
  const location = getPlayerLocation(next);
  const messages: string[] = [];

  next.turn += 1;
  agePlayer(next, 0.05);

  if (Math.random() < 0.42 + location.auraDensity * 0.08) {
    const item = location.kind === 'cave' ? '古旧矿石' : location.kind === 'wilds' ? '凝气草' : '散碎灵石';
    addItem(next.player.inventory, item, location.kind === 'town' ? 1 : 2);
    messages.push(`你在${location.name}搜寻，获得${item}。`);
  } else {
    messages.push(`你在${location.name}搜寻许久，只找到几处陈旧脚印。`);
  }

  const entity = next.entities.find((item) => item.locationId === location.id && item.hostile);
  if (entity && Math.random() < location.danger) {
    messages.push(...resolveCombat(next, entity));
  }

  return withLog(next, messages);
}

export function attackEntity(state: GameState, entityId: string): ActionResult {
  const next = cloneState(state);
  const entity = next.entities.find((item) => item.id === entityId);
  if (!entity) {
    return withLog(next, ['对手已经不在此地。']);
  }

  next.turn += 1;
  agePlayer(next, 0.04);
  return withLog(next, resolveCombat(next, entity));
}

export function castSkill(state: GameState, entityId: string, skillId: SkillId, now: number): ActionResult {
  const next = cloneState(state);
  const skill = skills.find((item) => item.id === skillId);
  const entity = next.entities.find((item) => item.id === entityId);

  if (!skill || !entity) {
    return withLog(next, ['没有可攻击的目标。']);
  }

  if ((next.cooldowns[skillId] ?? 0) > now) {
    return withLog(next, [`${skill.name}尚未调息完毕。`]);
  }

  if (next.player.qi < skill.qiCost) {
    return withLog(next, [`灵气不足，无法施展${skill.name}。`]);
  }

  next.player.qi -= skill.qiCost;
  next.cooldowns[skillId] = now + skill.cooldown;
  next.turn += 1;
  agePlayer(next, 0.015);
  return withLog(next, resolveCombat(next, entity, skillId));
}

export function refinePill(state: GameState): ActionResult {
  const next = cloneState(state);
  const herbs = next.player.inventory['凝气草'] ?? 0;
  const cores = (next.player.inventory['妖丹碎片'] ?? 0) + (next.player.inventory['妖丹'] ?? 0) * 3;

  if (herbs < 2 || cores < 1) {
    return withLog(next, ['炼制回气丹需要 2 株凝气草和妖丹材料。']);
  }

  next.turn += 1;
  removeItem(next.player.inventory, '凝气草', 2);
  if ((next.player.inventory['妖丹碎片'] ?? 0) > 0) {
    removeItem(next.player.inventory, '妖丹碎片', 1);
  } else {
    removeItem(next.player.inventory, '妖丹', 1);
    addItem(next.player.inventory, '妖丹碎片', 2);
  }
  next.player.pills += 1;
  agePlayer(next, 0.02);

  return withLog(next, ['丹火稳定，一枚回气丹落入掌中。']);
}

export function usePill(state: GameState): ActionResult {
  const next = cloneState(state);
  if (next.player.pills <= 0) {
    return withLog(next, ['储物袋中已经没有可用丹药。']);
  }

  next.player.pills -= 1;
  next.player.qi += 55;
  next.player.hp = Math.min(next.player.maxHp, next.player.hp + 28);
  next.turn += 1;
  return withLog(next, ['你服下一枚回气丹，灵力与气血一并回转。']);
}

export function breakthrough(state: GameState): ActionResult {
  const next = cloneState(state);
  const realm = realms[next.player.realmIndex];
  if (!realm || next.player.qi < realm.qiRequired) {
    return withLog(next, [`突破至少需要 ${realm?.qiRequired ?? 0} 点灵气积累。`]);
  }

  next.turn += 1;
  next.player.qi -= realm.qiRequired;
  agePlayer(next, 0.12);

  const location = getPlayerLocation(next);
  const chance = Math.min(0.95, realm.breakthroughChance + location.auraDensity * 0.05);
  if (Math.random() <= chance && next.player.realmIndex < realms.length - 1) {
    next.player.realmIndex += 1;
    const newRealm = realms[next.player.realmIndex];
    next.player.maxLife = newRealm.maxLife;
    next.player.maxHp += 16;
    next.player.hp = next.player.maxHp;
    next.player.attack += 5;
    next.player.defense += 2;
    return withLog(next, [`灵力冲破关隘，你晋入${getRealmLabel(next.player.realmIndex)}。`]);
  }

  next.player.hp = Math.max(1, next.player.hp - 20);
  return withLog(next, ['突破失败，经脉震荡，气血受损。']);
}

function resolveCombat(state: GameState, entity: WorldEntity, skillId: SkillId = 'sword'): string[] {
  const player = state.player;
  const skill = skills.find((item) => item.id === skillId) ?? skills[0];
  const realmGap = player.realmIndex - entity.realmIndex;
  const rootBonus =
    player.spiritRoots.includes('火') && skillId === 'fireball'
      ? 4
      : player.spiritRoots.includes('木') && skillId === 'woodbind'
        ? 4
        : 0;
  const playerDamage = Math.max(
    3,
    Math.round((player.attack + realmGap * 4 + rootBonus + randomInt(0, 8)) * skill.power - entity.defense),
  );
  const counterScale = skillId === 'woodbind' ? 0.45 : skillId === 'fireball' ? 0.7 : 1;
  const enemyDamage = Math.max(
    1,
    Math.round((entity.attack - player.defense - realmGap * 2 + randomInt(0, 7)) * counterScale),
  );
  entity.hp -= playerDamage;

  const messages = [`你施展${skill.name}攻击${entity.name}，造成 ${playerDamage} 点伤害。`];
  if (entity.hp > 0) {
    player.hp = Math.max(0, player.hp - enemyDamage);
    messages.push(`${entity.name}反击，你损失 ${enemyDamage} 点气血。`);
    if (player.hp <= 0) {
      player.hp = Math.ceil(player.maxHp * 0.35);
      removeItem(player.inventory, '灵石', Math.min(player.inventory['灵石'] ?? 0, 4));
      messages.push('你重伤遁走，丢失部分灵石。');
    }
    return messages;
  }

  state.entities = state.entities.filter((item) => item.id !== entity.id);
  Object.entries(entity.loot).forEach(([item, count]) => addItem(player.inventory, item, count));
  player.qi += 18 + entity.realmIndex * 8;
  messages.push(`${entity.name}殒落，你获得战利品和少量斗法感悟。`);

  if (entity.kind === 'cultivator') {
    const spiritStones = 8 + entity.realmIndex * 6;
    const bag = { owner: entity.name, items: { ...entity.loot }, spiritStones };
    player.storageBags.push(bag);
    addItem(player.inventory, '灵石', spiritStones);
    messages.push(`你取走${entity.name}的储物袋，内有 ${spiritStones} 枚灵石。`);
  }

  return messages;
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    cooldowns: { ...state.cooldowns },
    player: {
      ...state.player,
      spiritRoots: [...state.player.spiritRoots],
      inventory: { ...state.player.inventory },
      storageBags: state.player.storageBags.map((bag) => ({
        ...bag,
        items: { ...bag.items },
      })),
    },
    locations: state.locations.map((location) => ({ ...location, neighbors: [...location.neighbors] })),
    entities: state.entities.map((entity) => ({
      ...entity,
      loot: { ...entity.loot },
    })),
    log: [...state.log],
  };
}

function withLog(state: GameState, messages: string[]): ActionResult {
  state.log = [...messages, ...state.log].slice(0, 28);
  return { state, messages };
}

function addItem(inventory: Record<string, number>, item: string, count: number): void {
  inventory[item] = (inventory[item] ?? 0) + count;
}

function removeItem(inventory: Record<string, number>, item: string, count: number): void {
  inventory[item] = Math.max(0, (inventory[item] ?? 0) - count);
  if (inventory[item] === 0) {
    delete inventory[item];
  }
}

function agePlayer(state: GameState, years: number): void {
  state.player.life = Number((state.player.life + years).toFixed(2));
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}
