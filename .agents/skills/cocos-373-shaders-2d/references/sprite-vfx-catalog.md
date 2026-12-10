# Bộ 14 Shader 2D Thực Chiến Cho Cocos Creator 3.7.3

Tất cả shader dưới đây đã chuẩn hóa hoàn toàn cho **Cocos Creator 3.7.3**:
- Include chuẩn `<builtin/...>` + `CCSampleWithAlphaSeparated`.
- UBO tuân thủ `std140` (`vec4` → `vec2` → `float`, đủ bội số 16 bytes).
- Các shader phụ thuộc tọa độ cục bộ đều có `uvRect` để hoạt động an toàn với Dynamic Atlas (hãy gọi `syncSpriteUVRect(sprite)` trong `onLoad()`).
- Nhớ bật **`USE_TEXTURE`** trong Inspector của Material sau khi gắn `.effect`.

---

## 1. Hit Flash (Chớp Trắng / Đỏ Khi Trúng Đòn)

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
        flashColor: { value: [1.0, 1.0, 1.0, 1.0], editor: { type: color } }
        flashAmount: { value: 0.0, editor: { slide: true, range: [0.0, 1.0], step: 0.01 } }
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
    vec4 flashColor;
    float flashAmount;
    float _pad0;
    float _pad1;
    float _pad2;
  };

  vec4 frag () {
    vec4 o = vec4(1.0);
    #if USE_TEXTURE
      o *= CCSampleWithAlphaSeparated(cc_spriteTexture, uv0);
    #endif
    o *= color;
    o.rgb = mix(o.rgb, flashColor.rgb, flashAmount * flashColor.a);
    ALPHA_TEST(o);
    return o;
  }
}%
```
> **Mẹo tối ưu**: Khi chớp xong (`flashAmount = 0`), khôi phục `sprite.customMaterial = null` để trả node về Auto-Batching.

---

## 2. Procedural Dissolve (Tan Biến Viền Cháy — Không Cần Ảnh Noise)

Dùng Value Noise 2D nội sinh trong fragment shader + `uvRect` nên không tốn thêm texture slot.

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
        uvRect: { value: [0.0, 0.0, 1.0, 1.0] }
        burnColor: { value: [1.0, 0.42, 0.08, 1.0], editor: { type: color } }
        dissolveThreshold: { value: 0.0, editor: { slide: true, range: [0.0, 1.0], step: 0.01 } }
        edgeWidth: { value: 0.08, editor: { slide: true, range: [0.0, 0.3], step: 0.005 } }
        noiseScale: { value: 12.0, editor: { slide: true, range: [2.0, 40.0], step: 0.5 } }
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
    vec4 uvRect;
    vec4 burnColor;
    float dissolveThreshold;
    float edgeWidth;
    float noiseScale;
    float _pad0;
  };

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 uv) {
    vec2 i = floor(uv);
    vec2 f = fract(uv);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  vec4 frag () {
    vec4 o = vec4(1.0);
    #if USE_TEXTURE
      o *= CCSampleWithAlphaSeparated(cc_spriteTexture, uv0);
    #endif
    o *= color;

    vec2 localUV = (uv0 - uvRect.xy) / uvRect.zw;
    float n = valueNoise(localUV * noiseScale) * 0.7 + valueNoise(localUV * noiseScale * 2.1) * 0.3;

    if (n < dissolveThreshold) {
      discard;
    }

    float edgeFactor = 1.0 - smoothstep(dissolveThreshold, dissolveThreshold + edgeWidth, n);
    o.rgb = mix(o.rgb, burnColor.rgb * 1.4, edgeFactor * step(0.001, dissolveThreshold));

    ALPHA_TEST(o);
    return o;
  }
}%
```

---

