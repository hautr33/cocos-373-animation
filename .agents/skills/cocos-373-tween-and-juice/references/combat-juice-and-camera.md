# Combat Juice & Camera Rig (Cocos Creator 3.7.3)

Các kỹ thuật cảm giác va chạm (Game Feel) lấy cảm hứng từ *"The Art of Screenshake"*, *"Juice It or Lose It"* và Cinemachine.

---

## 1. Hit-Stop (Đóng Băng Khung Hình Khi Trúng Đòn)

Dùng `director.getScheduler().setTimeScale()` để làm chậm/dừng toàn bộ hệ thống `Scheduler` và `Tween` trong vài chục ms, kết hợp `setTimeout` theo thời gian thực để tự hồi phục.

```ts
import { director } from 'cc';

let _hitStopTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Đóng băng thời gian game trong durationMs (thường 40ms - 80ms).
 * Cần gọi cancelHitStop() khi chuyển Scene hoặc Pause game để không bị kẹt timeScale.
 */
export function triggerHitStop(durationMs = 55, timeScale = 0.04): void {
    if (_hitStopTimer !== null) {
        clearTimeout(_hitStopTimer);
    }
    director.getScheduler().setTimeScale(timeScale);
    _hitStopTimer = setTimeout(() => {
        director.getScheduler().setTimeScale(1.0);
        _hitStopTimer = null;
    }, durationMs);
}

export function cancelHitStop(): void {
    if (_hitStopTimer !== null) {
        clearTimeout(_hitStopTimer);
        _hitStopTimer = null;
    }
    director.getScheduler().setTimeScale(1.0);
}
```

---

## 2. `TraumaCameraShake` (Kiến Trúc Rig 2 Tầng + Zoom Punch + Directional Kick)

> [!IMPORTANT]
> **Quy tắc tách Rig Camera**: Đặt một Node cha `CameraRig` (chạy `SmoothCameraFollow2D`) và đặt Node con chứa `Camera` (chạy `TraumaCameraShake`). Nhờ vậy độ rung và giật cục bộ luôn xoay quanh `(0, 0, 0)` của Node con mà **không bao giờ ghi đè** vị trí bám theo nhân vật của Node cha.

```ts
import { _decorator, Camera, Component, math, Vec2, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('TraumaCameraShake')
export class TraumaCameraShake extends Component {
    @property maxOffset = 22;
    @property maxAngle = 3.2;
    @property decayRate = 2.2;
    @property frequency = 42;
    @property zoomPunchRecovery = 10;

    private _trauma = 0;
    private _time = 0;
    private _basePos = new Vec3();
    private _kickOffset = new Vec2(0, 0);
    private _camera: Camera | null = null;
    private _baseOrthoHeight = 0;
    private _orthoOffset = 0;

    onLoad() {
        this._basePos.set(this.node.position);
        this._camera = this.node.getComponent(Camera);
        if (this._camera) {
            this._baseOrthoHeight = this._camera.orthoHeight;
        }
    }

    /** Thêm rung chấn (amount trong [0..1], được bình phương để giảm mượt) */
    public addTrauma(amount: number) {
        this._trauma = math.clamp01(this._trauma + amount);
    }

    /** Giật camera theo hướng (VD: giật lùi khi bắn súng) */
    public addDirectionalKick(dirX: number, dirY: number, distance: number) {
        this._kickOffset.x += dirX * distance;
        this._kickOffset.y += dirY * distance;
    }

    /** Thu/phóng nhẹ orthoHeight rồi đàn hồi (âm = zoom vào, dương = zoom ra) */
    public addZoomPunch(orthoDelta: number) {
        this._orthoOffset += orthoDelta;
    }

    update(dt: number) {
        const clampedDt = Math.min(dt, 0.05);
        const kickDecay = 1 - Math.exp(-16 * clampedDt);
        this._kickOffset.x = math.lerp(this._kickOffset.x, 0, kickDecay);
        this._kickOffset.y = math.lerp(this._kickOffset.y, 0, kickDecay);

        let shakeX = 0;
        let shakeY = 0;
        let angle = 0;

        if (this._trauma > 0) {
            this._time += clampedDt * this.frequency;
            const shake = this._trauma * this._trauma;
            // Cộng hưởng đa tần số để tránh cảm giác lặp đều máy móc
            shakeX = (Math.sin(this._time * 1.13) * 0.7 + Math.sin(this._time * 2.41) * 0.3) * this.maxOffset * shake;
            shakeY = (Math.cos(this._time * 1.37) * 0.7 + Math.cos(this._time * 2.79) * 0.3) * this.maxOffset * shake;
            angle = Math.sin(this._time * 0.89) * this.maxAngle * shake;

            this._trauma = Math.max(0, this._trauma - this.decayRate * clampedDt);
        }

        this.node.setPosition(
            this._basePos.x + shakeX + this._kickOffset.x,
            this._basePos.y + shakeY + this._kickOffset.y,
            this._basePos.z
        );
        this.node.angle = angle;

        if (this._camera && this._baseOrthoHeight > 0) {
            const zoomDecay = 1 - Math.exp(-this.zoomPunchRecovery * clampedDt);
            this._orthoOffset = math.lerp(this._orthoOffset, 0, zoomDecay);
            this._camera.orthoHeight = this._baseOrthoHeight + this._orthoOffset;
        }
    }
}
```

