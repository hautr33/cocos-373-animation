---
name: cocos-373-clip-and-skeletal
description: >-
  Chuyên gia điều khiển hệ thống Animation gốc của Cocos Creator 3.7.3 bằng code: tạo AnimationClip động (VectorTrack, RealTrack, ObjectTrack, createWithSpriteFrames), Animation/AnimationState (crossFade, events), 3D SkeletalAnimation (useBakedAnimation, sockets), Marionette AnimationController, Spine (sp.Skeleton multi-track, bone override, CacheMode), DragonBones, và Frame-by-Frame / Stepped "On Twos" / Smear Frame animation.
---

# Cocos Creator 3.7.3 — Clip, Skeletal, Spine & Frame Animation

Skill tổng hợp toàn bộ kỹ thuật diễn hoạt dựa trên **Keyframe Clip**, **Skeletal Rig**, **State Machine** và **Frame-by-Frame / Stylized Animation** trên Cocos Creator 3.7.3.

---

## 1. Quy Tắc Tương Thích Hệ Thống Animation Ở 3.7.3

1. **Xung đột component Marionette**: `animation.AnimationController` (Marionette `.animgraph`) **không thể** gắn chung Node với `Animation` hoặc `SkeletalAnimation`.
2. **Spine hoạt động độc lập**: `sp.Skeleton` dùng hệ thống track riêng của Spine Runtime (`setAnimation`, `addAnimation`, `TrackEntry`), không điều khiển qua Marionette.
3. **Cache Mode của Spine & DragonBones**:
   - Muốn đọc/chỉnh xương thời gian thực (`findBone`, `updateWorldTransform`, `setMix`, trộn đa track), bắt buộc để **`REALTIME`** (với `SHARED_CACHE` hoặc `PRIVATE_CACHE`, xương được bake trước nên không hỗ trợ sửa bone runtime).
   - Muốn spawn hàng trăm quái giống nhau để tối ưu CPU/Draw Call, dùng **`SHARED_CACHE`**.
4. **Hủy Event Listener**: Luôn `.off(...)` sự kiện `Animation.EventType` hoặc `dragonBones.EventObject` trong `onDestroy()` để tránh rò rỉ bộ nhớ.

---

## 2. Tài Liệu Chi Tiết Trong Skill

| Chủ đề | Nội dung chính | Tài liệu |
| :--- | :--- | :--- |
| **Clips, 3D & Marionette** | Tạo `AnimationClip` bằng code (`VectorTrack`, `RealTrack`, `ObjectTrack`, `TrackPath`, `createWithSpriteFrames`), `AnimationState` & `crossFade`, 3D `SkeletalAnimation` (`useBakedAnimation`), `animation.AnimationController` | [programmatic-clips-and-marionette.md](./references/programmatic-clips-and-marionette.md) |
| **Spine & DragonBones** | `sp.Skeleton` (`setMix`, multi-track, `findBone` + `updateWorldTransform`, `sp.SpineSocket`, skin/attachment swap, bảng so sánh `AnimationCacheMode`), `dragonBones.ArmatureDisplay` | [spine-and-dragonbones.md](./references/spine-and-dragonbones.md) |
| **Frame & Stylized 2D** | `SpriteFrameAnimator` (thời lượng từng frame, event frame, pause/resume), **Stepped Animation "On Twos" (12fps/15fps)** giữ gameplay 60fps, **Smear Frame & Hit Silhouette** | [frame-and-stylized-animation.md](./references/frame-and-stylized-animation.md) |