## 3. Streamer / Glossy Sheen Sweep (Vệt Sáng Quét Chéo Nút & Thẻ Hiếm)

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
        uvRect: { value: [0.0, 0.0, 1.0, 1.0] }
        lightColor: { value: [1.0, 0.96, 0.8, 1.0], editor: { type: color } }
        lightWidth: { value: 0.22, editor: { slide: true, range: [0.02, 0.8], step: 0.01 } }
        lightSpeed: { value: 0.8, editor: { slide: true, range: [0.1, 4.0], step: 0.05 } }
        lightSlope: { value: 0.5, editor: { slide: true, range: [-2.0, 2.0], step: 0.05 } }
        interval: { value: 2.5, editor: { slide: true, range: [0.5, 8.0], step: 0.1 } }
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
    vec4 uvRect;
    vec4 lightColor;
    float lightWidth;
    float lightSpeed;
    float lightSlope;
    float interval;
  };

  vec4 frag () {
    vec4 o = vec4(1.0);
    #if USE_TEXTURE
      o *= CCSampleWithAlphaSeparated(cc_spriteTexture, uv0);
    #endif
    o *= color;

    vec2 localUV = (uv0 - uvRect.xy) / uvRect.zw;
    float cycle = mod(cc_time.x * lightSpeed, interval);
    float pos = cycle * 1.8 - 0.4;
    float proj = localUV.x + localUV.y * lightSlope;
    float dist = abs(proj - pos);
    float sheen = smoothstep(lightWidth, 0.0, dist);

    o.rgb += lightColor.rgb * sheen * lightColor.a * o.a;
    ALPHA_TEST(o);
    return o;
  }
}%
```

---

## 4. 2D Outer Outline & Pulsing Glow (Viền Sáng Chọn Mục Tiêu)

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
        outlineColor: { value: [1.0, 0.85, 0.2, 1.0], editor: { type: color } }
        texSize: { value: [256.0, 256.0] }
        outlineSize: { value: 3.0, editor: { slide: true, range: [0.0, 12.0], step: 0.5 } }
        pulseSpeed: { value: 4.0, editor: { slide: true, range: [0.0, 12.0], step: 0.2 } }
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
    vec4 outlineColor;
    vec2 texSize;
    float outlineSize;
    float pulseSpeed;
  };

  vec4 frag () {
    vec4 o = vec4(1.0);
    #if USE_TEXTURE
      o *= CCSampleWithAlphaSeparated(cc_spriteTexture, uv0);
    #endif

    vec2 stepUV = (outlineSize / texSize);
    float aMax = 0.0;
    aMax = max(aMax, CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 + vec2(stepUV.x, 0.0)).a);
    aMax = max(aMax, CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 - vec2(stepUV.x, 0.0)).a);
    aMax = max(aMax, CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 + vec2(0.0, stepUV.y)).a);
    aMax = max(aMax, CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 - vec2(0.0, stepUV.y)).a);
    aMax = max(aMax, CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 + vec2(stepUV.x, stepUV.y) * 0.707).a);
    aMax = max(aMax, CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 + vec2(-stepUV.x, stepUV.y) * 0.707).a);
    aMax = max(aMax, CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 + vec2(stepUV.x, -stepUV.y) * 0.707).a);
    aMax = max(aMax, CCSampleWithAlphaSeparated(cc_spriteTexture, uv0 + vec2(-stepUV.x, -stepUV.y) * 0.707).a);

    float pulse = 0.65 + 0.35 * sin(cc_time.x * pulseSpeed);
    float outlineAlpha = clamp(aMax - o.a, 0.0, 1.0) * outlineColor.a * pulse;
    vec3 finalRGB = mix(outlineColor.rgb, o.rgb * color.rgb, o.a);
    float finalA = max(o.a * color.a, outlineAlpha);

    return vec4(finalRGB, finalA);
  }
}%
```
> **Lưu ý**: Ảnh sprite nên có lề trong suốt khoảng `4–8px` xung quanh để viền không bị cắt sát mép quad.

---

