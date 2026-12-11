# Cocos Creator 3.7.3 — Code-Driven Animation Skill Suite

Kho lưu trữ tổng hợp toàn bộ kỹ thuật **diễn hoạt (animation) bằng code cho Cocos Creator 3.7.3**, kết hợp chuẩn API chính xác của phiên bản 3.7.3 với các kỹ thuật tối ưu từ **Unity**, **Godot**, **Unreal Engine** và nguyên lý **Game Feel / Juice**.

---

## Interactive Animation Hub (GitHub Pages)

- **URL**: https://hautr33.github.io/cocos-373-animation/
- **Deep link**: `?demo=<id>` — ví dụ [`?demo=shader-vfx-lab`](https://hautr33.github.io/cocos-373-animation/?demo=shader-vfx-lab), [`?demo=spring-easing-lab`](https://hautr33.github.io/cocos-373-animation/?demo=spring-easing-lab).
- **Phím tắt**: `Space` pause/play · `.` step +1 frame · `R` replay · `1` / `2` / `3` = Slow-Mo `0.2x` / `0.5x` / `1x` · `M` bật/tắt âm thanh · `I` thu/mở Inspector · `/` tìm kiếm.
- **Inspector**: `Reset` đưa mọi param về mặc định · `Copy Snippet` copy đoạn code Cocos 3.7.3 đã điền sẵn giá trị đang chỉnh.

### Kiến trúc Hybrid: HTML Gallery Shell + Cocos Creator 3.7.3 Stage

```text
┌──────────────── build-templates/web-mobile/index.ejs (HTML Shell) ────────────────┐
│ Sidebar: search · category pills · demo list    Top bar: Slow-Mo · Pause · Step ·  │
│                                       Replay · FPS/DC · Sound · Link · Code · Insp │
│ ┌──────────── #GameDiv (Cocos 3.7.3 canvas, resize theo khung Stage) ──────────┐  │
│ │  HubController (Canvas) → StageRoot → DemoHost → Demo_<id> (BaseAnimationDemo) │  │
│ └────────────────────────────────────────────────────────────────────────────────┘  │
│ Inspector (phải / bottom sheet mobile): Reset · Copy Snippet · control tự render    │
└──────────────────────── window.__ANIM_HUB__ (bridge 2 chiều) ──────────────────────┘
```

| File | Vai trò |
| :--- | :--- |
| [hub/DemoTypes.ts](./assets/scripts/hub/DemoTypes.ts) | `DemoCategory`, `DemoParamDef` (`slider`/`toggle`/`select`/`action`, hỗ trợ `visibleWhen`), `DemoMeta`, `DemoContext` |
| [hub/BaseAnimationDemo.ts](./assets/scripts/hub/BaseAnimationDemo.ts) | Vòng đời `onEnter` / `onExit` / `onParamChanged` / `onAction` / `onReplay` / `onUpdate`; `exit()` tự dọn tween (node + proxy `WeakMap` + uniform), `NodePool`, listener, delayed call, `cancelHitStop()`, reset camera shake/zoom; `resetParams()` và `getCodeSnippet()` (demo override) |
| [hub/HubController.ts](./assets/scripts/hub/HubController.ts) | `@ccclass('HubController')` gắn trên `Canvas` của `animation.scene`; quản lý StageRoot, resolution policy động (vùng an toàn 960×640, `FIXED_HEIGHT` khi khung rộng / `FIXED_WIDTH` khi khung cao, nền 2600×1800 → không letterbox), Slow-Mo, Pause/Step, stats (FPS thực + `director.root.device.numDrawCalls`), deep link `?demo=`, bridge + event `anim-hub-ready` / `anim-hub-demo-changed` / `anim-hub-param-changed` |
| [hub/DemoRegistry.ts](./assets/scripts/hub/DemoRegistry.ts) | Danh sách plugin demo — thêm demo mới = 1 dòng |
| [hub/StageFx.ts](./assets/scripts/hub/StageFx.ts) | Trauma Camera Shake + Zoom Punch dùng chung, áp kiểu delta để không giẫm lên căn chỉnh của `Canvas` |
| [hub/CanvasAtlas.ts](./assets/scripts/hub/CanvasAtlas.ts) | Atlas runtime vẽ bằng `<canvas>` → 1 `Texture2D` dùng chung cho nhiều `SpriteFrame` (shape động batch được) |
| [core/TimeScale.ts](./assets/scripts/core/TimeScale.ts) | Global time scale bọc `director.tick(dt)` — Slow-Mo, Hit-Stop, `setPaused()` (truyền `dt = 0`, vẫn render) và `stepFrame()` (đúng 1 frame `1/60`) |
| [core/SoundSynth.ts](./assets/scripts/core/SoundSynth.ts) | SFX procedural bằng Web Audio (`playWhoosh/Impact/Slash/Pop/Coin/Flip`), `AudioContext` tạo ở user gesture đầu tiên, mute lưu `localStorage` |
| [core/ShaderUtils.ts](./assets/scripts/core/ShaderUtils.ts) | `syncSpriteUVRect`, `tweenMaterialFloat` / `tweenShaderFloat` (hủy qua `WeakMap`, khôi phục `customMaterial`) |

> **Lưu ý 3.7.3**
> - `director.getScheduler().setTimeScale()` chỉ ảnh hưởng callback của Scheduler — **không** làm chậm `Component.update`, `TweenSystem` hay `cc_time` của shader. Vì vậy Hit-Stop, Slow-Mo và Pause/Step đều đi qua `core/TimeScale.ts` (scale `dt` ngay tại `director.tick`). Không dùng `director.pause()` vì nó ngừng cả render.
> - Mỗi component `Graphics` được commit bằng `commitModel` → luôn ≥ 1 draw call và không batch. Shape động nên vẽ một lần vào `CanvasAtlas` rồi hiển thị bằng `Sprite`; `Label` dùng `CacheMode.CHAR` và đặt liền nhau. `ui-microinteractions` nhờ vậy giảm từ ~47 xuống **4 draw call**.
> - Engine gọi `stopPropagation()` cho `keydown` trên `#GameCanvas`, nên phím tắt của Shell được bắt ở capture phase trên `window`.

### Bridge `window.__ANIM_HUB__`

```ts
getDemos(): DemoMeta[]
getCurrentDemoId(): string
selectDemo(id: string): void
setParam(key: string, value: any): void
getParamValues(): Record<string, number | boolean | string>
triggerAction(actionId: string): void
replay(): void
setTimeScale(scale: number): void   // 0.2 | 0.5 | 1
getTimeScale(): number
getStats(): { fps: number; drawCalls: number }
setPaused(paused: boolean): void    // tự tắt khi chuyển demo
isPaused(): boolean
stepFrame(): void                   // tiến đúng 1 frame (1/60 s)
resetParams(): void
getCodeSnippet(): string
setMuted(muted: boolean): void
isMuted(): boolean
```

### 18 demo, 8 category đang chạy (100% self-contained, không dùng PNG/âm thanh ngoài)

| Demo (`id`) | Category | Nội dung |
| :--- | :--- | :--- |
| [`cyber-dash-juice`](./assets/scripts/demos/CyberDashJuiceDemo.ts) | Combat Juice | **Juice Switch**: toggle `anticipation`, `bezierArc`, `hitStop`, `cameraShake`, `ghostTrail`, `sparks`, `verletCape`, `autoDemo` + action `Trigger Strike`, `Spring Burst`, `All Juice ON/OFF`. Tắt hết để thấy chuyển động thô |
| [`balatro-card-hand`](./assets/scripts/demos/BalatroCardHandDemo.ts) | Casual & Card | **Deckbuilder Card Hand & Score Slam**: quạt bài theo cung tròn với Second-Order Spring, kéo thả + mũi tên Bezier, velocity lean, cộng điểm Base × Mult kiểu Balatro (`CanvasAtlas` + `NodePool`) |
| [`spider-foot-stepper`](./assets/scripts/demos/SpiderFootStepperDemo.ts) | Procedural | **Procedural Spider-Bot**: 2–4 cặp chân (4/6/8 chân) tự bước theo ngưỡng `stepThreshold`, nhịp luân phiên chống giẫm chân, nâng parabol + Two-Bone IK + dust puff |
| [`spring-easing-lab`](./assets/scripts/demos/SpringEasingLabDemo.ts) | Procedural | Second-Order Spring `f (0.5..8)`, `z (0.05..2)`, `r (-2..2)` bám con trỏ + vệt quỹ đạo + đồ thị step response; preset `Bouncy UI` / `Smooth Camera` / `Anticipation` / `Heavy Follow`. **Easing Racer** 6 làn: `linear`, `quadOut`, `cubicInOut`, `backOut`, `elasticOut`, `bounceOut` |
| [`ik-verlet-playground`](./assets/scripts/demos/IKVerletPlaygroundDemo.ts) | Procedural | `Two-Bone IK & FABRIK Arm`, `FollowChain Snake` (giới hạn góc gập), `Verlet Cape/Rope` (kéo thả, nắm dây); sliders `segments`, `gravity`, `wind`, `maxBendDeg` |
| [`shader-vfx-lab`](./assets/scripts/demos/ShaderVfxLabDemo.ts) | 2D Shaders | Thẻ bài vẽ bằng offscreen `<canvas>` → `ImageAsset` → `Texture2D` → `SpriteFrame` (`packable = false`). **50 shader** thật trong [`assets/resources/shaders/`](./assets/resources/shaders/), chia 7 trang gallery (◀ ▶): Combat & Status (hit flash, outline glow, damage tint, freeze, poison, petrify, rainbow), Dissolve & Transitions (dissolve, pixel, radial/iris/diamond wipe, slice, burn paper), Lighting & Shine (sheen, holo foil, rim light, god rays, sparkle, emissive, gold, drop shadow), Distortion & Warp (fake 3D tilt, shockwave, heat haze, ripple, swirl, fisheye, jelly, wind), Retro & Digital (glitch, hologram, pixelate, CRT, 1-bit dither, VHS, chromatic aberration, 4-color handheld), Color & Stylize (color splash, sepia film, hue shift, duotone, pencil sketch, CMY halftone), Elemental & Energy (liquid fill, fire aura, electric arc, frost creep, energy shield, lava). 8 shader gốc viết tay; 42 shader pack sinh bởi [`scripts/gen-shader-pack.py`](./scripts/gen-shader-pack.py) (cùng khung 3.7.3: std140, `uvRect`, vùng đệm 20%) kèm catalog `ShaderPackCatalog.ts` (slider, Auto Animate, Play FX). Material load lười theo trang, thumbnail tự chạy, chọn `None` để trả Sprite về Auto-Batching |
| [`ui-microinteractions`](./assets/scripts/demos/UIMicroInteractionsDemo.ts) | UI & Tween | Delayed White-Bar HP (`-25% HP`, `Heal`), Card Flip 2.5D, Rolling Number (`+500`), Staggered Cascade Grid, Typewriter (ngắt nhịp dấu câu), Pooled Coin Collector Bezier Arc. Cây node `bgLayer` (1 Graphics) → `visualLayer` (Sprite chung atlas) → `labelLayer` (Label CHAR) = **4 draw call** |
| [`stylized-stepped-smear`](./assets/scripts/demos/StylizedSteppedSmearDemo.ts) | Stylized | Hai kiếm sĩ cùng timeline *Anticipation → Fast Slash → Impact Hold → Follow-Through*: trái **Smooth 60 FPS**, phải **Stepped "on twos"** theo `targetFps` (6..30, mặc định 12) trong khi nền/hạt/camera vẫn mượt. Toggle `smearFrame`, `onionSkin`, `hitStop`, `autoSwing`; action `Swing Slash` hoặc click Stage |
| [`camera-director-lab`](./assets/scripts/demos/CameraDirectorLabDemo.ts) | Camera & Cinema | **Virtual 2D Camera**: Smooth Follow + Look-Ahead + Deadzone, Multi-Target Framing tự zoom theo bounding box, Parallax 5 lớp, Boss Intro Cutscene + Letterbox, Directional Recoil Kick và 4 Screen Wipe (`iris`, `diagonal`, `blinds`, `diamond`) |
| [`elemental-spell-vfx`](./assets/scripts/demos/ElementalSpellVfxDemo.ts) | Particles & VFX | **Zero-GC Particle Engine** (200 hạt dùng TypedArray + `CanvasAtlas` batch 1 Draw Call): Fireworks & Confetti, Campfire & Embers, Rain & Ripples, Portal & Magic Circle, Electric Tesla Coils; click Stage để cast trực tiếp |
| [`match3-cascade-juice`](./assets/scripts/demos/Match3CascadeDemo.ts) | Casual & Card | **Match-3 Swap & Cascade**: bảng 6×6 `CanvasAtlas`, swap đàn hồi + rubber-band reject, nổ hạt `NodePool`, rơi trọng lực kèm landing squash & stretch, combo multiplier và nút `3×3 Bomb Blast` |
| [`spline-boids-lab`](./assets/scripts/demos/SplineBoidsLabDemo.ts) | Procedural | **Catmull-Rom Spline LUT vs Raw-t** (kéo thả 6 waypoint + ribbon trail + tốc độ đều theo độ dài cung) và **Boids Flocking Swarm** (đến 140 agent batch 1 Draw Call với Separation/Alignment/Cohesion + lực con trỏ) |
| [`damage-number-styles`](./assets/scripts/demos/DamageNumberStylesDemo.ts) | Combat Juice | **Damage Number Styles**: 5 kiểu số sát thương (Arc văng, Rise nổi, Stack xếp chồng có trần, Shake rung, Sum gom tổng combo) × 5 loại sát thương; crit to hơn + hit-stop + trauma + zoom punch, bao cát flash/squash/knockback bằng spring. Số pooled `NodePool` + `Label` CHAR, update thủ công Zero-GC (~4 DC) |
| [`parry-perfect-timing`](./assets/scripts/demos/ParryTimingDemo.ts) | Combat Juice | **Parry Perfect-Timing Flash**: click Stage đúng lúc đòn tới; PERFECT (± `perfectWindow` ms) → slow-mo 0.3s, flash + vignette, vòng sáng, phản đòn bay ngược; BLOCK → đẩy lùi; MISS/TOO EARLY → trúng đòn. Thanh timing hiện cửa sổ Perfect/Good + vết bấm; bot Auto Parry có `botSkill` |
| [`gacha-card-reveal`](./assets/scripts/demos/GachaCardRevealDemo.ts) | UI & Tween | **Gacha Card Reveal**: pop-in BackOut → rung anticipation tăng theo độ hiếm (glow tease màu) → lật thẻ scaleX → nổ hạt pooled, tia sáng xoay, flash, stamp; SSR/UR phủ shader `streamer-sheen` (`syncSpriteUVRect` cho frame atlas). Pull ×10 lật lần lượt, thẻ hiếm nhất để cuối, pity 30 |
| [`anime-impact-frames`](./assets/scripts/demos/AnimeImpactFramesDemo.ts) | Stylized | Hai silhouette tự vẽ, speed lines radial/linear giữ nhịp 12 Hz, impact palette giữ theo thời gian, boil lines và bụi comic pooled |
| [`screen-transition-gallery`](./assets/scripts/demos/ScreenTransitionGalleryDemo.ts) | Camera & Cinema | Tám transition giữa rừng ban ngày và thành phố neon, có stencil, pan và scrub thủ công |
| [`arcane-missile-barrage`](./assets/scripts/demos/ArcaneMissileBarrageDemo.ts) | Particles & VFX | Ba đợt missile homing, seek hoặc proportional navigation, vệt ribbon, mảnh vỡ nảy và bia kéo thả |

Roadmap **Top 100 demo cho mỗi category × 8 categories (800 ý tưởng, có độ ưu tiên)**: [ROADMAP.md](./ROADMAP.md).

### Thêm một demo mới

1. Tạo `assets/scripts/demos/MyDemo.ts`: `export const MY_META: DemoMeta = { id, title, category, description, tags, sourcePath, skillRef, params }` và `class MyDemo extends BaseAnimationDemo`.
2. Dựng node dưới `this.root` trong `onEnter`, xử lý `onParamChanged` / `onAction` / `onUpdate(dt)` (dt đã clamp ≤ 0.05 và đã nhân Slow-Mo).
3. Dùng `this.createPool()`, `this.listen()`, `this.proxyTween()` / `this.trackProxyOwner()`, `this.delay()` để Base tự dọn khi chuyển demo.
4. Thêm `{ meta: MY_META, create: () => new MyDemo() }` vào `DemoRegistry.ts`. Shell tự hiển thị trong sidebar + Inspector.

### Build & Deploy

```bash
npm run build:pages
```

[scripts/build-pages.sh](./scripts/build-pages.sh):

1. Xóa `build/web-mobile` (builder 3.7.3 không tự dọn → file cũ bị md5Cache hash chồng).
2. Chạy Cocos Creator 3.7.3 CLI build `web-mobile` (`md5Cache=true`; `unset ELECTRON_RUN_AS_NODE`; exit code `36` = thành công).
3. Nếu hook `web-mobile:onAfterBuild` không sinh `index.html` (gặp khi build CLI trên một số máy), [scripts/render-web-template.js](./scripts/render-web-template.js) render `build-templates/web-mobile/index.ejs` với đúng biến của Creator (`cssUrl`, `cocosTemplate`, SystemJS bundle, import map, `index.<md5>.js`) — output khớp byte với hook gốc.
4. Đặt `screen.exactFitScreen = false` trong `src/settings.*.json` để engine đo theo `#GameDiv` (khung Stage) thay vì cả cửa sổ.
5. Copy sang `docs/` + `.nojekyll`; GitHub Actions ([deploy-pages.yml](./.github/workflows/deploy-pages.yml)) deploy khi push lên `main`.

### Smoke test tự động

```bash
pip install playwright && python3 -m playwright install chromium   # một lần
npm run test:e2e                                                   # test docs/ qua HTTP server tạm
python3 scripts/smoke-test.py --url https://hautr33.github.io/cocos-373-animation/   # test bản live
python3 scripts/smoke-test.py --shots /tmp/hub-shots               # kèm screenshot
```

[scripts/smoke-test.py](./scripts/smoke-test.py) chạy Chromium headless (WebGL SwiftShader) và fail nếu có bất kỳ: console error, page error, HTTP request ≥ 400. Ngoài ra script kiểm tra:
- Load và chuyển qua lại đủ 18 demo (2 vòng, chỉ 1 demo root còn sống). Ở `shader-vfx-lab`, thử lần lượt cả 50 shader và `none` (chờ material load lười), kiểm tra phân trang gallery.
- `ui-microinteractions` ≤ 20 draw call.
- Pause (`Space`), Step +1f (`.`), Slow-Mo `0.2x`, Reset Params, `getCodeSnippet()`, Mute, thu/mở Inspector.
- Deep link `?demo=stylized-stepped-smear`.
- Viewport mobile `390×844`: `#GameCanvas` lấp kín `#stage`, viewport engine không bị offset, không có pixel đen letterbox (cần Pillow).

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
