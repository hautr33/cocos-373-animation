# Verlet Chains, Follow Snakes & 2D Inverse Kinematics (Cocos Creator 3.7.3)

---

## 1. `VerletChain2D` (Dây Thừng, Áo Choàng, Tóc Phất Phơ Bằng Verlet Integration)

Không cần vật lý nặng: lưu vị trí hiện tại + vị trí cũ để tự sinh quán tính, áp dụng trọng lực + gió, sau đó giải ràng buộc khoảng cách 4–6 vòng lặp mỗi frame và vẽ bằng `Graphics` (hoặc đồng bộ lên mảng `Node` con).

```ts
import { _decorator, Component, Graphics, Node, Vec2, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

interface VerletPoint {
    x: number;
    y: number;
    oldX: number;
    oldY: number;
}

@ccclass('VerletChain2D')
export class VerletChain2D extends Component {
    @property(Graphics) graphics: Graphics | null = null;
    @property([Node]) jointNodes: Node[] = [];
    @property segmentCount = 10;
    @property segmentLength = 18;
    @property gravityY = -980;
    @property windX = 120;
    @property damping = 0.985;
    @property constraintIterations = 5;

    private _points: VerletPoint[] = [];
    private _tmpWorld = new Vec3();
    private _tmpLocal = new Vec3();

    onLoad() {
        const start = this.node.worldPosition;
        const count = this.jointNodes.length > 0 ? this.jointNodes.length : this.segmentCount;
        for (let i = 0; i < count; i++) {
            const px = start.x;
            const py = start.y - i * this.segmentLength;
            this._points.push({ x: px, y: py, oldX: px, oldY: py });
        }
    }

    lateUpdate(dt: number) {
        const clampedDt = Math.min(dt, 0.033);
        if (clampedDt <= 1e-6 || this._points.length < 2) return;

        const dtSq = clampedDt * clampedDt;
        const anchor = this.node.worldPosition;

        // 1. Tích phân Verlet (bỏ qua điểm 0 vì điểm 0 ghim vào node gốc)
        for (let i = 1; i < this._points.length; i++) {
            const p = this._points[i];
            const vx = (p.x - p.oldX) * this.damping;
            const vy = (p.y - p.oldY) * this.damping;
            p.oldX = p.x;
            p.oldY = p.y;
            const gust = Math.sin(performance.now() * 0.004 + i * 0.4) * this.windX * 0.35;
            p.x += vx + (this.windX + gust) * dtSq;
            p.y += vy + this.gravityY * dtSq;
        }

        // 2. Giải ràng buộc khoảng cách nhiều vòng
        for (let iter = 0; iter < this.constraintIterations; iter++) {
            this._points[0].x = anchor.x;
            this._points[0].y = anchor.y;

            for (let i = 0; i < this._points.length - 1; i++) {
                const a = this._points[i];
                const b = this._points[i + 1];
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const dist = Math.hypot(dx, dy) || 0.0001;
                const diff = (this.segmentLength - dist) / dist;

                if (i === 0) {
                    b.x += dx * diff;
                    b.y += dy * diff;
                } else {
                    const half = diff * 0.5;
                    a.x -= dx * half;
                    a.y -= dy * half;
                    b.x += dx * half;
                    b.y += dy * half;
                }
            }
        }

        // 3. Đồng bộ Node con hoặc vẽ bằng Graphics
        if (this.jointNodes.length > 0) {
            for (let i = 0; i < this.jointNodes.length && i < this._points.length; i++) {
                const jn = this.jointNodes[i];
                if (!jn || !jn.isValid) continue;
                this._tmpWorld.set(this._points[i].x, this._points[i].y, anchor.z);
                jn.setWorldPosition(this._tmpWorld);
            }
        }

        if (this.graphics) {
            this.graphics.clear();
            const first = this._points[0];
            this._tmpWorld.set(first.x, first.y, anchor.z);
            this.node.inverseTransformPoint(this._tmpLocal, this._tmpWorld);
            this.graphics.moveTo(this._tmpLocal.x, this._tmpLocal.y);
            for (let i = 1; i < this._points.length; i++) {
                this._tmpWorld.set(this._points[i].x, this._points[i].y, anchor.z);
                this.node.inverseTransformPoint(this._tmpLocal, this._tmpWorld);
                this.graphics.lineTo(this._tmpLocal.x, this._tmpLocal.y);
            }
            this.graphics.stroke();
        }
    }
}
```

---

## 2. `FollowChain2D` (Rắn / Rồng / Xúc Tu Giới Hạn Góc Bẻ Khớp)

Khác với Verlet bị rủ xuống theo trọng lực, `FollowChain2D` giữ khoảng cách cố định giữa các đốt và kẹp góc gập tối đa (`maxBendDeg`) để rắn/rồng uốn lượn tự nhiên không bao giờ tự gập đè lên thân.

