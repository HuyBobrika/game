import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLAYER } from '../config.js';

export class WorldCollider {
  constructor(colliderGeometries, world) {
    this.world = world;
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
          tri.getNormal(triN);
          if (Math.abs(triN.y) > 0.60) return false;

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

            if (nx * triN.x + nz * triN.z < -0.05) return false;

            const push = r - dist;
            pos.x += nx * push;
            pos.z += nz * push;

            // Синхронизируем отрезок сразу, чтобы соседние треугольники не складывали толчок
            this._seg.start.x = pos.x;
            this._seg.start.z = pos.z;
            this._seg.end.x = pos.x;
            this._seg.end.z = pos.z;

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
      if (hit && hit.face && hit.face.normal.y > 0.60) {
        if (hit.point.y > bestY) bestY = hit.point.y;
      }
    }
    return bestY;
  }

  moveAndSlide(footPos, velocity, dt, height, radius = PLAYER.radius, stepHeight = PLAYER.stepHeight) {
    footPos.x += velocity.x * dt;
    footPos.z += velocity.z * dt;
    this._resolveWalls(footPos, velocity, height, radius, stepHeight);

    footPos.y += velocity.y * dt;

    const probeFrom = footPos.y + stepHeight + 0.10;
    const snapDown = this.grounded ? stepHeight + 0.14 : 0.10;
    const groundY = this._findGroundY(footPos.x, footPos.z, probeFrom, stepHeight + 0.10 + snapDown);

    if (groundY > -Infinity && groundY <= footPos.y + stepHeight + 0.03) {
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

    // Потолок и низкие перемычки («гильотина» R012)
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

    // Страховочный возврат при провале ниже карты
    if (footPos.y < -12.0) {
      const tp = this.world.getTeleportPoint(this.world.currentRoomId) || { x: 0, y: 0, z: 9.8 };
      footPos.set(tp.x, tp.y, tp.z);
      velocity.set(0, 0, 0);
      this.grounded = true;
    }

    return { hitGround: this.grounded };
  }

  canStand(footPos, radius = PLAYER.radius * 0.85) {
    this._ray.origin.set(footPos.x, footPos.y + PLAYER.crouchHeight * 0.55, footPos.z);
    this._ray.direction.set(0, 1, 0);
    const dist = PLAYER.standHeight - PLAYER.crouchHeight * 0.55 + 0.06;
    if (this.bvh.raycastFirst(this._ray, THREE.FrontSide, 0, dist)) return false;

    const offsets = [[radius, 0], [-radius, 0], [0, radius], [0, -radius]];
    for (const [ox, oz] of offsets) {
      this._ray.origin.set(footPos.x + ox, footPos.y + PLAYER.crouchHeight * 0.65, footPos.z + oz);
      const d2 = PLAYER.standHeight - PLAYER.crouchHeight * 0.65 + 0.04;
      if (this.bvh.raycastFirst(this._ray, THREE.FrontSide, 0, d2)) return false;
    }
    return true;
  }

  getWaterDepth(x, z, footY) {
    return this.world.getWaterInfoAt(x, z, footY).depth;
  }

  dispose() {
    this.merged.dispose();
  }
}