## 5. Wind Sway / Flag Wave (Gió Thổi Lá Cây, Cờ Phướn, Tóc)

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
        uvRect: { value: [0.0, 0.0, 1.0, 1.0] }
        windSpeed: { value: 3.5, editor: { slide: true, range: [0.0, 15.0], step: 0.1 } }
        windAmplitude: { value: 0.035, editor: { slide: true, range: [0.0, 0.15], step: 0.005 } }
        windFrequency: { value: 8.0, editor: { slide: true, range: [1.0, 25.0], step: 0.5 } }
        pinBottom: { value: 1.0, editor: { slide: true, range: [0.0, 1.0], step: 1.0 } }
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
    vec4 uvRect;
    float windSpeed;
    float windAmplitude;
    float windFrequency;
    float pinBottom;
  };

  vec4 frag () {
    vec2 localUV = (uv0 - uvRect.xy) / uvRect.zw;
    // Gốc cố định ở đáy (localUV.y = 1 trong hệ Cocos UV top-down -> đảo tùy hướng)
    float weight = mix(localUV.x, 1.0 - localUV.y, pinBottom);
    float wave = sin(cc_time.x * windSpeed + localUV.y * windFrequency + localUV.x * 3.0);
    vec2 offsetUV = uv0 + vec2(wave * windAmplitude * weight * uvRect.z, 0.0);

    vec4 o = vec4(1.0);
    #if USE_TEXTURE
      o *= CCSampleWithAlphaSeparated(cc_spriteTexture, offsetUV);
    #endif
    o *= color;
    ALPHA_TEST(o);
    return o;
  }
}%
```

---

## 6. Fake 3D Perspective Card Tilt (Nghiêng Thẻ Bài 3D Giả Lập)

Lý tưởng cho thẻ bài Gacha/Inventory khi người chơi rê chuột/ngón tay lên bề mặt thẻ.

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
        uvRect: { value: [0.0, 0.0, 1.0, 1.0] }
        tilt: { value: [0.0, 0.0] }
        fovScale: { value: 0.35, editor: { slide: true, range: [0.0, 0.8], step: 0.01 } }
        _pad0: { value: 0.0 }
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
    vec4 uvRect;
    vec2 tilt;
    float fovScale;
    float _pad0;
  };

  vec4 frag () {
    vec2 localUV = (uv0 - uvRect.xy) / uvRect.zw;
    vec2 centered = localUV - 0.5;

    float depth = 1.0 + (centered.x * tilt.x + centered.y * tilt.y) * fovScale;
    vec2 warpedLocal = centered / max(0.2, depth) + 0.5;

    if (warpedLocal.x < 0.0 || warpedLocal.x > 1.0 || warpedLocal.y < 0.0 || warpedLocal.y > 1.0) {
      discard;
    }

    vec2 sampleUV = uvRect.xy + warpedLocal * uvRect.zw;
    vec4 o = vec4(1.0);
    #if USE_TEXTURE
      o *= CCSampleWithAlphaSeparated(cc_spriteTexture, sampleUV);
    #endif
    o *= color;
    // Giả lập phản chiếu sáng nhẹ theo góc nghiêng
    float sheen = clamp(dot(centered, tilt) * 0.4 + 0.05, 0.0, 0.25);
    o.rgb += vec3(sheen) * o.a;
    ALPHA_TEST(o);
    return o;
  }
}%
```

---

## 7. Grayscale / Desaturation (Độ Bão Hòa Chuẩn Rec. 709)

