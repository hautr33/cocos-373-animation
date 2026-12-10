# Nền Tảng Shader 2D & Helper TypeScript (Cocos Creator 3.7.3)

---

## 1. Khung Chuẩn `.effect` 2D Cho Cocos Creator 3.7.3

Mọi shader 2D trong bộ skill đều dùng chung bộ `CCEffect` và `sprite-vs` chuẩn của engine 3.7.3 dưới đây (chỉ thay đổi `properties` trong `CCEffect`, khối `uniform Constant` và logic `sprite-vs` / `sprite-fs` khi cần):

```glsl
CCEffect %{
  techniques:
  - passes:
    - vert: sprite-vs:vert
      frag: sprite-fs:frag
      depthStencilState:
        depthTest: false
        depthWrite: false
      blendState:
        targets:
        - blend: true
          blendSrc: src_alpha
          blendDst: one_minus_src_alpha
          blendDstAlpha: one_minus_src_alpha
      rasterizerState:
        cullMode: none
      properties:
        alphaThreshold: { value: 0.5 }
}%

CCProgram sprite-vs %{
  precision highp float;
  #include <builtin/uniforms/cc-global>
  #if USE_LOCAL
    #include <builtin/uniforms/cc-local>
  #endif
  #if SAMPLE_FROM_RT
    #include <common/common-define>
  #endif

  in vec3 a_position;
  in vec2 a_texCoord;
  in vec4 a_color;

  out vec4 color;
  out vec2 uv0;

  vec4 vert () {
    vec4 pos = vec4(a_position, 1);

    #if USE_LOCAL
      pos = cc_matWorld * pos;
    #endif

    #if USE_PIXEL_ALIGNMENT
      pos = cc_matView * pos;
      pos.xyz = floor(pos.xyz);
      pos = cc_matProj * pos;
    #else
      pos = cc_matViewProj * pos;
    #endif

    uv0 = a_texCoord;
    #if SAMPLE_FROM_RT
      CC_HANDLE_RT_SAMPLE_FLIP(uv0);
    #endif
    color = a_color;

    return pos;
  }
}%

CCProgram sprite-fs %{
  precision highp float;
  #include <builtin/uniforms/cc-global>
  #include <builtin/internal/embedded-alpha>
  #include <builtin/internal/alpha-test>
  #include <builtin/internal/sprite-texture>

  in vec4 color;
  in vec2 uv0;

  vec4 frag () {
    vec4 o = vec4(1, 1, 1, 1);

    #if USE_TEXTURE
      o *= CCSampleWithAlphaSeparated(cc_spriteTexture, uv0);
    #endif

    o *= color;
    ALPHA_TEST(o);
    return o;
  }
}%
```

---

## 2. Quy Tắc UBO & std140 Alignment (Bắt Buộc Trên WebGL2 / Metal / Vulkan)

Trong Cocos 3.7.3, mọi biến `properties` tự khai báo (ngoài `alphaThreshold` của `ALPHA_TEST`) phải đặt trong UBO:
1. Tên block viết hoa chữ cái đầu hoặc toàn bộ (VD: `uniform Constant { ... };`).
2. Thứ tự biến **BẮT BUỘC** giảm dần theo kích thước alignment:
   - Nhóm 1: `vec4` (16 bytes)
   - Nhóm 2: `vec2` (8 bytes)
   - Nhóm 3: `float` (4 bytes)
3. Tổng số bytes trong UBO phải là **bội số của 16 bytes** (`4 floats = 16 bytes`). Nếu dư `1`, `2`, `3` float lẻ, hãy thêm `_pad0`, `_pad1`, `_pad2`.

```glsl
// ✅ ĐÚNG std140 (16 + 16 + 8 + 4 + 4 = 48 bytes, chia hết cho 16)
uniform Constant {
  vec4 uvRect;
  vec4 tintColor;
  vec2 center;
  float progress;
  float intensity;
};

// ❌ SAI std140 (float đứng trước vec4 -> lỗi biên dịch / lệch offset trên Metal/Vulkan)
uniform Constant {
  float progress;
  vec4 tintColor;
};
```

---

## 3. Helper TypeScript: Đồng Bộ `uvRect` & Tween Uniform An Toàn

