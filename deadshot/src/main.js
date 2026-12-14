import * as THREE from '../vendor/three/three.module.js';
import { Profile } from './engine/profile.js';
import { GameAudio } from './engine/audio.js';
import { Input } from './engine/input.js';
import { HUD } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { Showroom } from './ui/showroom.js';
import { Match } from './game/match.js';
import { MODES, MODE_ORDER } from './config/modes.js';
import { MAP_ORDER } from './config/maps.js';

const params = new URLSearchParams(location.search);

class App {
  constructor() {
    this.profile = new Profile();
    this.audio = new GameAudio(this.profile);
    this.input = new Input(window, () => this.profile.settings.keybinds);
    this.noLock = params.has('nolock');

    this.renderer = new THREE.WebGLRenderer({ antialias: this.profile.settings.graphics !== 'low', powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.id = 'game-canvas';
    document.getElementById('app').prepend(this.canvas);

    this.showroom = new Showroom();
    this.hud = new HUD(document.getElementById('hud'), this);
    this.menu = new Menu(document.getElementById('menu'), this);
    this.match = null;
    this.lastOpts = null;

    this.applySettings();
    this.onResize();
    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('pointerlockchange', () => this.onPointerLock());
    const unlockAudio = () => this.audio.ensure();
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);

    // drag the showroom model
    let dragX = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.match) {
        dragX = e.clientX;
        this.showroom.dragging = true;
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (dragX !== null) {
        this.showroom.drag(e.clientX - dragX);
        dragX = e.clientX;
      }
    });
    window.addEventListener('pointerup', () => {
      dragX = null;
      this.showroom.dragging = false;
    });
    this.canvas.addEventListener('click', () => {
      if (this.match && !this.match.ended && this.match.player.alive && !document.pointerLockElement) this.lockPointer();
    });

    document.getElementById('boot').remove();
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    window.__app = this;
  }

  applySettings() {
    const s = this.profile.settings;
    const pr = Math.min(window.devicePixelRatio || 1, 2) * s.resolutionScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = s.graphics !== 'low';
    this.audio.applyVolume();
    this.hud.applyCrosshairStyle();
    this.onResize();
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.showroom.resize(w / h);
    if (this.match) this.match.resize(w, h);
  }

  lockPointer() {
    this.audio.ensure();
    if (this.noLock) {
      this.onLocked();
      return;
    }
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) {
        p.catch(() => {
          const p2 = this.canvas.requestPointerLock();
          if (p2 && p2.catch) p2.catch(() => {});
        });
      }
    } catch {
      this.canvas.requestPointerLock();
    }
  }

  onLocked() {
    if (!this.match) return;
    this.match.paused = false;
    this.hud.hidePause();
    this.input.clear();
  }

  onPointerLock() {
    if (document.pointerLockElement) {
      this.onLocked();
      return;
    }
    const m = this.match;
    if (m && !m.ended && m.player.alive && !this.leaving) {
      m.paused = true;
      this.hud.closeChat();
      this.hud.showPause('pause');
    }
  }

  quickPlay(modeId = null) {
    const bans = this.profile.data.bans;
    const modes = MODE_ORDER.filter((m) => !bans.modes.includes(m));
    const maps = MAP_ORDER.filter((m) => !bans.maps.includes(m));
    const mode = modeId || modes[Math.floor(Math.random() * modes.length)] || 'ffa';
    const map = maps[Math.floor(Math.random() * maps.length)] || 'factory';
    this.startMatch({ mapId: map, modeId: mode, timeLimit: 10, botCount: MODES[mode].players - 1, difficulty: 'normal', mutators: {}, quick: true });
  }

  startMatch(opts) {
    this.lastOpts = opts;
    this.audio.ensure();
    this.menu.closeModal();
    this.menu.showLoading(opts.mapId, opts.modeId);
    // let the loading screen paint before the heavy build
    setTimeout(() => {
      if (this.match) this.disposeMatch();
      try {
        this.match = new Match(this, opts);
      } catch (err) {
        console.error(err);
        this.menu.hideLoading();
        this.menu.toast('Failed to start match.');
        return;
      }
      this.match.resize(window.innerWidth, window.innerHeight);
      // compile shaders now so the first frames don't hitch
      this.renderer.compile(this.match.scene, this.match.camera);
      this.menu.hideLoading();
      this.menu.hide();
      this.match.paused = !this.noLock;
      if (this.noLock) this.onLocked();
      else this.hud.showPause('start');
    }, 60);
  }

  resumeMatch() {
    if (this.match && this.match.player.alive) this.lockPointer();
    else if (this.match) this.hud.hidePause();
  }

  disposeMatch() {
    if (!this.match) return;
    this.match.dispose();
    this.match = null;
    this.renderer.renderLists.dispose();
  }

  leaveMatch() {
    this.leaving = true;
    if (document.pointerLockElement) document.exitPointerLock();
    this.disposeMatch();
    this.hud.hideAll();
    this.menu.hideEnd();
    this.menu.show();
    this.leaving = false;
  }

  playAgain() {
    const o = this.lastOpts;
    this.hud.hideAll();
    if (o && o.quick) {
      this.quickPlay(null);
      return;
    }
    this.startMatch(o);
  }

  onMatchEnd(match, data) {
    setTimeout(() => {
      if (this.match === match) this.menu.showEnd(match, data);
    }, 1800);
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const m = this.match;
    const input = this.input;
    if (m) {
      const locked = !!document.pointerLockElement || this.noLock;
      if (!m.ended) {
        if (locked && !m.chatOpen && input.pressed('chat')) this.hud.openChat();
        else if (locked && input.pressed('pause') && !this.noLock) document.exitPointerLock();
        if (!m.player.alive && input.pressed('jump')) this.hud.tryRespawn();
      }
      m.update(dt);
      m.render();
    } else if (this.menu.visible) {
      this.showroom.update(dt);
      this.showroom.render(this.renderer);
    }
    input.endFrame();
    requestAnimationFrame((t) => this.loop(t));
  }
}

new App();