---

## 3. `SmoothCameraFollow2D` (Exponential Damping + Look-Ahead + Deadzone)

Gắn lên Node cha `CameraRig`. Dùng công thức độc lập FPS `1 - Math.exp(-smoothSpeed * dt)` và tự nhìn trước theo hướng di chuyển của mục tiêu.

```ts
import { _decorator, Component, Node, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('SmoothCameraFollow2D')
export class SmoothCameraFollow2D extends Component {
    @property(Node) target: Node | null = null;
    @property followSpeed = 8.0;
    @property lookAheadDistance = 60;
    @property lookAheadSpeed = 4.0;
    @property deadzoneRadius = 12;

    private _lastTargetPos = new Vec3();
    private _lookAhead = new Vec3();
    private _desiredPos = new Vec3();
    private _currentPos = new Vec3();
    private _initialized = false;

    lateUpdate(dt: number) {
        if (!this.target || !this.target.isValid) return;
        const clampedDt = Math.min(dt, 0.05);
        const targetPos = this.target.worldPosition;

        if (!this._initialized) {
            this._lastTargetPos.set(targetPos);
            this._initialized = true;
            this.node.setWorldPosition(targetPos.x, targetPos.y, this.node.worldPosition.z);
            return;
        }

        // Tính hướng di chuyển mục tiêu để nhìn trước (look-ahead)
        const vx = targetPos.x - this._lastTargetPos.x;
        const vy = targetPos.y - this._lastTargetPos.y;
        this._lastTargetPos.set(targetPos);

        const moveLen = Math.hypot(vx, vy);
        const targetLookX = moveLen > 0.5 ? (vx / moveLen) * this.lookAheadDistance : 0;
        const targetLookY = moveLen > 0.5 ? (vy / moveLen) * this.lookAheadDistance : 0;

        const lookAlpha = 1 - Math.exp(-this.lookAheadSpeed * clampedDt);
        this._lookAhead.x += (targetLookX - this._lookAhead.x) * lookAlpha;
        this._lookAhead.y += (targetLookY - this._lookAhead.y) * lookAlpha;

        this._desiredPos.set(
            targetPos.x + this._lookAhead.x,
            targetPos.y + this._lookAhead.y,
            this.node.worldPosition.z
        );

        this._currentPos.set(this.node.worldPosition);
        const dist = Math.hypot(this._desiredPos.x - this._currentPos.x, this._desiredPos.y - this._currentPos.y);
        if (dist <= this.deadzoneRadius) return;

        const alpha = 1 - Math.exp(-this.followSpeed * clampedDt);
        this.node.setWorldPosition(
            this._currentPos.x + (this._desiredPos.x - this._currentPos.x) * alpha,
            this._currentPos.y + (this._desiredPos.y - this._currentPos.y) * alpha,
            this._currentPos.z
        );
    }
}
```

---

## 4. `BeatSyncDriver` (Nhịp Tim / Đồng Bộ Nhạc BPM Cho UI & Nhân Vật)

Đẩy độ nảy theo nhịp BPM (mỗi phách nảy lên rồi tắt dần theo hàm mũ), rất hiệu quả cho game âm nhạc, idle nhịp thở sống động hoặc menu sôi động.

```ts
import { _decorator, Component, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('BeatSyncDriver')
export class BeatSyncDriver extends Component {
    @property bpm = 120;
    @property pulseScale = 0.08;
    @property decaySharpness = 6.0;

    private _elapsed = 0;
    private _baseScale = new Vec3(1, 1, 1);
    private _tmpScale = new Vec3();

    onLoad() {
        this._baseScale.set(this.node.scale);
    }

    update(dt: number) {
        this._elapsed += dt;
        const beatDuration = 60 / Math.max(1, this.bpm);
        const beatPhase = (this._elapsed % beatDuration) / beatDuration; // [0..1)
        const pulse = Math.exp(-this.decaySharpness * beatPhase) * this.pulseScale;

        this._tmpScale.set(
            this._baseScale.x * (1 + pulse),
            this._baseScale.y * (1 + pulse),
            this._baseScale.z
        );
        this.node.setScale(this._tmpScale);
    }
}
```
