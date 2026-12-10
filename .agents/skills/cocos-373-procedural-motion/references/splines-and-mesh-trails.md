# Splines, Homing Steering & Dynamic Mesh Ribbon Trails (Cocos Creator 3.7.3)

---

## 1. `CatmullRomPath` Với Arc-Length LUT (Đi Đều Tốc Độ Trên Đường Cong)

Đường cong Catmull-Rom đi qua **tất cả** các điểm điều khiển (`waypoints`), và bảng tra cứu độ dài cung (Arc-Length Lookup Table) đảm bảo vật thể di chuyển với vận tốc đều đặn ngay cả khi khoảng cách giữa các waypoint không bằng nhau.

```ts
import { Vec3 } from 'cc';

export class CatmullRomPath {
    private _points: Vec3[];
    private _lutT: number[] = [];
    private _lutDist: number[] = [];
    private _totalLength = 0;

    constructor(waypoints: Vec3[], samplesPerSegment = 20) {
        this._points = waypoints.map((p) => p.clone());
        this.buildLUT(samplesPerSegment);
    }

    public get totalLength(): number {
        return this._totalLength;
    }

    private evalRaw(tNorm: number, out: Vec3): Vec3 {
        const pts = this._points;
        const n = pts.length;
        if (n === 0) return out.set(0, 0, 0);
        if (n === 1) return out.set(pts[0]);

        const segCount = n - 1;
        const scaled = Math.max(0, Math.min(segCount - 1e-6, tNorm * segCount));
        const idx = Math.floor(scaled);
        const t = scaled - idx;

        const p0 = pts[Math.max(0, idx - 1)];
        const p1 = pts[idx];
        const p2 = pts[Math.min(n - 1, idx + 1)];
        const p3 = pts[Math.min(n - 1, idx + 2)];

        const t2 = t * t;
        const t3 = t2 * t;

        out.x = 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
        out.y = 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
        out.z = 0.5 * (2 * p1.z + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
        return out;
    }

    private buildLUT(samplesPerSeg: number) {
        const totalSamples = Math.max(1, (this._points.length - 1) * samplesPerSeg);
        const prev = new Vec3();
        const curr = new Vec3();
        this.evalRaw(0, prev);

        this._lutT = [0];
        this._lutDist = [0];
        let acc = 0;

        for (let i = 1; i <= totalSamples; i++) {
            const t = i / totalSamples;
            this.evalRaw(t, curr);
            acc += Vec3.distance(prev, curr);
            this._lutT.push(t);
            this._lutDist.push(acc);
            prev.set(curr);
        }
        this._totalLength = acc;
    }

    /** Lấy tọa độ theo tỉ lệ độ dài đều u in [0, 1] */
    public sampleUniform(u: number, out: Vec3): Vec3 {
        if (this._totalLength <= 1e-5) return this.evalRaw(0, out);
        const targetDist = Math.max(0, Math.min(1, u)) * this._totalLength;

        let lo = 0;
        let hi = this._lutDist.length - 1;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (this._lutDist[mid] < targetDist) lo = mid + 1;
            else hi = mid;
        }

        const idx = Math.max(1, lo);
        const d0 = this._lutDist[idx - 1];
        const d1 = this._lutDist[idx];
        const segRatio = d1 > d0 ? (targetDist - d0) / (d1 - d0) : 0;
        const realT = this._lutT[idx - 1] + (this._lutT[idx] - this._lutT[idx - 1]) * segRatio;
        return this.evalRaw(realT, out);
    }
}
```

---

## 2. `HomingSteering2D` (Đạn / Tên Lửa Đuổi Mục Tiêu Có Giới Hạn Góc Lái)

```ts
import { _decorator, Component, Node, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

@ccclass('HomingSteering2D')
export class HomingSteering2D extends Component {
    @property(Node) target: Node | null = null;
    @property speed = 420;
    @property turnRateDegPerSec = 240;

    private _headingRad = 0;
    private _tmpPos = new Vec3();

    onEnable() {
        this._headingRad = this.node.angle * DEG_TO_RAD;
    }

    update(dt: number) {
        const clampedDt = Math.min(dt, 0.05);

        if (this.target && this.target.isValid) {
            const myPos = this.node.worldPosition;
            const tPos = this.target.worldPosition;
            const desiredAngle = Math.atan2(tPos.y - myPos.y, tPos.x - myPos.x);
            const diff = Math.atan2(Math.sin(desiredAngle - this._headingRad), Math.cos(desiredAngle - this._headingRad));
            const maxStep = this.turnRateDegPerSec * DEG_TO_RAD * clampedDt;
            const step = Math.max(-maxStep, Math.min(maxStep, diff));
            this._headingRad += step;
        }

        const cur = this.node.worldPosition;
        this._tmpPos.set(
            cur.x + Math.cos(this._headingRad) * this.speed * clampedDt,
            cur.y + Math.sin(this._headingRad) * this.speed * clampedDt,
            cur.z
        );
        this.node.setWorldPosition(this._tmpPos);
        this.node.angle = this._headingRad * RAD_TO_DEG;
    }
}
```

