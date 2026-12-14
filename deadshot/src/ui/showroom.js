// 3D backdrop for the menus: the soldier with the selected class, or a weapon
// close-up in the locker.

import * as THREE from '../../vendor/three/three.module.js';
import { CharacterModel, buildWeapon } from '../engine/models.js';
import { GeoBuilder, litMaterial, matrixFrom } from '../engine/geo.js';

export class Showroom {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x151a22);
    this.scene.fog = new THREE.Fog(0x151a22, 12, 34);
    this.camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 100);
    this.scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x2a2a30, 1.4));
    const key = new THREE.DirectionalLight(0xffe2b8, 2.6);
    key.position.set(3, 6, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 4;
    key.shadow.camera.bottom = -4;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x4aa8ff, 2.2);
    rim.position.set(-4, 3, -4);
    this.scene.add(rim);
    const warm = new THREE.PointLight(0xffa640, 8, 8);
    warm.position.set(2.5, 1, 1.5);
    this.scene.add(warm);

    // low-poly stage
    const g = new GeoBuilder();
    g.addGeometry(new THREE.CylinderGeometry(1.6, 1.8, 0.3, 8), matrixFrom(0, -0.15, 0), 0x2b313c, 0.06);
    g.addGeometry(new THREE.CylinderGeometry(1.66, 1.66, 0.04, 8), matrixFrom(0, 0.01, 0), 0xffb52e, 0);
    g.addGeometry(new THREE.CylinderGeometry(1.55, 1.55, 0.05, 8), matrixFrom(0, 0.02, 0), 0x333a47, 0.03);
    g.addBox(-40, -0.4, -40, 40, -0.3, 40, 0x1a1f28, 0.02);
    const crate = (x, z, s, c, ry) => g.addGeometry(new THREE.BoxGeometry(s, s, s), matrixFrom(x, s / 2 - 0.3, z, 0, ry, 0), c, 0.08);
    crate(-3.5, -2.5, 1.2, 0x8a6a42, 0.3);
    crate(-3.4, -2.4, 0.8, 0x7a5a36, 0.9);
    crate(3.8, -3.2, 1.4, 0x3d4a5c, -0.4);
    crate(5.2, -1.2, 1.0, 0x8a6a42, 0.2);
    g.addGeometry(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 10), matrixFrom(4.5, 0.25, -2.2), 0xc93f2f, 0.05);
    g.addGeometry(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 10), matrixFrom(-5, 0.25, -1), 0x2f6fb0, 0.05);
    for (let i = 0; i < 9; i++) {
      const x = -12 + i * 3;
      g.addBox(x, -0.3, -9, x + 2.6, 5 + (i % 3), -8, 0x232a35, 0.05);
    }
    const stage = g.build(litMaterial());
    stage.receiveShadow = true;
    stage.castShadow = true;
    this.scene.add(stage);

    this.character = new CharacterModel(0x3d8bff, 'ar');
    this.character.root.rotation.y = Math.PI - 0.5;
    this.scene.add(this.character.root);

    this.weaponHolder = new THREE.Group();
    this.weaponHolder.position.set(0, 1.3, 0);
    this.scene.add(this.weaponHolder);
    this.mode = 'character';
    this.t = 0;
    this.spin = 0;
    this.dragging = false;
    this.focus = new THREE.Vector3();
  }

  setClass(weaponId, item) {
    this.character.setWeapon(weaponId, item && item.weapon === weaponId ? item : null);
    this.character.root.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    if (this.weapon) this.weaponHolder.remove(this.weapon);
    this.weapon = buildWeapon(weaponId, item);
    this.weapon.scale.setScalar(weaponId === 'sniper' ? 1.9 : 2.3);
    this.weaponHolder.add(this.weapon);
  }

  setMode(mode) {
    this.mode = mode;
    this.character.root.visible = mode === 'character';
    this.weaponHolder.visible = mode === 'weapon';
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  update(dt) {
    this.t += dt;
    const narrow = this.camera.aspect < 1.1;
    if (this.mode === 'character') {
      this.character.update(dt, { speed: 0, onGround: true, crouch: 0, slide: false, pitch: 0.06 + Math.sin(this.t * 1.3) * 0.02, dead: false });
      this.character.torso.position.y = Math.sin(this.t * 2) * 0.008;
      if (!this.dragging) this.spin += (0 - this.spin) * (1 - Math.exp(-dt * 1.5));
      this.character.root.rotation.y = Math.PI - 0.55 + this.spin + Math.sin(this.t * 0.5) * 0.08;
      this.focus.set(narrow ? 0 : -1.25, narrow ? 1.25 : 1.05, 0);
      this.camera.position.set(this.focus.x, 1.55, narrow ? 7.2 : 5.6);
    } else {
      if (!this.dragging) this.spin += dt * 0.45;
      this.weaponHolder.rotation.set(0.12, this.spin + Math.PI / 2, Math.sin(this.t * 0.8) * 0.06);
      this.focus.set(narrow ? 0 : -0.9, 1.3, 0);
      this.camera.position.set(this.focus.x, 1.55, narrow ? 5.6 : 4.2);
    }
    this.camera.lookAt(this.focus);
  }

  drag(dx) {
    this.spin += dx * 0.01;
  }

  render(renderer) {
    renderer.clear();
    renderer.render(this.scene, this.camera);
  }
}
