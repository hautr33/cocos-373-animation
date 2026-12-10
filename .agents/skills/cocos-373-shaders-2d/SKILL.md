---
name: cocos-373-shaders-2d
description: >-
  Chuyên gia viết Custom 2D Shader (.effect) và điều khiển Material chuẩn Cocos Creator 3.7.3 (GLSL + TypeScript). Sử dụng skill này khi tạo hiệu ứng pixel hoặc vertex cho Sprite/UI (Hit Flash, Dissolve, Streamer, Outline/Glow, Gió, Fake 3D Tilt, Grayscale, Shockwave, Glitch, Water, Liquid Fill, Hologram, Pixelate, Vertex Jelly), xử lý lỗi Dynamic Atlas uvRect, bảo toàn Auto-Batching, hoặc làm Post-Processing 2D & Chuyển cảnh qua RenderTexture.
---

# Cocos Creator 3.7.3 — Custom 2D Shaders (`.effect`) & Material Animation

Skill cung cấp chuẩn viết shader 2D tương thích tuyệt đối với **Cocos Creator 3.7.3** (WebGL2, Metal, Vulkan) cùng bộ TypeScript helper để đồng bộ UV và tween uniform an toàn.

---

## 1. Checklist Bắt Buộc Cho Mọi `.effect` 2D Ở Phiên Bản 3.7.3

1. **Đường dẫn `#include` chuẩn 3.7.3**:
   - `#include <builtin/uniforms/cc-global>` (khi dùng `cc_matViewProj`, `cc_time`, `cc_screenSize`)
   - `#if USE_LOCAL` → `#include <builtin/uniforms/cc-local>`
   - `#include <builtin/internal/embedded-alpha>`
   - `#include <builtin/internal/alpha-test>`
   - `#include <builtin/internal/sprite-texture>` (cung cấp `cc_spriteTexture` đúng binding, không hardcode `layout(set = 2, binding = 11)`)
2. **Sample Texture Chuẩn**: Luôn dùng `CCSampleWithAlphaSeparated(cc_spriteTexture, uv)` để hỗ trợ ETC1/PVRTC alpha tách rời.
3. **UBO & std140 Alignment**: Mọi uniform tùy biến trong `properties` phải đặt trong một UBO block tên viết hoa (VD: `uniform Constant { ... };`) và xếp đúng thứ tự **`vec4` → `vec2` → `float`**, tổng dung lượng là **bội số của 16 bytes** (thêm `float _pad;` nếu cần).
4. **Chống Vỡ Dynamic Atlas (`uvRect`)**: Mặc định Cocos 3.7.3 đóng gói SpriteFrame vào Dynamic Atlas nên `uv0` không nằm trong `[0, 1]`. Với các shader phụ thuộc tọa độ cục bộ (Dissolve, Streamer, Fake 3D, Shockwave, Liquid Fill, Pixelate, Water, Glitch, Hologram), **phải gọi `syncSpriteUVRect(sprite)`** hoặc **bỏ tick `Packable`** trên SpriteFrame trong Inspector.
5. **Quản lý Material & Auto-Batching**:
   - ❌ **KHÔNG** dùng `sprite.getMaterial(0)` (deprecated ở 3.7.3).
   - ✅ Dùng `sprite.getMaterialInstance(0)` để lấy bản sao riêng cho node.
   - Với hiệu ứng tạm thời (Hit Flash), lưu `originalMat = sprite.customMaterial` trước khi đổi và khôi phục `sprite.customMaterial = originalMat` (hoặc `null`) khi kết thúc để khôi phục Auto-Batching.

---

## 2. Hướng Dẫn Gắn Material Trong Cocos Creator 3.7.3 Editor

1. Tạo file `.effect` trong `assets/shaders/` (ví dụ `hit-flash.effect`).
2. Chuột phải vào thư mục → **Create → Material**, đặt tên tương ứng.
3. Chọn Material → mục **Effect** trỏ tới file `.effect` vừa tạo.
4. **QUAN TRỌNG**: Ở bảng Inspector của Material, tích chọn **`USE_TEXTURE`** (nếu quên bước này Sprite sẽ chỉ hiện màu trắng/đen đồng nhất). Nếu hiển thị từ `RenderTexture`, tích thêm **`SAMPLE_FROM_RT`**.
5. Kéo Material vào ô **Custom Material** của component `Sprite`.

---

## 3. Tài Liệu Chi Tiết Trong Skill

| Chủ đề | Nội dung chính | Tài liệu |
| :--- | :--- | :--- |
| **Shader Fundamentals & TS** | Khung chuẩn `.effect` 3.7.3, quy tắc std140, `syncSpriteUVRect`, `tweenShaderFloat`/`Color` (an toàn `WeakMap` + `isValid` + restore batching), `ShaderTimeDriver` | [shader-fundamentals-373.md](./references/shader-fundamentals-373.md) |
| **14 Sprite VFX Shaders** | Bộ 14 shader `.effect` hoàn chỉnh: Hit Flash, Procedural Dissolve, Streamer, Outline/Glow, Wind Wave, Fake 3D Card Tilt, Grayscale, Shockwave, Glitch/RGB Shift, Water Caustics, Liquid Fill, Hologram, Pixelate, Vertex Jelly | [sprite-vfx-catalog.md](./references/sprite-vfx-catalog.md) |
| **Post-FX & Transitions** | Post-Processing 2D chuẩn 3.7.3 (`Camera` → `RenderTexture` → Fullscreen `Sprite` + `SAMPLE_FROM_RT`: Blur + Vignette + Chromatic) & Shader Transition 4 chế độ | [screen-and-ui-transitions.md](./references/screen-and-ui-transitions.md) |
