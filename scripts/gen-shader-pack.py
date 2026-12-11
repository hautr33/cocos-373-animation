#!/usr/bin/env python3
"""Generate the Shader VFX Lab "shader pack" (Cocos Creator 3.7.3).

Writes, for every entry in PACK below:
  assets/resources/shaders/<id>.effect / .effect.meta / .mtl / .mtl.meta
and the TypeScript catalog
  assets/scripts/demos/ShaderPackCatalog.ts

The 8 original hand-tuned shaders (hit-flash, procedural-dissolve, streamer-sheen, fake-3d-tilt,
shockwave, glitch-rgb, hologram, liquid-fill) are NOT generated here.

3.7.3 rules baked into the template:
  * builtin includes only (cc-global, embedded-alpha, alpha-test, sprite-texture) + CCSampleWithAlphaSeparated
  * one std140 UBO: vec4 first, then floats padded to a multiple of 4 (16-byte aligned)
  * uvRect uniform (synced from TS via syncSpriteUVRect) → atlas-safe local UV
  * the card texture has a 20% transparent safe padding: card = [0.2, 0.8] of localUV
  * GLSL ES 1.0 compatible: float literals everywhere, constant loop bounds, no round()/bit ops

Existing .meta UUIDs are preserved, so re-running keeps material ↔ effect links stable.
Usage: python3 scripts/gen-shader-pack.py
"""
import json
import os
import uuid

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHADER_DIR = os.path.join(ROOT, 'assets', 'resources', 'shaders')
CATALOG_TS = os.path.join(ROOT, 'assets', 'scripts', 'demos', 'ShaderPackCatalog.ts')


def S(key, default, lo, hi, step):
    """Float uniform exposed as an Inspector slider (key == uniform name)."""
    return {'key': key, 'value': default, 'min': lo, 'max': hi, 'step': step}


def C(name, rgba):
    """vec4 color uniform (not exposed in the Inspector)."""
    return {'name': name, 'value': rgba}


def PP(key, lo, hi, speed):
    """Auto Animate: ping-pong between lo..hi."""
    return {'key': key, 'mode': 'pingpong', 'min': lo, 'max': hi, 'speed': speed}


def PULSE(key, hi, period):
    """Auto Animate: sharp flash to hi every `period` seconds, exponential decay."""
    return {'key': key, 'mode': 'pulse', 'min': 0, 'max': hi, 'speed': period}


def FX(key, frm, to=None, dur=0.6, easing='quadOut', back=None):
    """Play FX: tween key frm → to (None = current slider value), optional return tween to the slider value."""
    d = {'key': key, 'from': frm, 'duration': dur, 'easing': easing}
    if to is not None:
        d['to'] = to
    if back is not None:
        d['back'] = back
    return d


CATEGORIES = [
    ('combat', 'Combat & Status'),
    ('transition', 'Dissolve & Transitions'),
    ('lighting', 'Lighting & Shine'),
    ('distortion', 'Distortion & Warp'),
    ('retro', 'Retro & Digital'),
    ('color', 'Color & Stylize'),
    ('elemental', 'Elemental & Energy'),
]

