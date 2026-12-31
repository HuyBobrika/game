import * as THREE from 'three';
import { ROOM_MODULES } from './modules/index.js';
import { RoomBuildContext } from './modules/helpers.js';
import { validateWorld } from './validator.js';

export class World {
  constructor(roomDefs, materials, shadowsEnabled = true) {
    this.roomDefs = roomDefs;
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.name = 'world-root';

    this.validation = validateWorld(roomDefs, roomDefs[0]?.id || 'R001');
    this.adjacency = this.validation.adjacency;

    this.roomEntries = new Map(); // id -> { def, group, lights, waterAreas, wetFloorSlabs, disposables }
    this.allColliderGeos = [];
    this.allWaterAreas = [];
    this.allWetFloorSlabs = [];
    this.currentRoomId = roomDefs[0]?.id || 'R001';
    this.visibleRoomIds = new Set();

    for (const def of roomDefs) {
      const builder = ROOM_MODULES[def.module];
      if (!builder) {
        throw new Error(`Неизвестный модуль комнаты "${def.module}" для ${def.id}`);
      }
      const ctx = new RoomBuildContext(def, materials, shadowsEnabled);
      builder(ctx);
      const built = ctx.finalize();

      this.group.add(built.group);
      this.allColliderGeos.push(...built.colliderGeometries);
      this.allWaterAreas.push(...built.waterAreas);
      this.allWetFloorSlabs.push(...built.wetFloorSlabs);

      this.roomEntries.set(def.id, {
        def,
        group: built.group,
        lights: built.lights,
        waterAreas: built.waterAreas,
        wetFloorSlabs: built.wetFloorSlabs,
        disposables: built.disposables,
      });
    }

    this.updateVisibility(this.currentRoomId, 2);
  }

  /** Находит комнату по координатам игрока (с приоритетом ближайшего этажа/пола) */
  findRoomAt(pos, fallbackId = this.currentRoomId) {
    let best = null;
    let bestScore = Infinity;

    for (const entry of this.roomEntries.values()) {
      const d = entry.def;
      const hw = d.w * 0.5 + 0.25;
      const hl = d.l * 0.5 + 0.25;
      const insideXZ = Math.abs(pos.x - d.cx) <= hw && Math.abs(pos.z - d.cz) <= hl;
      const insideY = pos.y >= d.cy - 2.6 && pos.y <= d.cy + d.h + 0.6;
      if (insideXZ && insideY) {
        const score = Math.abs(pos.y - d.cy);
        if (score < bestScore) {
          bestScore = score;
          best = d.id;
        }
      }
    }
    return best || fallbackId;
  }

  /** Куллинг: оставляем видимыми только текущую комнату и соседей в радиусе depth */
  updateVisibility(centerRoomId, depth = 2) {
    this.currentRoomId = centerRoomId;
    const vis = new Set([centerRoomId]);
    let frontier = [centerRoomId];

    for (let step = 0; step < depth; step++) {
      const next = [];
      for (const id of frontier) {
        for (const nb of this.adjacency.get(id) || []) {
          if (!vis.has(nb)) {
            vis.add(nb);
            next.push(nb);
          }
        }
      }
      frontier = next;
    }

    this.visibleRoomIds = vis;
    for (const [id, entry] of this.roomEntries) {
      entry.group.visible = vis.has(id);
    }
    return vis;
  }

  getRoomDef(id) {
    return this.roomEntries.get(id)?.def || null;
  }

  getRoomList() {
    return this.roomDefs.map((r) => ({ id: r.id, name: r.name, floor: r.floor }));
  }

  /** Возвращает точку телепорта для режима ?debug=1 */
  getTeleportPoint(id) {
    const def = this.getRoomDef(id);
    if (!def) return null;
    if (def.spawn) return { ...def.spawn };
    // Ставим игрока на сухой край рядом с первой дверью или в безопасный центр
    const d0 = def.doors?.[0];
    if (d0) {
      const off = d0.offset ?? 0;
      const fo = d0.floorOffset ?? 0;
      const inset = 1.6;
      if (d0.side === 'N') return { x: def.cx + off, y: def.cy + fo, z: def.cz - def.l * 0.5 + inset, yaw: Math.PI };
      if (d0.side === 'S') return { x: def.cx + off, y: def.cy + fo, z: def.cz + def.l * 0.5 - inset, yaw: 0 };
      if (d0.side === 'W') return { x: def.cx - def.w * 0.5 + inset, y: def.cy + fo, z: def.cz + off, yaw: -Math.PI / 2 };
      return { x: def.cx + def.w * 0.5 - inset, y: def.cy + fo, z: def.cz + off, yaw: Math.PI / 2 };
    }
    return { x: def.cx, y: def.cy, z: def.cz, yaw: 0 };
  }

  /** Глубина воды под точкой (x, z, footY) среди всех видимых комнат */
  getWaterInfoAt(x, z, footY) {
    let bestDepth = 0;
    let bestSurfaceY = null;

    for (const id of this.visibleRoomIds) {
      const entry = this.roomEntries.get(id);
      if (!entry) continue;
      for (const wa of entry.waterAreas) {
        if (x >= wa.x0 && x <= wa.x1 && z >= wa.z0 && z <= wa.z1) {
          // Проверяем, что мы именно внутри этой водной чаши по высоте
          if (footY >= wa.floorY - 0.5 && footY <= wa.waterY + 1.0) {
            const depth = wa.waterY - footY;
            if (depth > bestDepth) {
              bestDepth = depth;
              bestSurfaceY = wa.waterY;
            }
          }
        }
      }
    }
    return { depth: bestDepth, waterY: bestSurfaceY };
  }

  /** Уровень воды над головой (для подводного тумана) */
  getWaterSurfaceAboveCamera(camPos) {
    for (const id of this.visibleRoomIds) {
      const entry = this.roomEntries.get(id);
      if (!entry) continue;
      for (const wa of entry.waterAreas) {
        if (camPos.x >= wa.x0 && camPos.x <= wa.x1 && camPos.z >= wa.z0 && camPos.z <= wa.z1) {
          if (camPos.y < wa.waterY && camPos.y > wa.floorY - 0.3) {
            return wa.waterY;
          }
        }
      }
    }
    return null;
  }

  dispose() {
    for (const entry of this.roomEntries.values()) {
      for (const d of entry.disposables) d.dispose();
    }
    this.roomEntries.clear();
  }
}
