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

    // Повторно используемые векторы (без аллокаций в кадре)
    this._box = new THREE.Box3();
    this._seg = new THREE.Line3();
    this._triPoint = new THREE.Vector3();
    this._capPoint = new THREE.Vector3();
    this._delta = new THREE.Vector3();
    this._ray = new THREE.Ray();
  }

  /**
   * Разрешает столкновения вертикальной капсулы (footPos .. footPos + height).
   * Возвращает { hitGround, groundY }.
   */
  resolveCapsule(footPos, height, radius = PLAYER.radius, stepAllowance = PLAYER.stepHeight) {
    const r = radius;
    const segBottom = this._seg.start;
    const segTop = this._seg.end;
    const delta = this._delta;
    let hitGround = false;

    for (let iter = 0; iter < 3; iter++) {
      segBottom.set(footPos.x, footPos.y + r, footPos.z);
      segTop.set(footPos.x, footPos.y + Math.max(r + 0.05, height - r), footPos.z);

      this._box.makeEmpty();
      this._box.expandByPoint(segBottom);
      this._box.expandByPoint(segTop);
      this._box.min.addScalar(-r);
      this._box.max.addScalar(r);

      let pushed = false;

      this.bvh.shapecast({
        intersectsBounds: (box) => box.intersectsBox(this._box),
        intersectsTriangle: (tri) => {
          const dist = tri.closestPointToSegment(this._seg, this._triPoint, this._capPoint);
          if (dist < r) {
            const depth = r - dist;
            delta.subVectors(this._capPoint, this._triPoint);
            const len = delta.length();
            if (len > 1e-6) {
              delta.multiplyScalar(1 / len);
            } else {
              tri.getNormal(delta);
            }

            // Плавный шаг на ступени без стопора
            const triY = this._triPoint.y;
            const isSteppable =
              triY > footPos.y - 0.02 &&
              triY <= footPos.y + stepAllowance &&
              Math.abs(delta.y) < 0.7;

            if (isSteppable && iter === 0) {
              const lift = triY - footPos.y + 0.015;
              if (lift > 0 && lift <= stepAllowance) {
                footPos.y += lift;
                hitGround = true;
                pushed = true;
                return false;
              }
            }

            footPos.addScaledVector(delta, depth);
            if (delta.y > 0.55) hitGround = true;
            pushed = true;
          }
          return false;
        },
      });

      if (!pushed) break;
    }

    // Страховочная граница карты (невозможно выпасть наружу)
    const maxX = HALL.width * 0.5 - r - 0.02;
    const maxZ = HALL.length * 0.5 - r - 0.02;
    footPos.x = THREE.MathUtils.clamp(footPos.x, -maxX, maxX);
    footPos.z = THREE.MathUtils.clamp(footPos.z, -maxZ, maxZ);
    if (footPos.y < -2.0) footPos.y = HALL.poolFloorY;

    return { hitGround };
  }

  /** Проверка свободного места над головой (нельзя встать под низким потолком) */
  canStand(footPos, radius = PLAYER.radius * 0.85) {
    this._ray.origin.set(footPos.x, footPos.y + PLAYER.crouchHeight * 0.6, footPos.z);
    this._ray.direction.set(0, 1, 0);
    const hit = this.bvh.raycastFirst(this._ray, THREE.DoubleSide, 0, PLAYER.standHeight - PLAYER.crouchHeight * 0.6 + 0.08);
    if (hit) return false;

    // Также проверяем плечи/края круга
    const offsets = [[radius, 0], [-radius, 0], [0, radius], [0, -radius]];
    for (const [ox, oz] of offsets) {
      this._ray.origin.set(footPos.x + ox, footPos.y + PLAYER.crouchHeight * 0.7, footPos.z + oz);
      const h2 = this.bvh.raycastFirst(this._ray, THREE.DoubleSide, 0, PLAYER.standHeight - PLAYER.crouchHeight * 0.7 + 0.04);
      if (h2) return false;
    }
    return true;
  }

  /** Возвращает глубину воды в точке (x, z) под ногами (0 = сухо) */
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