# --------------------------------------------------------------------------- shader pack
PACK = [
    # ============================== Combat & Status
    dict(id='outline-glow', label='Outline Glow', cat='combat',
         hint='Soft pulsing glow sampled from the alpha mask, spilling into the safe padding',
         colors=[C('glowColor', [0.3, 0.95, 1.0, 1.0])],
         sliders=[S('glowWidth', 0.05, 0.0, 0.12, 0.002), S('glowIntensity', 1.4, 0.0, 3.0, 0.05)],
         fx=FX('glowIntensity', 3.0, dur=0.5),
         body='''
    vec4 base = texQuad(localUV);
    float soft = 0.0;
    for (int i = 0; i < 12; i++) {
      float ang = float(i) * 0.5235988;
      vec2 d = vec2(cos(ang), sin(ang));
      soft += texQuad(localUV + d * glowWidth).a;
      soft += texQuad(localUV + d * glowWidth * 0.5).a;
    }
    soft /= 24.0;
    float pulse = 0.75 + 0.25 * sin(T * 4.0);
    float glow = smoothstep(0.0, 0.7, soft) * (1.0 - base.a) * glowIntensity * pulse;
    float ga = clamp(glow, 0.0, 1.0) * glowColor.a;
    vec4 o;
    o.a = base.a + ga * (1.0 - base.a);
    o.rgb = (base.rgb * base.a + glowColor.rgb * ga * (1.0 - base.a)) / max(o.a, 1e-4);
'''),
    dict(id='damage-tint', label='Damage Tint', cat='combat',
         hint='Red vignette flash + micro shake — Auto Animate pulses it like taking hits',
         colors=[C('tintColor', [1.0, 0.12, 0.18, 1.0])],
         sliders=[S('damage', 0.6, 0.0, 1.0, 0.01), S('damageShake', 0.5, 0.0, 1.0, 0.01)],
         auto=PULSE('damage', 1.0, 1.3), fx=FX('damage', 1.0, dur=0.6),
         body='''
    float shake = damage * damageShake * 0.012;
    vec2 off = vec2(sin(T * 91.0), cos(T * 77.0)) * shake;
    vec4 base = texQuad(localUV + off);
    float vig = smoothstep(0.15, 0.75, length(cardUV - 0.5));
    vec4 o = base;
    o.rgb = mix(o.rgb, tintColor.rgb, damage * (0.3 + 0.6 * vig));
    o.rgb += tintColor.rgb * damage * 0.2 * (0.5 + 0.5 * sin(T * 20.0));
'''),
    dict(id='freeze-ice', label='Freeze Ice', cat='combat',
         hint='Voronoi ice facets + twinkling frost — status effect "Frozen"',
         colors=[C('iceColor', [0.62, 0.9, 1.0, 1.0])],
         sliders=[S('freeze', 0.75, 0.0, 1.0, 0.01), S('crystalScale', 12.0, 4.0, 30.0, 0.5)],
         auto=PP('freeze', 0.15, 1.0, 0.8), fx=FX('freeze', 0.0, 1.0, 0.7, 'quadOut', back=0.6),
         body='''
    vec4 base = texQuad(localUV);
    vec2 g = cardUV * crystalScale;
    vec2 id = floor(g);
    vec2 f = fract(g);
    float md = 1.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 nb = vec2(float(x), float(y));
        md = min(md, length(nb + hash22(id + nb) - f));
      }
    }
    float l = luma(base.rgb);
    vec3 ice = mix(vec3(l) * iceColor.rgb * 1.15, iceColor.rgb, 0.35) + smoothstep(0.12, 0.0, md) * 0.3;
    float sparkle = pow(hash12(floor(cardUV * 80.0) + floor(T * 6.0)), 40.0) * 2.0;
    vec4 o = base;
    o.rgb = mix(base.rgb, ice + sparkle, freeze);
'''),
    dict(id='poison-toxic', label='Poison Toxic', cat='combat',
         hint='Sickly green tint with procedural bubbles rising through the card',
         colors=[C('toxicColor', [0.45, 1.0, 0.3, 1.0])],
         sliders=[S('toxicity', 0.65, 0.0, 1.0, 0.01), S('bubbleSpeed', 1.0, 0.2, 3.0, 0.05)],
         fx=FX('toxicity', 1.0, dur=0.8),
         body='''
    vec4 base = texQuad(localUV);
    float l = luma(base.rgb);
    vec3 sick = mix(base.rgb, vec3(l) * toxicColor.rgb * 1.3, 0.6);
    vec2 g = vec2(cardUV.x * 6.0, cardUV.y * 6.0 + T * bubbleSpeed);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    vec2 jit = (hash22(id) - 0.5) * 0.6;
    float r = 0.12 + 0.1 * hash12(id + 3.1);
    float dist = length(f - jit);
    float bubble = smoothstep(r, r - 0.04, dist) - smoothstep(r - 0.05, r - 0.09, dist);
    float pulse = 0.5 + 0.5 * sin(T * 3.0 + cardUV.y * 8.0);
    vec4 o = base;
    o.rgb = mix(base.rgb, sick + toxicColor.rgb * pulse * 0.15, toxicity);
    o.rgb += toxicColor.rgb * bubble * toxicity * base.a * 0.8;
'''),
    dict(id='petrify-stone', label='Petrify Stone', cat='combat',
         hint='Stone + Voronoi cracks creep upward from the bottom edge',
         sliders=[S('petrify', 0.6, 0.0, 1.0, 0.01), S('crackDensity', 6.0, 2.0, 12.0, 0.5)],
         auto=PP('petrify', 0.0, 1.0, 0.6), fx=FX('petrify', 0.0, 1.0, 1.1, 'quadInOut', back=0.6),
         body='''
    vec4 base = texQuad(localUV);
    float l = luma(base.rgb);
    float n = fbm(cardUV * 8.0);
    vec3 stone = vec3(0.56, 0.53, 0.49) * (0.55 + 0.6 * l) * (0.8 + 0.4 * n);
    vec2 g = cardUV * crackDensity;
    vec2 id = floor(g);
    vec2 f = fract(g);
    float d1 = 1.0;
    float d2 = 1.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 nb = vec2(float(x), float(y));
        float d = length(nb + hash22(id + nb) - f);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
      }
    }
    float crack = smoothstep(0.06, 0.0, d2 - d1);
    float fromBottom = 1.0 - cardUV.y + (n - 0.5) * 0.15;
    float p = petrify * 1.15;
    float m = 1.0 - smoothstep(p - 0.05, p + 0.05, fromBottom);
    float front = smoothstep(0.05, 0.0, abs(fromBottom - p)) * step(0.01, petrify);
    vec4 o = base;
    o.rgb = mix(base.rgb, stone * (1.0 - crack * 0.6), m);
    o.rgb += vec3(0.9, 0.8, 0.6) * front * 0.35 * base.a;
'''),
    dict(id='rainbow-invincible', label='Rainbow Invincible', cat='combat',
         hint='Hue-cycling rainbow + blink — classic invincibility frames',
         sliders=[S('rainbowSpeed', 1.5, 0.2, 4.0, 0.05), S('blinkRate', 8.0, 0.0, 20.0, 0.5)],
         body='''
    vec4 base = texQuad(localUV);
    float h = fract(cardUV.x * 0.6 + cardUV.y * 0.4 - T * rainbowSpeed * 0.5);
    vec3 rb = hsv2rgb(vec3(h, 0.8, 1.0));
    float blink = blinkRate > 0.01 ? step(0.5, fract(T * blinkRate * 0.5)) : 1.0;
    vec4 o = base;
    o.rgb = mix(base.rgb, base.rgb * 0.5 + rb * 0.7, 0.55 + 0.25 * blink);
    o.a = base.a * mix(0.55, 1.0, blink);
'''),

    # ============================== Dissolve & Transitions
    dict(id='pixel-dissolve', label='Pixel Dissolve', cat='transition',
         hint='Random blocky cells vanish with a glowing edge cell',
         colors=[C('edgeColor', [0.2, 0.95, 1.0, 1.0])],
         sliders=[S('pixelProgress', 0.4, 0.0, 1.0, 0.01), S('cellCount', 18.0, 4.0, 48.0, 1.0)],
         auto=PP('pixelProgress', 0.0, 1.0, 0.7), fx=FX('pixelProgress', 0.0, 1.0, 1.0, 'quadIn', back=0.7),
         body='''
    vec4 base = texQuad(localUV);
    float r = hash12(floor(cardUV * cellCount));
    float k = pixelProgress * 1.1;
    float gone = step(r, k - 0.1);
    float edge = step(r, k) - gone;
    vec4 o = base;
    o.rgb = mix(o.rgb, edgeColor.rgb, edge);
    o.a = base.a * (1.0 - gone);
'''),
    dict(id='radial-wipe', label='Radial Clock Wipe', cat='transition',
         hint='Clock-hand wipe with a glowing seam — cooldown / reveal transitions',
         colors=[C('edgeColor', [1.0, 0.84, 0.36, 1.0])],
         sliders=[S('wipeProgress', 0.7, 0.0, 1.0, 0.01), S('wipeSoft', 0.03, 0.001, 0.2, 0.001)],
         auto=PP('wipeProgress', 0.0, 1.0, 0.7), fx=FX('wipeProgress', 0.0, 1.0, 1.0, 'quadInOut'),
         body='''
    vec4 base = texQuad(localUV);
    vec2 d = cardUV - 0.5;
    float a01 = fract(atan(d.x, -d.y) / 6.2831853 + 1.0);
    float m = 1.0 - smoothstep(wipeProgress - wipeSoft, wipeProgress, a01);
    float seam = smoothstep(wipeSoft * 2.0 + 0.01, 0.0, abs(a01 - wipeProgress)) * step(0.001, wipeProgress) * step(wipeProgress, 0.999);
    vec4 o = base;
    o.a = base.a * m;
    o.rgb += edgeColor.rgb * seam * 0.9;
    o.a = max(o.a, seam * base.a);
'''),
    dict(id='iris-wipe', label='Iris Wipe', cat='transition',
         hint='Cartoon iris in / out with a bright ring',
         colors=[C('edgeColor', [1.0, 0.36, 0.6, 1.0])],
         sliders=[S('irisProgress', 0.75, 0.0, 1.0, 0.01), S('irisSoft', 0.02, 0.001, 0.15, 0.001)],
         auto=PP('irisProgress', 0.0, 1.0, 0.8), fx=FX('irisProgress', 0.0, 1.0, 0.9, 'backOut'),
         body='''
    vec4 base = texQuad(localUV);
    float r = length(cardUV - 0.5);
    float R = irisProgress * 0.75;
    float m = 1.0 - smoothstep(R - irisSoft, R, r);
    float ring = smoothstep(irisSoft * 2.0 + 0.012, 0.0, abs(r - R)) * step(0.001, irisProgress);
    vec4 o = base;
    o.a = base.a * m;
    o.rgb = mix(o.rgb, edgeColor.rgb, ring);
    o.a = max(o.a, ring * base.a);
'''),
    dict(id='diamond-transition', label='Diamond Transition', cat='transition',
         hint='Diagonal sweep of shrinking diamonds — JRPG battle transition',
         sliders=[S('diamondProgress', 0.35, 0.0, 1.0, 0.01), S('diamondCount', 8.0, 3.0, 16.0, 1.0)],
         auto=PP('diamondProgress', 0.0, 1.0, 0.7), fx=FX('diamondProgress', 0.0, 1.0, 0.9, 'quadIn', back=0.7),
         body='''
    vec4 base = texQuad(localUV);
    vec2 g = fract(cardUV * diamondCount) - 0.5;
    float d = abs(g.x) + abs(g.y);
    float sweep = (cardUV.x + cardUV.y) * 0.5;
    float t = clamp(diamondProgress * 2.0 - sweep, 0.0, 1.0);
    float m = 1.0 - smoothstep(1.0 - t - 0.04, 1.0 - t, d);
    vec4 o = base;
    o.a = base.a * m;
'''),
    dict(id='slice-reveal', label='Slice Reveal', cat='transition',
         hint='Horizontal slices slide out in alternating directions',
         sliders=[S('sliceProgress', 0.3, 0.0, 1.0, 0.01), S('sliceCount', 10.0, 4.0, 24.0, 1.0)],
         auto=PP('sliceProgress', 0.0, 1.0, 0.7), fx=FX('sliceProgress', 0.0, 1.0, 0.8, 'quadIn', back=0.7),
         body='''
    float row = floor(cardUV.y * sliceCount);
    float dir = mod(row, 2.0) < 1.0 ? 1.0 : -1.0;
    float delay = hash12(vec2(row, 7.0)) * 0.3;
    float t = clamp((sliceProgress - delay) / 0.7, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    vec4 o = texCard(cardUV + vec2(dir * t * 0.6, 0.0));
    o.a *= 1.0 - t;
'''),
    dict(id='burn-paper', label='Burn Paper', cat='transition',
         hint='Paper burns up from the bottom: charred band + flickering embers',
         colors=[C('emberColor', [1.0, 0.5, 0.1, 1.0]), C('charColor', [0.1, 0.05, 0.02, 1.0])],
         sliders=[S('burnProgress', 0.35, 0.0, 1.0, 0.01), S('emberWidth', 0.06, 0.01, 0.15, 0.005)],
         auto=PP('burnProgress', 0.0, 1.0, 0.55), fx=FX('burnProgress', 0.0, 1.0, 1.3, 'quadIn', back=0.8),
         body='''
    vec4 base = texQuad(localUV);
    float h = cardUV.y * 0.65 + fbm(cardUV * 4.5) * 0.35;
    float th = 1.0 - burnProgress * 1.15;
    float gone = step(th, h);
    float ember = smoothstep(th - emberWidth, th, h) * (1.0 - gone);
    float charr = smoothstep(th - emberWidth * 2.5, th - emberWidth, h) * (1.0 - gone);
    vec4 o = base;
    o.rgb = mix(base.rgb, charColor.rgb, charr * 0.85);
    o.rgb += emberColor.rgb * ember * (1.4 + 0.6 * sin(T * 20.0 + h * 40.0));
    o.a = base.a * (1.0 - gone);
'''),

    # ============================== Lighting & Shine
    dict(id='holo-foil', label='Holo Foil', cat='lighting',
         hint='Iridescent collectible-card foil with glitter',
         sliders=[S('foilStrength', 0.65, 0.0, 1.0, 0.01), S('foilScale', 3.0, 1.0, 10.0, 0.1)],
         fx=FX('foilStrength', 1.0, dur=0.8),
         body='''
    vec4 base = texQuad(localUV);
    float ang = T * 0.6;
    float band = dot(cardUV - 0.5, vec2(cos(ang), sin(ang))) * foilScale + fbm(cardUV * 6.0) * 0.8 + T * 0.3;
    vec3 iri = hsv2rgb(vec3(fract(band), 0.55, 1.0));
    float mask = smoothstep(0.15, 0.6, luma(base.rgb));
    vec4 o = base;
    o.rgb = mix(base.rgb, base.rgb * 0.6 + iri * 0.7, foilStrength * (0.4 + 0.6 * mask));
    vec2 cell = floor(cardUV * 120.0);
    float gl = pow(hash12(cell), 30.0) * (0.5 + 0.5 * sin(T * 6.0 + hash12(cell + 1.0) * 20.0));
    o.rgb += vec3(gl) * foilStrength * 1.5 * base.a;
'''),
    dict(id='rim-light', label='Rim Light', cat='lighting',
         hint='Rotating key light lights the edge facing it',
         colors=[C('rimColor', [1.0, 0.86, 0.45, 1.0])],
         sliders=[S('rimWidth', 0.03, 0.005, 0.08, 0.001), S('rimIntensity', 1.2, 0.0, 3.0, 0.05)],
         fx=FX('rimIntensity', 3.0, dur=0.6),
         body='''
    vec4 base = texQuad(localUV);
    float ang = T * 1.2;
    vec2 dir = vec2(cos(ang), sin(ang));
    float rim = clamp(base.a - texQuad(localUV + dir * rimWidth).a, 0.0, 1.0);
    float rim2 = clamp(base.a - texQuad(localUV + dir * rimWidth * 0.4).a, 0.0, 1.0);
    vec4 o = base;
    o.rgb += rimColor.rgb * (rim * 0.7 + rim2 * 0.6) * rimIntensity;
'''),
    dict(id='god-rays', label='God Rays', cat='lighting',
         hint='Rotating light rays behind the card, fading out before the quad edge',
         colors=[C('rayColor', [1.0, 0.9, 0.6, 0.9])],
         sliders=[S('rayCount', 12.0, 4.0, 24.0, 1.0), S('rayIntensity', 0.7, 0.0, 1.5, 0.02)],
         fx=FX('rayIntensity', 1.5, dur=0.8),
         body='''
    vec4 base = texQuad(localUV);
    vec2 d = localUV - 0.5;
    float r = length(d);
    float a = atan(d.y, d.x);
    float rays = pow(0.5 + 0.5 * sin(a * rayCount + T * 1.5), 6.0) * 0.7
               + pow(0.5 + 0.5 * sin(a * rayCount * 0.5 - T * 0.9 + 1.0), 8.0) * 0.5;
    float fade = smoothstep(0.5, 0.15, r);
    float ra = clamp(rays * fade * rayIntensity * rayColor.a, 0.0, 1.0);
    vec4 o;
    o.a = base.a + ra * (1.0 - base.a);
    o.rgb = (base.rgb * base.a + rayColor.rgb * ra * (1.0 - base.a)) / max(o.a, 1e-4);
    o.rgb += rayColor.rgb * rays * fade * 0.15 * rayIntensity * base.a;
'''),
    dict(id='sparkle-glints', label='Sparkle Glints', cat='lighting',
         hint='Four-point star glints twinkling across the art',
         colors=[C('sparkColor', [1.0, 1.0, 0.92, 1.0])],
         sliders=[S('sparkDensity', 10.0, 4.0, 24.0, 1.0), S('sparkSize', 0.55, 0.1, 1.0, 0.01)],
         fx=FX('sparkSize', 1.0, dur=0.6),
         body='''
    vec4 base = texQuad(localUV);
    vec2 g = cardUV * sparkDensity;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    vec2 p = (hash22(id) - 0.5) * 0.6;
    float ph = hash12(id + 5.3) * 6.2831853;
    float tw = pow(max(0.0, sin(T * 2.5 + ph)), 6.0);
    vec2 q = (f - p) / (0.5 * sparkSize);
    float core = pow(max(0.0, 1.0 - length(q) * 2.0), 2.0);
    float crossv = max(0.0, 1.0 - abs(q.x) * 8.0) * max(0.0, 1.0 - abs(q.y) * 1.2)
                + max(0.0, 1.0 - abs(q.y) * 8.0) * max(0.0, 1.0 - abs(q.x) * 1.2);
    vec4 o = base;
    o.rgb += sparkColor.rgb * (core + crossv * 0.8) * tw * base.a * 1.4;
'''),
    dict(id='emissive-pulse', label='Emissive Pulse', cat='lighting',
         hint='Bright areas glow and bleed light outward in a slow pulse',
         colors=[C('emitColor', [0.3, 0.9, 1.0, 1.0])],
         sliders=[S('emitThreshold', 0.55, 0.0, 1.0, 0.01), S('emitIntensity', 1.0, 0.0, 2.0, 0.02)],
         fx=FX('emitIntensity', 2.0, dur=0.7),
         body='''
    vec4 base = texQuad(localUV);
    float bloom = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982;
      vec4 s = texQuad(localUV + vec2(cos(a), sin(a)) * 0.015);
      bloom += smoothstep(emitThreshold, 1.0, luma(s.rgb)) * s.a;
    }
    bloom /= 8.0;
    float self = smoothstep(emitThreshold, 1.0, luma(base.rgb));
    float pulse = 0.6 + 0.4 * sin(T * 3.0);
    vec4 o = base;
    o.rgb = base.rgb + emitColor.rgb * (self * 0.6 + bloom * 0.8) * emitIntensity * pulse;
    o.a = max(base.a, clamp(bloom * 0.6 * emitIntensity * pulse, 0.0, 1.0));
'''),
    dict(id='gold-metallic', label='Gold Metallic', cat='lighting',
         hint='Gold remap with anisotropic shine bands',
         sliders=[S('metalStrength', 0.8, 0.0, 1.0, 0.01), S('bandFreq', 8.0, 2.0, 20.0, 0.5)],
         body='''
    vec4 base = texQuad(localUV);
    float l = luma(base.rgb);
    float t = dot(cardUV, vec2(0.8253, 0.5646));
    float bands = 0.5 + 0.5 * sin(t * bandFreq * 6.2831853 + T * 2.0 + fbm(cardUV * 3.0) * 3.0);
    vec3 gold = mix(vec3(0.45, 0.3, 0.08), vec3(1.0, 0.86, 0.45), l);
    gold += vec3(1.0, 0.95, 0.8) * pow(bands, 8.0) * 0.8;
    vec4 o = base;
    o.rgb = mix(base.rgb, gold, metalStrength);
'''),
    dict(id='drop-shadow', label='Floating Drop Shadow', cat='lighting',
         hint='Soft drop shadow with an orbiting light, rendered into the safe padding',
         colors=[C('shadowColor', [0.0, 0.0, 0.0, 0.65])],
         sliders=[S('shadowDist', 0.06, 0.0, 0.12, 0.002), S('shadowSoft', 0.02, 0.0, 0.05, 0.001)],
         fx=FX('shadowDist', 0.12, dur=0.7, easing='elasticOut'),
         body='''
    vec4 base = texQuad(localUV);
    float ang = T * 0.8;
    vec2 dir = vec2(cos(ang), sin(ang)) * shadowDist;
    float s = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982;
      s += texQuad(localUV - dir + vec2(cos(a), sin(a)) * shadowSoft).a;
    }
    s /= 8.0;
    float sa = s * shadowColor.a;
    vec4 o;
    o.a = base.a + sa * (1.0 - base.a);
    o.rgb = (base.rgb * base.a + shadowColor.rgb * sa * (1.0 - base.a)) / max(o.a, 1e-4);
'''),

    # ============================== Distortion & Warp
    dict(id='heat-haze', label='Heat Haze', cat='distortion',
         hint='Rising fbm shimmer, stronger near the bottom',
         sliders=[S('hazeStrength', 0.015, 0.0, 0.05, 0.001), S('hazeSpeed', 1.5, 0.2, 4.0, 0.05)],
         fx=FX('hazeStrength', 0.05, dur=0.8),
         body='''
    vec2 n = vec2(fbm(cardUV * 4.0 + vec2(0.0, T * hazeSpeed)), fbm(cardUV * 4.0 + vec2(5.2, T * hazeSpeed * 1.3))) - 0.5;
    float rise = smoothstep(0.0, 1.0, cardUV.y);
    vec4 o = texQuad(localUV + n * hazeStrength * (0.4 + 0.6 * rise) * 2.0);
    o.rgb += vec3(0.06, 0.02, 0.0) * rise * o.a;
'''),
    dict(id='water-ripple', label='Water Ripple', cat='distortion',
         hint='Concentric ripples with caustic highlights',
         sliders=[S('rippleFreq', 28.0, 5.0, 60.0, 0.5), S('rippleAmp', 0.008, 0.0, 0.03, 0.0005)],
         fx=FX('rippleAmp', 0.03, dur=0.9),
         body='''
    vec2 d = cardUV - 0.5;
    float r = length(d);
    float w = sin(r * rippleFreq - T * 5.0) * rippleAmp * smoothstep(0.75, 0.0, r);
    vec2 dirv = r > 1e-4 ? d / r : vec2(0.0);
    vec4 o = texCard(cardUV + dirv * w);
    o.rgb += vec3(w * 12.0) * o.a;
'''),
    dict(id='swirl-twirl', label='Swirl Twirl', cat='distortion',
         hint='Twirl around the center — Auto Animate winds it back and forth',
         sliders=[S('swirlAngle', 2.5, -6.0, 6.0, 0.05), S('swirlRadius', 0.5, 0.1, 0.8, 0.01)],
         auto=PP('swirlAngle', -4.0, 4.0, 0.5), fx=FX('swirlAngle', 6.0, dur=0.9, easing='elasticOut'),
         body='''
    vec2 d = cardUV - 0.5;
    float k = smoothstep(swirlRadius, 0.0, length(d));
    float a = swirlAngle * k * k;
    float s = sin(a);
    float c = cos(a);
    vec4 o = texCard(vec2(d.x * c - d.y * s, d.x * s + d.y * c) + 0.5);
'''),
    dict(id='fisheye-bulge', label='Fisheye Bulge', cat='distortion',
         hint='Bulge / pinch lens — negative values pinch',
         sliders=[S('bulge', 0.5, -1.0, 1.0, 0.01), S('bulgeRadius', 0.45, 0.1, 0.8, 0.01)],
         auto=PP('bulge', -0.8, 0.8, 0.6), fx=FX('bulge', 1.0, dur=0.7, easing='elasticOut'),
         body='''
    vec2 d = cardUV - 0.5;
    float k = smoothstep(bulgeRadius, 0.0, length(d));
    vec4 o = texCard(d * (1.0 - bulge * 0.5 * k) + 0.5);
'''),
    dict(id='jelly-wobble', label='Jelly Wobble', cat='distortion',
         hint='Squash & stretch wobble done entirely in UV space',
         sliders=[S('wobbleAmp', 0.06, 0.0, 0.15, 0.002), S('wobbleSpeed', 5.0, 1.0, 12.0, 0.1)],
         fx=FX('wobbleAmp', 0.15, dur=0.9),
         body='''
    float t = T * wobbleSpeed;
    vec2 c = cardUV - 0.5;
    c.x *= 1.0 + sin(t) * wobbleAmp * (1.0 - abs(c.y));
    c.y *= 1.0 + sin(t + 1.5708) * wobbleAmp;
    c.x += sin(c.y * 6.0 + t * 1.3) * wobbleAmp * 0.3;
    vec4 o = texCard(c + 0.5);
'''),
    dict(id='wind-sway', label='Wind Sway', cat='distortion',
         hint='Bottom-anchored sway like foliage / a banner in the wind',
         sliders=[S('windStrength', 0.08, 0.0, 0.2, 0.002), S('windSpeed', 2.0, 0.5, 6.0, 0.05)],
         fx=FX('windStrength', 0.2, dur=1.0),
         body='''
    float h = 1.0 - cardUV.y;
    float sway = sin(T * windSpeed + cardUV.y * 2.0) * windStrength + (fbm(vec2(T * 0.5, cardUV.y * 2.0)) - 0.5) * windStrength;
    vec2 c = cardUV;
    c.x -= sway * h * h;
    c.y += sin(T * windSpeed * 2.0 + cardUV.x * 8.0) * windStrength * 0.08 * h;
    vec4 o = texCard(c);
'''),

    # ============================== Retro & Digital
    dict(id='pixelate', label='Pixelate Mosaic', cat='retro',
         hint='Mosaic resolution in cells per card — Auto Animate sweeps it',
         sliders=[S('pixelSize', 24.0, 2.0, 64.0, 1.0)],
         auto=PP('pixelSize', 4.0, 48.0, 0.6), fx=FX('pixelSize', 3.0, dur=0.7, easing='quadIn'),
         body='''
    float n = max(1.0, pixelSize);
    vec4 o = texCard((floor(cardUV * n) + 0.5) / n);
'''),
    dict(id='crt-monitor', label='CRT Monitor', cat='retro',
         hint='Barrel curvature, scanlines, vignette and flicker',
         sliders=[S('crtCurve', 0.25, 0.0, 0.6, 0.01), S('scanStrength', 0.5, 0.0, 1.0, 0.01)],
         body='''
    vec2 c = cardUV * 2.0 - 1.0;
    c *= 1.0 + crtCurve * 0.2 * dot(c, c);
    vec2 uv = c * 0.5 + 0.5;
    vec4 o = texCard(uv);
    float scan = 0.5 + 0.5 * sin(uv.y * 240.0);
    o.rgb *= 1.0 - scanStrength * 0.45 * (1.0 - scan);
    o.rgb *= vec3(1.0 + 0.06 * sin(uv.x * 800.0), 1.0 + 0.06 * sin(uv.x * 800.0 + 2.1), 1.0 + 0.06 * sin(uv.x * 800.0 + 4.2));
    o.rgb *= smoothstep(1.45, 0.45, length(c));
    o.rgb *= 0.97 + 0.03 * sin(T * 60.0);
'''),
    dict(id='dither-1bit', label='Ordered Dither 1-bit', cat='retro',
         hint='4×4 Bayer ordered dithering into a two-tone palette',
         colors=[C('darkColor', [0.1, 0.09, 0.22, 1.0]), C('lightColor', [0.96, 0.9, 0.78, 1.0])],
         sliders=[S('ditherScale', 3.0, 1.0, 8.0, 0.5), S('ditherMix', 1.0, 0.0, 1.0, 0.01)],
         auto=PP('ditherMix', 0.0, 1.0, 0.7),
         extra='''
  float bayer2 (vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
  float bayer4 (vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
''',
         body='''
    float res = 256.0 / ditherScale;
    vec4 base = texCard((floor(cardUV * res) + 0.5) / res);
    float th = bayer4(cardUV * res);
    vec3 d = luma(base.rgb) > th ? lightColor.rgb : darkColor.rgb;
    vec4 o = base;
    o.rgb = mix(base.rgb, d, ditherMix);
'''),
    dict(id='vhs-tracking', label='VHS Tracking', cat='retro',
         hint='Line jitter, rolling tracking band, color bleed and tape noise',
         sliders=[S('vhsNoise', 0.5, 0.0, 1.0, 0.01), S('vhsJitter', 0.5, 0.0, 1.0, 0.01)],
         fx=FX('vhsJitter', 1.0, dur=0.7),
         body='''
    float line = floor(cardUV.y * 120.0);
    float jitter = (hash12(vec2(line, floor(T * 20.0))) - 0.5) * 0.012 * vhsJitter;
    float band = smoothstep(0.06, 0.0, abs(cardUV.y - fract(T * 0.15)));
    vec2 c = cardUV + vec2(jitter + band * 0.04 * vhsJitter * sin(T * 50.0 + cardUV.y * 100.0), 0.0);
    vec4 cr = texCard(c + vec2(0.006, 0.0));
    vec4 cg = texCard(c);
    vec4 cb = texCard(c - vec2(0.006, 0.0));
    vec4 o = vec4(cr.r, cg.g, cb.b, max(cg.a, max(cr.a, cb.a)));
    float n = hash12(cardUV * vec2(200.0, 300.0) + fract(T * 37.0) * 91.0);
    o.rgb = mix(o.rgb, vec3(n), vhsNoise * 0.15 + band * 0.4 * vhsNoise);
    o.rgb *= 0.92 + 0.08 * sin(cardUV.y * 400.0);
'''),
    dict(id='chromatic-aberration', label='Chromatic Aberration', cat='retro',
         hint='Radial RGB separation breathing in and out',
         sliders=[S('aberration', 0.02, 0.0, 0.06, 0.001)],
         fx=FX('aberration', 0.06, dur=0.6),
         body='''
    vec2 d = cardUV - 0.5;
    float k = aberration * (0.6 + 0.4 * sin(T * 2.0)) * 2.0;
    vec4 cr = texCard(cardUV + d * k);
    vec4 cg = texCard(cardUV);
    vec4 cb = texCard(cardUV - d * k);
    vec4 o = vec4(cr.r, cg.g, cb.b, max(cg.a, max(cr.a, cb.a)));
'''),
    dict(id='handheld-4color', label='Handheld 4-Color', cat='retro',
         hint='Low-res 4-shade green handheld palette',
         sliders=[S('paletteMix', 1.0, 0.0, 1.0, 0.01), S('paletteCells', 96.0, 32.0, 256.0, 4.0)],
         auto=PP('paletteMix', 0.0, 1.0, 0.6),
         body='''
    float n = paletteCells;
    vec2 cell = floor(cardUV * n);
    vec4 base = texCard((cell + 0.5) / n);
    float l = clamp(luma(base.rgb) + (hash12(cell) - 0.5) * 0.08, 0.0, 1.0);
    vec3 pc = l < 0.25 ? vec3(0.06, 0.22, 0.06) : (l < 0.5 ? vec3(0.19, 0.38, 0.19) : (l < 0.75 ? vec3(0.55, 0.67, 0.06) : vec3(0.61, 0.74, 0.06)));
    vec4 o = base;
    o.rgb = mix(base.rgb, pc, paletteMix);
'''),

    # ============================== Color & Stylize
    dict(id='color-splash', label='Color Splash', cat='color',
         hint='Grayscale everything except one hue (keepHue)',
         sliders=[S('grayAmount', 1.0, 0.0, 1.0, 0.01), S('keepHue', 0.12, 0.0, 1.0, 0.01)],
         auto=PP('grayAmount', 0.0, 1.0, 0.6),
         body='''
    vec4 base = texQuad(localUV);
    vec3 hsv = rgb2hsv(base.rgb);
    float dh = abs(hsv.x - keepHue);
    dh = min(dh, 1.0 - dh);
    float keep = smoothstep(0.08, 0.02, dh) * smoothstep(0.15, 0.35, hsv.y);
    vec4 o = base;
    o.rgb = mix(base.rgb, vec3(luma(base.rgb)), grayAmount * (1.0 - keep));
'''),
    dict(id='sepia-vintage', label='Sepia Vintage Film', cat='color',
         hint='Sepia, vignette, film grain, scratches and gate flicker',
         sliders=[S('sepiaAmount', 0.9, 0.0, 1.0, 0.01), S('grainAmount', 0.12, 0.0, 0.4, 0.01)],
         body='''
    vec4 base = texQuad(localUV);
    vec3 c = base.rgb;
    vec3 sep = vec3(dot(c, vec3(0.393, 0.769, 0.189)), dot(c, vec3(0.349, 0.686, 0.168)), dot(c, vec3(0.272, 0.534, 0.131)));
    vec4 o = base;
    o.rgb = mix(c, sep, sepiaAmount);
    o.rgb *= mix(0.65, 1.0, smoothstep(0.85, 0.3, length(cardUV - 0.5)));
    o.rgb += (hash12(cardUV * vec2(311.0, 197.0) + fract(T * 24.0) * 91.0) - 0.5) * grainAmount;
    float sx = hash12(vec2(floor(T * 12.0), 3.0));
    o.rgb += smoothstep(0.003, 0.0, abs(cardUV.x - sx)) * step(0.6, hash12(vec2(floor(T * 12.0), 9.0))) * 0.3;
    o.rgb *= 0.96 + 0.04 * sin(T * 40.0);
'''),
    dict(id='hue-shift', label='Hue Shift Cycle', cat='color',
         hint='Rodrigues hue rotation cycling over time with a vertical gradient',
         sliders=[S('hueSpeed', 0.6, 0.0, 3.0, 0.02), S('hueSat', 1.2, 0.0, 2.0, 0.02)],
         body='''
    vec4 base = texQuad(localUV);
    vec3 c = hueRotate(base.rgb, T * hueSpeed * 6.2831853 + cardUV.y * 1.5);
    vec4 o = base;
    o.rgb = mix(vec3(luma(c)), c, hueSat);
'''),
    dict(id='duotone', label='Duotone Poster', cat='color',
         hint='Map luminance to two slowly drifting tones',
         colors=[C('shadowTone', [0.12, 0.05, 0.35, 1.0]), C('highlightTone', [1.0, 0.55, 0.3, 1.0])],
         sliders=[S('duoMix', 1.0, 0.0, 1.0, 0.01), S('duoContrast', 1.2, 0.5, 2.0, 0.02)],
         body='''
    vec4 base = texQuad(localUV);
    float l = clamp((luma(base.rgb) - 0.5) * duoContrast + 0.5, 0.0, 1.0);
    vec3 a = hueRotate(shadowTone.rgb, T * 0.4);
    vec3 b = hueRotate(highlightTone.rgb, T * 0.4);
    vec4 o = base;
    o.rgb = mix(base.rgb, mix(a, b, l), duoMix);
'''),
    dict(id='sketch-edge', label='Pencil Sketch', cat='color',
         hint='Sobel edges + cross hatching on paper with a "boiling line" jitter',
         sliders=[S('edgeStrength', 1.5, 0.0, 3.0, 0.05), S('paperMix', 0.85, 0.0, 1.0, 0.01)],
         auto=PP('paperMix', 0.0, 1.0, 0.5),
         body='''
    vec2 boil = (hash22(floor(cardUV * 40.0) + floor(T * 8.0)) - 0.5) * 0.002;
    vec2 c = cardUV + boil;
    vec2 px = vec2(1.0 / 256.0);
    float tl = luma(texCard(c + px * vec2(-1.0, -1.0)).rgb);
    float tm = luma(texCard(c + px * vec2(0.0, -1.0)).rgb);
    float tr = luma(texCard(c + px * vec2(1.0, -1.0)).rgb);
    float ml = luma(texCard(c + px * vec2(-1.0, 0.0)).rgb);
    float mr = luma(texCard(c + px * vec2(1.0, 0.0)).rgb);
    float bl = luma(texCard(c + px * vec2(-1.0, 1.0)).rgb);
    float bm = luma(texCard(c + px * vec2(0.0, 1.0)).rgb);
    float br = luma(texCard(c + px * vec2(1.0, 1.0)).rgb);
    float gx = tr + 2.0 * mr + br - tl - 2.0 * ml - bl;
    float gy = bl + 2.0 * bm + br - tl - 2.0 * tm - tr;
    float e = clamp(length(vec2(gx, gy)) * edgeStrength, 0.0, 1.0);
    vec4 base = texCard(c);
    vec3 paper = vec3(0.96, 0.94, 0.88) * (0.95 + 0.05 * vnoise(cardUV * 200.0));
    float hatch = step(0.5, fract((cardUV.x + cardUV.y) * 90.0)) * (1.0 - smoothstep(0.2, 0.6, luma(base.rgb)));
    vec3 sk = paper * (1.0 - e * 0.85) * (1.0 - hatch * 0.25);
    vec4 o = base;
    o.rgb = mix(base.rgb, sk, paperMix);
'''),
    dict(id='halftone-cmy', label='Halftone CMY', cat='color',
         hint='Rotated cyan / magenta / yellow halftone screens',
         sliders=[S('dotScale', 60.0, 20.0, 120.0, 1.0), S('halftoneMix', 1.0, 0.0, 1.0, 0.01)],
         auto=PP('halftoneMix', 0.0, 1.0, 0.5),
         extra='''
  float htDot (float v, float ang, vec2 uv) {
    float s = sin(ang);
    float c = cos(ang);
    vec2 p = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y) * dotScale;
    vec2 f = fract(p) - 0.5;
    float r = sqrt(clamp(v, 0.0, 1.0)) * 0.6;
    return 1.0 - smoothstep(r - 0.06, r + 0.06, length(f));
  }
''',
         body='''
    vec4 base = texQuad(localUV);
    vec3 cmy = 1.0 - base.rgb;
    vec3 ink = vec3(1.0) - vec3(htDot(cmy.r, 0.2618, cardUV), htDot(cmy.g, 1.309, cardUV), htDot(cmy.b, 0.0, cardUV));
    vec4 o = base;
    o.rgb = mix(base.rgb, ink, halftoneMix);
'''),

    # ============================== Elemental & Energy
    dict(id='fire-aura', label='Fire Aura', cat='elemental',
         hint='Flames rise from the silhouette into the safe padding',
         colors=[C('fireInner', [1.0, 0.9, 0.4, 1.0]), C('fireOuter', [1.0, 0.25, 0.05, 1.0])],
         sliders=[S('fireHeight', 0.13, 0.0, 0.18, 0.002), S('fireIntensity', 1.2, 0.0, 2.0, 0.02)],
         fx=FX('fireIntensity', 2.0, dur=0.8),
         body='''
    vec4 base = texQuad(localUV);
    float n = fbm(vec2(localUV.x * 9.0, localUV.y * 5.0 + T * 2.5));
    // k = khoảng cách (chuẩn hóa) từ pixel xuống silhouette bên dưới: 0 sát thẻ, 1 = không chạm
    // Jitter vị trí mẫu theo pixel → khử banding của 8 bước lấy mẫu
    float jit = hash12(localUV * 1024.0 + fract(T) * 37.0) - 0.5;
    float acc = 0.0;
    for (int i = 1; i <= 8; i++) {
      float fi = (float(i) + jit) / 8.0;
      acc += texQuad(localUV + vec2((n - 0.5) * 0.05 * fi, fi * fireHeight)).a;
    }
    float k = 1.0 - acc / 8.0;
    float flame = smoothstep(0.0, 0.45, n * 2.2 - 0.35 - k * 1.25) * step(k, 0.995);
    float fa = clamp(flame * fireIntensity, 0.0, 1.0) * (1.0 - base.a);
    vec3 fc = mix(fireOuter.rgb, fireInner.rgb, clamp(flame * 1.4 - k * 0.8, 0.0, 1.0));
    vec4 o;
    o.a = base.a + fa * (1.0 - base.a);
    o.rgb = (base.rgb * base.a + fc * fa * (1.0 - base.a)) / max(o.a, 1e-4);
    o.rgb += fireOuter.rgb * 0.12 * fireIntensity * base.a * (0.5 + 0.5 * sin(T * 8.0));
'''),
    dict(id='electric-arc', label='Electric Arc', cat='elemental',
         hint='Stepped lightning crawling along the rounded card border',
         colors=[C('arcColor', [0.5, 0.82, 1.0, 1.0])],
         sliders=[S('arcIntensity', 1.0, 0.0, 2.0, 0.02), S('arcSpeed', 8.0, 1.0, 20.0, 0.5)],
         fx=FX('arcIntensity', 2.0, dur=0.6),
         body='''
    vec4 base = texQuad(localUV);
    vec2 dd = abs(cardUV - 0.5) - 0.4;
    float sd = length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0) - 0.1;
    float t = floor(T * arcSpeed);
    float n = vnoise(cardUV * 14.0 + t * 3.1) - 0.5 + (vnoise(cardUV * 31.0 - t * 1.7) - 0.5) * 0.5;
    float d = abs(sd + n * 0.05);
    float bolt = pow(0.0035 / (d + 0.0035), 1.4);
    float flick = step(0.2, hash12(vec2(t, 1.0)));
    float a = clamp(bolt * arcIntensity * flick, 0.0, 1.0) * smoothstep(0.32, 0.18, abs(sd));
    vec4 o;
    o.a = a + base.a * (1.0 - a);
    o.rgb = (base.rgb * base.a * (1.0 - a) + (arcColor.rgb * 1.2 + 0.2) * a) / max(o.a, 1e-4);
'''),
    dict(id='frost-creep', label='Frost Creep', cat='elemental',
         hint='Ice crystals grow inward from the card edges',
         sliders=[S('frostProgress', 0.6, 0.0, 1.0, 0.01), S('frostScale', 14.0, 4.0, 30.0, 0.5)],
         auto=PP('frostProgress', 0.0, 1.0, 0.6), fx=FX('frostProgress', 0.0, 1.0, 1.0, 'quadOut', back=0.8),
         body='''
    vec4 base = texQuad(localUV);
    vec2 ad = abs(cardUV - 0.5);
    float n = fbm(cardUV * frostScale * 0.4);
    float edge = 0.5 - max(ad.x, ad.y) + (n - 0.5) * 0.12;
    float th = frostProgress * 0.55;
    float m = 1.0 - smoothstep(th - 0.04, th + 0.02, edge);
    vec2 g = cardUV * frostScale;
    vec2 id = floor(g);
    vec2 f = fract(g);
    float d1 = 1.0;
    float d2 = 1.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 nb = vec2(float(x), float(y));
        float d = length(nb + hash22(id + nb) - f);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
      }
    }
    float line = smoothstep(0.08, 0.0, d2 - d1);
    vec3 ice = mix(vec3(luma(base.rgb)) * vec3(0.75, 0.9, 1.0), vec3(0.85, 0.95, 1.0), 0.4) + line * 0.35;
    float rim = smoothstep(0.03, 0.0, abs(edge - th)) * step(0.01, frostProgress);
    vec4 o = base;
    o.rgb = mix(base.rgb, ice, m * 0.9) + vec3(0.7, 0.9, 1.0) * rim * 0.5 * base.a;
'''),
    dict(id='energy-shield', label='Energy Shield', cat='elemental',
         hint='Hex-grid energy shield hugging the card, fresnel rim + expanding pulse',
         colors=[C('shieldColor', [0.3, 0.85, 1.0, 1.0])],
         sliders=[S('shieldStrength', 0.7, 0.0, 1.0, 0.01), S('hexScale', 9.0, 4.0, 20.0, 0.5)],
         fx=FX('shieldStrength', 1.0, dur=0.8),
         extra='''
  vec4 hexGrid (vec2 p) {
    vec2 s = vec2(1.0, 1.7320508);
    vec4 hc = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
    vec4 h = vec4(p - hc.xy * s, p - (hc.zw + 0.5) * s);
    return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, hc.xy) : vec4(h.zw, hc.zw + 0.5);
  }
''',
         body='''
    vec4 hx = hexGrid(localUV * hexScale * 1.6);
    vec2 ah = abs(hx.xy);
    float e = max(dot(ah, vec2(0.5, 0.8660254)), ah.x);
    float line = smoothstep(0.42, 0.5, e);
    // Khiên bo vuông (superellipse) ôm sát thẻ để không tràn sang nhãn thumbnail
    vec2 sq = abs(localUV - 0.5);
    vec2 sq2 = sq * sq;
    float r = sqrt(sqrt(sq2.x * sq2.x + sq2.y * sq2.y + 1e-8));
    float bubble = smoothstep(0.4, 0.37, r);
    float rimB = smoothstep(0.26, 0.39, r) * bubble;
    float wave = smoothstep(0.08, 0.0, abs(fract(T * 0.5) - r * 2.5));
    float flick = 0.7 + 0.3 * hash12(hx.zw + floor(T * 6.0));
    float a = clamp((line * 0.6 * flick + rimB * 0.8 + wave * 0.5 * line) * shieldStrength * bubble, 0.0, 1.0) * shieldColor.a;
    vec4 base = texQuad(localUV);
    vec4 o;
    o.a = a + base.a * (1.0 - a);
    o.rgb = (shieldColor.rgb * a + base.rgb * base.a * (1.0 - a)) / max(o.a, 1e-4);
'''),
    dict(id='lava-flow', label='Lava Flow', cat='elemental',
         hint='Domain-warped fbm lava with glowing cracks',
         colors=[C('lavaHot', [1.0, 0.75, 0.2, 1.0]), C('lavaCool', [0.35, 0.02, 0.0, 1.0])],
         sliders=[S('lavaMix', 0.75, 0.0, 1.0, 0.01), S('lavaSpeed', 0.5, 0.1, 2.0, 0.02)],
         body='''
    vec4 base = texQuad(localUV);
    vec2 c = cardUV * 3.0;
    vec2 w = vec2(fbm(c + vec2(T * lavaSpeed, 0.0)), fbm(c + vec2(4.3, -T * lavaSpeed * 0.7)));
    float n = fbm(c + w * 2.0 + T * lavaSpeed * 0.3);
    float crack = smoothstep(0.45, 0.62, n);
    vec3 lava = mix(lavaCool.rgb * 0.6, lavaHot.rgb * 1.4, crack) + lavaHot.rgb * pow(crack, 6.0) * 0.6;
    vec4 o = base;
    o.rgb = mix(base.rgb, lava * (0.6 + 0.6 * luma(base.rgb)), lavaMix);
'''),
]

