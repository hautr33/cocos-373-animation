---
name: cocos-373-animation
description: >-
  Chuyên gia kiến trúc và diễn hoạt bằng code cho Cocos Creator 3.7.3 (TypeScript, Tween, Custom 2D Shader .effect, Procedural Animation, AnimationClip/Marionette/Spine, Game Feel & Juice). Sử dụng skill này làm điểm điều phối chính khi thiết kế, lựa chọn kỹ thuật, hoặc kiểm tra tính tương thích Cocos Creator 3.7.3 cho mọi hiệu ứng UI, nhân vật, VFX và camera.
---

# Cocos Creator 3.7.3 Code-Driven Animation Hub

Skill điều phối trung tâm tổng hợp toàn bộ kỹ thuật diễn hoạt bằng code trên **Cocos Creator 3.7.3**, kết hợp tinh hoa từ Unity (DOTween, UIEffect, Animation Rigging, Cinemachine), Godot (Tweens, Verlet/IK, CanvasItem shaders), Unreal (Montages, Material Instances) và các nguyên lý Game Feel kinh điển.

---

## 1. Bộ Quy Tắc Tương Thích Bắt Buộc (Cocos Creator 3.7.3)

Mọi code TypeScript và shader `.effect` xuất ra **BẮT BUỘC** tuân thủ các quy tắc dưới đây:

### 1.1. Cấm API của bản 3.8+ hoặc API đã Deprecated
- ❌ **KHÔNG dùng `tween.pause()` / `tween.resume()`**: Chưa ổn định hoặc khác hành vi ở 3.7.3. Hãy dùng `TweenSystem.instance.ActionManager.pauseTarget(target)` / `resumeTarget(target)` hoặc tự quản lý bộ đếm thời gian qua `dt`.
- ❌ **KHÔNG dùng `bezierTo` / `bezierBy`**: Đã bị loại bỏ từ Cocos 3.x. Tự tính nội suy Bezier bậc 2/3 trong `onUpdate` của `tween(proxy)`.
- ❌ **KHÔNG dùng `sprite.getMaterial(0)`**: Đã deprecated ở 3.7.3 và làm thay đổi material dùng chung của mọi Sprite khác. Luôn dùng `sprite.getMaterialInstance(0)`.
- ❌ **KHÔNG dùng Post-Processing Pipeline chuẩn 3.8+**: Ở 3.7.3, muốn làm Blur/Vignette/Chromatic Aberration toàn màn hình 2D, phải dùng **Camera phụ → `RenderTexture` → Fullscreen `Sprite` gắn shader bật macro `SAMPLE_FROM_RT`**.
- ❌ **KHÔNG dùng `AnimationController` (Marionette) chung Node với `Animation` hoặc `SkeletalAnimation`**: Chúng xung đột component slot trên cùng một Node; `sp.Skeleton` (Spine) cũng tự quản lý track độc lập thay vì chạy qua Marionette.

### 1.2. Quản lý Material & Chống Vỡ Auto-Batching
- Gọi `sprite.getMaterialInstance(0)` sẽ tách Node khỏi Auto-Batching (tăng Draw Call).
- Với hiệu ứng tạm thời (Hit Flash, Dissolve chết, Freeze), **luôn lưu lại `originalMat = sprite.customMaterial` (hoặc `null`) trước khi sửa** và khôi phục `sprite.customMaterial = originalMat` khi tween kết thúc để gộp Draw Call trở lại.

### 1.3. An toàn Tween, Vòng đời Node & Zero-GC
- **Dừng xung đột**: Luôn gọi `Tween.stopAllByTarget(node)` (và `Tween.stopAllByTarget(uiOpacity)` nếu tween opacity) trước khi chạy tween mới.
- **Proxy Tween Cancellation**: `Tween.stopAllByTarget(node)` **KHÔNG** tự động dừng `tween(proxy)` (ví dụ tween số, tween Bezier, tween shader uniform). Luôn lưu `Tween<any>` vào `WeakMap<object, Tween<any>>` gắn theo `node`/`label`/`sprite` để `.stop()` khi kích hoạt lại.
- **Guard `isValid`**: Trong mọi callback `onUpdate` và `.call()` của Tween hoặc `setTimeout`, luôn kiểm tra `if (!node.isValid) return;`.
- **Dọn dẹp**: Hủy toàn bộ tween đang chạy trong `onDestroy()` / `onDisable()`.
- **Zero-GC trong `update(dt)` / `onUpdate`**: Tuyệt đối không tạo `new Vec3()`, `new Color()`, `new Vec4()` bên trong vòng lặp frame; dùng biến tạm ở cấp module hoặc class (`private _tmpVec3 = new Vec3()`).
- **NodePool**: Bắt buộc dùng `NodePool` cho hiệu ứng sinh nhiều node (Ghost Trail, Coin bay, Damage Number, Confetti/Sparks).
- **Frame-rate Independence**: Mọi nội suy trong `update(dt)` dùng Exponential Damping `1 - Math.exp(-lambda * dt)` và kẹp `dt = Math.min(dt, 0.05)` để không nổ lò xo/Verlet khi tụt FPS.

### 1.4. Chuẩn Shader `.effect` cho 2D Sprite 3.7.3
- Include chuẩn:
  - `#include <builtin/uniforms/cc-global>`
  - `#if USE_LOCAL` → `#include <builtin/uniforms/cc-local>`
  - `#include <builtin/internal/embedded-alpha>`
  - `#include <builtin/internal/alpha-test>`
  - `#include <builtin/internal/sprite-texture>` (tự động cấp `cc_spriteTexture` đúng binding của 3.7.3).
