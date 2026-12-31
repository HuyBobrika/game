import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALL, PLAYER } from '../config.js';

export class WorldCollider {
  constructor(colliderGeometries) {
    this.merged = mergeGeometries(colliderGeometries, false);
    for (const g of colliderGeometries) g.dispose();
    if (!this.merged) {
      throw new Error('Не удалось объединить геометрию столкновений');
    }
    this.bvh = new MeshBVH(this.merged, { maxLeafTris: 8 });
    this.grounded = true;

    this._box = new THREE.Box3();
    this._seg = new THREE.Line3();
    this._triPoint = new THREE.Vector3();
    this._capPoint = new THREE.Vector3();
    this._triNormal = new THREE.Vector3();
    this._ray = new THREE.Ray();
  }

  /**
   * Выталкивание капсулы строго по XZ и ТОЛЬКО от препятствий выше stepHeight.
   * Нижняя точка сферы капсулы находится на уровне (pos.y + stepHeight), поэтому:
   *  - швы плит пола, бортики, стенки канала (0.34 м) и ступени (0.26 м) НИКОГДА не отталкивают;
   *  - стены зала, колонны, стенки глубоких бассейнов, перила и лестницы остаются твёрдыми;
   *  - компонента скорости внутрь стены обнуляется (гладкое скольжение без отскока).
   */
  _resolveWalls(pos, velocity, height, radius, stepHeight) {
    const r = radius;
    const minWallY = pos.y + stepHeight;
    const startY = minWallY + r;
    const endY = Math.max(startY, pos.y + height - r);
    const triN = this._triNormal;

    for (let iter = 0; iter < 4; iter++) {
      this._seg.start.set(pos.x, startY, pos.z);
      this._seg.end.set(pos.x, endY, pos.z);

      this._box.makeEmpty();
      this._box.expandByPoint(this._seg.start);
      this._box.expandByPoint(this._seg.end);
      this._box.min.addScalar(-r);
      this._box.max.addScalar(r);

      let pushed = false;

      this.bvh.shapecast({
        intersectsBounds: (box) => box.intersectsBox(this._box),
        intersectsTriangle: (tri) => {
          // Игнорируем горизонтальные полы и потолки
          tri.getNormal(triN);
          if (Math.abs(triN.y) > 0.60) return false;

          // Игнорируем всё, что целиком ниже порога шага (ступени, бортик, канал)
          const triMaxY = Math.max(tri.a.y, tri.b.y, tri.c.y);
          if (triMaxY <= minWallY + 0.01) return false;

          const dist = tri.closestPointToSegment(this._seg, this._triPoint, this._capPoint);
          if (dist < r) {
            let nx = this._capPoint.x - this._triPoint.x;
            let nz = this._capPoint.z - this._triPoint.z;
            let hLen = Math.hypot(nx, nz);

            if (hLen < 1e-4) {
              nx = triN.x;
              nz = triN.z;
              hLen = Math.hypot(nx, nz);
              if (hLen < 1e-4) return false;
            }
            nx /= hLen;
            nz /= hLen;

            const push = r - dist;
            pos.x += nx * push;
            pos.z += nz * push;

            // Обнуляем только компоненту скорости, направленную внутрь стены
            const vn = velocity.x * nx + velocity.z * nz;
            if (vn < 0) {
              velocity.x -= nx * vn;
              velocity.z -= nz * vn;
            }
            pushed = true;
          }
          return false;
        },
      });

      if (!pushed) break;
    }
  }

  /** Поиск самого высокого проходимого пола прямо под игроком */
  _findGroundY(x, z, fromY, maxDrop) {
    const pts = [
      [0, 0],
      [0.10, 0],
      [-0.10, 0],
      [0, 0.10],
      [0, -0.10],
    ];
    let bestY = -Infinity;

    for (const [ox, oz] of pts) {
      this._ray.origin.set(x + ox, fromY, z + oz);
      this._ray.direction.set(0, -1, 0);
      const hit = this.bvh.raycastFirst(this._ray, THREE.FrontSide, 0, maxDrop);
      if (hit && hit.face && hit.face.normal.y > 0.65) {
        if (hit.point.y > bestY) bestY = hit.point.y;
      }
    }
    return bestY;
  }