Dùng cho trạng thái đóng băng, hóa đá, hoặc nút bị khóa (`grayAmount = 0..1`).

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
        grayAmount: { value: 1.0, editor: { slide: true, range: [0.0, 1.0], step: 0.01 } }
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
    float grayAmount;
    float _pad0;
    float _pad1;
    float _pad2;
  };

  vec4 frag () {
    vec4 o = vec4(1.0);
    #if USE_TEXTURE
      o *= CCSampleWithAlphaSeparated(cc_spriteTexture, uv0);
    #endif
    o *= color;
    float luma = dot(o.rgb, vec3(0.2126, 0.7152, 0.0722));
    o.rgb = mix(o.rgb, vec3(luma), grayAmount);
    ALPHA_TEST(o);
    return o;
  }
}%
```

---

## 8. Shockwave Ripple Distortion (Sóng Xung Kích Lan Tỏa)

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
        uvRect: { value: [0.0, 0.0, 1.0, 1.0] }
        center: { value: [0.5, 0.5] }
        progress: { value: 0.0, editor: { slide: true, range: [0.0, 1.2], step: 0.01 } }
        ringWidth: { value: 0.12, editor: { slide: true, range: [0.02, 0.4], step: 0.01 } }
        strength: { value: 0.06, editor: { slide: true, range: [0.0, 0.25], step: 0.005 } }
        _pad0: { value: 0.0 }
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
    vec4 uvRect;
    vec2 center;
    float progress;
    float ringWidth;
    float strength;
    float _pad0;
    float _pad1;
    float _pad2;
  };

  vec4 frag () {
    vec2 localUV = (uv0 - uvRect.xy) / uvRect.zw;
    vec2 dir = localUV - center;
    float dist = length(dir);
    float band = 1.0 - smoothstep(0.0, ringWidth, abs(dist - progress));
    float fade = 1.0 - smoothstep(0.5, 1.1, progress);

    vec2 offset = normalize(dir + vec2(1e-5)) * band * strength * fade;
    vec2 finalUV = clamp(localUV - offset, vec2(0.0), vec2(1.0));
    vec2 atlasUV = uvRect.xy + finalUV * uvRect.zw;

    vec4 o = vec4(1.0);
    #if USE_TEXTURE
      o *= CCSampleWithAlphaSeparated(cc_spriteTexture, atlasUV);
    #endif
    o *= color;
    o.rgb += vec3(0.25) * band * fade * o.a;
    ALPHA_TEST(o);
    return o;
  }
}%
```

---

## 9. Glitch & RGB Chromatic Aberration (Nhiễu Sóng Điện Tử)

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
        uvRect: { value: [0.0, 0.0, 1.0, 1.0] }
        glitchIntensity: { value: 0.3, editor: { slide: true, range: [0.0, 1.0], step: 0.01 } }
        rgbSplit: { value: 0.015, editor: { slide: true, range: [0.0, 0.08], step: 0.002 } }
        sliceCount: { value: 18.0, editor: { slide: true, range: [4.0, 60.0], step: 1.0 } }
        _pad0: { value: 0.0 }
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
    vec4 uvRect;
    float glitchIntensity;
    float rgbSplit;
    float sliceCount;
    float _pad0;
  };

  float rand(float n) {
    return fract(sin(n) * 43758.5453123);
  }

  vec4 frag () {
    vec2 localUV = (uv0 - uvRect.xy) / uvRect.zw;
    float tick = floor(cc_time.x * 18.0);
    float bandY = floor(localUV.y * sliceCount);
    float trigger = step(1.0 - glitchIntensity * 0.65, rand(bandY + tick));
    float shiftX = (rand(bandY * 3.1 + tick) * 2.0 - 1.0) * 0.08 * glitchIntensity * trigger;

    vec2 baseUV = uvRect.xy + vec2(clamp(localUV.x + shiftX, 0.0, 1.0), localUV.y) * uvRect.zw;
    float split = rgbSplit * glitchIntensity * uvRect.z;

    vec4 colC = CCSampleWithAlphaSeparated(cc_spriteTexture, baseUV);
    float r = CCSampleWithAlphaSeparated(cc_spriteTexture, baseUV + vec2(split, 0.0)).r;
    float b = CCSampleWithAlphaSeparated(cc_spriteTexture, baseUV - vec2(split, 0.0)).b;

    vec4 o = vec4(r, colC.g, b, colC.a) * color;
    ALPHA_TEST(o);
    return o;
  }
}%
```

---

## 10. 2D Water Surface & Caustic Ripple (Mặt Nước Gợn Sóng & Ánh Sáng)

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
        uvRect: { value: [0.0, 0.0, 1.0, 1.0] }
        waterTint: { value: [0.35, 0.85, 1.0, 0.25], editor: { type: color } }
        waveSpeed: { value: 2.2, editor: { slide: true, range: [0.1, 8.0], step: 0.1 } }
        waveScale: { value: 18.0, editor: { slide: true, range: [2.0, 50.0], step: 1.0 } }
        distortion: { value: 0.015, editor: { slide: true, range: [0.0, 0.06], step: 0.002 } }
        _pad0: { value: 0.0 }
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
    vec4 uvRect;
    vec4 waterTint;
    float waveSpeed;
    float waveScale;
    float distortion;
    float _pad0;
  };

  vec4 frag () {
    vec2 localUV = (uv0 - uvRect.xy) / uvRect.zw;
    float t = cc_time.x * waveSpeed;
    vec2 ripple = vec2(
      sin(localUV.y * waveScale + t) * cos(localUV.x * waveScale * 0.7 - t * 0.8),
      cos(localUV.x * waveScale + t * 1.1)
    ) * distortion;

    vec2 sampleUV = uvRect.xy + clamp(localUV + ripple, vec2(0.0), vec2(1.0)) * uvRect.zw;
    vec4 o = CCSampleWithAlphaSeparated(cc_spriteTexture, sampleUV) * color;

    float caustic = pow(clamp(sin(localUV.x * 22.0 + t) * sin(localUV.y * 22.0 - t * 1.3), 0.0, 1.0), 3.0);
    o.rgb += waterTint.rgb * caustic * waterTint.a * o.a;
    ALPHA_TEST(o);
    return o;
  }
}%
```