```ts
import { _decorator, Component, Node, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

@ccclass('FollowChain2D')
export class FollowChain2D extends Component {
    @property([Node]) segments: Node[] = [];
    @property spacing = 26;
    @property maxBendDeg = 35;

    private _tmpPos = new Vec3();

    lateUpdate() {
        if (this.segments.length < 2) return;
        const maxBendRad = this.maxBendDeg * DEG_TO_RAD;

        for (let i = 1; i < this.segments.length; i++) {
            const prev = this.segments[i - 1];
            const curr = this.segments[i];
            if (!prev?.isValid || !curr?.isValid) continue;

            const pPrev = prev.worldPosition;
            const pCurr = curr.worldPosition;

            let angle = Math.atan2(pCurr.y - pPrev.y, pCurr.x - pPrev.x);

            // Ràng buộc góc so với đốt trước nữa (i - 2 -> i - 1)
            if (i >= 2 && this.segments[i - 2]?.isValid) {
                const pPrev2 = this.segments[i - 2].worldPosition;
                const baseAngle = Math.atan2(pPrev.y - pPrev2.y, pPrev.x - pPrev2.x);
                let diff = Math.atan2(Math.sin(angle - baseAngle), Math.cos(angle - baseAngle));
                if (diff > maxBendRad) diff = maxBendRad;
                if (diff < -maxBendRad) diff = -maxBendRad;
                angle = baseAngle + diff;
            }

            this._tmpPos.set(
                pPrev.x + Math.cos(angle) * this.spacing,
                pPrev.y + Math.sin(angle) * this.spacing,
                pCurr.z
            );
            curr.setWorldPosition(this._tmpPos);
            curr.angle = (angle + Math.PI) * RAD_TO_DEG; // Hướng mặt về đốt phía trước
        }
    }
}
```

---

## 3. 2D Inverse Kinematics: Two-Bone IK (Giải Tích) & FABRIK (Đa Khớp)

### 3.1. `solveTwoBoneIK2D` (Cánh tay ngắm súng / Chân 2 đốt)

Dùng Định lý Cosin tính trực tiếp góc vai và góc khuỷu tay trong $O(1)$ không cần vòng lặp.

```ts
import { _decorator, Component, math, Node, Vec2 } from 'cc';
const { ccclass, property } = _decorator;

const RAD_TO_DEG = 180 / Math.PI;

export function solveTwoBoneIK2D(
    rootPos: Vec2,
    targetPos: Vec2,
    len1: number,
    len2: number,
    flipBend = false,
    outJoint: Vec2 = new Vec2(),
    outEnd: Vec2 = new Vec2()
): { upperAngleDeg: number; lowerLocalAngleDeg: number } {
    const dx = targetPos.x - rootPos.x;
    const dy = targetPos.y - rootPos.y;
    const rawDist = Math.hypot(dx, dy);
    const minDist = Math.abs(len1 - len2) + 0.001;
    const maxDist = len1 + len2 - 0.001;
    const dist = math.clamp(rawDist, minDist, maxDist);

    const baseAngle = Math.atan2(dy, dx);
    const cosAngle1 = math.clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
    const cosAngle2 = math.clamp((len1 * len1 + len2 * len2 - dist * dist) / (2 * len1 * len2), -1, 1);

    const sign = flipBend ? -1 : 1;
    const angle1 = baseAngle + sign * Math.acos(cosAngle1);
    const innerAngle2 = Math.acos(cosAngle2);
    const lowerLocalAngle = sign * (innerAngle2 - Math.PI);

    outJoint.set(rootPos.x + Math.cos(angle1) * len1, rootPos.y + Math.sin(angle1) * len1);
    const totalAngle = angle1 + lowerLocalAngle;
    outEnd.set(outJoint.x + Math.cos(totalAngle) * len2, outJoint.y + Math.sin(totalAngle) * len2);

    return {
        upperAngleDeg: angle1 * RAD_TO_DEG,
        lowerLocalAngleDeg: lowerLocalAngle * RAD_TO_DEG,
    };
}

@ccclass('TwoBoneIK2DComponent')
export class TwoBoneIK2DComponent extends Component {
    @property(Node) upperBone: Node = null!;
    @property(Node) lowerBone: Node = null!; // Là con của upperBone
    @property(Node) target: Node = null!;
    @property upperLength = 80;
    @property lowerLength = 75;
    @property flipBend = false;

    private _root2D = new Vec2();
    private _target2D = new Vec2();

    lateUpdate() {
        if (!this.upperBone || !this.lowerBone || !this.target) return;
        const rPos = this.upperBone.worldPosition;
        const tPos = this.target.worldPosition;
        this._root2D.set(rPos.x, rPos.y);
        this._target2D.set(tPos.x, tPos.y);

        const res = solveTwoBoneIK2D(this._root2D, this._target2D, this.upperLength, this.lowerLength, this.flipBend);
        this.upperBone.angle = res.upperAngleDeg;
        this.lowerBone.angle = res.lowerLocalAngleDeg;
    }
}
```

### 3.2. `solveFabrik2D` (Đa Khớp Cánh Tay Robot / Xúc Tu Bám Mục Tiêu)

