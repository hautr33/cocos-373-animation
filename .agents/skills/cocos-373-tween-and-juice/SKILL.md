---
name: cocos-373-tween-and-juice
description: >-
  Chuyên gia Tween, Đường cong Bezier, UI Micro-interactions và Game Feel / Juice cho Cocos Creator 3.7.3. Sử dụng skill này khi tạo hiệu ứng UI (popup, nút bấm, nhảy số, thanh máu trễ, lật thẻ, typewriter, coin bay), chuyển động cong Bezier, Camera Shake (Trauma), Hit-Stop, Ghost Trail, MotionStreak, hoặc Burst VFX dùng NodePool.
---

# Cocos Creator 3.7.3 — Tween & Game Feel (Juice)

Skill cung cấp các mẫu code TypeScript chuẩn **Cocos Creator 3.7.3** cho hệ thống `Tween`, quỹ đạo Bezier, UI Juice, Camera Rig và hiệu ứng phản hồi chiến đấu.

---

## 1. Quy Tắc An Toàn Tween Trên Cocos Creator 3.7.3

1. **KHÔNG dùng `tween.pause()` / `tween.resume()`**: Chưa ổn định ở 3.7.3. Dùng `TweenSystem.instance.ActionManager.pauseTarget(target)` / `resumeTarget(target)`.
2. **KHÔNG dùng `bezierTo` / `bezierBy`**: Đã bị bỏ từ 3.x. Dùng `tweenQuadraticBezier` / `tweenCubicBezier` tự tính trong `onUpdate`.
3. **Hủy Proxy Tween bằng `WeakMap`**: `Tween.stopAllByTarget(node)` chỉ dừng tween gắn trực tiếp trên `node`, **không** dừng `tween({ t: 0 })` hoặc `tween({ val: 0 })`. Mọi hàm dùng proxy object (Bezier, nhảy số, punch/shake) phải lưu `Tween<any>` vào `WeakMap<object, Tween<any>>` theo `node`/`label` để gọi `.stop()` trước khi chạy mới.
4. **Dừng đồng bộ `UIOpacity`**: Khi tween cả `node` và `UIOpacity`, gọi `Tween.stopAllByTarget(node)` và `Tween.stopAllByTarget(opacity)`.
5. **Guard `isValid` & Dọn dẹp**: Kiểm tra `if (!node.isValid) return;` trong `onUpdate` / `.call()`; gọi `Tween.stopAllByTarget(this.node)` (và các tween con) trong `onDestroy()`.
6. **Zero-GC**: Không `new Vec3()` trong `onUpdate` hay `update(dt)`; dùng biến tạm cấp module/class.

---

## 2. Tài Liệu Chi Tiết Trong Skill

| Chủ đề | Nội dung chính | Tài liệu |
| :--- | :--- | :--- |
| **Tween Core & Bezier** | `playTweenAsync`, `WeakMap` proxy cancel, `ActionManager` pause/resume, toàn bộ easing 3.7.3 + custom easing, DOTween Punch/Shake, Bezier bậc 2 & 3 | [tween-patterns.md](./references/tween-patterns.md) |
| **UI Micro-interactions** | `uiPopIn/Out`, `uiSquashStretch`, `JuicyButton`, `uiStaggerIn`, `tweenNumber`, Delayed White-Bar HP, Card Flip 2.5D, Typewriter Text, Pooled Coin Arc | [ui-microinteractions.md](./references/ui-microinteractions.md) |
| **Combat Juice & Camera** | `triggerHitStop` + cleanup, `TraumaCameraShake` (Rig 2 tầng + Zoom Punch + Recoil), `SmoothCameraFollow2D`, `BeatSyncDriver` (BPM) | [combat-juice-and-camera.md](./references/combat-juice-and-camera.md) |
| **Particles & Trails** | `GhostTrail2D` (`NodePool`), `MotionStreak` + `reset()`, `ParticleSystem2D` runtime pooling, `PooledBurstVFX` (confetti / tia lửa) | [particles-and-trails.md](./references/particles-and-trails.md) |