---

## 11. Liquid Fill / Sloshing Potion Orb (Bình Máu / Mana Sóng Sánh Theo Độ Nghiêng)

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
        uvRect: { value: [0.0, 0.0, 1.0, 1.0] }
        liquidColor: { value: [0.95, 0.2, 0.28, 1.0], editor: { type: color } }
        foamColor: { value: [1.0, 0.75, 0.78, 1.0], editor: { type: color } }
        fillLevel: { value: 0.6, editor: { slide: true, range: [0.0, 1.0], step: 0.01 } }
        sloshTilt: { value: 0.0, editor: { slide: true, range: [-0.4, 0.4], step: 0.01 } }
        waveAmp: { value: 0.025, editor: { slide: true, range: [0.0, 0.1], step: 0.005 } }
        _pad0: { value: 0.0 }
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
    vec4 uvRect;
    vec4 liquidColor;
    vec4 foamColor;
    float fillLevel;
    float sloshTilt;
    float waveAmp;
    float _pad0;
  };

  vec4 frag () {
    vec4 mask = CCSampleWithAlphaSeparated(cc_spriteTexture, uv0) * color;
    vec2 localUV = (uv0 - uvRect.xy) / uvRect.zw;

    // Cocos UV: y = 1 ở đáy, y = 0 ở đỉnh -> đảo height = 1.0 - localUV.y
    float heightY = 1.0 - localUV.y;
    float wave = sin(localUV.x * 12.0 + cc_time.x * 4.5) * waveAmp;
    float surface = fillLevel + (localUV.x - 0.5) * sloshTilt + wave;

    float inLiquid = 1.0 - smoothstep(surface - 0.015, surface + 0.015, heightY);
    float foam = smoothstep(surface - 0.035, surface, heightY) * inLiquid;

    vec3 col = mix(liquidColor.rgb, foamColor.rgb, foam * 0.75);
    float alpha = mask.a * inLiquid * liquidColor.a;
    vec4 o = vec4(col, alpha);
    ALPHA_TEST(o);
    return o;
  }
}%
```

---

## 12. Sci-Fi Hologram & Scanlines (Ảnh Ảo 3D Với Đường Quét)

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
        uvRect: { value: [0.0, 0.0, 1.0, 1.0] }
        holoColor: { value: [0.2, 0.9, 1.0, 0.85], editor: { type: color } }
        scanDensity: { value: 90.0, editor: { slide: true, range: [10.0, 200.0], step: 2.0 } }
        scanSpeed: { value: 6.0, editor: { slide: true, range: [0.0, 20.0], step: 0.5 } }
        flickerAmp: { value: 0.12, editor: { slide: true, range: [0.0, 0.5], step: 0.02 } }
        _pad0: { value: 0.0 }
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
    vec4 uvRect;
    vec4 holoColor;
    float scanDensity;
    float scanSpeed;
    float flickerAmp;
    float _pad0;
  };

  vec4 frag () {
    vec2 localUV = (uv0 - uvRect.xy) / uvRect.zw;
    vec4 o = CCSampleWithAlphaSeparated(cc_spriteTexture, uv0) * color;

    float luma = dot(o.rgb, vec3(0.299, 0.587, 0.114));
    float scan = 0.72 + 0.28 * sin(localUV.y * scanDensity - cc_time.x * scanSpeed);
    float sweep = smoothstep(0.15, 0.0, abs(localUV.y - fract(cc_time.x * 0.35)));
    float flicker = 1.0 - flickerAmp * (0.5 + 0.5 * sin(cc_time.x * 37.0));

    o.rgb = holoColor.rgb * (luma * 1.15 + 0.25 + sweep * 0.6) * scan;
    o.a *= holoColor.a * scan * flicker;
    ALPHA_TEST(o);
    return o;
  }
}%
```

