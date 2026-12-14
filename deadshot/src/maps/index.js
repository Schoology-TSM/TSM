import { World } from '../engine/physics.js';
import { NavGrid } from '../engine/nav.js';
import { MapKit } from './kit.js';
import { MAPS } from '../config/maps.js';
import factory from './factory.js';
import refinery from './refinery.js';
import snowfall from './snowfall.js';
import forest from './forest.js';
import vineyard from './vineyard.js';
import neotokyo from './neotokyo.js';

export const MAP_DEFS = { factory, refinery, snowfall, forest, vineyard, neotokyo };

function seedOf(id) {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

export function loadMap(id, scene, quality = 'high') {
  const def = MAP_DEFS[id] || factory;
  const world = new World({ bounds: def.bounds, heightAt: def.heightAt || null, ceiling: def.ceiling ?? Infinity });
  const kit = new MapKit(world, seedOf(id));
  def.build(kit);
  const group = kit.finish(scene, { quality });
  const nav = new NavGrid(world);

  const snap = (p) => {
    if (nav.isWalkable(p.x, p.z)) return;
    const i = nav.nearestWalkable(p.x, p.z, 10);
    if (i >= 0) {
      const c = nav.center(i);
      p.x = c.x;
      p.z = c.z;
    }
  };
  kit.spawns.forEach(snap);

  return {
    id,
    meta: MAPS[id],
    world,
    nav,
    group,
    spawns: kit.spawns,
    domPoints: kit.domPoints,
    hardpoints: kit.hardpoints,
    env: { ...def.env, weather: MAPS[id].weather },
    surface: def.surface || kit.surface || 'hard',
  };
}