---

## 3. Procedural 2D Ribbon / Sword Slash Trails

### Cách A: `GraphicsRibbonTrail2D` (Đơn Giản, Không Cần Mesh/Material Riêng)

Dùng `Graphics` vẽ dải polygon thuôn nhọn từ đầu kiếm tới đuôi.

```ts
import { _decorator, Color, Component, Graphics, Node, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

interface TrailSample {
    x: number;
    y: number;
    age: number;
}

@ccclass('GraphicsRibbonTrail2D')
export class GraphicsRibbonTrail2D extends Component {
    @property(Node) tipNode: Node = null!;
    @property(Graphics) graphics: Graphics = null!;
    @property maxLifetime = 0.18;
    @property maxWidth = 24;
    @property minDistance = 6;
    @property(Color) trailColor = new Color(120, 230, 255, 220);

    private _samples: TrailSample[] = [];
    private _leftPts: { x: number; y: number }[] = [];
    private _rightPts: { x: number; y: number }[] = [];
    private _tmpWorld = new Vec3();
    private _tmpLocal = new Vec3();

    public clearTrail() {
        this._samples.length = 0;
        this.graphics?.clear();
    }

    lateUpdate(dt: number) {
        if (!this.tipNode || !this.tipNode.isValid || !this.graphics) return;
        const clampedDt = Math.min(dt, 0.05);

        for (let i = this._samples.length - 1; i >= 0; i--) {
            this._samples[i].age += clampedDt;
            if (this._samples[i].age >= this.maxLifetime) {
                this._samples.splice(i, 1);
            }
        }

        const wp = this.tipNode.worldPosition;
        const last = this._samples[this._samples.length - 1];
        if (!last || Math.hypot(wp.x - last.x, wp.y - last.y) >= this.minDistance) {
            this._samples.push({ x: wp.x, y: wp.y, age: 0 });
        }

        this.graphics.clear();
        if (this._samples.length < 2) return;

        this._leftPts.length = 0;
        this._rightPts.length = 0;

        for (let i = 0; i < this._samples.length; i++) {
            const cur = this._samples[i];
            const prev = this._samples[Math.max(0, i - 1)];
            const next = this._samples[Math.min(this._samples.length - 1, i + 1)];
            let dx = next.x - prev.x;
            let dy = next.y - prev.y;
            const len = Math.hypot(dx, dy) || 1;
            dx /= len;
            dy /= len;

            const lifeRatio = 1 - cur.age / this.maxLifetime;
            const halfW = this.maxWidth * 0.5 * lifeRatio;
            const nx = -dy * halfW;
            const ny = dx * halfW;

            this._tmpWorld.set(cur.x + nx, cur.y + ny, 0);
            this.node.inverseTransformPoint(this._tmpLocal, this._tmpWorld);
            this._leftPts.push({ x: this._tmpLocal.x, y: this._tmpLocal.y });

            this._tmpWorld.set(cur.x - nx, cur.y - ny, 0);
            this.node.inverseTransformPoint(this._tmpLocal, this._tmpWorld);
            this._rightPts.push({ x: this._tmpLocal.x, y: this._tmpLocal.y });
        }

        this.graphics.fillColor = this.trailColor;
        this.graphics.moveTo(this._leftPts[0].x, this._leftPts[0].y);
        for (let i = 1; i < this._leftPts.length; i++) {
            this.graphics.lineTo(this._leftPts[i].x, this._leftPts[i].y);
        }
        for (let i = this._rightPts.length - 1; i >= 0; i--) {
            this.graphics.lineTo(this._rightPts[i].x, this._rightPts[i].y);
        }
        this.graphics.close();
        this.graphics.fill();
    }
}
```

### Cách B: `DynamicMeshSlashTrail` (Vệt Chém Có Texture/UV Bằng `utils.MeshUtils.createDynamicMesh`)

> [!NOTE]
> Ở Cocos Creator 3.7.3, việc tự viết `UIRenderer` + `Assembler` tùy biến đụng trực tiếp vào `RenderData.chunk.vb` có độ phụ thuộc cao vào memory stride nội bộ của native backend. Khi cần **vệt kiếm có texture & UV cuộn**, giải pháp ổn định hơn hẳn trong 3.7.3 là dùng `utils.MeshUtils.createDynamicMesh` + `MeshRenderer` (đặt Node trên cùng Layer với Camera 2D/UI và dùng Material Unlit/Additive).