---

## 13. Pixelate / Mosaic Quantization (Chuyển Độ Phân Giải Pixel Khi Xuất Hiện)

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
        uvRect: { value: [0.0, 0.0, 1.0, 1.0] }
        pixelResolution: { value: 24.0, editor: { slide: true, range: [4.0, 256.0], step: 1.0 } }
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
    vec4 uvRect;
    float pixelResolution;
    float _pad0;
    float _pad1;
    float _pad2;
  };

  vec4 frag () {
    vec2 localUV = (uv0 - uvRect.xy) / uvRect.zw;
    float res = max(1.0, pixelResolution);
    vec2 quantUV = (floor(localUV * res) + 0.5) / res;
    vec2 atlasUV = uvRect.xy + quantUV * uvRect.zw;

    vec4 o = CCSampleWithAlphaSeparated(cc_spriteTexture, atlasUV) * color;
    ALPHA_TEST(o);
    return o;
  }
}%
```

---

## 14. Vertex Jelly / Wobble Squash (Biến Dạng Đỉnh Mềm Như Thạch)

Thay vì chỉnh fragment, shader này biến dạng trực tiếp tọa độ đỉnh trong `sprite-vs` giúp mép ngoài Sprite lắc lư dẻo dai không bị cắt khung quad.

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
        uvRect: { value: [0.0, 0.0, 1.0, 1.0] }
        jellyAmplitude: { value: 12.0, editor: { slide: true, range: [0.0, 50.0], step: 1.0 } }
        jellySpeed: { value: 8.0, editor: { slide: true, range: [0.0, 25.0], step: 0.5 } }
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

  uniform Constant {
    vec4 uvRect;
    float jellyAmplitude;
    float jellySpeed;
    float _pad0;
    float _pad1;
  };

  vec4 vert () {
    vec4 pos = vec4(a_position, 1);
    vec2 localUV = (a_texCoord - uvRect.xy) / uvRect.zw;
    // Đỉnh trên cùng (localUV.y gần 0) lắc mạnh nhất, chân (localUV.y = 1) đứng yên
    float topWeight = 1.0 - localUV.y;
    float wobble = sin(cc_time.x * jellySpeed + localUV.x * 3.14159);
    pos.x += wobble * jellyAmplitude * topWeight;
    pos.y += cos(cc_time.x * jellySpeed * 2.0) * (jellyAmplitude * 0.25) * topWeight;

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

  vec4 frag () {
    vec4 o = vec4(1.0);
    #if USE_TEXTURE
      o *= CCSampleWithAlphaSeparated(cc_spriteTexture, uv0);
    #endif
    o *= color;
    ALPHA_TEST(o);
    return o;
  }
}%
```
> **Lưu ý khi dùng Vertex Shader cho Sprite 2D**: Nếu Sprite đứng trong nhóm tự động batching của UI, `a_position` đã được chuyển về World Space trước khi vào shader (trừ khi bật macro `USE_LOCAL` hoặc `Custom Material` tách batch riêng). Việc dùng `Custom Material` trên node này tự nhiên đảm bảo `a_position` độc lập và `USE_LOCAL` hoạt động chính xác nếu bật.
