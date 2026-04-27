import { getPlayerLocation, getRealmLabel } from '../sim/game';
import { CharacterProfile, GameState, Realm, Skill, SkillId } from '../sim/types';

interface CreatorOptions {
  profile: CharacterProfile;
  onNameChange: (name: string) => void;
  onRoll: () => void;
  onStart: () => void;
}

interface HudOptions {
  state: GameState;
  realms: Realm[];
  skills: Skill[];
  now: number;
  targetId?: string;
  onMeditate: () => void;
  onSearch: () => void;
  onBreakthrough: () => void;
  onRefine: () => void;
  onUsePill: () => void;
  onSkill: (id: SkillId) => void;
  onTravel: (id: string) => void;
}

export function renderCharacterCreator(options: CreatorOptions): void {
  const hud = document.querySelector<HTMLDivElement>('#hud');
  if (!hud) return;

  hud.innerHTML = `
    <section class="creator">
      <div>
        <span class="eyebrow">凡人入世</span>
        <h1>创建角色</h1>
      </div>
      <div class="creator-preview">
        <img src="/assets/cultivator-avatar.svg" alt="修仙者角色形象" />
        <div>
          <span>本地角色 UI 方案</span>
          <strong>凡人修仙者</strong>
        </div>
      </div>
      <label class="field">
        <span>道号</span>
        <input data-name value="${escapeHtml(options.profile.name)}" maxlength="8" />
      </label>
      <div class="origin-card">
        <div class="seal">${options.profile.spiritRoots.join('')}</div>
        <div>
          <h2>${rootTitle(options.profile.spiritRoots.length)}</h2>
          <p>灵根：${options.profile.spiritRoots.join(' / ')}</p>
          <p>性格：${options.profile.temperament}</p>
        </div>
      </div>
      <div class="creator-actions">
        <button data-roll>重随机缘</button>
        <button data-start>踏入修仙界</button>
      </div>
      <p class="muted">单灵根资质更高，三灵根更稳。性格会作为后续宗门、NPC 事件与战斗倾向的基础。</p>
    </section>
  `;

  hud.querySelector<HTMLInputElement>('[data-name]')?.addEventListener('input', (event) => {
    options.onNameChange((event.currentTarget as HTMLInputElement).value);
  });
  hud.querySelector<HTMLButtonElement>('[data-roll]')?.addEventListener('click', options.onRoll);
  hud.querySelector<HTMLButtonElement>('[data-start]')?.addEventListener('click', options.onStart);
}