# --------------------------------------------------------------------------- templates
VERT = '''CCProgram sprite-vs %{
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
'''

HELPERS = '''
  const float PAD = 0.2;
  const float ART = 0.6;

  float hash12 (vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  vec2 hash22 (vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }
  float vnoise (vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm (vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }
  float luma (vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  vec3 hsv2rgb (vec3 c) {
    vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
    return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
  }
  vec3 rgb2hsv (vec3 c) {
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
    float d = q.x - min(q.w, q.y);
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
  }
  vec3 hueRotate (vec3 c, float a) {
    vec3 k = vec3(0.57735);
    float ca = cos(a);
    return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
  }
  // Lấy mẫu theo localUV của quad; ngoài [0,1] → trong suốt (vùng đệm chống cắt biên).
  vec4 texQuad (vec2 l) {
    vec4 s = vec4(1.0);
    #if USE_TEXTURE
      s = CCSampleWithAlphaSeparated(cc_spriteTexture, uvRect.xy + clamp(l, vec2(0.0), vec2(1.0)) * uvRect.zw);
    #endif
    float inside = step(0.0, l.x) * step(l.x, 1.0) * step(0.0, l.y) * step(l.y, 1.0);
    return s * inside;
  }
  // Lấy mẫu theo tọa độ thẻ (card = [0,1]² ↔ localUV [0.2, 0.8]²).
  vec4 texCard (vec2 c) { return texQuad(c * ART + PAD); }
'''


