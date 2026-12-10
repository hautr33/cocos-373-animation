# Cocos Creator 3.7.3 — Code-Driven Animation Skill Suite

Kho lưu trữ tổng hợp toàn bộ kỹ thuật **diễn hoạt (animation) bằng code cho Cocos Creator 3.7.3**, kết hợp chuẩn API chính xác của phiên bản 3.7.3 với các kỹ thuật tối ưu từ **Unity**, **Godot**, **Unreal Engine** và nguyên lý **Game Feel / Juice**.

---

## Live Demo (GitHub Pages)

- **URL**: https://hautr33.github.io/cocos-373-animation/
- **Animation #01 — Cyber Dash & Impact Juice** ([FirstAnimationDemo.ts](./assets/scripts/demos/FirstAnimationDemo.ts), [AnimationUtils.ts](./assets/scripts/core/AnimationUtils.ts)):
  - **Bezier Dash + Anticipation**: Nhún lấy đà + lao theo đường cong Quadratic Bezier (`expoOut`).
  - **Verlet Flowing Cape**: Áo choàng 8 đốt mô phỏng bằng Verlet Integration (gió, trọng lực, 5 vòng constraint).
  - **Second-Order Spring Orb**: Quả cầu năng lượng bám theo bằng hệ lò xo bậc 2 ($f=3.2, \zeta=0.45, r=0.2$).
  - **Pooled VFX & Camera Juice**: Ghost Trail (`NodePool`), Ribbon Slash Trail (`Graphics`), Shockwave Ring, 45ms Hit-Stop, Trauma Camera Shake + Zoom Punch, tia lửa & chữ sát thương dùng `NodePool`.
  - **Tương tác**: Chạm/click bất kỳ đâu trên màn hình để Dash tới điểm đó, hoặc dùng các nút `DASH STRIKE`, `SPRING BURST`, `AUTO: ON/OFF`.

### Tự Build Lại Lên `docs/` Để Deploy GitHub Pages

```bash
npm run build:pages
```

Script [scripts/build-pages.sh](./scripts/build-pages.sh) sẽ chạy Cocos Creator 3.7.3 CLI build `web-mobile` (có `md5Cache=true`), xuất sang `docs/`, thêm `.nojekyll`, và GitHub Actions ([.github/workflows/deploy-pages.yml](./.github/workflows/deploy-pages.yml)) tự động deploy mỗi khi push lên nhánh `main`.

---

## Cấu Trúc Bộ Skill (`.agents/skills/`)

```text
.agents/skills/
├── cocos-373-animation/                 # Hub điều phối chính, quy tắc 3.7.3 & combo đa lớp
│   ├── SKILL.md
│   └── references/
│       ├── animation-principles-and-combos.md
│       └── cross-engine-translation-and-sources.md
├── cocos-373-tween-and-juice/           # Tween, Bezier, UI Micro-interactions, Camera & VFX Pool
│   ├── SKILL.md
│   └── references/
│       ├── tween-patterns.md
│       ├── ui-microinteractions.md
│       ├── combat-juice-and-camera.md
│       └── particles-and-trails.md
├── cocos-373-shaders-2d/                # Custom 2D Shader (.effect), uvRect & RenderTexture Post-FX
│   ├── SKILL.md
│   └── references/
│       ├── shader-fundamentals-373.md
│       ├── sprite-vfx-catalog.md        # 14 shader 2D thực chiến (std140 + uvRect)
│       └── screen-and-ui-transitions.md # Post-Processing 2D & 4 chế độ chuyển cảnh
├── cocos-373-procedural-motion/         # Toán học thời gian thực: Springs, Verlet, IK & Trails
│   ├── SKILL.md
│   └── references/
│       ├── springs-and-damping.md
│       ├── verlet-and-ik-2d.md
│       └── splines-and-mesh-trails.md
└── cocos-373-clip-and-skeletal/         # AnimationClip động, 3D Skeletal, Marionette, Spine & Stylized
    ├── SKILL.md
    └── references/
        ├── programmatic-clips-and-marionette.md
        ├── spine-and-dragonbones.md
        └── frame-and-stylized-animation.md
```

---

## Tổng Quan 5 Skills

| Skill | Phạm vi chuyên sâu | Entry Point |
| :--- | :--- | :--- |
| **`cocos-373-animation`** | Bộ quy tắc tương thích 3.7.3, ma trận chọn kỹ thuật, 12 nguyên lý Disney, 4 công thức Combo đa lớp, bảng quy đổi Unity/Godot/Unreal | [SKILL.md](./.agents/skills/cocos-373-animation/SKILL.md) |
| **`cocos-373-tween-and-juice`** | `WeakMap` proxy tween, `ActionManager` pause/resume, Bezier 2/3, DOTween Punch/Shake, UI Pop/Button/HP trễ/Lật thẻ/Typewriter/Coin Arc, Trauma Camera Rig, Hit-Stop, Ghost Trail & Burst `NodePool` | [SKILL.md](./.agents/skills/cocos-373-tween-and-juice/SKILL.md) |
| **`cocos-373-shaders-2d`** | Khung `.effect` 3.7.3 (`CCSampleWithAlphaSeparated`, std140 UBO, `uvRect`), 14 shader 2D (Hit Flash, Dissolve, Streamer, Outline, Wind, Fake 3D, Grayscale, Shockwave, Glitch, Water, Liquid Fill, Hologram, Pixelate, Vertex Jelly), Post-FX qua `RenderTexture` & Screen Transitions | [SKILL.md](./.agents/skills/cocos-373-shaders-2d/SKILL.md) |
| **`cocos-373-procedural-motion`** | Exponential Damping, Second-Order Dynamics $(f, \zeta, r)$, `smoothDamp`, Velocity Squash & Lean, Verlet Rope/Cape, Follow Chain, Two-Bone IK & FABRIK, Foot Stepper, Catmull-Rom Arc-Length LUT, Homing Steering, Dynamic Mesh Slash Trail | [SKILL.md](./.agents/skills/cocos-373-procedural-motion/SKILL.md) |
| **`cocos-373-clip-and-skeletal`** | `AnimationClip` tạo từ code (`VectorTrack`, `RealTrack`, `ObjectTrack`), `AnimationState`, 3D `SkeletalAnimation` (`useBakedAnimation`), Marionette, Spine `sp.Skeleton` (multi-track, bone aim override, `AnimationCacheMode`), DragonBones, Stepped 12fps & Smear Frame | [SKILL.md](./.agents/skills/cocos-373-clip-and-skeletal/SKILL.md) |

---

## Cam Kết Tương Thích Cocos Creator 3.7.3

- **Không dùng API 3.8+ hoặc đã deprecated**: Tránh `tween.pause()`/`resume()`, `bezierTo`/`bezierBy`, `sprite.getMaterial(0)`, và Post-Process Pipeline của 3.8+.
- **Bảo toàn Auto-Batching & Bộ nhớ**: Khôi phục `customMaterial` sau hiệu ứng tạm thời, dùng `NodePool` cho hiệu ứng lặp nhiều node, Zero-GC trong `update(dt)`, hủy tween/listener trong `onDestroy()`.
- **Chuẩn hóa Shader `.effect`**: Đầy đủ `<builtin/...>`, `CCSampleWithAlphaSeparated`, căn chỉnh UBO `std140`, và xử lý Dynamic Atlas bằng `uvRect`.