export function renderHud(options: HudOptions): void {
  const hud = document.querySelector<HTMLDivElement>('#hud');
  if (!hud) return;

  const { state, realms } = options;
  const player = state.player;
  const location = getPlayerLocation(state);
  const realm = realms[player.realmIndex];
  const qiPercent = Math.min(100, Math.floor((player.qi / realm.qiRequired) * 100));
  const hpPercent = Math.max(0, Math.floor((player.hp / player.maxHp) * 100));
  const target = state.entities.find((entity) => entity.id === options.targetId);
  const localEntities = state.entities.filter((entity) => entity.locationId === location.id);
  const neighbors = state.locations.filter((item) => location.neighbors.includes(item.id));

  hud.innerHTML = `
    <section class="panel hero-panel">
      <div class="character-card">
        <img class="portrait" src="/assets/cultivator-avatar.svg" alt="${escapeHtml(player.name)}" />
        <div>
          <span class="eyebrow">凡人修仙世界</span>
          <h2>${player.name}</h2>
          <div class="root-seal-small">${player.spiritRoots.join('')}</div>
        </div>
      </div>
      <div class="realm-chip">${getRealmLabel(player.realmIndex)}</div>
      ${bar('气血', `${Math.round(player.hp)} / ${player.maxHp}`, hpPercent, 'hp')}
      ${bar('灵气', `${Math.round(player.qi)} / ${realm.qiRequired}`, qiPercent, 'qi')}
      <div class="stat-grid">
        ${stat('灵根', player.spiritRoots.join(' / '))}
        ${stat('性格', player.temperament)}
        ${stat('寿元', `${player.life.toFixed(1)} / ${player.maxLife}`)}
        ${stat('兵器', player.weapon)}
      </div>
    </section>

    <section class="panel">
      <h2>战斗</h2>
      <div class="target-box">
        ${
          target
            ? `<strong>${target.name}</strong><span>${getRealmLabel(target.realmIndex)} / 气血 ${target.hp}</span>`
            : '<strong>未锁定目标</strong><span>靠近敌人后使用 J/K/L</span>'
        }
      </div>
      <div class="skillbar">
        ${options.skills
          .map((skill) => {
            const remaining = Math.max(0, (state.cooldowns[skill.id] ?? 0) - options.now);
            const disabled = remaining > 0 || player.qi < skill.qiCost;
            return `
              <button data-skill="${skill.id}" ${disabled ? 'disabled' : ''}>
                <strong>${skill.key}</strong>
                <span>${skill.name}</span>
                <small>${remaining > 0 ? `${(remaining / 1000).toFixed(1)}s` : `灵气 ${skill.qiCost}`}</small>
              </button>
            `;
          })
          .join('')}
      </div>
      <div class="control-strip">
        <span>移动 WASD</span>
        <span>御剑 J</span>
        <span>火弹 K</span>
        <span>缠木 L</span>
      </div>
    </section>

    <section class="panel">
      <h2>${location.name}</h2>
      <p class="muted">${location.description}</p>
      <div class="stat-grid">
        ${stat('灵气密度', `x${location.auraDensity.toFixed(2)}`)}
        ${stat('凶险', `${Math.round(location.danger * 100)}%`)}
      </div>
    </section>

    <section class="panel">
      <h2>修行</h2>
      <div class="actions">
        <button data-action="meditate">打坐</button>
        <button data-action="search">搜寻</button>
        <button data-action="breakthrough">突破</button>
        <button data-action="refine">炼丹</button>
        <button data-action="pill">服丹</button>
      </div>
    </section>

    <section class="panel compact">
      <h2>附近</h2>
      <ul class="list">
        ${
          localEntities.length
            ? localEntities
                .map((entity) => `<li>${entity.name} <span class="muted">${getRealmLabel(entity.realmIndex)} 气血 ${entity.hp}</span></li>`)
                .join('')
            : '<li class="muted">此地暂时平静。</li>'
        }
      </ul>
    </section>

    <section class="panel compact">
      <h2>游历</h2>
      <ul class="list">
        ${neighbors.map((item) => `<li><button data-travel="${item.id}">${item.name}</button> <span class="muted">灵气 x${item.auraDensity.toFixed(2)}</span></li>`).join('')}
      </ul>
    </section>

    <section class="panel compact">
      <h2>装备</h2>
      <div class="equipment-grid">
        <div>法袍</div>
        <div>法器</div>
        <div>护符</div>
        <div>储物</div>
      </div>
    </section>

    <section class="panel compact">
      <h2>储物</h2>
      <ul class="list">
        ${inventoryLines(player.inventory)}
        <li>回气丹：${player.pills}</li>
        <li>储物袋：${player.storageBags.length}</li>
      </ul>
    </section>

    <section class="panel log">
      <h2>见闻</h2>
      ${state.log.map((line) => `<div class="log-line">${line}</div>`).join('')}
    </section>
  `;

  hud.querySelector<HTMLButtonElement>('[data-action="meditate"]')?.addEventListener('click', options.onMeditate);
  hud.querySelector<HTMLButtonElement>('[data-action="search"]')?.addEventListener('click', options.onSearch);
  hud.querySelector<HTMLButtonElement>('[data-action="breakthrough"]')?.addEventListener('click', options.onBreakthrough);
  hud.querySelector<HTMLButtonElement>('[data-action="refine"]')?.addEventListener('click', options.onRefine);
  hud.querySelector<HTMLButtonElement>('[data-action="pill"]')?.addEventListener('click', options.onUsePill);
  hud.querySelectorAll<HTMLButtonElement>('[data-skill]').forEach((button) => {
    button.addEventListener('click', () => options.onSkill(button.dataset.skill as SkillId));
  });
  hud.querySelectorAll<HTMLButtonElement>('[data-travel]').forEach((button) => {
    button.addEventListener('click', () => options.onTravel(button.dataset.travel ?? ''));
  });
}

function stat(label: string, value: string): string {
  return `<div class="stat"><span>${label}</span><strong>${value}</strong></div>`;
}

function bar(label: string, value: string, percent: number, kind: 'hp' | 'qi'): string {
  return `
    <div class="bar-wrap">
      <div><span>${label}</span><strong>${value}</strong></div>
      <div class="bar"><div class="bar-fill ${kind}" style="--value: ${percent}%"></div></div>
    </div>
  `;
}

function inventoryLines(inventory: Record<string, number>): string {
  const entries = Object.entries(inventory).slice(0, 7);
  if (entries.length === 0) {
    return '<li class="muted">空空如也。</li>';
  }
  return entries.map(([item, count]) => `<li>${item}：${count}</li>`).join('');
}

function rootTitle(count: number): string {
  if (count === 1) return '天资上佳';
  if (count === 2) return '资质均衡';
  return '五行驳杂';
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return map[char];
  });
}