  moveAndSlide(footPos, velocity, dt, height, radius = PLAYER.radius, stepHeight = PLAYER.stepHeight) {
    // 1. Горизонтальный шаг + чистое скольжение вдоль стен
    footPos.x += velocity.x * dt;
    footPos.z += velocity.z * dt;
    this._resolveWalls(footPos, velocity, height, radius, stepHeight);

    // 2. Вертикальный шаг (гравитация)
    footPos.y += velocity.y * dt;

    // 3. Поиск пола: позволяет легко подниматься на ступени (0.26 м) и выходить из канала (0.34 м)
    const probeFrom = footPos.y + stepHeight + 0.10;
    const snapDown = this.grounded ? stepHeight + 0.12 : 0.10;
    const groundY = this._findGroundY(footPos.x, footPos.z, probeFrom, stepHeight + 0.10 + snapDown);

    if (groundY > -Infinity && groundY <= footPos.y + stepHeight + 0.02) {
      if (footPos.y <= groundY + snapDown) {
        footPos.y = groundY;
        if (velocity.y < 0) velocity.y = 0;
        this.grounded = true;
      } else {
        this.grounded = false;
      }
    } else {
      this.grounded = false;
    }

    // 4. Потолок
    this._ray.origin.set(footPos.x, footPos.y + height * 0.5, footPos.z);
    this._ray.direction.set(0, 1, 0);
    const topHit = this.bvh.raycastFirst(this._ray, THREE.FrontSide, 0, height * 0.5 + 0.05);
    if (topHit) {
      const maxFootY = topHit.point.y - height - 0.01;
      if (footPos.y > maxFootY) {
        footPos.y = maxFootY;
        if (velocity.y > 0) velocity.y = 0;
      }
    }

    // 5. Жёсткая граница зала (с гашением скорости в стену)
    const maxX = HALL.width * 0.5 - radius - 0.01;
    const maxZ = HALL.length * 0.5 - radius - 0.01;
    if (footPos.x < -maxX) {
      footPos.x = -maxX;
      if (velocity.x < 0) velocity.x = 0;
    } else if (footPos.x > maxX) {
      footPos.x = maxX;
      if (velocity.x > 0) velocity.x = 0;
    }
    if (footPos.z < -maxZ) {
      footPos.z = -maxZ;
      if (velocity.z < 0) velocity.z = 0;
    } else if (footPos.z > maxZ) {
      footPos.z = maxZ;
      if (velocity.z > 0) velocity.z = 0;
    }
    if (footPos.y < -2.0) {
      footPos.y = HALL.poolFloorY;
      velocity.y = 0;
      this.grounded = true;
    }

    return { hitGround: this.grounded };
  }

  canStand(footPos, radius = PLAYER.radius * 0.85) {
    this._ray.origin.set(footPos.x, footPos.y + PLAYER.crouchHeight * 0.6, footPos.z);
    this._ray.direction.set(0, 1, 0);
    const dist = PLAYER.standHeight - PLAYER.crouchHeight * 0.6 + 0.08;
    if (this.bvh.raycastFirst(this._ray, THREE.FrontSide, 0, dist)) return false;

    const offsets = [[radius, 0], [-radius, 0], [0, radius], [0, -radius]];
    for (const [ox, oz] of offsets) {
      this._ray.origin.set(footPos.x + ox, footPos.y + PLAYER.crouchHeight * 0.7, footPos.z + oz);
      const d2 = PLAYER.standHeight - PLAYER.crouchHeight * 0.7 + 0.04;
      if (this.bvh.raycastFirst(this._ray, THREE.FrontSide, 0, d2)) return false;
    }
    return true;
  }

  getWaterDepth(x, z, footY) {
    const insidePool = HALL.pools.some(
      (p) => Math.abs(x - p.cx) <= p.w * 0.5 && Math.abs(z - p.cz) <= p.d * 0.5
    );
    const insideCanal = Math.abs(z) <= HALL.canalHalfWidth && Math.abs(x) > HALL.bridgeHalfWidth;
    if (!insidePool && !insideCanal) return 0;
    return Math.max(0, HALL.waterY - footY);
  }

  dispose() {
    this.merged.dispose();
  }
}
