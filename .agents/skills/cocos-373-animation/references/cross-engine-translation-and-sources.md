# Quy Đổi Kỹ Thuật Từ Engine Khác & Nguồn Tham Khảo Cho Cocos Creator 3.7.3

Tài liệu giúp lập trình viên quen thuộc với **Unity**, **Godot**, hoặc **Unreal Engine** chuyển đổi trực tiếp tư duy diễn hoạt sang **Cocos Creator 3.7.3** mà không vấp lỗi API.

---

## 1. Bảng Quy Đổi Xuyên Engine (Cross-Engine Translation Matrix)

| Kỹ thuật / Khái niệm | Unity | Godot 4 | Cocos Creator 3.7.3 (Cách làm chuẩn) | Lưu ý tương thích 3.7.3 |
| :--- | :--- | :--- | :--- | :--- |
| **Tweening & Sequencing** | `DOTween` (`DOMove`, `DOPunchScale`, `DOShakePosition`, `async/await`) | `SceneTreeTween` (`create_tween()`, `tween_property()`) | `tween(target)` + `playTweenAsync()` + helper `tweenPunch*` / `tweenShakePosition` + `WeakMap` proxy cancel | Không có `bezierTo`, không dùng `tween.pause()` (dùng `TweenSystem.instance.ActionManager`). |
| **Time Freeze / Hit-Stop** | `Time.timeScale = 0.05f` + `WaitForSecondsRealtime` | `Engine.time_scale = 0.05` + `get_tree().create_timer(..., true, false, true)` | `director.getScheduler().setTimeScale(0.05)` + `setTimeout` | `setTimeout` chạy theo thời gian thực nên không bị đóng băng bởi `setTimeScale`. |
| **Camera Follow & Shake** | `Cinemachine` Virtual Camera + Noise Impulse | `Camera2D` smoothing + `offset` noise | Rig tách 2 Node: Parent chạy `SmoothCameraFollow2D` (exponential damp), Child chạy `TraumaCameraShake` | Không sửa trực tiếp `position` của cùng 1 node ở cả Follow và Shake. |
| **2D Sprite Shader Effects** | `Shader Graph` / `mob-sakai/UIEffect` / `MaterialPropertyBlock` | `CanvasItem` `.gdshader` (`TEXTURE`, `UV`, `TIME`) | Custom `.effect` + `sprite.getMaterialInstance(0)` + `syncSpriteUVRect()` | Dùng `CCSampleWithAlphaSeparated`, std140 UBO, và trả `customMaterial = null` sau khi xong để giữ batching. |
| **Full-Screen Post-Processing** | URP Post-Processing Volume / `ScriptableRenderPass` | `BackBufferCopy` / `SubViewport` + CanvasLayer shader | Camera phụ render vào `RenderTexture` → Fullscreen `Sprite` bật macro `SAMPLE_FROM_RT` | Bản 3.7.3 chưa có Post-Process Pipeline hoàn chỉnh như bản 3.8+. |
| **Secondary Spring Motion** | C# `SecondOrderDynamics` / `SpringBone` | GDScript Second-Order Dynamics / `DampedSpringJoint2D` | `SecondOrderDynamics1D` / `SecondOrderDynamicsVec3` trong `update(dt)` | Bắt buộc clamp `dt <= 0.05` và ổn định hóa `k2`. |
| **Verlet Rope / Cape / Chain** | Custom `Job` / `Obi Rope` / Verlet script | `Line2D` + Verlet loop trong `_process(delta)` | `VerletChain2D` hoặc `FollowChain2D` vẽ bằng `Graphics` hoặc điều khiển mảng `Node` | Giải constraint 3–6 vòng lặp mỗi frame để dây không bị co giãn quá mức. |
| **2D Inverse Kinematics (IK)** | `2D IK` Package (Limb, CCD, FABRIK) | `Skeleton2D` + `SkeletonModification2DFABRIK` | `solveTwoBoneIK2D()` (Law of Cosines) & `solveFabrik2D()` lên `Node.position` / `angle` | Áp dụng tốt cho cánh tay ngắm súng, chân nhện/robot (`ProceduralFootStepper2D`). |
| **Ribbon / Sword Slash Trail** | `TrailRenderer` / `LineRenderer` | `Line2D` / `ImmediateMesh` | `MotionStreak` (đơn giản), `GraphicsRibbonTrail2D`, hoặc `utils.MeshUtils.createDynamicMesh` + `MeshRenderer` | `MotionStreak` cần gọi `.reset()` khi teleport; Dynamic Mesh hỗ trợ UV mapping chuẩn cho shader vệt kiếm. |
| **Skeletal State Machine** | `Animator` Controller + Blend Tree + Layers | `AnimationTree` (StateMachine + BlendSpace) | 3D: `animation.AnimationController` (Marionette `.animgraph`)<br>2D: `sp.Skeleton` (`setMix`, multi-track) | Không gắn `AnimationController` chung node với `Animation` hoặc `SkeletalAnimation`. |
| **Code-Generated Clips** | `new AnimationClip()` + `SetCurve()` | `Animation.new()` + `track_insert_key()` | `new AnimationClip()` + `animation.VectorTrack` / `RealTrack` / `ObjectTrack` + `TrackPath` | Gán keyframe theo thứ tự tăng dần thời gian qua `curve.assignSorted(...)`. |