```ts
import { _decorator, Component, Mesh, MeshRenderer, Node, utils, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('DynamicMeshSlashTrail')
export class DynamicMeshSlashTrail extends Component {
    @property(MeshRenderer) meshRenderer: MeshRenderer = null!;
    @property(Node) tipNode: Node = null!;
    @property(Node) baseNode: Node = null!;
    @property maxSegments = 16;

    private _mesh: Mesh | null = null;
    private _positions!: Float32Array;
    private _uvs!: Float32Array;
    private _indices!: Uint16Array;
    private _historyTip: Vec3[] = [];
    private _historyBase: Vec3[] = [];
    private _tmpLocal = new Vec3();

    onLoad() {
        const maxVerts = (this.maxSegments + 1) * 2;
        const maxIndices = this.maxSegments * 6;
        this._positions = new Float32Array(maxVerts * 3);
        this._uvs = new Float32Array(maxVerts * 2);
        this._indices = new Uint16Array(maxIndices);

        for (let i = 0; i < this.maxSegments; i++) {
            const v = i * 2;
            const idx = i * 6;
            this._indices[idx] = v;
            this._indices[idx + 1] = v + 1;
            this._indices[idx + 2] = v + 2;
            this._indices[idx + 3] = v + 2;
            this._indices[idx + 4] = v + 1;
            this._indices[idx + 5] = v + 3;
        }

        this._mesh = new Mesh();
        utils.MeshUtils.createDynamicMesh(
            0,
            { positions: this._positions, uvs: this._uvs, indices16: this._indices },
            this._mesh,
            { maxSubMeshes: 1, maxSubMeshVertices: maxVerts, maxSubMeshIndices: maxIndices }
        );
        if (this.meshRenderer) {
            this.meshRenderer.mesh = this._mesh;
        }
    }

    lateUpdate() {
        if (!this._mesh || !this.meshRenderer || !this.tipNode || !this.baseNode) return;

        this._historyTip.push(this.tipNode.worldPosition.clone());
        this._historyBase.push(this.baseNode.worldPosition.clone());
        if (this._historyTip.length > this.maxSegments + 1) {
            this._historyTip.shift();
            this._historyBase.shift();
        }

        const count = this._historyTip.length;
        if (count < 2) return;

        for (let i = 0; i < count; i++) {
            const u = i / (count - 1);
            const vIdx = i * 2;

            this.node.inverseTransformPoint(this._tmpLocal, this._historyBase[i]);
            this._positions[vIdx * 3] = this._tmpLocal.x;
            this._positions[vIdx * 3 + 1] = this._tmpLocal.y;
            this._positions[vIdx * 3 + 2] = this._tmpLocal.z;
            this._uvs[vIdx * 2] = u;
            this._uvs[vIdx * 2 + 1] = 0;

            this.node.inverseTransformPoint(this._tmpLocal, this._historyTip[i]);
            this._positions[(vIdx + 1) * 3] = this._tmpLocal.x;
            this._positions[(vIdx + 1) * 3 + 1] = this._tmpLocal.y;
            this._positions[(vIdx + 1) * 3 + 2] = this._tmpLocal.z;
            this._uvs[(vIdx + 1) * 2] = u;
            this._uvs[(vIdx + 1) * 2 + 1] = 1;
        }

        // Thu gọn phần dư chưa dùng về điểm cuối để tránh vẽ tam giác thừa
        const lastBaseIdx = (count - 1) * 2;
        for (let i = count; i <= this.maxSegments; i++) {
            const vIdx = i * 2;
            this._positions[vIdx * 3] = this._positions[lastBaseIdx * 3];
            this._positions[vIdx * 3 + 1] = this._positions[lastBaseIdx * 3 + 1];
            this._positions[vIdx * 3 + 2] = this._positions[lastBaseIdx * 3 + 2];
            this._positions[(vIdx + 1) * 3] = this._positions[lastBaseIdx * 3];
            this._positions[(vIdx + 1) * 3 + 1] = this._positions[lastBaseIdx * 3 + 1];
            this._positions[(vIdx + 1) * 3 + 2] = this._positions[lastBaseIdx * 3 + 2];
        }

        this._mesh.updateSubMesh(0, { positions: this._positions, uvs: this._uvs });
        this.meshRenderer.onGeometryChanged();
    }

    onDestroy() {
        this._mesh?.destroy();
    }
}
```
