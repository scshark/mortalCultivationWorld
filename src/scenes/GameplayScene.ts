import Phaser from 'phaser';
import { realms, skills } from '../sim/content';
import {
  breakthrough,
  castSkill,
  createInitialState,
  getPlayerLocation,
  getRealmLabel,
  meditate,
  movePlayer,
  refinePill,
  rollCharacter,
  searchArea,
  travel,
  usePill,
} from '../sim/game';
import { CharacterProfile, GameState, LocationState, SkillId, WorldEntity } from '../sim/types';
import { renderCharacterCreator, renderHud } from '../ui/hud';

const locationColors: Record<LocationState['kind'], number> = {
  town: 0xd2c58b,
  sect: 0x83b78f,
  wilds: 0x5a9b65,
  cave: 0x8d8380,
  market: 0xcaa56a,
};

type EntityPosition = { x: number; y: number };

export class GameplayScene extends Phaser.Scene {
  private state?: GameState;
  private draft: CharacterProfile = rollCharacter();
  private mapLayer?: Phaser.GameObjects.Container;
  private actorLayer?: Phaser.GameObjects.Container;
  private playerBody?: Phaser.GameObjects.Container;
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys?: Record<string, Phaser.Input.Keyboard.Key>;
  private targetId?: string;
  private lastHudAt = 0;

  constructor() {
    super('GameplayScene');
  }

  create(): void {
    this.cameras.main.setBounds(0, 0, 1320, 760);
    this.cameras.main.setZoom(1);
    this.cursors = this.input.keyboard?.createCursorKeys();
    this.keys = this.input.keyboard?.addKeys('W,A,S,D,J,K,L,SPACE,F,B,R,Q') as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;

    this.input.on('wheel', (_pointer: Phaser.Input.Pointer, _objects: unknown, _dx: number, dy: number) => {
      const camera = this.cameras.main;
      camera.zoom = Phaser.Math.Clamp(camera.zoom + (dy > 0 ? -0.05 : 0.05), 0.78, 1.35);
    });

    this.drawCreationBackdrop();
    this.refreshCreator();
  }