def fmt(v):
    s = f'{float(v):.6f}'.rstrip('0')
    return s + '0' if s.endswith('.') else s


def effect_source(e):
    colors = e.get('colors', [])
    sliders = e['sliders']
    props = ['        alphaThreshold: { value: 0.5 }',
             '        uvRect: { value: [0.0, 0.0, 1.0, 1.0] }']
    for c in colors:
        props.append(f"        {c['name']}: {{ value: [{', '.join(fmt(x) for x in c['value'])}], editor: {{ type: color }} }}")
    for s in sliders:
        props.append(f"        {s['key']}: {{ value: {fmt(s['value'])}, editor: {{ slide: true, range: [{fmt(s['min'])}, {fmt(s['max'])}], step: {fmt(s['step'])} }} }}")
    ubo = ['    vec4 uvRect;'] + [f"    vec4 {c['name']};" for c in colors]
    floats = [s['key'] for s in sliders]
    pad = 0
    while len(floats) % 4:
        floats.append(f'_pad{pad}')
        pad += 1
    ubo += [f'    float {f};' for f in floats]
    return f'''// Cocos Creator 3.7.3 — {e['label']} ({e['id']}.effect)
// AUTO-GENERATED by scripts/gen-shader-pack.py — sửa ở generator rồi chạy lại.
// {e['hint']}
// Chuẩn 3.7.3: builtin includes, CCSampleWithAlphaSeparated, UBO std140 (vec4 trước, float đệm đủ 16 bytes),
// uvRect đồng bộ từ TS (syncSpriteUVRect). Thẻ có vùng đệm trong suốt 20%: vùng thẻ = [0.2, 0.8] của localUV.
CCEffect %{{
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
{chr(10).join(props)}
}}%

{VERT}
CCProgram sprite-fs %{{
  precision highp float;
  #include <builtin/uniforms/cc-global>

  #if STATIC_PREVIEW
    #define VFX_TIME 0.65
  #else
    #define VFX_TIME cc_time.x
  #endif
  #include <builtin/internal/embedded-alpha>
  #include <builtin/internal/alpha-test>
  #include <builtin/internal/sprite-texture>

  in vec4 color;
  in vec2 uv0;

  uniform Constant {{
{chr(10).join(ubo)}
  }};
{HELPERS}{e.get('extra', '')}
  vec4 frag () {{
    vec2 localUV = (uv0 - uvRect.xy) / uvRect.zw;
    vec2 cardUV = (localUV - PAD) / ART;
    float T = VFX_TIME;
{e['body'].strip(chr(10))}
    o *= color;
    ALPHA_TEST(o);
    return o;
  }}
}}%
'''