---

## 2. Nguồn Tham Khảo Uy Tín Đã Tổng Hợp

### Tài liệu & Mã nguồn Cocos Creator 3.7.x
1. **Cocos Engine Official (`cocos/cocos-engine`, nhánh `v3.7.x`)**:
   - Đường dẫn chuẩn trong engine: `editor/assets/effects/builtin-sprite.effect`, `builtin/uniforms/cc-global`, `builtin/internal/sprite-texture`, `builtin/internal/embedded-alpha`.
   - API chính thức: `Tween`, `TweenSystem.instance.ActionManager`, `AnimationClip`, `animation.VectorTrack`, `sp.Skeleton`, `utils.MeshUtils.createDynamicMesh`.
2. **CocosCreatorShader (`CocosCreatorShader/CocosCreatorShader`, nhánh `v3.7.x`)**:
   - Bộ sưu tập shader 2D thực chiến cho Cocos 3.7+: Dissolve, Flash Light, Gaussian Blur, Water Spread, Glow, Sine Wave, Streamer, Mosaic.
3. **BricL / CC3.SpriteEffect & knottttt / VibeShader**:
   - Chuyển thể kiến trúc `mob-sakai/UIEffect` (Unity) sang Cocos Creator 3.x dưới dạng component + `.effect`, nhấn mạnh quy tắc tắt `packable` hoặc xử lý `uvRect`.
4. **macodeth / CocosShader2D & foupwang / ShadersForCocosCreator**:
   - Các kỹ thuật Flag Wave, Fake 3D Perspective, Barrel/Shockwave Distortion, Pixelate, Outline, WaterWave tương thích GLSL 300 es trên Cocos 3.7+.

### Kiến thức Toán học & Game Feel Nền tảng (Cross-Engine)
5. **t3ssel8r — *"Giving Personality to Procedural Animations using Math"***:
   - Hệ động lực học bậc 2 (`SecondOrderDynamics`) với 3 tham số trực quan $(f, \zeta, r)$ và công thức ổn định bước thời gian rời rạc cho chuyển động hữu cơ, dự đoán (anticipation) và quá đà (overshoot).
6. **Martin Jonasson & Petri Purho — *"Juice It or Lose It"***:
   - Triết lý biến prototype thô thành trải nghiệm giàu cảm xúc bằng Tween + Squash/Stretch + Particles + Audio + Camera.
7. **Jan Willem Nijman (Vlambeer) — *"The Art of Screenshake"*** & **Squirrel Eiserloh — *"Math for Game Programmers: Juicing Your Cameras With Math"***:
   - Mô hình `Trauma` bình phương ($trauma^2$), kết hợp dịch chuyển + góc xoay + Hit-Stop + Zoom Punch.
8. **Frank Thomas & Ollie Johnston — *The Illusion of Life: Disney Animation***:
   - 12 nguyên lý diễn hoạt cốt lõi được thích nghi cho game tương tác (đặc biệt nhấn mạnh Timing, Anticipation, Arcs, Follow-Through, Exaggeration).
9. **Freya Holmér — *"Lerp Smoothing is Broken"***:
   - Chứng minh `lerp(a, b, 0.1)` phụ thuộc FPS và công thức chuẩn frame-rate independent: `1 - Math.exp(-lambda * dt)`.
10. **Andrey Mishakin / Rain World Procedural Animation Talks**:
    - Kỹ thuật Procedural Gait (`ProceduralFootStepper2D`) và Follow Chain (`FollowChain2D`) cho sinh vật 2D không cần sprite sheet phức tạp.