```ts
import { Vec2 } from 'cc';

export function solveFabrik2D(
    points: Vec2[],
    lengths: number[],
    target: Vec2,
    iterations = 6,
    tolerance = 0.5
): void {
    const n = points.length;
    if (n < 2) return;

    const rootX = points[0].x;
    const rootY = points[0].y;
    let totalLen = 0;
    for (let i = 0; i < lengths.length; i++) totalLen += lengths[i];

    const distToTarget = Math.hypot(target.x - rootX, target.y - rootY);
    if (distToTarget >= totalLen) {
        for (let i = 0; i < n - 1; i++) {
            const dx = target.x - points[i].x;
            const dy = target.y - points[i].y;
            const r = Math.hypot(dx, dy) || 1;
            const lam = lengths[i] / r;
            points[i + 1].set(points[i].x + dx * lam, points[i].y + dy * lam);
        }
        return;
    }

    for (let iter = 0; iter < iterations; iter++) {
        const end = points[n - 1];
        if (Math.hypot(end.x - target.x, end.y - target.y) <= tolerance) break;

        // Backward pass: kéo từ ngọn về gốc
        points[n - 1].set(target);
        for (let i = n - 2; i >= 0; i--) {
            const dx = points[i].x - points[i + 1].x;
            const dy = points[i].y - points[i + 1].y;
            const r = Math.hypot(dx, dy) || 1;
            const lam = lengths[i] / r;
            points[i].set(points[i + 1].x + dx * lam, points[i + 1].y + dy * lam);
        }

        // Forward pass: đẩy từ gốc ra ngọn
        points[0].set(rootX, rootY);
        for (let i = 0; i < n - 1; i++) {
            const dx = points[i + 1].x - points[i].x;
            const dy = points[i + 1].y - points[i].y;
            const r = Math.hypot(dx, dy) || 1;
            const lam = lengths[i] / r;
            points[i + 1].set(points[i].x + dx * lam, points[i].y + dy * lam);
        }
    }
}
```

---

## 4. `ProceduralFootStepper2D` (Dáng Đi Chân Nhện / Sinh Vật Rain World)

Kết hợp với `TwoBoneIK2DComponent`: gắn lên Node `target` của từng chân. Chân đứng yên trên mặt đất cho tới khi khoảng cách tới vị trí lý tưởng vượt `stepThreshold`, sau đó nhấc chân theo cung parabol bước tới điểm đón trước (`overshoot`).

```ts
import { _decorator, Component, Node, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('ProceduralFootStepper2D')
export class ProceduralFootStepper2D extends Component {
    @property(Node) idealAnchor: Node = null!; // Điểm đặt chân lý tưởng gắn trên thân
    @property(ProceduralFootStepper2D) oppositeLeg: ProceduralFootStepper2D | null = null; // Chân đối diện (không bước cùng lúc)
    @property stepThreshold = 55;
    @property stepDuration = 0.14;
    @property stepHeight = 28;
    @property overshootRatio = 0.35;

    private _plantedPos = new Vec3();
    private _startPos = new Vec3();
    private _targetPos = new Vec3();
    private _lastIdealPos = new Vec3();
    private _isStepping = false;
    private _stepProgress = 0;
    private _tmpPos = new Vec3();

    public get isStepping(): boolean {
        return this._isStepping;
    }

    onLoad() {
        const initPos = this.idealAnchor ? this.idealAnchor.worldPosition : this.node.worldPosition;
        this._plantedPos.set(initPos);
        this._lastIdealPos.set(initPos);
        this.node.setWorldPosition(this._plantedPos);
    }

    update(dt: number) {
        if (!this.idealAnchor || !this.idealAnchor.isValid) return;
        const clampedDt = Math.min(dt, 0.05);
        const ideal = this.idealAnchor.worldPosition;

        if (this._isStepping) {
            this._stepProgress = Math.min(1, this._stepProgress + clampedDt / Math.max(0.02, this.stepDuration));
            const t = this._stepProgress;
            const arcY = Math.sin(t * Math.PI) * this.stepHeight;

            this._tmpPos.set(
                this._startPos.x + (this._targetPos.x - this._startPos.x) * t,
                this._startPos.y + (this._targetPos.y - this._startPos.y) * t + arcY,
                this._targetPos.z
            );
            this.node.setWorldPosition(this._tmpPos);

            if (t >= 1) {
                this._isStepping = false;
                this._plantedPos.set(this._targetPos);
            }
        } else {
            this.node.setWorldPosition(this._plantedPos);
            const dist = Math.hypot(ideal.x - this._plantedPos.x, ideal.y - this._plantedPos.y);
            const canStep = !this.oppositeLeg || !this.oppositeLeg.isStepping;
            if (dist > this.stepThreshold && canStep) {
                const moveDx = ideal.x - this._lastIdealPos.x;
                const moveDy = ideal.y - this._lastIdealPos.y;
                this._startPos.set(this._plantedPos);
                this._targetPos.set(
                    ideal.x + moveDx * this.overshootRatio * 8,
                    ideal.y + moveDy * this.overshootRatio * 8,
                    ideal.z
                );
                this._isStepping = true;
                this._stepProgress = 0;
            }
        }

        this._lastIdealPos.set(ideal);
    }
}
```
