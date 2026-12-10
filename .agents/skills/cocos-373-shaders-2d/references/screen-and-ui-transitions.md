# Post-Processing 2D & Chuyển Cảnh Toàn Màn Hình (Cocos Creator 3.7.3)

Ở **Cocos Creator 3.7.3**, chưa có Post-Processing Pipeline chuẩn hóa như bản 3.8+. Cách làm chính xác và ổn định nhất cho hiệu ứng toàn màn hình 2D (Blur, Vignette, Chromatic Aberration khi dính đòn) là:
**Camera Chính → `RenderTexture` → Fullscreen `Sprite` gắn Material bật macro `SAMPLE_FROM_RT`**.

---

## 1. Kiến Trúc `RenderTexture` 2D Post-Processing (Blur + Vignette + Chromatic)

### Bước cấu hình trong Scene Editor:
1. Tạo `RenderTexture` asset (hoặc khởi tạo bằng code khớp kích thước `view.getVisibleSize()`).
2. `Main Camera` render vào `RenderTexture` (`targetTexture = rt`, `visibility` chứa layer gameplay/UI cần hậu kỳ).
3. Tạo một `PostProcessCamera` có `priority` cao hơn (chỉ nhìn một layer riêng, ví dụ `POST_FX`), chiếu vào một `Sprite` toàn màn hình dùng `SpriteFrame` bọc lấy `RenderTexture` đó.
4. Trên Material gắn vào Fullscreen `Sprite`, nhớ tích **`USE_TEXTURE`** và **`SAMPLE_FROM_RT`** (để macro `CC_HANDLE_RT_SAMPLE_FLIP(uv0)` tự lật đúng trục Y trên WebGL/Metal/Vulkan).

### Shader `post-fx-2d.effect` (9-Tap Blur + Vignette + Screen Chromatic Aberration)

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
        vignetteColor: { value: [0.0, 0.0, 0.0, 1.0], editor: { type: color } }
        texelSize: { value: [0.001, 0.001] }
        blurRadius: { value: 0.0, editor: { slide: true, range: [0.0, 8.0], step: 0.1 } }
        chromaticAmount: { value: 0.0, editor: { slide: true, range: [0.0, 0.03], step: 0.001 } }
        vignetteIntensity: { value: 0.0, editor: { slide: true, range: [0.0, 1.0], step: 0.01 } }
        _pad0: { value: 0.0 }
        _pad1: { value: 0.0 }
        _pad2: { value: 0.0 }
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
    pos = cc_matViewProj * pos;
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

  uniform Constant {
    vec4 vignetteColor;
    vec2 texelSize;
    float blurRadius;
    float chromaticAmount;
    float vignetteIntensity;
    float _pad0;
    float _pad1;
    float _pad2;
  };

  vec4 frag () {
    vec2 dir = uv0 - vec2(0.5);
    float dist = length(dir);
    vec2 chromaOffset = dir * chromaticAmount;

    vec4 baseCol = CCSampleWithAlphaSeparated(cc_spriteTexture, uv0);
    if (chromaticAmount > 0.0001) {
      baseCol.r = CCSampleWithAlphaSeparated(cc_spriteTexture, clamp(uv0 + chromaOffset, vec2(0.0), vec2(1.0))).r;
      baseCol.b = CCSampleWithAlphaSeparated(cc_spriteTexture, clamp(uv0 - chromaOffset, vec2(0.0), vec2(1.0))).b;
    }

    if (blurRadius > 0.01) {
      vec2 stepUV = texelSize * blurRadius;
      vec4 sum = baseCol * 0.2;
      sum += CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 + vec2(stepUV.x, 0.0)) * 0.1;
      sum += CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 - vec2(stepUV.x, 0.0)) * 0.1;
      sum += CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 + vec2(0.0, stepUV.y)) * 0.1;
      sum += CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 - vec2(0.0, stepUV.y)) * 0.1;
      sum += CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 + vec2(stepUV.x, stepUV.y)) * 0.1;
      sum += CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 + vec2(-stepUV.x, stepUV.y)) * 0.1;
      sum += CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 + vec2(stepUV.x, -stepUV.y)) * 0.1;
      sum += CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 + vec2(-stepUV.x, -stepUV.y)) * 0.1;
      baseCol = sum;
    }

    float vig = smoothstep(0.35, 0.9, dist) * vignetteIntensity;
    baseCol.rgb = mix(baseCol.rgb, vignetteColor.rgb, vig * vignetteColor.a);

    vec4 o = baseCol * color;
    ALPHA_TEST(o);
    return o;
  }
}%
```

### TypeScript Controller: `PostFX2DController`

```ts
import { _decorator, Camera, Component, Material, RenderTexture, Sprite, SpriteFrame, UITransform, Vec2, view } from 'cc';
import { tweenShaderFloat } from './shader-fundamentals-373';
const { ccclass, property } = _decorator;

@ccclass('PostFX2DController')
export class PostFX2DController extends Component {
    @property(Camera) sourceCamera: Camera = null!;
    @property(Sprite) displaySprite: Sprite = null!;

    private _rt: RenderTexture | null = null;
    private _mat: Material | null = null;

