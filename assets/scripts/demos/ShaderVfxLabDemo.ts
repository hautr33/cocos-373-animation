import {
    EventMouse,
    EventTouch,
    Graphics,
    ImageAsset,
    Label,
    Material,
    Node,
    resources,
    Sprite,
    SpriteFrame,
    Texture2D,
    Tween,
    tween,
    UITransform,
    Vec2,
    Vec3,
} from 'cc';
import { damp } from '../core/AnimationUtils';
import { stopMaterialTween, syncSpriteUVRect, tweenMaterialFloat } from '../core/ShaderUtils';
import { playImpact, playPop, playWhoosh } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { drawPanel, hexColor, makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';

/**
 * Vùng đệm trong suốt: artwork thẻ chỉ chiếm 60% ở tâm texture (lề 20% mỗi cạnh) để hiệu ứng
 * vươn ra ngoài biên thẻ (tilt phối cảnh, RGB split, glitch band) mà không bị cắt phẳng theo quad.
 * Shader dùng cùng hằng số: vùng thẻ = [0.2, 0.8] của localUV.
 */
const CARD_PAD = 0.2;
const CARD_ART_RATIO = 1 - CARD_PAD * 2; // 0.6
const CARD_TEX_SIZE = 1024; // lũy thừa 2; artwork ≈ 614px cho thẻ hiển thị 256px (≈ 2.4x, sắc nét trên HiDPI)
const CARD_SIZE = 256; // kích thước thẻ nhìn thấy
const THUMB_SIZE = 92; // kích thước thumbnail nhìn thấy (và vùng click)
const CARD_QUAD_SIZE = Math.round(CARD_SIZE / CARD_ART_RATIO); // 427
const THUMB_QUAD_SIZE = Math.round(THUMB_SIZE / CARD_ART_RATIO); // 153

interface ShaderDef {
    id: string;
    label: string;
}

const SHADERS: ShaderDef[] = [
    { id: 'hit-flash', label: 'Hit Flash' },
    { id: 'procedural-dissolve', label: 'Dissolve' },
    { id: 'streamer-sheen', label: 'Sheen' },
    { id: 'fake-3d-tilt', label: 'Fake 3D Tilt' },
    { id: 'shockwave', label: 'Shockwave' },
    { id: 'glitch-rgb', label: 'Glitch RGB' },
    { id: 'hologram', label: 'Hologram' },
    { id: 'liquid-fill', label: 'Liquid Fill' },
];

const HINTS: Record<string, string> = {
    none: 'No custom material → Sprite stays in Auto-Batching',
    'hit-flash': 'Click the card to flash',
    'procedural-dissolve': 'Drag dissolveThreshold or enable Auto Animate',
    'streamer-sheen': 'Sheen sweeps with cc_time (respects Slow-Mo)',
    'fake-3d-tilt': 'Hover / drag over the card to tilt it in 3D',
    shockwave: 'Click anywhere on the card to spawn a shockwave',
    'glitch-rgb': 'Glitch bands + RGB split',
    hologram: 'Scanlines + flicker + sweep',
    'liquid-fill': 'Fill level + slosh follows the pointer',
};

const SHADER_VIS = (ids: string[]) => ({ key: 'shader', values: ids });

export const SHADER_VFX_META: DemoMeta = {
    id: 'shader-vfx-lab',
    title: 'Shader VFX Lab',
    category: 'shaders-2d',
    description:
        '8 shader .effect thật chuẩn 3.7.3 (std140, uvRect, CCSampleWithAlphaSeparated) áp lên thẻ bài sinh bằng offscreen <canvas>. Tilt theo chuột, click bung shockwave, tween uniform an toàn qua WeakMap.',
    tags: ['.effect', 'Material Instance', 'uvRect', 'std140', 'Auto-Batching'],
    sourcePath: 'assets/scripts/demos/ShaderVfxLabDemo.ts',
    skillRef: '.agents/skills/cocos-373-shaders-2d/SKILL.md',
    params: [
        {
            type: 'select',
            key: 'shader',
            label: 'Shader',
            value: 'fake-3d-tilt',
            group: 'Shader',
            options: [{ value: 'none', label: 'None (batched)' }].concat(SHADERS.map((s) => ({ value: s.id, label: s.label }))),
        },
        { type: 'toggle', key: 'autoAnimate', label: 'Auto Animate', value: true, group: 'Shader' },
        { type: 'action', key: 'play-fx', label: 'Play FX', style: 'primary', group: 'Shader' },
        { type: 'slider', key: 'flashAmount', label: 'flashAmount', min: 0, max: 1, step: 0.01, value: 0, group: 'Uniforms', visibleWhen: SHADER_VIS(['hit-flash']) },
        { type: 'slider', key: 'dissolveThreshold', label: 'dissolveThreshold', min: 0, max: 1, step: 0.01, value: 0.35, group: 'Uniforms', visibleWhen: SHADER_VIS(['procedural-dissolve']) },
        { type: 'slider', key: 'edgeWidth', label: 'edgeWidth', min: 0, max: 0.3, step: 0.005, value: 0.08, group: 'Uniforms', visibleWhen: SHADER_VIS(['procedural-dissolve']) },
        { type: 'slider', key: 'lightSpeed', label: 'lightSpeed', min: 0.1, max: 4, step: 0.05, value: 1.2, group: 'Uniforms', visibleWhen: SHADER_VIS(['streamer-sheen']) },
        { type: 'slider', key: 'lightWidth', label: 'lightWidth', min: 0.02, max: 0.8, step: 0.01, value: 0.18, group: 'Uniforms', visibleWhen: SHADER_VIS(['streamer-sheen']) },
        { type: 'slider', key: 'fovScale', label: 'fovScale', min: 0, max: 0.8, step: 0.01, value: 0.4, group: 'Uniforms', visibleWhen: SHADER_VIS(['fake-3d-tilt']) },
        { type: 'slider', key: 'ringWidth', label: 'ringWidth', min: 0.02, max: 0.4, step: 0.01, value: 0.12, group: 'Uniforms', visibleWhen: SHADER_VIS(['shockwave']) },
        { type: 'slider', key: 'strength', label: 'strength', min: 0, max: 0.25, step: 0.005, value: 0.07, group: 'Uniforms', visibleWhen: SHADER_VIS(['shockwave']) },
        { type: 'slider', key: 'glitchIntensity', label: 'glitchIntensity', min: 0, max: 1, step: 0.01, value: 0.45, group: 'Uniforms', visibleWhen: SHADER_VIS(['glitch-rgb']) },
        { type: 'slider', key: 'rgbSplit', label: 'rgbSplit', min: 0, max: 0.08, step: 0.002, value: 0.024, group: 'Uniforms', visibleWhen: SHADER_VIS(['glitch-rgb']) },
        { type: 'slider', key: 'scanDensity', label: 'scanDensity', min: 10, max: 200, step: 2, value: 90, group: 'Uniforms', visibleWhen: SHADER_VIS(['hologram']) },
        { type: 'slider', key: 'flickerAmp', label: 'flickerAmp', min: 0, max: 0.5, step: 0.02, value: 0.12, group: 'Uniforms', visibleWhen: SHADER_VIS(['hologram']) },
        { type: 'slider', key: 'fillLevel', label: 'fillLevel', min: 0, max: 1, step: 0.01, value: 0.55, group: 'Uniforms', visibleWhen: SHADER_VIS(['liquid-fill']) },
        { type: 'slider', key: 'waveAmp', label: 'waveAmp', min: 0, max: 0.1, step: 0.005, value: 0.025, group: 'Uniforms', visibleWhen: SHADER_VIS(['liquid-fill']) },
    ],
};

interface Thumb {
    def: ShaderDef;
    sprite: Sprite;
    mat: Material | null;
    phase: number;
}

/**
 * Demo #4 — Custom 2D Shaders thật trên Cocos 3.7.3.
 * - Thẻ bài 100% procedural: HTML <canvas> → ImageAsset → Texture2D → SpriteFrame (packable = false).
 * - Material load qua `resources.load('shaders/<name>', Material)`; mỗi Sprite dùng `getMaterialInstance(0)`.
 * - Chọn "None" khôi phục `customMaterial` gốc → Sprite quay lại Auto-Batching.
 */
export class ShaderVfxLabDemo extends BaseAnimationDemo {
    public readonly meta = SHADER_VFX_META;

    private _materials: Record<string, Material> = {};
    private _cardNode!: Node;
    private _card!: Sprite;
    private _cardTrans!: UITransform;
    private _originalMat: Material | null = null;
    private _cardMat: Material | null = null;
    private _thumbs: Thumb[] = [];
    private _titleLabel!: Label;
    private _hintLabel!: Label;
    private _loadingLabel!: Label;
    private _selectGfx!: Graphics;

    private _spriteFrame: SpriteFrame | null = null;
    private _texture: Texture2D | null = null;
    private _image: ImageAsset | null = null;

    private _time = 0;
    private _autoTimer = 0;
    private _hovering = false;
    private _hoverX = 0;
    private _hoverY = 0;
    private _tiltX = 0;
    private _tiltY = 0;
    private _slosh = 0;
    private _lastHoverX = 0;
    private _flashOwner = {};
    private _waveOwner = {};

    private _tmpVec2 = new Vec2();
    /** Vec2 riêng cho tilt của thẻ chính: Material.setProperty giữ reference, dùng chung với thumbnail sẽ làm getProperty() trả giá trị sai. */
    private _cardTilt = new Vec2();
    private _tmpVec3 = new Vec3();
    private _tmpOut = new Vec3();

    protected onEnter(_ctx: DemoContext): void {
        const root = this.root;
        const bg = makeGfx('Panels', root);
        drawPanel(bg, -450, -300, 520, 580, 18);
        drawPanel(bg, 100, -300, 350, 580, 18);
        this._selectGfx = makeGfx('ThumbSelect', root);

        this._titleLabel = makeLabel(root, '', 20, PALETTE.text, -190, 250, { bold: true });
        this._hintLabel = makeLabel(root, '', 14, PALETTE.textDim, -190, -265);
        makeLabel(root, 'SHADER GALLERY — click to select', 13, PALETTE.textDim, 275, 258, { bold: true });
        this._loadingLabel = makeLabel(root, 'Loading materials…', 14, PALETTE.yellow, -190, 0);

        this.buildCardTexture();

        // Thẻ chính: node "Card" = vùng chạm đúng kích thước thẻ nhìn thấy (CARD_SIZE),
        // Sprite là node con với quad lớn hơn (CARD_QUAD_SIZE) chứa vùng đệm trong suốt.
        this._cardNode = makeNode('Card', root, -190, 0);
        this._cardTrans = this._cardNode.addComponent(UITransform);
        this._cardTrans.setContentSize(CARD_SIZE, CARD_SIZE);
        this._card = this.makeQuadSprite('CardSprite', this._cardNode, CARD_QUAD_SIZE);
        this._originalMat = this._card.customMaterial;

        this.listen(this._cardNode, Node.EventType.TOUCH_START, (ev) => this.onCardTouch(ev, true));
        this.listen(this._cardNode, Node.EventType.TOUCH_MOVE, (ev) => this.onCardTouch(ev, false));
        this.listen(this._cardNode, Node.EventType.TOUCH_END, () => (this._hovering = false));
        this.listen(this._cardNode, Node.EventType.TOUCH_CANCEL, () => (this._hovering = false));
        this.listen(this._cardNode, Node.EventType.MOUSE_MOVE, (ev) => this.onCardHover(ev as unknown as EventMouse));
        this.listen(this._cardNode, Node.EventType.MOUSE_LEAVE, () => (this._hovering = false));

        // Gallery thumbnails (2 cột × 4 hàng)
        for (let i = 0; i < SHADERS.length; i++) {
            const col = i % 2;
            const row = Math.floor(i / 2);
            const x = 200 + col * 150;
            const y = 180 - row * 132;
            // Node nút bắt click đúng THUMB_SIZE (cột cách 150, hàng cách 132 → không chồng lấn);
            // Sprite quad lớn hơn là node con không có listener nên không ăn click ô bên cạnh.
            const node = makeNode('Thumb_' + SHADERS[i].id, root, x, y);
            node.addComponent(UITransform).setContentSize(THUMB_SIZE, THUMB_SIZE);
            const sp = this.makeQuadSprite('ThumbSprite', node, THUMB_QUAD_SIZE);
            makeLabel(root, SHADERS[i].label, 13, PALETTE.textDim, x, y - THUMB_SIZE / 2 - 14);
            const def = SHADERS[i];
            this.listen(node, Node.EventType.TOUCH_END, (ev) => {
                ev.propagationStopped = true;
                this.setParamFromDemo('shader', def.id);
            });
            this._thumbs.push({ def, sprite: sp, mat: null, phase: i * 0.37 });
        }

        this.loadMaterials();
        this.refreshTitle();
    }

    // ------------------------------------------------------------------ Assets

    private makeQuadSprite(name: string, parent: Node, quadSize: number): Sprite {
        const n = makeNode(name, parent);
        n.addComponent(UITransform).setContentSize(quadSize, quadSize);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.trim = false;
        sp.spriteFrame = this._spriteFrame;
        return sp;
    }

    private buildCardTexture() {
        if (typeof document === 'undefined') return;
        const cv = document.createElement('canvas');
        cv.width = CARD_TEX_SIZE;
        cv.height = CARD_TEX_SIZE;
        const c = cv.getContext('2d');
        if (!c) return;
        c.clearRect(0, 0, CARD_TEX_SIZE, CARD_TEX_SIZE);
        const pad = CARD_TEX_SIZE * CARD_PAD;
        c.save();
        c.translate(pad, pad);
        drawCardArt(c, CARD_TEX_SIZE * CARD_ART_RATIO);
        c.restore();

        this._image = new ImageAsset(cv);
        this._texture = new Texture2D();
        this._texture.image = this._image;
        this._texture.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
        this._texture.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE);
        this._spriteFrame = new SpriteFrame();
        this._spriteFrame.texture = this._texture;
        // Không gộp Dynamic Atlas → uv0 nằm gọn [0,1]; vẫn sync uvRect cho chắc chắn.
        this._spriteFrame.packable = false;
    }

    private loadMaterials() {
        let pending = SHADERS.length;
        for (const def of SHADERS) {
            resources.load('shaders/' + def.id, Material, (err, mat) => {
                pending--;
                if (!this.alive) return;
                if (err || !mat) {
                    console.error(`[ShaderVfxLab] Failed to load material ${def.id}`, err);
                } else {
                    this._materials[def.id] = mat;
                    const thumb = this._thumbs.find((t) => t.def.id === def.id);
                    if (thumb && thumb.sprite.isValid) {
                        thumb.sprite.customMaterial = mat;
                        thumb.mat = thumb.sprite.getMaterialInstance(0);
                        if (def.id !== 'hit-flash') syncSpriteUVRect(thumb.sprite, thumb.mat);
                        this.applyStaticUniforms(def.id, thumb.mat!, true);
                    }
                }
                if (pending === 0) {
                    this._loadingLabel.node.active = false;
                    this.applyShader();
                }
            });
        }
    }

    // ------------------------------------------------------------------ Shader switching

    private applyShader() {
        if (!this._card || !this._card.isValid) return;
        stopMaterialTween(this._flashOwner);
        stopMaterialTween(this._waveOwner);
        Tween.stopAllByTarget(this._cardNode);
        this._cardNode.setScale(1, 1, 1);

        const id = this.str('shader');
        const mat = this._materials[id];
        if (id === 'none' || !mat) {
            // Khôi phục material gốc → Sprite được auto-batch trở lại
            this._card.customMaterial = this._originalMat;
            this._cardMat = null;
        } else {
            this._card.customMaterial = mat;
            this._cardMat = this._card.getMaterialInstance(0);
            // hit-flash không phụ thuộc tọa độ cục bộ → không có uniform uvRect
            if (id !== 'hit-flash') syncSpriteUVRect(this._card, this._cardMat);
            this.applyStaticUniforms(id, this._cardMat!, false);
        }
        this.refreshTitle();
    }

    private refreshTitle() {
        const id = this.str('shader');
        const def = SHADERS.find((s) => s.id === id);
        this._titleLabel.string = def ? def.id + '.effect' : 'Default Sprite Material';
        this._hintLabel.string = HINTS[id] || '';
        // Khung chọn quanh thumbnail
        const g = this._selectGfx;
        g.clear();
        const idx = SHADERS.findIndex((s) => s.id === id);
        if (idx >= 0) {
            const x = 200 + (idx % 2) * 150;
            const y = 180 - Math.floor(idx / 2) * 132;
            g.strokeColor = PALETTE.cyan;
            g.lineWidth = 3;
            g.roundRect(x - THUMB_SIZE / 2 - 7, y - THUMB_SIZE / 2 - 7, THUMB_SIZE + 14, THUMB_SIZE + 14, 12);
            g.stroke();
        }
    }

    /** Gán uniform từ slider (thẻ chính) hoặc giá trị mặc định đẹp (thumbnail). */
    private applyStaticUniforms(id: string, mat: Material, isThumb: boolean) {
        const p = (key: string, fallback: number) => (isThumb ? fallback : this.num(key));
        switch (id) {
            case 'hit-flash':
                mat.setProperty('flashAmount', p('flashAmount', 0));
                break;
            case 'procedural-dissolve':
                mat.setProperty('dissolveThreshold', p('dissolveThreshold', 0.3));
                mat.setProperty('edgeWidth', p('edgeWidth', 0.08));
                break;
            case 'streamer-sheen':
                mat.setProperty('lightSpeed', p('lightSpeed', 1.2));
                mat.setProperty('lightWidth', p('lightWidth', 0.18));
                break;
            case 'fake-3d-tilt':
                mat.setProperty('fovScale', p('fovScale', 0.4));
                break;
            case 'shockwave':
                mat.setProperty('ringWidth', p('ringWidth', 0.12));
                mat.setProperty('strength', p('strength', 0.07));
                mat.setProperty('progress', 0);
                break;
            case 'glitch-rgb':
                mat.setProperty('glitchIntensity', p('glitchIntensity', 0.45));
                mat.setProperty('rgbSplit', p('rgbSplit', 0.024));
                break;
            case 'hologram':
                mat.setProperty('scanDensity', p('scanDensity', 90));
                mat.setProperty('flickerAmp', p('flickerAmp', 0.12));
                break;
            case 'liquid-fill':
                mat.setProperty('fillLevel', p('fillLevel', 0.55));
                mat.setProperty('waveAmp', p('waveAmp', 0.025));
                break;
        }
    }

    protected onParamChanged(key: string, value: DemoParamValue): void {
        if (key === 'shader') {
            this.applyShader();
            return;
        }
        if (key === 'autoAnimate') return;
        // Kéo slider uniform mà Auto Animate tự ghi → tắt Auto để onUpdate() không đè giá trị slider
        if ((key === 'dissolveThreshold' || key === 'fillLevel') && this.bool('autoAnimate') && !this.isResettingParams) {
            this.setParamFromDemo('autoAnimate', false);
        }
        // Slider uniform → set trực tiếp lên Material instance của thẻ chính
        if (this._cardMat && typeof value === 'number' && this.uniformBelongsToShader(key, this.str('shader'))) {
            if (key === 'flashAmount' || key === 'dissolveThreshold') stopMaterialTween(this._flashOwner);
            this._cardMat.setProperty(key, value);
        }
    }

    private uniformBelongsToShader(key: string, shaderId: string): boolean {
        for (const p of this.meta.params) {
            if (p.key === key) return !!p.visibleWhen && p.visibleWhen.values.indexOf(shaderId) >= 0;
        }
        return false;
    }

    protected onAction(id: string): void {
        if (id === 'play-fx') this.playFx(0.5 + (Math.random() - 0.5) * 0.4, 0.5 + (Math.random() - 0.5) * 0.4);
    }

    protected onReplay(): void {
        this.playFx(0.5, 0.5);
    }

    public getCodeSnippet(): string {
        const id = this.str('shader');
        if (id === 'none') {
            return [
                '// Default Sprite material — Cocos Creator 3.7.3',
                '// Không customMaterial → Sprite vẫn tham gia Auto-Batching.',
                'sprite.customMaterial = null;',
            ].join('\n');
        }
        const lines = [
            `// ${id}.effect — Cocos Creator 3.7.3 (assets/resources/shaders/${id}.effect)`,
            `import { Material, resources, Sprite } from 'cc';`,
            '',
            'const originalMaterial = sprite.customMaterial;',
            `resources.load('shaders/${id}', Material, (err, shared) => {`,
            '    if (err || !sprite.isValid) return;',
            '    sprite.customMaterial = shared;',
            '    const mat = sprite.getMaterialInstance(0)!; // instance riêng, không sửa asset gốc',
        ];
        for (const p of this.meta.params) {
            if (p.type !== 'slider' || !p.visibleWhen || p.visibleWhen.values.indexOf(id) < 0) continue;
            lines.push(`    mat.setProperty('${p.key}', ${fmtValue(this.num(p.key))});`);
        }
        if (id !== 'hit-flash') lines.push('    syncSpriteUVRect(sprite, mat); // ShaderUtils: uvRect cho frame trong atlas');
        lines.push('});');
        lines.push('// onDestroy(): sprite.customMaterial = originalMaterial;');
        return lines.join('\n');
    }

    /** One-shot FX cho shader hiện tại (tween uniform qua WeakMap owner). */
    private playFx(u: number, v: number) {
        const mat = this._cardMat;
        if (!mat) {
            this.punchCard();
            return;
        }
        const id = this.str('shader');
        if (id === 'hit-flash' || id === 'shockwave') playImpact();
        else if (id === 'procedural-dissolve' || id === 'liquid-fill') playWhoosh();
        else playPop();
        const alive = () => this.alive && this._card.isValid && this._cardMat === mat;
        this.trackMaterialOwner(this._flashOwner);
        this.trackMaterialOwner(this._waveOwner);
        switch (id) {
            case 'hit-flash':
                tweenMaterialFloat(this._flashOwner, mat, 'flashAmount', 1, this.num('flashAmount'), 0.32, 'quadOut', alive);
                this.punchCard();
                this.ctx.fx.addTrauma(0.25);
                break;
            case 'procedural-dissolve':
                tweenMaterialFloat(this._flashOwner, mat, 'dissolveThreshold', 0, 1, 1.1, 'quadIn', alive).then(() => {
                    if (alive()) tweenMaterialFloat(this._flashOwner, mat, 'dissolveThreshold', 1, this.num('dissolveThreshold'), 0.8, 'quadOut', alive);
                });
                break;
            case 'shockwave':
                this._tmpVec2.set(u, v);
                mat.setProperty('center', this._tmpVec2);
                tweenMaterialFloat(this._waveOwner, mat, 'progress', 0, 1.15, 0.9, 'quadOut', alive);
                this.punchCard();
                break;
            case 'glitch-rgb':
                tweenMaterialFloat(this._flashOwner, mat, 'glitchIntensity', 1, this.num('glitchIntensity'), 0.6, 'quadOut', alive);
                break;
            case 'liquid-fill':
                tweenMaterialFloat(this._flashOwner, mat, 'fillLevel', 0, this.num('fillLevel'), 1.2, 'bounceOut', alive);
                break;
            default:
                this.punchCard();
        }
    }

    private punchCard() {
        Tween.stopAllByTarget(this._cardNode);
        this._cardNode.setScale(1, 1, 1);
        tween(this._cardNode)
            .to(0.06, { scale: new Vec3(1.08, 0.94, 1) }, { easing: 'quadOut' })
            .to(0.3, { scale: new Vec3(1, 1, 1) }, { easing: 'elasticOut' })
            .start();
    }

    // ------------------------------------------------------------------ Input

    private cardLocal(ev: EventTouch | EventMouse): Vec3 {
        const loc = ev.getUILocation();
        this._tmpVec3.set(loc.x, loc.y, 0);
        return this._cardTrans.convertToNodeSpaceAR(this._tmpVec3, this._tmpOut);
    }

    private onCardHover(ev: EventMouse) {
        const p = this.cardLocal(ev);
        this._hovering = true;
        this._hoverX = p.x;
        this._hoverY = p.y;
    }

    private onCardTouch(ev: EventTouch, isStart: boolean) {
        ev.propagationStopped = true;
        const p = this.cardLocal(ev);
        this._hovering = true;
        this._hoverX = p.x;
        this._hoverY = p.y;
        if (!isStart) return;
        const id = this.str('shader');
        if (id === 'shockwave' || id === 'hit-flash' || id === 'none' || id === 'procedural-dissolve' || id === 'glitch-rgb') {
            // UV của quad (có vùng đệm): u trái→phải, v trên→dưới → chia theo CARD_QUAD_SIZE
            this.playFx(0.5 + p.x / CARD_QUAD_SIZE, 0.5 - p.y / CARD_QUAD_SIZE);
        }
    }

    // ------------------------------------------------------------------ Frame loop

    protected onUpdate(dt: number): void {
        this._time += dt;
        const t = this._time;
        const auto = this.bool('autoAnimate');
        const id = this.str('shader');
        const mat = this._cardMat;

        // --- Thẻ chính
        if (mat) {
            switch (id) {
                case 'fake-3d-tilt': {
                    let tx = 0;
                    let ty = 0;
                    if (this._hovering) {
                        // Độ nhạy theo bán kính thẻ nhìn thấy; hover chỉ nhận trong vùng thẻ nhưng vẫn clamp
                        tx = -clampUnit(this._hoverX / (CARD_SIZE / 2)) * 1.1;
                        ty = clampUnit(this._hoverY / (CARD_SIZE / 2)) * 1.1;
                    } else if (auto) {
                        tx = Math.sin(t * 1.3) * 0.8;
                        ty = Math.sin(t * 0.9 + 1.2) * 0.6;
                    }
                    this._tiltX = damp(this._tiltX, tx, 10, dt);
                    this._tiltY = damp(this._tiltY, ty, 10, dt);
                    this._cardTilt.set(this._tiltX, this._tiltY);
                    mat.setProperty('tilt', this._cardTilt);
                    break;
                }
                case 'procedural-dissolve':
                    if (auto) {
                        const k = 0.5 - 0.5 * Math.cos(t * 1.1);
                        mat.setProperty('dissolveThreshold', k * 0.95);
                    }
                    break;
                case 'liquid-fill': {
                    const dx = this._hovering ? this._hoverX - this._lastHoverX : 0;
                    this._lastHoverX = this._hoverX;
                    this._slosh = damp(this._slosh, Math.max(-0.4, Math.min(0.4, -dx * 0.05)), 6, dt);
                    const slosh = auto ? this._slosh + Math.sin(t * 2.2) * 0.12 : this._slosh;
                    mat.setProperty('sloshTilt', slosh);
                    if (auto) mat.setProperty('fillLevel', 0.5 + Math.sin(t * 0.7) * 0.3);
                    break;
                }
                default:
                    break;
            }
            if (auto && (id === 'hit-flash' || id === 'shockwave' || id === 'glitch-rgb')) {
                this._autoTimer -= dt;
                if (this._autoTimer <= 0) {
                    this._autoTimer = id === 'shockwave' ? 1.5 : 1.2;
                    this.playFx(0.3 + Math.random() * 0.4, 0.3 + Math.random() * 0.4);
                }
            }
        }

        // --- Thumbnails luôn tự chạy để thấy chuyển động ngay
        for (let i = 0; i < this._thumbs.length; i++) {
            const th = this._thumbs[i];
            const m = th.mat;
            if (!m) continue;
            const tt = t + th.phase;
            switch (th.def.id) {
                case 'hit-flash':
                    m.setProperty('flashAmount', Math.pow(Math.max(0, Math.sin(tt * 3)), 8));
                    break;
                case 'procedural-dissolve':
                    m.setProperty('dissolveThreshold', (0.5 - 0.5 * Math.cos(tt * 1.2)) * 0.95);
                    break;
                case 'fake-3d-tilt':
                    this._tmpVec2.set(Math.sin(tt * 1.5) * 0.9, Math.cos(tt * 1.1) * 0.7);
                    m.setProperty('tilt', this._tmpVec2);
                    break;
                case 'shockwave':
                    m.setProperty('progress', (tt * 0.7) % 1.3);
                    break;
                case 'liquid-fill':
                    m.setProperty('fillLevel', 0.5 + Math.sin(tt * 0.9) * 0.3);
                    m.setProperty('sloshTilt', Math.sin(tt * 2.4) * 0.2);
                    break;
            }
        }
    }

    protected onExit(): void {
        stopMaterialTween(this._flashOwner);
        stopMaterialTween(this._waveOwner);
        if (this._card && this._card.isValid) this._card.customMaterial = this._originalMat;
        this._thumbs.length = 0;
        this._cardMat = null;
        // Texture runtime: hủy sau khi node đã bị tắt (root.destroy() tắt node ngay lập tức)
        const sf = this._spriteFrame;
        const tex = this._texture;
        const img = this._image;
        this._spriteFrame = null;
        this._texture = null;
        this._image = null;
        setTimeout(() => {
            sf?.destroy();
            tex?.destroy();
            img?.destroy();
        }, 0);
    }
}