  update(time: number, delta: number): void {
    if (!this.state || !this.cursors || !this.keys) {
      return;
    }

    let dx = 0;
    let dy = 0;
    let facing = this.state.player.facing;
    if (this.cursors.left.isDown || this.keys.A.isDown) {
      dx -= 1;
      facing = 'left';
    }
    if (this.cursors.right.isDown || this.keys.D.isDown) {
      dx += 1;
      facing = 'right';
    }
    if (this.cursors.up.isDown || this.keys.W.isDown) {
      dy -= 1;
      facing = 'up';
    }
    if (this.cursors.down.isDown || this.keys.S.isDown) {
      dy += 1;
      facing = 'down';
    }

    if (dx !== 0 || dy !== 0) {
      const length = Math.hypot(dx, dy);
      const speed = 190;
      const nextX = this.state.player.x + (dx / length) * speed * (delta / 1000);
      const nextY = this.state.player.y + (dy / length) * speed * (delta / 1000);
      this.state = movePlayer(this.state, nextX, nextY, facing);
      this.updatePlayerView();
      this.cameras.main.centerOn(this.state.player.x, this.state.player.y);
    }

    this.updateTarget();

    if (Phaser.Input.Keyboard.JustDown(this.keys.J)) this.tryCast('sword', time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.K)) this.tryCast('fireball', time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.L)) this.tryCast('woodbind', time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE)) this.applyAction(() => meditate(this.state as GameState));
    if (Phaser.Input.Keyboard.JustDown(this.keys.F)) this.applyAction(() => searchArea(this.state as GameState));
    if (Phaser.Input.Keyboard.JustDown(this.keys.B)) this.applyAction(() => breakthrough(this.state as GameState));
    if (Phaser.Input.Keyboard.JustDown(this.keys.R)) this.applyAction(() => refinePill(this.state as GameState));
    if (Phaser.Input.Keyboard.JustDown(this.keys.Q)) this.applyAction(() => usePill(this.state as GameState));

    if (time - this.lastHudAt > 160) {
      this.refreshHud(time);
      this.lastHudAt = time;
    }
  }

  private startGame(profile: CharacterProfile): void {
    this.state = createInitialState(profile);
    this.drawWorld();
    this.refreshHud(0);
  }

  private drawCreationBackdrop(): void {
    this.mapLayer?.destroy();
    this.actorLayer?.destroy();
    this.mapLayer = this.add.container(0, 0);
    const graphics = this.add.graphics();
    graphics.fillStyle(0x121815, 1).fillRect(0, 0, 1320, 760);
    graphics.fillStyle(0x1f3328, 1).fillRoundedRect(130, 120, 1060, 520, 24);
    graphics.lineStyle(2, 0x9fc58a, 0.28).strokeRoundedRect(130, 120, 1060, 520, 24);
    graphics.fillStyle(0x334d38, 0.38);
    for (let i = 0; i < 80; i += 1) {
      graphics.fillCircle(Phaser.Math.Between(170, 1150), Phaser.Math.Between(150, 610), Phaser.Math.Between(2, 7));
    }
    this.mapLayer.add(graphics);
  }

  private drawWorld(): void {
    this.mapLayer?.destroy();
    this.actorLayer?.destroy();
    this.mapLayer = this.add.container(0, 0);
    this.actorLayer = this.add.container(0, 0);

    this.drawTerrain();
    this.drawRoutes();
    this.state?.locations.forEach((location) => this.drawLocation(location));
    this.state?.entities.forEach((entity) => this.drawEntity(entity));
    this.drawPlayer();

    if (this.state) {
      this.cameras.main.centerOn(this.state.player.x, this.state.player.y);
    }
  }

  private drawTerrain(): void {
    const graphics = this.add.graphics();
    graphics.fillStyle(0x16211c, 1).fillRect(0, 0, 1320, 760);
    graphics.fillStyle(0x203629, 0.88).fillRoundedRect(76, 62, 1168, 636, 26);
    graphics.lineStyle(3, 0x3f6746, 0.6).strokeRoundedRect(76, 62, 1168, 636, 26);

    for (let i = 0; i < 95; i += 1) {
      graphics.fillStyle(i % 3 === 0 ? 0x294d35 : 0x23372b, Phaser.Math.FloatBetween(0.24, 0.48));
      graphics.fillCircle(Phaser.Math.Between(90, 1230), Phaser.Math.Between(74, 690), Phaser.Math.Between(10, 34));
    }

    this.mapLayer?.add(graphics);
  }

  private drawRoutes(): void {
    if (!this.state) return;
    const graphics = this.add.graphics();
    this.state.locations.forEach((location) => {
      location.neighbors.forEach((neighborId) => {
        const neighbor = this.state?.locations.find((item) => item.id === neighborId);
        if (!neighbor || neighbor.id < location.id) return;
        graphics.lineStyle(3, 0x607263, 0.45);
        graphics.beginPath();
        graphics.moveTo(location.x, location.y);
        graphics.lineTo(neighbor.x, neighbor.y);
        graphics.strokePath();
      });
    });
    this.mapLayer?.add(graphics);
  }

  private drawLocation(location: LocationState): void {
    if (!this.state) return;
    const current = getPlayerLocation(this.state);
    const isCurrent = current.id === location.id;
    const radius = isCurrent ? 24 : 18;

    const ring = this.add.circle(location.x, location.y, radius + 10, 0xffffff, 0);
    ring.setStrokeStyle(isCurrent ? 4 : 2, isCurrent ? 0xf0d982 : 0x8aa27f, isCurrent ? 1 : 0.58);

    const node = this.add.circle(location.x, location.y, radius, locationColors[location.kind], 1);
    node.setStrokeStyle(2, 0x101814, 0.9);
    node.setInteractive({ useHandCursor: true });
    node.on('pointerdown', () => this.applyAction(() => travel(this.state as GameState, location.id)));

    const label = this.add
      .text(location.x, location.y + 31, location.name, {
        color: '#edf4e8',
        fontFamily: 'Noto Sans SC, Microsoft YaHei, sans-serif',
        fontSize: '15px',
        stroke: '#101814',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0);

    this.mapLayer?.add([ring, node, label]);
  }

  private drawEntity(entity: WorldEntity): void {
    if (!this.state || !this.actorLayer) return;
    const position = this.getEntityPosition(entity);
    const marker = this.add.container(position.x, position.y);
    const shadow = this.add.ellipse(0, 17, 34, 13, 0x090d0a, 0.32);
    const body =
      entity.kind === 'beast'
        ? this.add.triangle(0, 0, -16, 14, 0, -18, 16, 14, 0xb15c4a, 1)
        : this.add.rectangle(0, -2, 22, 31, 0xd6a54f, 1);
    body.setStrokeStyle(2, 0x1a1511, 0.9);
    const name = this.add
      .text(0, -35, entity.name, {
        color: '#f0d7be',
        fontFamily: 'Noto Sans SC, Microsoft YaHei, sans-serif',
        fontSize: '12px',
        stroke: '#101814',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    marker.add([shadow, body, name]);
    marker.setData('entityId', entity.id);
    marker.setInteractive(new Phaser.Geom.Circle(0, 0, 28), Phaser.Geom.Circle.Contains);
    marker.on('pointerdown', () => {
      this.targetId = entity.id;
      this.refreshHud(this.time.now);
    });
    this.actorLayer.add(marker);
  }

  private drawPlayer(): void {
    if (!this.state || !this.actorLayer) return;
    const player = this.state.player;
    const container = this.add.container(player.x, player.y);
    const shadow = this.add.ellipse(0, 20, 38, 14, 0x090d0a, 0.35);
    const robe = this.add.rectangle(0, 0, 24, 36, 0x6fb6c2, 1);
    robe.setStrokeStyle(3, 0xf2f5e8, 0.9);
    const head = this.add.circle(0, -24, 11, 0xf0d8ba, 1);
    const sword = this.add.rectangle(17, -1, 5, 34, 0xd7d1ad, 1);
    const glow = this.add.circle(0, 0, 34, 0x9ee6b7, 0.13);
    const label = this.add
      .text(0, -54, `${player.name} ${getRealmLabel(player.realmIndex)}`, {
        color: '#f2f5e8',
        fontFamily: 'Noto Sans SC, Microsoft YaHei, sans-serif',
        fontSize: '13px',
        stroke: '#101814',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    container.add([shadow, glow, robe, head, sword, label]);
    this.playerBody = container;
    this.actorLayer.add(container);
    this.tweens.add({ targets: glow, alpha: 0.3, scale: 1.18, yoyo: true, repeat: -1, duration: 900 });
  }

  private updatePlayerView(): void {
    if (!this.state || !this.playerBody) return;
    this.playerBody.setPosition(this.state.player.x, this.state.player.y);
  }

  private tryCast(skillId: SkillId, now: number): void {
    if (!this.state) return;
    const skill = skills.find((item) => item.id === skillId);
    const target = this.getNearestTarget(skill?.range ?? 80);
    if (!target || !skill) {
      this.flashText(this.state.player.x, this.state.player.y - 58, '无目标', '#cfd8cb');
      return;
    }

    const before = this.state.entities.length;
    const result = castSkill(this.state, target.id, skillId, now);
    this.state = result.state;
    this.playSkillFx(skillId, target);
    if (this.state.entities.length < before) {
      this.targetId = undefined;
    }
    this.drawWorld();
    this.refreshHud(now);
  }

  private playSkillFx(skillId: SkillId, target: WorldEntity): void {
    if (!this.state) return;
    const start = { x: this.state.player.x, y: this.state.player.y };
    const end = this.getEntityPosition(target);

    if (skillId === 'sword') {
      const slash = this.add.arc(end.x, end.y, 42, 205, 330, false, 0xe8f2d6, 0.92);
      slash.setStrokeStyle(6, 0xe8f2d6, 0.9);
      this.tweens.add({ targets: slash, alpha: 0, scale: 1.35, duration: 210, onComplete: () => slash.destroy() });
    }

    if (skillId === 'fireball') {
      const orb = this.add.circle(start.x, start.y, 12, 0xe16a3c, 1);
      const halo = this.add.circle(start.x, start.y, 22, 0xf1c15d, 0.22);
      this.tweens.add({
        targets: [orb, halo],
        x: end.x,
        y: end.y,
        duration: 230,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          orb.destroy();
          halo.destroy();
          this.burst(end.x, end.y, 0xe16a3c);
        },
      });
    }

    if (skillId === 'woodbind') {
      for (let i = 0; i < 5; i += 1) {
        const vine = this.add.rectangle(end.x - 28 + i * 14, end.y + 28, 5, 48, 0x78a85f, 0.92);
        vine.setRotation(Phaser.Math.DegToRad(-18 + i * 9));
        this.tweens.add({ targets: vine, y: end.y - 4, alpha: 0, duration: 420, delay: i * 28, onComplete: () => vine.destroy() });
      }
    }

    this.cameras.main.shake(90, 0.004);
  }

  private burst(x: number, y: number, color: number): void {
    for (let i = 0; i < 10; i += 1) {
      const dot = this.add.circle(x, y, Phaser.Math.Between(3, 6), color, 0.9);
      this.tweens.add({
        targets: dot,
        x: x + Phaser.Math.Between(-46, 46),
        y: y + Phaser.Math.Between(-34, 34),
        alpha: 0,
        duration: 320,
        onComplete: () => dot.destroy(),
      });
    }
  }

  private updateTarget(): void {
    if (!this.state) return;
    if (this.targetId && this.state.entities.some((entity) => entity.id === this.targetId)) return;
    this.targetId = this.getNearestTarget(240)?.id;
  }

  private getNearestTarget(range: number): WorldEntity | undefined {
    if (!this.state) return undefined;
    const player = this.state.player;
    let nearest: { entity: WorldEntity; distance: number } | undefined;
    this.state.entities.forEach((entity) => {
      const position = this.getEntityPosition(entity);
      const distance = Math.hypot(position.x - player.x, position.y - player.y);
      if (distance <= range && (!nearest || distance < nearest.distance)) {
        nearest = { entity, distance };
      }
    });
    return nearest?.entity;
  }

  private getEntityPosition(entity: WorldEntity): EntityPosition {
    const location = this.state?.locations.find((item) => item.id === entity.locationId);
    const index = this.state?.entities.filter((item) => item.locationId === entity.locationId).findIndex((item) => item.id === entity.id) ?? 0;
    const angle = -Math.PI / 2 + index * 1.35;
    const radius = entity.kind === 'beast' ? 72 : 96;
    return {
      x: (location?.x ?? 0) + Math.cos(angle) * radius,
      y: (location?.y ?? 0) + Math.sin(angle) * radius,
    };
  }

  private refreshCreator(): void {
    renderCharacterCreator({
      profile: this.draft,
      onNameChange: (name) => {
        this.draft = { ...this.draft, name };
      },
      onRoll: () => {
        this.draft = rollCharacter(this.draft.name);
        this.refreshCreator();
      },
      onStart: () => this.startGame(this.draft),
    });
  }

  private refreshHud(now: number): void {
    if (!this.state) return;
    renderHud({
      state: this.state,
      realms,
      skills,
      now,
      targetId: this.targetId,
      onMeditate: () => this.applyAction(() => meditate(this.state as GameState)),
      onSearch: () => this.applyAction(() => searchArea(this.state as GameState)),
      onBreakthrough: () => this.applyAction(() => breakthrough(this.state as GameState)),
      onRefine: () => this.applyAction(() => refinePill(this.state as GameState)),
      onUsePill: () => this.applyAction(() => usePill(this.state as GameState)),
      onSkill: (id) => this.tryCast(id, this.time.now),
      onTravel: (id) => this.applyAction(() => travel(this.state as GameState, id)),
    });
  }

  private applyAction(action: () => { state: GameState }): void {
    this.state = action().state;
    this.drawWorld();
    this.refreshHud(this.time.now);
  }

  private flashText(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x, y, text, {
        color,
        fontFamily: 'Noto Sans SC, Microsoft YaHei, sans-serif',
        fontSize: '14px',
        stroke: '#101814',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: label, y: y - 32, alpha: 0, duration: 520, onComplete: () => label.destroy() });
  }
}