def read_uuid(meta_path):
    if os.path.exists(meta_path):
        with open(meta_path) as f:
            return json.load(f)['uuid']
    return str(uuid.uuid4())


def write(path, text):
    with open(path, 'w') as f:
        f.write(text)


def mtl_source(effect_uuid):
    return json.dumps({
        '__type__': 'cc.Material', '_name': '', '_objFlags': 0, '_native': '',
        '_effectAsset': {'__uuid__': effect_uuid, '__expectedType__': 'cc.EffectAsset'},
        '_techIdx': 0, '_defines': [{'USE_TEXTURE': True}],
        '_states': [{'rasterizerState': {}, 'depthStencilState': {}, 'blendState': {'targets': [{}]}}],
        '_props': [{}],
    }, indent=2) + '\n'


def meta_source(uid, importer, ver):
    return json.dumps({'ver': ver, 'importer': importer, 'imported': True, 'uuid': uid,
                       'files': ['.json'], 'subMetas': {}, 'userData': {}}, indent=2) + '\n'


def ts_value(v):
    return json.dumps(v)


def catalog_ts():
    lines = [
        '// AUTO-GENERATED by scripts/gen-shader-pack.py — do not edit by hand.',
        "import { ShaderCatalogEntry } from './ShaderCatalogTypes';",
        '',
        f'/** {len(PACK)} shader trong pack (ngoài 8 shader gốc viết tay của Shader VFX Lab). */',
        'export const SHADER_PACK: ShaderCatalogEntry[] = [',
    ]
    for e in PACK:
        entry = {
            'id': e['id'], 'label': e['label'], 'category': e['cat'], 'hint': e['hint'],
            'sliders': [{'key': s['key'], 'min': s['min'], 'max': s['max'], 'step': s['step'], 'value': s['value']} for s in e['sliders']],
        }
        if 'auto' in e:
            entry['auto'] = e['auto']
        if 'fx' in e:
            entry['fx'] = e['fx']
        lines.append(f'    {json.dumps(entry, ensure_ascii=False)},')
    lines.append('];')
    return '\n'.join(lines) + '\n'


