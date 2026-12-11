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
 */
let _installed = false;
let _origTick: ((dt: number) => void) | null = null;
let _baseScale = 1;
let _hitStopScale = 1;

export function installGlobalTimeScale(): void {
    if (_installed) return;
    const d = director as any;
    _origTick = d.tick;
    if (typeof _origTick !== 'function') return;
    _installed = true;
    d.tick = function (dt: number) {
        _origTick!.call(director, dt * _baseScale * _hitStopScale);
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
