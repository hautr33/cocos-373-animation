import { director } from 'cc';

/**
 * Global Time Scale cho Cocos Creator 3.7.3.
 *
 * Ở 3.7.3, `director.getScheduler().setTimeScale()` CHỈ ảnh hưởng tới callback của Scheduler
 * (schedule/scheduleOnce). `Component.update(dt)`, `TweenSystem`, `AnimationManager` và
 * `cc_time` của shader vẫn nhận `dt` gốc. Vì vậy Slow-Mo và Hit-Stop thật sự phải scale `dt`
 * ngay tại `director.tick(dt)` (public API) — mọi hệ thống phía sau đều nhận `dt` đã scale.
 *
 * effectiveScale = baseScale (Slow-Mo do người dùng chọn) * hitStopScale (đóng băng tạm thời).
 *
 * Pause / Step: KHÔNG dùng `director.pause()` (3.7.3 ngừng cả render → resize/đổi slider không
 * vẽ lại). Thay vào đó wrapper truyền `dt = 0` khi pause: frame vẫn render, thời gian không tiến.
 * `stepFrame(stepDt)` cho đúng 1 frame kế tiếp nhận `stepDt` rồi quay về 0 → Tween, onUpdate và
 * `cc_time` của shader đều tiến đúng 1 bước.
 */
let _installed = false;
let _origTick: ((dt: number) => void) | null = null;
let _baseScale = 1;
let _hitStopScale = 1;
let _paused = false;
let _pendingStep = 0;

export function installGlobalTimeScale(): void {
    if (_installed) return;
    const d = director as any;
    _origTick = d.tick;
    if (typeof _origTick !== 'function') return;
    _installed = true;
    d.tick = function (dt: number) {
        let scaled = dt * _baseScale * _hitStopScale;
        if (_paused) {
            scaled = _pendingStep;
            _pendingStep = 0;
        }
        _origTick!.call(director, scaled);
    };
}

export function uninstallGlobalTimeScale(): void {
    if (!_installed) return;
    const d = director as any;
    d.tick = _origTick;
    _origTick = null;
    _installed = false;
    _baseScale = 1;
    _hitStopScale = 1;
    _paused = false;
    _pendingStep = 0;
}

export function setGlobalTimeScale(scale: number): void {
    installGlobalTimeScale();
    _baseScale = Math.max(0.01, Math.min(4, scale));
}

export function getGlobalTimeScale(): number {
    return _baseScale;
}

export function setHitStopScale(scale: number): void {
    installGlobalTimeScale();
    _hitStopScale = Math.max(0, Math.min(1, scale));
}

export function getEffectiveTimeScale(): number {
    return _baseScale * _hitStopScale;
}

export function setPaused(paused: boolean): void {
    installGlobalTimeScale();
    _paused = !!paused;
    _pendingStep = 0;
}

export function isPaused(): boolean {
    return _paused;
}

/** Tiến đúng 1 frame (tự pause nếu đang chạy). */
export function stepFrame(dt = 1 / 60): void {
    installGlobalTimeScale();
    _paused = true;
    _pendingStep = Math.max(0, Math.min(0.05, dt));
}