def main():
    keys = set()
    ids = set()
    cat_ids = {c for c, _ in CATEGORIES}
    for e in PACK:
        assert e['id'] not in ids, e['id']
        ids.add(e['id'])
        assert e['cat'] in cat_ids, e['cat']
        for s in e['sliders']:
            assert s['key'] not in keys, f"duplicate slider key {s['key']}"
            keys.add(s['key'])
        for spec in (e.get('auto'), e.get('fx')):
            if spec:
                assert spec['key'] in [s['key'] for s in e['sliders']], (e['id'], spec['key'])
    os.makedirs(SHADER_DIR, exist_ok=True)
    for e in PACK:
        base = os.path.join(SHADER_DIR, e['id'])
        eff_uuid = read_uuid(base + '.effect.meta')
        mtl_uuid = read_uuid(base + '.mtl.meta')
        write(base + '.effect', effect_source(e))
        write(base + '.effect.meta', meta_source(eff_uuid, 'effect', '1.7.0'))
        write(base + '.mtl', mtl_source(eff_uuid))
        write(base + '.mtl.meta', meta_source(mtl_uuid, 'material', '1.0.20'))
    write(CATALOG_TS, catalog_ts())
    print(f'generated {len(PACK)} shaders into {SHADER_DIR} and {CATALOG_TS}')


if __name__ == '__main__':
    main()
