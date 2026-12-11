import { Camera, math, Node, Vec3 } from 'cc';
import { damp } from '../core/AnimationUtils';
import { StageFxApi } from './DemoTypes';

/**
 * Trauma Camera Shake + Zoom Punch dùng chung cho mọi demo.
 * Áp offset theo kiểu "delta" lên Camera của Canvas để không giẫm lên vị trí/orthoHeight
 * mà `Canvas (alignCanvasWithScreen)` tự căn khi resize. `reset()` trả camera về nguyên trạng.
 */
export class StageFx implements StageFxApi {
    private _camNode: Node | null;
    private _cam: Camera | null;

    private _trauma = 0;
    private _shakeTime = 0;
    private _appliedX = 0;
    private _appliedY = 0;
    private _expectedX = NaN;
    private _expectedY = NaN;

    private _zoom = 0;
    private _appliedZoom = 0;
    private _expectedOrtho = NaN;

    private _tmp = new Vec3();

    constructor(camNode: Node | null) {
        this._camNode = camNode;
        this._cam = camNode ? camNode.getComponent(Camera) : null;
    }

    public addTrauma(amount: number): void {
        this._trauma = math.clamp01(this._trauma + amount);
    }

    /** amount > 0 → zoom vào (giảm orthoHeight) rồi đàn hồi về 0. */
    public zoomPunch(amount: number): void {
        this._zoom = math.clamp(this._zoom - amount, -120, 120);
    }

    public update(dt: number): void {
        let ox = 0;
        let oy = 0;
        let angle = 0;
        if (this._trauma > 0) {
            this._shakeTime += dt * 45;
            const shake = this._trauma * this._trauma;
            ox = (Math.sin(this._shakeTime * 1.13) * 0.7 + Math.sin(this._shakeTime * 2.41) * 0.3) * 16 * shake;
            oy = (Math.cos(this._shakeTime * 1.37) * 0.7 + Math.cos(this._shakeTime * 2.79) * 0.3) * 16 * shake;
            angle = Math.sin(this._shakeTime * 0.89) * 1.8 * shake;
            this._trauma = Math.max(0, this._trauma - 2.3 * dt);
        }
        this._zoom = damp(this._zoom, 0, 12, dt);
        if (Math.abs(this._zoom) < 0.01) this._zoom = 0;
        this.apply(ox, oy, angle, this._zoom);
    }

    public reset(): void {
        this._trauma = 0;
        this._shakeTime = 0;
        this._zoom = 0;
        this.apply(0, 0, 0, 0);
    }

    private apply(ox: number, oy: number, angle: number, zoom: number): void {
        const node = this._camNode;
        if (node && node.isValid) {
            const p = node.position;
            // Canvas có thể đã căn lại camera (resize) → coi vị trí hiện tại là gốc mới.
            if (p.x !== this._expectedX || p.y !== this._expectedY) {
                this._appliedX = 0;
                this._appliedY = 0;
            }
            this._tmp.set(p.x - this._appliedX + ox, p.y - this._appliedY + oy, p.z);
            node.setPosition(this._tmp);
            node.angle = angle;
            this._appliedX = ox;
            this._appliedY = oy;
            this._expectedX = this._tmp.x;
            this._expectedY = this._tmp.y;
        }
        const cam = this._cam;
        if (cam && cam.isValid) {
            if (cam.orthoHeight !== this._expectedOrtho) this._appliedZoom = 0;
            const delta = zoom - this._appliedZoom;
            if (delta !== 0) cam.orthoHeight = Math.max(10, cam.orthoHeight + delta);
            this._appliedZoom = zoom;
            this._expectedOrtho = cam.orthoHeight;
        }
    }
}
