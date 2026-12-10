---
name: cocos-373-procedural-motion
description: >-
  Chuyên gia Procedural Animation toán học cho Cocos Creator 3.7.3: Exponential Damping độc lập FPS, Second-Order Spring Dynamics (f, z, r), SmoothDamp, Velocity Squash & Stretch, Verlet Rope/Cape, Follow Chain (rắn/xúc tu), Two-Bone IK, FABRIK, Procedural Foot Stepper (dáng đi chân nhện), Catmull-Rom Arc-Length Spline và Dynamic Mesh Ribbon Trail. Sử dụng skill này khi chuyển động cần phản ứng vật lý theo thời gian thực thay vì keyframe tĩnh.
---

# Cocos Creator 3.7.3 — Procedural Motion & Kinematics

Skill chuyên sâu về diễn hoạt bằng toán học thời gian thực (`update(dt)` / `lateUpdate(dt)`), giúp nhân vật, dây/áo choàng, tay chân IK, camera và vệt chém có sức nặng, quán tính và độ sống động hữu cơ mà không cần hệ thống vật lý nặng.

---

## 1. Nguyên Tắc Cốt Lõi Cho Procedural Loop Ở Cocos 3.7.3

1. **Độc lập tần số quét (Frame-rate Independence)**:
   - ❌ Tuyệt đối không dùng `math.lerp(a, b, 0.1)` trong `update(dt)`. Ở 120Hz nó nhanh gấp đôi 60Hz.
   - ✅ Luôn dùng Exponential Damping: `alpha = 1 - Math.exp(-lambda * dt)`.
2. **Chống Nổ Tích Phân (`dt` Clamping)**:
   - Khi chuyển tab trình duyệt hoặc tụt FPS đột ngột, `dt` có thể nhảy lên `0.5s+`, làm lò xo/Verlet văng mất kiểm soát. Luôn kẹp `const clampedDt = Math.min(dt, 0.05);`.
3. **Ổn Định Hóa Second-Order Dynamics**:
   - Sử dụng cận dưới `k2Stable = Math.max(k2, Math.max(dt * dt / 2 + dt * k1 / 2, dt * k1))` để mô phỏng lò xo tần số cao không bị nổ ở 30–60 FPS.
4. **Zero-GC**: Mọi phép cộng/trừ `Vec2` / `Vec3` trong vòng lặp frame đều dùng biến tạm cấp class hoặc module.

---

## 2. Tài Liệu Chi Tiết Trong Skill

| Chủ đề | Nội dung chính | Tài liệu |
| :--- | :--- | :--- |
| **Springs & Damping** | `damp`, `dampVec3`, `dampAngle` (shortest arc), `SecondOrderDynamics1D`/`Vec3` (bảng preset), `smoothDamp`, `VelocitySquashLean2D` | [springs-and-damping.md](./references/springs-and-damping.md) |
| **Verlet, Chains & IK 2D** | `VerletChain2D` (dây/áo choàng), `FollowChain2D` (rắn/đuôi có giới hạn góc), `solveTwoBoneIK2D`, `solveFabrik2D`, `ProceduralFootStepper2D` | [verlet-and-ik-2d.md](./references/verlet-and-ik-2d.md) |
| **Splines & Ribbon Trails** | `CatmullRomPath` (kèm Arc-Length LUT đều tốc độ), `HomingSteering2D`, `GraphicsRibbonTrail2D`, `DynamicMeshSlashTrail` (`createDynamicMesh`) | [splines-and-mesh-trails.md](./references/splines-and-mesh-trails.md) |