- Đọc pixel sprite: Bắt buộc dùng `CCSampleWithAlphaSeparated(cc_spriteTexture, uv)` để hỗ trợ ảnh tách kênh alpha (ETC1/PVRTC).
- **UBO & std140 Alignment**: Mọi uniform tùy biến trong `properties` phải nằm trong một block UBO tên viết hoa (VD: `uniform Constant { ... };`) và sắp xếp đúng thứ tự **vec4 → vec2 → float** (tổng kích thước là bội số 16 bytes) để không lỗi biên dịch trên WebGL2 / Metal / Vulkan.
- **Dynamic Atlas (`uvRect`)**: Mặc định SpriteFrame bị gộp vào Dynamic Atlas làm `uv0` lệch khỏi `[0, 1]`. Mọi shader phụ thuộc tọa độ cục bộ (Dissolve, Streamer, Wave, Fake 3D Tilt, Shockwave, Liquid Fill, Pixelate) phải truyền `uvRect = vec4(uMin, vMin, uWidth, vHeight)` từ TypeScript hoặc tắt `packable` trên SpriteFrame.

---

## 2. Ma Trận Chọn Kỹ Thuật & Điều Hướng Skill Con

| Nhóm hiệu ứng / Bài toán | Kỹ thuật khuyên dùng | Skill cần nạp |
| :--- | :--- | :--- |
| **UI Pop-in/Out, Button Squash, Staggered List, Nhảy số, Thanh máu trễ, Lật bài 2.5D, Typewriter** | `tween`, `UIOpacity`, `WeakMap` proxy tween, Bezier | [cocos-373-tween-and-juice](../cocos-373-tween-and-juice/SKILL.md) |
| **Game Feel chiến đấu: Hit-Stop, Camera Shake (Trauma), Zoom Punch, Smooth Follow, Ghost Trail, Sparks** | `setTimeScale` + `setTimeout`, Rig Camera, `NodePool`, `MotionStreak` | [cocos-373-tween-and-juice](../cocos-373-tween-and-juice/SKILL.md) |
| **Pixel VFX trên Sprite: Hit Flash, Dissolve, Streamer, Outline/Glow, Gió, Fake 3D, Glitch, Water, Liquid Fill, Shockwave, Jelly** | Custom `.effect` + `getMaterialInstance(0)` + `uvRect` | [cocos-373-shaders-2d](../cocos-373-shaders-2d/SKILL.md) |
| **Post-Processing 2D & Chuyển cảnh toàn màn hình (Blur, Vignette, Iris Wipe, Clock Wipe)** | Secondary Camera → `RenderTexture` + `SAMPLE_FROM_RT` | [cocos-373-shaders-2d](../cocos-373-shaders-2d/SKILL.md) |
| **Chuyển động vật lý mượt, Tóc/Áo choàng/Rắn, Chân nhện bước, Nghiêng theo vận tốc, Quỹ đạo cong, Vệt chém Ribbon** | Second-Order Dynamics, Exponential Damping, Verlet, 2-Bone IK / FABRIK, Catmull-Rom LUT, Dynamic Mesh | [cocos-373-procedural-motion](../cocos-373-procedural-motion/SKILL.md) |
| **Tạo `AnimationClip` bằng code, 3D Baked/Realtime `SkeletalAnimation`, Marionette `AnimationController`, Spine, DragonBones, Stepped 12fps** | `VectorTrack`/`RealTrack`/`ObjectTrack`, `sp.Skeleton`, `dragonBones.ArmatureDisplay`, `SpriteFrameAnimator` | [cocos-373-clip-and-skeletal](../cocos-373-clip-and-skeletal/SKILL.md) |

---

## 3. Tài Liệu Tham Khảo Nội Bộ & Kiến Thức Nền Tảng

- **Nguyên lý & Combo đa lớp**: Đọc [animation-principles-and-combos.md](./references/animation-principles-and-combos.md) để áp dụng 12 nguyên lý Disney vào code và xem timeline phối hợp (Hit-Stop + Flash + Shake + Sparks + Knockback) cho đòn chí mạng, mở thẻ Gacha, Boss tan rã, Dash lướt.
- **Quy đổi từ Engine khác & Nguồn học thuật**: Đọc [cross-engine-translation-and-sources.md](./references/cross-engine-translation-and-sources.md) khi chuyển logic từ Unity/Godot/Unreal sang Cocos Creator 3.7.3 hoặc tra cứu các repo mã nguồn mở tham khảo.

---

## 4. Quy Trình Trả Lời Chuẩn Khi Tạo Animation

1. **Phân lớp hiệu ứng**: Xác định rõ bài toán cần kết hợp những lớp nào (Transform/Tween, Shader, Procedural Math, Particle/Trail, Camera/TimeScale, Clip/Spine).
2. **Nạp đúng Skill chuyên sâu**: Đọc `SKILL.md` và file `references/*.md` tương ứng của skill con trước khi viết code.
3. **Xuất TypeScript chuẩn 3.7.3**: Đầy đủ `@ccclass`, `@property`, import từ `'cc'`, guard `isValid`, dọn dẹp trong `onDestroy`, không cấp phát rác trong `update(dt)`.
4. **Xuất Shader `.effect` trọn vẹn (nếu dùng)**: Đủ `CCEffect`, `sprite-vs`, `sprite-fs`, UBO std140, kèm hướng dẫn tạo Material, bật `USE_TEXTURE` và xử lý `uvRect` / `packable`.
5. **Ghi chú tối ưu thực chiến**: Nêu rõ tác động Draw Call (auto-batching), cách dùng `NodePool`, hoặc giải pháp fallback trên thiết bị yếu.