    onLoad() {
        const size = view.getVisibleSize();
        const width = Math.max(1, Math.floor(size.width));
        const height = Math.max(1, Math.floor(size.height));

        this._rt = new RenderTexture();
        this._rt.reset({ width, height });
        this.sourceCamera.targetTexture = this._rt;

        const sf = new SpriteFrame();
        sf.texture = this._rt;
        this.displaySprite.spriteFrame = sf;

        const uiTrans = this.displaySprite.getComponent(UITransform);
        uiTrans?.setContentSize(size);

        this._mat = this.displaySprite.getMaterialInstance(0);
        this._mat?.setProperty('texelSize', new Vec2(1 / width, 1 / height));
    }

    /** Chớp sắc sai (Chromatic Aberration) khi nhận đòn nặng */
    public async pulseDamageAberration(peak = 0.018, duration = 0.25) {
        if (!this.displaySprite || !this.displaySprite.isValid) return;
        await tweenShaderFloat(this.displaySprite, 'chromaticAmount', peak, 0, duration, 'quadOut');
    }

    /** Làm mờ hậu cảnh khi mở Popup Pause */
    public setPauseBlur(enabled: boolean, duration = 0.22) {
        const target = enabled ? 3.5 : 0;
        const from = enabled ? 0 : 3.5;
        tweenShaderFloat(this.displaySprite, 'blurRadius', from, target, duration, 'quadOut');
        tweenShaderFloat(this.displaySprite, 'vignetteIntensity', enabled ? 0 : 0.45, enabled ? 0.45 : 0, duration, 'quadOut');
    }

    onDestroy() {
        if (this.sourceCamera && this.sourceCamera.isValid) {
            this.sourceCamera.targetTexture = null;
        }
        this._rt?.destroy();
    }
}
```

---

## 2. Shader Chuyển Cảnh Toàn Màn Hình 4 Chế Độ (`screen-transition.effect`)

Gắn lên một `Sprite` trắng toàn màn hình nằm trên lớp UI cao nhất (không cần `RenderTexture`).
Các chế độ qua uniform `mode`:
- `0`: **Iris Circle** (Đóng/mở vòng tròn tâm màn hình)
- `1`: **Directional Wipe** (Quét chéo từ trái sang phải)
- `2`: **Diamond Checkerboard** (Ô thoi lan tỏa kiểu game đối kháng / JRPG)
- `3`: **Radial Clock Wipe** (Quét kim đồng hồ)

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
        transitionColor: { value: [0.04, 0.05, 0.08, 1.0], editor: { type: color } }
        aspectRatio: { value: 1.777 }
        progress: { value: 0.0, editor: { slide: true, range: [0.0, 1.0], step: 0.01 } }
        smoothness: { value: 0.03, editor: { slide: true, range: [0.001, 0.2], step: 0.005 } }
        mode: { value: 0.0, editor: { slide: true, range: [0.0, 3.0], step: 1.0 } }
}%

CCProgram sprite-vs %{
  precision highp float;
  #include <builtin/uniforms/cc-global>
  #if USE_LOCAL
    #include <builtin/uniforms/cc-local>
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
    pos = cc_matViewProj * pos;
    uv0 = a_texCoord;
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

  uniform Constant {
    vec4 transitionColor;
    float aspectRatio;
    float progress;
    float smoothness;
    float mode;
  };

  vec4 frag () {
    float val = 0.0;

    if (mode < 0.5) {
      // 0: Iris Circle
      vec2 p = uv0 - vec2(0.5);
      p.x *= aspectRatio;
      float maxR = length(vec2(0.5 * aspectRatio, 0.5));
      val = 1.0 - (length(p) / maxR);
    } else if (mode < 1.5) {
      // 1: Diagonal Wipe
      val = (uv0.x * 0.75 + uv0.y * 0.25);
    } else if (mode < 2.5) {
      // 2: Diamond Checkerboard
      vec2 grid = fract(uv0 * vec2(12.0 * aspectRatio, 12.0)) - 0.5;
      float d = abs(grid.x) + abs(grid.y);
      val = (d * 0.5 + uv0.x * 0.5) * 0.85;
    } else {
      // 3: Radial Clock Wipe
      vec2 p = uv0 - vec2(0.5);
      float ang = atan(p.y, p.x); // [-PI, PI]
      val = (ang + 3.14159265) / 6.2831853;
    }

    float p = progress * (1.0 + smoothness * 2.0) - smoothness;
    float mask = 1.0 - smoothstep(p - smoothness, p + smoothness, val);

    vec4 o = vec4(transitionColor.rgb, transitionColor.a * mask) * color;
    #if USE_TEXTURE
      o.a *= CCSampleWithAlphaSeparated(cc_spriteTexture, uv0).a;
    #endif
    return o;
  }
}%
```
> **Cách dùng nhanh**: Gọi `mat.setProperty('mode', 2)` rồi `await tweenShaderFloat(overlaySprite, 'progress', 0, 1, 0.45, 'cubicInOut')` để đóng màn hình trước khi `director.loadScene(...)`, sau đó chạy `1 → 0` để mở cảnh mới.
