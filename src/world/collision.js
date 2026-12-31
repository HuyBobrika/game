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

    this._box = new THREE.Box3();
    this._seg = new THREE.Line3();
    this._triPoint = new THREE.Vector3();
    this._capPoint = new THREE.Vector3();
    this._triNormal = new THREE.Vector3();
    this._delta = new THREE.Vector3();
    this._ray = new THREE.Ray();
  }

  /**
   * Проход A: разрешение ТОЛЬКО вертикальных/крутых стен строго по XZ.
   * Классификация по нормали самого треугольника (triNormal.y), а не по вектору угла —
   * исключает подъём по стенам и асимметричное отталкивание!
   */
  _pushHorizontal(pos, height, radius) {
    let blocked = false;
    const r = radius;
    const delta = this._delta;
    const triN = this._triNormal;

    for (let iter = 0; iter < 4; iter++) {
      // Нижний край цилиндра приподнят на 0.04 м от пола, чтобы не цепляться за швы плит
      this._seg.start.set(pos.x, pos.y + r, pos.z);
      this._seg.end.set(pos.x, pos.y + Math.max(r + 0.06, height - r), pos.z);

      this._box.makeEmpty();
      this._box.expandByPoint(this._seg.start);
      this._box.expandByPoint(this._seg.end);
      this._box.min.addScalar(-r);
      this._box.max.addScalar(r);

      let pushed = false;

      this.bvh.shapecast({
        intersectsBounds: (box) => box.intersectsBox(this._box),
        intersectsTriangle: (tri) => {
          tri.getNormal(triN);
          // Полы и потолки игнорируем — их обрабатывают отдельные проходы
          if (Math.abs(triN.y) > 0.62) return false;

          const dist = tri.closestPointToSegment(this._seg, this._triPoint, this._capPoint);
          if (dist < r) {
            // Строго горизонтальное выталкивание по XZ
            delta.set(this._capPoint.x - this._triPoint.x, 0, this._capPoint.z - this._triPoint.z);
            let hLen = delta.length();
            if (hLen < 1e-5) {
              delta.set(triN.x, 0, triN.z);
              hLen = delta.length();
              if (hLen < 1e-5) return false;
            }
            delta.multiplyScalar(1 / hLen);

            // Глубина проникновения в плоскости XZ (для гладких углов)
            const depth = r - dist;
            pos.x += delta.x * depth;
            pos.z += delta.z * depth;
            pushed = true;
            blocked = true;
          }
          return false;
        },
      });

      if (!pushed) break;
    }

    return blocked;
  }

  /** Проход вниз: ищем самый высокий проходимый пол под капсулой (центр + 4 точки опоры) */
  _findGroundY(x, z, fromY, maxDrop, radius) {
    const r = radius * 0.55;
    const pts = [
      [0, 0],
      [r, 0],
      [-r, 0],
      [0, r],
      [0, -r],
    ];
    let bestY = -Infinity;

    for (const [ox, oz] of pts) {
      this._ray.origin.set(x + ox, fromY, z + oz);
      this._ray.direction.set(0, -1, 0);
      const hit = this.bvh.raycastFirst(this._ray, THREE.FrontSide, 0, maxDrop);
      if (hit && hit.face && hit.face.normal.y > 0.62) {
        if (hit.point.y > bestY) bestY = hit.point.y;
      }
    }
    return bestY;
  }

  /**
   * 3-проходное перемещение капсулы:
   *  A) горизонтальное скольжение
   *  B) симметричный подъём на ступень / стенку канала (<= stepHeight)
   *  C) гравитация, приземление и потолок
   */
  moveAndSlide(footPos, velocity, dt, height, radius = PLAYER.radius, stepHeight = PLAYER.stepHeight) {
    const moveX = velocity.x * dt;
    const moveZ = velocity.z * dt;
    const prevY = footPos.y;
    const wasGrounded = velocity.y <= 0.01 &&
      this._findGroundY(footPos.x, footPos.z, footPos.y + 0.12, 0.28, radius) > -Infinity;

    // A) Обычный горизонтальный шаг
    const trialA = new THREE.Vector3(footPos.x + moveX, footPos.y, footPos.z + moveZ);
    const blocked = this._pushHorizontal(trialA, height, radius);

    let chosenX = trialA.x;
    let chosenZ = trialA.z;
    let chosenY = footPos.y;

    // B) Если упёрлись в невысокую ступеньку / бортик / стенку канала — проверяем шаг вверх!
    if (blocked && wasGrounded && (Math.abs(moveX) + Math.abs(moveZ) > 1e-5)) {
      const distA = Math.hypot(trialA.x - footPos.x, trialA.z - footPos.z);

      // Проверяем свободное место над головой перед шагом вверх
      this._ray.origin.set(footPos.x, footPos.y + height * 0.5, footPos.z);
      this._ray.direction.set(0, 1, 0);
      const ceilHit = this.bvh.raycastFirst(this._ray, THREE.FrontSide, 0, height * 0.5 + stepHeight + 0.04);

      if (!ceilHit) {
        const trialB = new THREE.Vector3(footPos.x + moveX, footPos.y + stepHeight, footPos.z + moveZ);
        this._pushHorizontal(trialB, height, radius);
        const distB = Math.hypot(trialB.x - footPos.x, trialB.z - footPos.z);

        // Принимаем шаг вверх только если он реально продвинул нас дальше обычного прохода
        if (distB > distA + 0.004) {
          const landY = this._findGroundY(trialB.x, trialB.z, footPos.y + stepHeight + 0.08, stepHeight + 0.14, radius);
          if (landY > footPos.y + 0.005 && landY <= footPos.y + stepHeight + 0.02) {
            chosenX = trialB.x;
            chosenZ = trialB.z;
            chosenY = landY;
          }
        }
      }
    }

    footPos.x = chosenX;
    footPos.z = chosenZ;
    footPos.y = chosenY;

    // C) Вертикальное движение + приземление / потолок
    footPos.y += velocity.y * dt;

    let hitGround = false;
    const probeFrom = Math.max(prevY, footPos.y) + stepHeight * 0.45;
    const dropDist = (probeFrom - footPos.y) + 0.14;
    const groundY = this._findGroundY(footPos.x, footPos.z, probeFrom, dropDist, radius);

    if (groundY > -Infinity && footPos.y <= groundY + (wasGrounded ? 0.08 : 0.02)) {
      footPos.y = groundY;
      velocity.y = 0;
      hitGround = true;
    }

    // Проверка потолка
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

    // Жёсткая граница зала
    const maxX = HALL.width * 0.5 - radius - 0.02;
    const maxZ = HALL.length * 0.5 - radius - 0.02;
    footPos.x = THREE.MathUtils.clamp(footPos.x, -maxX, maxX);
    footPos.z = THREE.MathUtils.clamp(footPos.z, -maxZ, maxZ);
    if (footPos.y < -2.0) {
      footPos.y = HALL.poolFloorY;
      velocity.y = 0;
    }

    return { hitGround };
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
