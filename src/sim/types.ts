export type SpiritRoot = '金' | '木' | '水' | '火' | '土';
export type Temperament = '谨慎' | '果断' | '仁厚' | '冷厉';
export type LocationKind = 'town' | 'sect' | 'wilds' | 'cave' | 'market';
export type EntityKind = 'beast' | 'cultivator';
export type GamePhase = 'creating' | 'playing';
export type SkillId = 'sword' | 'fireball' | 'woodbind';

export interface CharacterProfile {
  name: string;
  spiritRoots: SpiritRoot[];
  temperament: Temperament;
}

export interface Skill {
  id: SkillId;
  name: string;
  key: string;
  qiCost: number;
  cooldown: number;
  range: number;
  power: number;
  description: string;
}

export interface Realm {
  name: string;
  stage: string;
  qiRequired: number;
  breakthroughChance: number;
  maxLife: number;
}

export interface PlayerState {
  name: string;
  spiritRoots: SpiritRoot[];
  temperament: Temperament;
  sect: string;
  realmIndex: number;
  qi: number;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  life: number;
  maxLife: number;
  pills: number;
  weapon: string;
  locationId: string;
  x: number;
  y: number;
  facing: 'left' | 'right' | 'up' | 'down';
  inventory: Record<string, number>;
  storageBags: StorageBag[];
}

export interface LocationState {
  id: string;
  name: string;
  kind: LocationKind;
  x: number;
  y: number;
  auraDensity: number;
  danger: number;
  description: string;
  neighbors: string[];
}

export interface WorldEntity {
  id: string;
  name: string;
  kind: EntityKind;
  locationId: string;
  realmIndex: number;
  hp: number;
  attack: number;
  defense: number;
  loot: Record<string, number>;
  hostile: boolean;
}

export interface StorageBag {
  owner: string;
  items: Record<string, number>;
  spiritStones: number;
}

export interface GameState {
  phase: GamePhase;
  turn: number;
  player: PlayerState;
  locations: LocationState[];
  entities: WorldEntity[];
  cooldowns: Record<SkillId, number>;
  log: string[];
}

export interface ActionResult {
  state: GameState;
  messages: string[];
}