function clampUnit(v: number): number {
    return v < -1 ? -1 : v > 1 ? 1 : v;
}

/** Vẽ artwork thẻ bài bằng Canvas 2D (không cần PNG ngoài), trong ô S×S tại gốc hiện tại. */
function drawCardArt(c: CanvasRenderingContext2D, S: number) {
    const k = S / 256;
    c.clearRect(0, 0, S, S);
    const r = 26 * k;
    const roundRect = (x: number, y: number, w: number, h: number, rad: number) => {
        c.beginPath();
        c.moveTo(x + rad, y);
        c.arcTo(x + w, y, x + w, y + h, rad);
        c.arcTo(x + w, y + h, x, y + h, rad);
        c.arcTo(x, y + h, x, y, rad);
        c.arcTo(x, y, x + w, y, rad);
        c.closePath();
    };

    // Nền gradient
    roundRect(4 * k, 4 * k, S - 8 * k, S - 8 * k, r);
    const bg = c.createLinearGradient(0, 0, S, S);
    bg.addColorStop(0, '#2a1a5e');
    bg.addColorStop(0.55, '#0f2d5c');
    bg.addColorStop(1, '#06283a');
    c.fillStyle = bg;
    c.fill();

    c.save();
    roundRect(4 * k, 4 * k, S - 8 * k, S - 8 * k, r);
    c.clip();
    // Sọc chéo
    c.strokeStyle = 'rgba(255,255,255,0.05)';
    c.lineWidth = 10 * k;
    for (let i = -S; i < S * 2; i += 28 * k) {
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i - S, S);
        c.stroke();
    }
    // Glow trung tâm
    const glow = c.createRadialGradient(S / 2, S * 0.44, 4 * k, S / 2, S * 0.44, 110 * k);
    glow.addColorStop(0, 'rgba(46,230,255,0.85)');
    glow.addColorStop(0.35, 'rgba(155,123,255,0.45)');
    glow.addColorStop(1, 'rgba(155,123,255,0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, S, S);
    c.restore();

    // Vòng tròn emblem
    c.strokeStyle = 'rgba(255,214,92,0.9)';
    c.lineWidth = 3 * k;
    c.beginPath();
    c.arc(S / 2, S * 0.44, 62 * k, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = 'rgba(46,230,255,0.7)';
    c.lineWidth = 1.5 * k;
    c.beginPath();
    c.arc(S / 2, S * 0.44, 72 * k, 0, Math.PI * 2);
    c.stroke();

    // Ngôi sao 8 cánh
    c.beginPath();
    const cx = S / 2;
    const cy = S * 0.44;
    for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
        const rad = (i % 2 === 0 ? 52 : 22) * k;
        const x = cx + Math.cos(a) * rad;
        const y = cy + Math.sin(a) * rad;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
    }
    c.closePath();
    const star = c.createLinearGradient(cx, cy - 52 * k, cx, cy + 52 * k);
    star.addColorStop(0, '#fff6c8');
    star.addColorStop(1, '#ffb23c');
    c.fillStyle = star;
    c.fill();
    c.strokeStyle = '#7a3d00';
    c.lineWidth = 2 * k;
    c.stroke();

    // Text
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#e8f0ff';
    c.font = `bold ${26 * k}px Helvetica, Arial, sans-serif`;
    c.fillText('COCOS 3.7.3', S / 2, S * 0.78);
    c.fillStyle = 'rgba(142,163,200,0.95)';
    c.font = `${13 * k}px Helvetica, Arial, sans-serif`;
    c.fillText('2D SHADER VFX', S / 2, S * 0.87);

    // Badge SSR
    roundRect(16 * k, 16 * k, 54 * k, 24 * k, 8 * k);
    c.fillStyle = '#ff5c9a';
    c.fill();
    c.fillStyle = '#ffffff';
    c.font = `bold ${14 * k}px Helvetica, Arial, sans-serif`;
    c.fillText('SSR', 43 * k, 28.5 * k);
    // Sao độ hiếm
    c.fillStyle = '#ffd65c';
    c.font = `${16 * k}px Helvetica, Arial, sans-serif`;
    c.fillText('★★★★★', S - 64 * k, 28 * k);

    // Viền vàng
    roundRect(4 * k, 4 * k, S - 8 * k, S - 8 * k, r);
    c.strokeStyle = '#ffd65c';
    c.lineWidth = 5 * k;
    c.stroke();
    roundRect(12 * k, 12 * k, S - 24 * k, S - 24 * k, r - 8 * k);
    c.strokeStyle = 'rgba(255,214,92,0.35)';
    c.lineWidth = 1.5 * k;
    c.stroke();
}
