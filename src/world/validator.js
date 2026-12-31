import { ROOM_WALL_T } from '../config.js';

const OPPOSITE = { N: 'S', S: 'N', W: 'E', E: 'W' };

function doorWorldPos(room, door) {
  const off = door.offset ?? 0;
  const fo = door.floorOffset ?? 0;
  const hw = room.w * 0.5;
  const hl = room.l * 0.5;
  const y = room.cy + fo;
  if (door.side === 'N') return { x: room.cx + off, y, z: room.cz - hl - ROOM_WALL_T };
  if (door.side === 'S') return { x: room.cx + off, y, z: room.cz + hl + ROOM_WALL_T };
  if (door.side === 'W') return { x: room.cx - hw - ROOM_WALL_T, y, z: room.cz + off };
  return { x: room.cx + hw + ROOM_WALL_T, y, z: room.cz + off };
}

/**
 * Проверяет корректность карты комнат:
 *  1. Нет пересечений AABB между комнатами
 *  2. Все двери имеют парную дверь в целевой комнате и совпадают по координатам/размеру
 *  3. Все комнаты достижимы из стартовой (BFS)
 */
export function validateWorld(rooms, startId = 'R001') {
  const errors = [];
  const warnings = [];
  const byId = new Map();

  for (const r of rooms) {
    if (byId.has(r.id)) errors.push(`Дублируется ID комнаты: ${r.id}`);
    byId.set(r.id, r);
  }

  // 1. Проверка пересечений внутренних объёмов комнат
  for (let i = 0; i < rooms.length; i++) {
    const a = rooms[i];
    const ax0 = a.cx - a.w * 0.5, ax1 = a.cx + a.w * 0.5;
    const az0 = a.cz - a.l * 0.5, az1 = a.cz + a.l * 0.5;
    const ay0 = a.cy - 2.6, ay1 = a.cy + a.h; // учитываем возможные чаши бассейнов снизу

    for (let j = i + 1; j < rooms.length; j++) {
      const b = rooms[j];
      const bx0 = b.cx - b.w * 0.5, bx1 = b.cx + b.w * 0.5;
      const bz0 = b.cz - b.l * 0.5, bz1 = b.cz + b.l * 0.5;
      const by0 = b.cy - 2.6, by1 = b.cy + b.h;

      const ox = Math.min(ax1, bx1) - Math.max(ax0, bx0);
      const oz = Math.min(az1, bz1) - Math.max(az0, bz0);
      const oy = Math.min(ay1, by1) - Math.max(ay0, by0);
      if (ox > 0.01 && oz > 0.01 && oy > 0.01) {
        errors.push(`Пересечение комнат ${a.id} и ${b.id} (${ox.toFixed(2)}×${oy.toFixed(2)}×${oz.toFixed(2)}м)`);
      }
    }
  }

  // 2. Проверка совпадения дверей
  const adjacency = new Map();
  for (const r of rooms) adjacency.set(r.id, new Set());

  for (const r of rooms) {
    if (!r.doors || r.doors.length === 0) {
      warnings.push(`У комнаты ${r.id} нет дверей`);
      continue;
    }
    for (const d of r.doors) {
      const t = byId.get(d.target);
      if (!t) {
        errors.push(`${r.id}.${d.side}: несуществующая цель ${d.target}`);
        continue;
      }
      adjacency.get(r.id).add(t.id);

      const expectedSide = d.targetSide || OPPOSITE[d.side];
      const back = (t.doors || []).find((bd) => bd.target === r.id && bd.side === expectedSide);
      if (!back) {
        errors.push(`${r.id}.${d.side} → ${t.id}: отсутствует встречная дверь на стороне ${expectedSide}`);
        continue;
      }

      const p1 = doorWorldPos(r, d);
      const p2 = doorWorldPos(t, back);
      const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y, p1.z - p2.z);
      if (dist > 0.08) {
        errors.push(
          `Дверь ${r.id}.${d.side} не совпадает с ${t.id}.${back.side}: ` +
          `расхождение ${dist.toFixed(2)}м (${p1.x.toFixed(2)},${p1.y.toFixed(2)},${p1.z.toFixed(2)} vs ${p2.x.toFixed(2)},${p2.y.toFixed(2)},${p2.z.toFixed(2)})`
        );
      }
      if (Math.abs((d.width ?? 2) - (back.width ?? 2)) > 0.05 || Math.abs((d.height ?? 2.6) - (back.height ?? 2.6)) > 0.05) {
        warnings.push(`Разные размеры двери между ${r.id}.${d.side} и ${t.id}.${back.side}`);
      }
    }
  }

  // 3. Проверка достижимости (BFS из стартовой комнаты)
  const visited = new Set();
  if (byId.has(startId)) {
    const q = [startId];
    visited.add(startId);
    while (q.length) {
      const cur = q.shift();
      for (const nxt of adjacency.get(cur) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          q.push(nxt);
        }
      }
    }
  } else {
    errors.push(`Стартовая комната ${startId} не найдена`);
  }

  for (const r of rooms) {
    if (!visited.has(r.id)) {
      errors.push(`Недостижимая комната: ${r.id} (${r.name})`);
    }
  }

  return {
    ok: errors.length === 0,
    roomCount: rooms.length,
    reachableCount: visited.size,
    errors,
    warnings,
    adjacency,
  };
}