```ts
import { Color, Material, Sprite, Tween, tween, Vec4 } from 'cc';

const _activeShaderTweens = new WeakMap<Sprite, Tween<any>>();
const _tmpUvRect = new Vec4();

/**
 * Đồng bộ uvRect (uMin, vMin, uWidth, vHeight) từ SpriteFrame vào shader
 * để tính localUV = (uv0 - uvRect.xy) / uvRect.zw chuẩn [0, 1] ngay cả khi nằm trong Atlas.
 * Lưu ý: Nếu SpriteFrame bị xoay (sf.rotated === true) trong Atlas, nên tắt Packable trên SpriteFrame đó.
 */
export function syncSpriteUVRect(sprite: Sprite, mat?: Material | null, uniformName = 'uvRect'): void {
    if (!sprite || !sprite.isValid) return;
    const sf = sprite.spriteFrame;
    const material = mat ?? sprite.getMaterialInstance(0);
    if (!sf || !material) return;

    const uv = sf.uv;
    const uMin = Math.min(uv[0], uv[2], uv[4], uv[6]);
    const uMax = Math.max(uv[0], uv[2], uv[4], uv[6]);
    const vMin = Math.min(uv[1], uv[3], uv[5], uv[7]);
    const vMax = Math.max(uv[1], uv[3], uv[5], uv[7]);

    _tmpUvRect.set(uMin, vMin, Math.max(1e-5, uMax - uMin), Math.max(1e-5, vMax - vMin));
    material.setProperty(uniformName, _tmpUvRect);
}

/**
 * Tween một uniform float trên Material của Sprite.
 * - Tự động hủy tween shader trước đó của cùng Sprite qua WeakMap.
 * - Tùy chọn khôi phục customMaterial gốc khi xong để phục hồi Auto-Batching.
 */
export function tweenShaderFloat(
    sprite: Sprite,
    propName: string,
    from: number,
    to: number,
    duration: number,
    easing: any = 'linear',
    restoreMaterialOnEnd = false,
    originalMat: Material | null = null
): Promise<void> {
    if (!sprite || !sprite.isValid) return Promise.resolve();

    const prev = _activeShaderTweens.get(sprite);
    if (prev) {
        prev.stop();
        _activeShaderTweens.delete(sprite);
    }

    const mat = sprite.getMaterialInstance(0);
    if (!mat) return Promise.resolve();

    const proxy = { val: from };
    mat.setProperty(propName, from);

    return new Promise((resolve) => {
        const tw = tween(proxy)
            .to(duration, { val: to }, {
                easing,
                onUpdate: () => {
                    if (!sprite.isValid) return;
                    mat.setProperty(propName, proxy.val);
                },
            })
            .call(() => {
                if (_activeShaderTweens.get(sprite) === tw) {
                    _activeShaderTweens.delete(sprite);
                }
                if (restoreMaterialOnEnd && sprite.isValid) {
                    sprite.customMaterial = originalMat;
                }
                resolve();
            });
        _activeShaderTweens.set(sprite, tw);
        tw.start();
    });
}

/** Tween uniform Color trên Material của Sprite */
export function tweenShaderColor(
    sprite: Sprite,
    propName: string,
    from: Color,
    to: Color,
    duration: number,
    easing: any = 'linear'
): Promise<void> {
    if (!sprite || !sprite.isValid) return Promise.resolve();
    const mat = sprite.getMaterialInstance(0);
    if (!mat) return Promise.resolve();

    const proxy = { r: from.r, g: from.g, b: from.b, a: from.a };
    const tmpColor = new Color(from);
    mat.setProperty(propName, tmpColor);

    return new Promise((resolve) => {
        tween(proxy)
            .to(duration, { r: to.r, g: to.g, b: to.b, a: to.a }, {
                easing,
                onUpdate: () => {
                    if (!sprite.isValid) return;
                    tmpColor.set(proxy.r, proxy.g, proxy.b, proxy.a);
                    mat.setProperty(propName, tmpColor);
                },
            })
            .call(() => resolve())
            .start();
    });
}
```

---

## 4. `ShaderTimeDriver` (Thời Gian Shader Có Thể Pause / Speed Scale)

`cc_time.x` trong GLSL chạy liên tục và không dừng khi game pause. Khi cần shader gió, nước, hologram dừng theo trạng thái pause hoặc Hit-Stop, hãy dùng uniform `customTime` do component này bơm vào mỗi frame.

```ts
import { _decorator, Component, Material, Sprite } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('ShaderTimeDriver')
export class ShaderTimeDriver extends Component {
    @property uniformName = 'customTime';
    @property speed = 1.0;

    private _sprite: Sprite | null = null;
    private _mat: Material | null = null;
    private _elapsed = 0;
    private _paused = false;

    onLoad() {
        this._sprite = this.getComponent(Sprite);
        if (this._sprite) {
            this._mat = this._sprite.getMaterialInstance(0);
        }
    }

    public setPaused(paused: boolean) {
        this._paused = paused;
    }

    update(dt: number) {
        if (this._paused || !this._mat) return;
        this._elapsed += dt * this.speed;
        this._mat.setProperty(this.uniformName, this._elapsed);
    }
}
```
