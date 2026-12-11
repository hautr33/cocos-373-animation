import {
    EventMouse,
    EventTouch,
    game,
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
import { DemoContext, DemoMeta, DemoParamDef, DemoParamValue } from '../hub/DemoTypes';
import { drawPanel, makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';
import { ShaderCategoryId, ShaderCatalogEntry } from './ShaderCatalogTypes';
import { SHADER_PACK } from './ShaderPackCatalog';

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

/** Shader gốc viết tay (logic đặc thù giữ trong demo); 42 shader còn lại sinh từ scripts/gen-shader-pack.py. */
const ORIGINAL_SHADERS: ShaderCatalogEntry[] = [
    { id: 'hit-flash', label: 'Hit Flash', category: 'combat', hint: 'Click the card to flash', sliders: [{ key: 'flashAmount', min: 0, max: 1, step: 0.01, value: 0 }] },
    {
        id: 'procedural-dissolve', label: 'Dissolve', category: 'transition', hint: 'Drag dissolveThreshold or enable Auto Animate',
        sliders: [{ key: 'dissolveThreshold', min: 0, max: 1, step: 0.01, value: 0.35 }, { key: 'edgeWidth', min: 0, max: 0.3, step: 0.005, value: 0.08 }],
    },
    {
        id: 'streamer-sheen', label: 'Sheen', category: 'lighting', hint: 'Sheen sweeps with cc_time (respects Slow-Mo)',
        sliders: [{ key: 'lightSpeed', min: 0.1, max: 4, step: 0.05, value: 1.2 }, { key: 'lightWidth', min: 0.02, max: 0.8, step: 0.01, value: 0.18 }],
    },
    { id: 'fake-3d-tilt', label: 'Fake 3D Tilt', category: 'distortion', hint: 'Hover / drag over the card to tilt it in 3D', sliders: [{ key: 'fovScale', min: 0, max: 0.8, step: 0.01, value: 0.4 }] },
    {
        id: 'shockwave', label: 'Shockwave', category: 'distortion', hint: 'Click anywhere on the card to spawn a shockwave',
        sliders: [{ key: 'ringWidth', min: 0.02, max: 0.4, step: 0.01, value: 0.12 }, { key: 'strength', min: 0, max: 0.25, step: 0.005, value: 0.07 }],
    },
    {
        id: 'glitch-rgb', label: 'Glitch RGB', category: 'retro', hint: 'Glitch bands + RGB split',
        sliders: [{ key: 'glitchIntensity', min: 0, max: 1, step: 0.01, value: 0.45 }, { key: 'rgbSplit', min: 0, max: 0.08, step: 0.002, value: 0.024 }],
    },
    {
        id: 'hologram', label: 'Hologram', category: 'retro', hint: 'Scanlines + flicker + sweep',
        sliders: [{ key: 'scanDensity', min: 10, max: 200, step: 2, value: 90 }, { key: 'flickerAmp', min: 0, max: 0.5, step: 0.02, value: 0.12 }],
    },
    {
        id: 'liquid-fill', label: 'Liquid Fill', category: 'elemental', hint: 'Fill level + slosh follows the pointer',
        sliders: [{ key: 'fillLevel', min: 0, max: 1, step: 0.01, value: 0.55 }, { key: 'waveAmp', min: 0, max: 0.1, step: 0.005, value: 0.025 }],
    },
];

const CATEGORIES: { id: ShaderCategoryId; title: string }[] = [
    { id: 'combat', title: 'Combat & Status' },
    { id: 'transition', title: 'Dissolve & Transitions' },
    { id: 'lighting', title: 'Lighting & Shine' },
    { id: 'distortion', title: 'Distortion & Warp' },
    { id: 'retro', title: 'Retro & Digital' },
    { id: 'color', title: 'Color & Stylize' },
    { id: 'elemental', title: 'Elemental & Energy' },
];

/** Toàn bộ 50 shader, sắp theo category (mỗi category = 1 trang gallery ≤ 8 ô). */
const SHADERS: ShaderCatalogEntry[] = [];
const PAGES: ShaderCatalogEntry[][] = [];
for (const cat of CATEGORIES) {
    const list = ORIGINAL_SHADERS.filter((e) => e.category === cat.id).concat(SHADER_PACK.filter((e) => e.category === cat.id));
    PAGES.push(list);
    for (const e of list) SHADERS.push(e);
}
const ENTRY_BY_ID: Record<string, ShaderCatalogEntry> = {};
const PAGE_OF: Record<string, number> = {};
for (let i = 0; i < PAGES.length; i++) {
    for (const e of PAGES[i]) {
        ENTRY_BY_ID[e.id] = e;
        PAGE_OF[e.id] = i;
    }
}
const ORIGINAL_IDS: Record<string, boolean> = {};
for (const e of ORIGINAL_SHADERS) ORIGINAL_IDS[e.id] = true;
const GALLERY_SLOTS = 8;
const STATIC_THUMB_PREVIEW = { STATIC_PREVIEW: true };
const ANIMATED_THUMB_PREVIEW = { STATIC_PREVIEW: false };

const SHADER_VIS = (ids: string[]) => ({ key: 'shader', values: ids });

function buildParams(): DemoParamDef[] {
    const params: DemoParamDef[] = [
        {
            type: 'select',
            key: 'shader',
            label: 'Shader',
            value: 'fake-3d-tilt',
            group: 'Shader',
            options: [{ value: 'none', label: 'None (batched)' }].concat(
                SHADERS.map((s) => ({ value: s.id, label: CATEGORIES[PAGE_OF[s.id]].title + ' · ' + s.label }))
            ),
        },
        { type: 'toggle', key: 'autoAnimate', label: 'Auto Animate', value: true, group: 'Shader' },
        { type: 'action', key: 'play-fx', label: 'Play FX', style: 'primary', group: 'Shader' },
    ];
    for (const e of SHADERS) {
        for (const sl of e.sliders) {
            params.push({
                type: 'slider', key: sl.key, label: sl.key, min: sl.min, max: sl.max, step: sl.step, value: sl.value,
                group: 'Uniforms', visibleWhen: SHADER_VIS([e.id]),
            });
        }
    }
    return params;
}

export const SHADER_VFX_META: DemoMeta = {
    id: 'shader-vfx-lab',
    title: 'Shader VFX Lab',
    category: 'shaders-2d',
    description:
        `${SHADERS.length} shader .effect thật chuẩn 3.7.3 (std140, uvRect, CCSampleWithAlphaSeparated) chia ${CATEGORIES.length} nhóm: combat, transition, lighting, warp, retro, color, elemental. Material load lười theo trang, tilt theo chuột, click bung FX, tween uniform an toàn qua WeakMap.`,
    tags: ['.effect', 'Material Instance', 'uvRect', 'std140', `${SHADERS.length} shaders`],
    sourcePath: 'assets/scripts/demos/ShaderVfxLabDemo.ts',
    skillRef: '.agents/skills/cocos-373-shaders-2d/SKILL.md',
    params: buildParams(),
};

interface ThumbSlot {
    node: Node;
    sprite: Sprite;
    label: Label;
    entry: ShaderCatalogEntry | null;
    mat: Material | null;
    phase: number;
    x: number;
    y: number;
}

/**
 * Demo #4 — Custom 2D Shaders thật trên Cocos 3.7.3.
 * - Thẻ bài 100% procedural: HTML <canvas> → ImageAsset → Texture2D → SpriteFrame (packable = false).
 * - Material load qua `resources.load('shaders/<name>', Material)`; mỗi Sprite dùng `getMaterialInstance(0)`.
 * - Chọn "None" khôi phục `customMaterial` gốc → Sprite quay lại Auto-Batching.
 */
export class ShaderVfxLabDemo extends BaseAnimationDemo {
    public readonly meta = SHADER_VFX_META;

    /** Cache Material dùng chung (asset gốc) + hàng đợi callback khi đang load. */
    private _materials: Record<string, Material> = {};
    private _pendingLoads: Record<string, ((mat: Material | null) => void)[]> = {};
    private _cardNode!: Node;
    private _card!: Sprite;
    private _cardTrans!: UITransform;
    private _originalMat: Material | null = null;
    private _cardMat: Material | null = null;
    private _slots: ThumbSlot[] = [];
    private _thumbWarmupQueue: ThumbSlot[] = [];
    private _thumbWarmupSprite!: Sprite;
    private _warmedThumbnails = new Set<string>();
    private _page = 0;
    private _pageLabel!: Label;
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
    private _hoveredThumb: ThumbSlot | null = null;
    private readonly _onCanvasLeave = () => {
        this._hovering = false;
        this.setHoveredThumb(null);
    };
    private _hoverX = 0;
    private _hoverY = 0;
    private _tiltX = 0;
    private _tiltY = 0;
    private _slosh = 0;
    private _lastHoverX = 0;
    private _flashOwner = {};
    private _waveOwner = {};
    /** Đang tween FX trên uniform của Auto Animate → onUpdate() nhường, không ghi đè. */
    private _fxBusy = false;
    private _fxToken = 0;

    private _tmpVec2 = new Vec2();
    /** Vec2 riêng cho tilt của thẻ chính: Material.setProperty giữ reference, dùng chung với thumbnail sẽ làm getProperty() trả giá trị sai. */
    private _cardTilt = new Vec2();
    private _tmpVec3 = new Vec3();
    private _tmpOut = new Vec3();

    protected onEnter(_ctx: DemoContext): void {
        const root = this.root;
        game.canvas?.addEventListener('mouseleave', this._onCanvasLeave);
        const bg = makeGfx('Panels', root);
        drawPanel(bg, -450, -300, 520, 580, 18);
        drawPanel(bg, 100, -300, 350, 580, 18);
        this._selectGfx = makeGfx('ThumbSelect', root);

        this._titleLabel = makeLabel(root, '', 20, PALETTE.text, -190, 250, { bold: true });
        this._hintLabel = makeLabel(root, '', 14, PALETTE.textDim, -190, -265);
        this._loadingLabel = makeLabel(root, 'Loading material…', 14, PALETTE.yellow, -190, 0);
        this._loadingLabel.node.active = false;

        // Header gallery: ◀ <category> n/7 ▶ — mỗi category là một trang ≤ 8 shader
        this._pageLabel = makeLabel(root, '', 13, PALETTE.text, 275, 258, { bold: true });
        this.makePageButton('PagePrev', '◀', 125, -1);
        this.makePageButton('PageNext', '▶', 425, 1);

        this.buildCardTexture();
        this._thumbWarmupSprite = this.makeQuadSprite('ShaderWarmup', root, 1);
        this._thumbWarmupSprite.node.setPosition(0, -4096, 0);
        this._thumbWarmupSprite.node.active = false;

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

        // 8 ô gallery cố định (2 cột × 4 hàng), nội dung đổi theo trang
        const labels = makeNode('ThumbnailLabels', root);
        for (let i = 0; i < GALLERY_SLOTS; i++) {
            const x = 200 + (i % 2) * 150;
            const y = 180 - Math.floor(i / 2) * 132;
            // Node nút bắt click đúng THUMB_SIZE (cột cách 150, hàng cách 132 → không chồng lấn);
            // Sprite quad lớn hơn là node con không có listener nên không ăn click ô bên cạnh.
            const node = makeNode('Thumb_' + i, root, x, y);
            node.addComponent(UITransform).setContentSize(THUMB_SIZE, THUMB_SIZE);
            const sprite = this.makeQuadSprite('ThumbSprite', node, THUMB_QUAD_SIZE);
            const label = makeLabel(labels, '', 12, PALETTE.textDim, x, y - THUMB_SIZE / 2 - 14, { dynamic: true });
            const slot: ThumbSlot = { node, sprite, label, entry: null, mat: null, phase: i * 0.37, x, y };
            this.listen(node, Node.EventType.TOUCH_END, (ev) => {
                ev.propagationStopped = true;
                if (slot.entry) this.setParamFromDemo('shader', slot.entry.id);
            });
            this.listen(node, Node.EventType.MOUSE_ENTER, () => this.setHoveredThumb(slot));
            this.listen(node, Node.EventType.MOUSE_LEAVE, () => {
                if (this._hoveredThumb === slot) this.setHoveredThumb(null);
            });
            this._slots.push(slot);
        }

        const sel = this.str('shader');
        this._page = PAGE_OF[sel] !== undefined ? PAGE_OF[sel] : 0;
        this.showPage(this._page);
        this.applyShader();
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

    private makePageButton(name: string, glyph: string, x: number, dir: number) {
        const n = makeNode(name, this.root, x, 258);
        n.addComponent(UITransform).setContentSize(44, 32);
        makeLabel(n, glyph, 18, PALETTE.cyan, 0, 0, { bold: true });
        this.listen(n, Node.EventType.TOUCH_END, (ev) => {
            ev.propagationStopped = true;
            this.showPage((this._page + dir + PAGES.length) % PAGES.length);
            playPop();
        });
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

    /** Load lười + cache: 50 material không tải hết một lúc, chỉ trang đang xem và shader đang chọn. */
    private ensureMaterial(id: string, cb: (mat: Material | null) => void) {
        const cached = this._materials[id];
        if (cached) {
            cb(cached);
            return;
        }
        const queue = this._pendingLoads[id];
        if (queue) {
            queue.push(cb);
            return;
        }
        this._pendingLoads[id] = [cb];
        resources.load('shaders/' + id, Material, (err, mat) => {
            const cbs = this._pendingLoads[id] || [];
            delete this._pendingLoads[id];
            if (!this.alive) return;
            if (err || !mat) {
                console.error(`[ShaderVfxLab] Failed to load material ${id}`, err);
            } else {
                this._materials[id] = mat;
            }
            for (const fn of cbs) fn(err ? null : mat);
        });
    }

    // ------------------------------------------------------------------ Gallery paging

    private showPage(page: number) {
        this.setHoveredThumb(null);
        this._thumbWarmupQueue.length = 0;
        this._thumbWarmupSprite.node.active = false;
        this._page = page;
        const list = PAGES[page];
        this._pageLabel.string = `${CATEGORIES[page].title.toUpperCase()}  ${page + 1}/${PAGES.length}`;
        for (let i = 0; i < this._slots.length; i++) {
            const slot = this._slots[i];
            const entry = i < list.length ? list[i] : null;
            slot.entry = entry;
            slot.mat = null;
            slot.node.active = !!entry;
            slot.label.node.active = !!entry;
            if (!entry) continue;
            // Tên node theo shader id: smoke test & devtools tìm ô bằng `Thumb_<id>`
            slot.node.name = 'Thumb_' + entry.id;
            slot.label.string = entry.label;
            slot.sprite.customMaterial = this._originalMat;
            this.ensureMaterial(entry.id, (mat) => {
                if (!mat || slot.entry !== entry || !slot.sprite.isValid) return;
                slot.sprite.customMaterial = mat;
                slot.mat = slot.sprite.getMaterialInstance(0);
                if (!slot.mat) return;
                slot.mat.recompileShaders(this._hoveredThumb === slot ? ANIMATED_THUMB_PREVIEW : STATIC_THUMB_PREVIEW);
                if (entry.id !== 'hit-flash') syncSpriteUVRect(slot.sprite, slot.mat);
                this.applyStaticUniforms(entry.id, slot.mat, true);
                this.animateThumbnail(entry, slot.mat, slot.phase + 0.65);
                if (this._hoveredThumb === slot) this._warmedThumbnails.add(entry.id);
                else if (!this._warmedThumbnails.has(entry.id)) this._thumbWarmupQueue.push(slot);
            });
        }
        this.refreshTitle();
    }

    private setHoveredThumb(slot: ThumbSlot | null): void {
        if (slot === this._hoveredThumb) return;
        const previous = this._hoveredThumb;
        this._hoveredThumb = slot;
        if (previous?.mat) previous.mat.recompileShaders(STATIC_THUMB_PREVIEW);
        if (slot?.mat && slot.entry) {
            slot.mat.recompileShaders(ANIMATED_THUMB_PREVIEW);
            this._warmedThumbnails.add(slot.entry.id);
        }
    }

    private warmNextThumbnail(): void {
        const slot = this._thumbWarmupQueue.shift();
        if (!slot?.mat || !slot.entry || this._warmedThumbnails.has(slot.entry.id)) return;

        // Compile one animated variant per frame, then restore the frozen preview before rendering.
        slot.mat.recompileShaders(ANIMATED_THUMB_PREVIEW);
        slot.mat.recompileShaders(STATIC_THUMB_PREVIEW);

        // WebGL links the program when a draw binds it. Submit the animated material offscreen.
        this._thumbWarmupSprite.customMaterial = this._materials[slot.entry.id];
        this._thumbWarmupSprite.node.active = true;
        this._warmedThumbnails.add(slot.entry.id);
    }

    // ------------------------------------------------------------------ Shader switching

    private applyShader() {
        if (!this._card || !this._card.isValid) return;
        stopMaterialTween(this._flashOwner);
        stopMaterialTween(this._waveOwner);
        this._fxBusy = false;
        Tween.stopAllByTarget(this._cardNode);
        this._cardNode.setScale(1, 1, 1);

        const id = this.str('shader');
        const entry = ENTRY_BY_ID[id];
        if (entry && PAGE_OF[id] !== this._page) this.showPage(PAGE_OF[id]);
        const mat = this._materials[id];
        if (!entry || !mat) {
            // Khôi phục material gốc → Sprite được auto-batch trở lại (hoặc chờ material đang load)
            this._card.customMaterial = this._originalMat;
            this._cardMat = null;
            this._loadingLabel.node.active = !!entry;
            if (entry) {
                this.ensureMaterial(id, (m) => {
                    if (m && this.alive && this.str('shader') === id) this.applyShader();
                });
            }
        } else {
            this._loadingLabel.node.active = false;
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
        const entry = ENTRY_BY_ID[id];
        this._titleLabel.string = entry ? id + '.effect' : 'Default Sprite Material';
        this._hintLabel.string = entry ? entry.hint : 'No custom material → Sprite stays in Auto-Batching';
        // Khung chọn quanh thumbnail (chỉ khi shader đang chọn nằm ở trang hiện tại)
        const g = this._selectGfx;
        g.clear();
        for (const slot of this._slots) {
            if (!slot.entry || slot.entry.id !== id) continue;
            g.strokeColor = PALETTE.cyan;
            g.lineWidth = 3;
            g.roundRect(slot.x - THUMB_SIZE / 2 - 7, slot.y - THUMB_SIZE / 2 - 7, THUMB_SIZE + 14, THUMB_SIZE + 14, 12);
            g.stroke();
        }
    }

    /** Gán uniform từ slider (thẻ chính) hoặc giá trị mặc định của catalog (thumbnail). */
    private applyStaticUniforms(id: string, mat: Material, isThumb: boolean) {
        const entry = ENTRY_BY_ID[id];
        if (!entry) return;
        for (const sl of entry.sliders) {
            let v = isThumb ? sl.value : this.num(sl.key);
            if (isThumb && id === 'procedural-dissolve' && sl.key === 'dissolveThreshold') v = 0.3;
            mat.setProperty(sl.key, v);
        }
        if (id === 'shockwave') mat.setProperty('progress', 0);
    }

    protected onParamChanged(key: string, value: DemoParamValue): void {
        if (key === 'shader') {
            this.applyShader();
            return;
        }
        const id = this.str('shader');
        if (key === 'autoAnimate') {
            // Tắt Auto → trả uniform về giá trị slider (Auto đã ghi đè trong lúc chạy)
            if (!value && this._cardMat) this.applyStaticUniforms(id, this._cardMat, false);
            return;
        }
        const entry = ENTRY_BY_ID[id];
        const autoKey = id === 'procedural-dissolve' ? 'dissolveThreshold' : id === 'liquid-fill' ? 'fillLevel' : entry && entry.auto ? entry.auto.key : '';
        // Kéo slider uniform mà Auto Animate tự ghi → tắt Auto để onUpdate() không đè giá trị slider
        if (key === autoKey && this.bool('autoAnimate') && !this.isResettingParams) {
            this.setParamFromDemo('autoAnimate', false);
        }
        // Slider uniform → set trực tiếp lên Material instance của thẻ chính
        if (this._cardMat && typeof value === 'number' && this.uniformBelongsToShader(key, id)) {
            if (key === 'flashAmount' || key === 'dissolveThreshold' || (entry && entry.fx && entry.fx.key === key)) {
                stopMaterialTween(this._flashOwner);
                this._fxBusy = false;
            }
            this._cardMat.setProperty(key, value);
        }
    }

    private uniformBelongsToShader(key: string, shaderId: string): boolean {
        const entry = ENTRY_BY_ID[shaderId];
        if (!entry) return false;
        for (const sl of entry.sliders) if (sl.key === key) return true;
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
        const entry = ENTRY_BY_ID[id];
        if (!entry) {
            return [
                '// Default Sprite material — Cocos Creator 3.7.3',
                '// Không customMaterial → Sprite vẫn tham gia Auto-Batching.',
                'sprite.customMaterial = null;',
            ].join('\n');
        }
        const lines = [
            `// ${id}.effect — Cocos Creator 3.7.3 (assets/resources/shaders/${id}.effect)`,
            `// ${entry.hint}`,
            `import { Material, resources, Sprite } from 'cc';`,
            '',
            'const originalMaterial = sprite.customMaterial;',
            `resources.load('shaders/${id}', Material, (err, shared) => {`,
            '    if (err || !sprite.isValid) return;',
            '    sprite.customMaterial = shared;',
            '    const mat = sprite.getMaterialInstance(0)!; // instance riêng, không sửa asset gốc',
        ];
        for (const sl of entry.sliders) lines.push(`    mat.setProperty('${sl.key}', ${fmtValue(this.num(sl.key))});`);
        if (id !== 'hit-flash') lines.push('    syncSpriteUVRect(sprite, mat); // ShaderUtils: uvRect cho frame trong atlas');
        lines.push('});');
        if (entry.fx) {
            const fx = entry.fx;
            const to = fx.to !== undefined ? fmtValue(fx.to) : fmtValue(this.num(fx.key));
            lines.push(`// FX: tweenMaterialFloat(owner, mat, '${fx.key}', ${fmtValue(fx.from)}, ${to}, ${fx.duration}, '${fx.easing}');`);
        }
        lines.push('// onDestroy(): sprite.customMaterial = originalMaterial;');
        return lines.join('\n');
    }

    /** One-shot FX cho shader hiện tại (tween uniform qua WeakMap owner). */
    private playFx(u: number, v: number) {
        const mat = this._cardMat;
        const id = this.str('shader');
        const entry = ENTRY_BY_ID[id];
        if (!mat || !entry) {
            this.punchCard();
            return;
        }
        if (id === 'hit-flash' || id === 'shockwave' || entry.category === 'combat') playImpact();
        else if (entry.category === 'transition' || id === 'liquid-fill') playWhoosh();
        else playPop();
        const alive = () => this.alive && this._card.isValid && this._cardMat === mat;
        this.trackMaterialOwner(this._flashOwner);
        this.trackMaterialOwner(this._waveOwner);
        switch (id) {
            case 'hit-flash':
                tweenMaterialFloat(this._flashOwner, mat, 'flashAmount', 1, this.num('flashAmount'), 0.32, 'quadOut', alive);
                this.punchCard();
                this.ctx.fx.addTrauma(0.25);
                return;
            case 'procedural-dissolve':
                tweenMaterialFloat(this._flashOwner, mat, 'dissolveThreshold', 0, 1, 1.1, 'quadIn', alive).then(() => {
                    if (alive()) tweenMaterialFloat(this._flashOwner, mat, 'dissolveThreshold', 1, this.num('dissolveThreshold'), 0.8, 'quadOut', alive);
                });
                return;
            case 'shockwave':
                this._tmpVec2.set(u, v);
                mat.setProperty('center', this._tmpVec2);
                tweenMaterialFloat(this._waveOwner, mat, 'progress', 0, 1.15, 0.9, 'quadOut', alive);
                this.punchCard();
                return;
            case 'glitch-rgb':
                tweenMaterialFloat(this._flashOwner, mat, 'glitchIntensity', 1, this.num('glitchIntensity'), 0.6, 'quadOut', alive);
                return;
            case 'liquid-fill':
                tweenMaterialFloat(this._flashOwner, mat, 'fillLevel', 0, this.num('fillLevel'), 1.2, 'bounceOut', alive);
                return;
        }
        const fx = entry.fx;
        if (!fx) {
            this.punchCard();
            return;
        }
        // FX generic từ catalog: from → to (mặc định giá trị slider), tùy chọn quay về slider
        const token = ++this._fxToken;
        this._fxBusy = true;
        const done = () => {
            if (this._fxToken === token) this._fxBusy = false;
        };
        const to = fx.to !== undefined ? fx.to : this.num(fx.key);
        const back = fx.back;
        tweenMaterialFloat(this._flashOwner, mat, fx.key, fx.from, to, fx.duration, fx.easing, alive).then(() => {
            if (back !== undefined && alive() && this._fxToken === token) {
                tweenMaterialFloat(this._flashOwner, mat, fx.key, to, this.num(fx.key), back, 'quadOut', alive).then(done);
            } else {
                done();
            }
        });
        if (entry.category === 'combat') {
            this.punchCard();
            this.ctx.fx.addTrauma(0.15);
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
        const entry = ENTRY_BY_ID[id];
        const clickFx =
            id === 'shockwave' || id === 'hit-flash' || id === 'none' || id === 'procedural-dissolve' || id === 'glitch-rgb' || (!!entry && !ORIGINAL_IDS[id] && !!entry.fx);
        if (clickFx) {
            // UV của quad (có vùng đệm): u trái→phải, v trên→dưới → chia theo CARD_QUAD_SIZE
            this.playFx(0.5 + p.x / CARD_QUAD_SIZE, 0.5 - p.y / CARD_QUAD_SIZE);
        }
    }

    // ------------------------------------------------------------------ Frame loop

    protected onUpdate(dt: number): void {
        if (dt <= 0) return;
        if (this._thumbWarmupSprite.node.active) this._thumbWarmupSprite.node.active = false;
        if (this._thumbWarmupQueue.length > 0) this.warmNextThumbnail();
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
                default: {
                    const entry = ENTRY_BY_ID[id];
                    if (auto && !this._fxBusy && entry && entry.auto) mat.setProperty(entry.auto.key, autoValue(entry, t));
                    break;
                }
            }
            if (auto && (id === 'hit-flash' || id === 'shockwave' || id === 'glitch-rgb')) {
                this._autoTimer -= dt;
                if (this._autoTimer <= 0) {
                    this._autoTimer = id === 'shockwave' ? 1.5 : 1.2;
                    this.playFx(0.3 + Math.random() * 0.4, 0.3 + Math.random() * 0.4);
                }
            }
        }

        const slot = this._hoveredThumb;
        if (slot?.mat && slot.entry) this.animateThumbnail(slot.entry, slot.mat, t + slot.phase);
    }

    private animateThumbnail(entry: ShaderCatalogEntry, m: Material, tt: number): void {
        switch (entry.id) {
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
            default:
                if (entry.auto) m.setProperty(entry.auto.key, autoValue(entry, tt));
                break;
        }
    }

    protected onExit(): void {
        game.canvas?.removeEventListener('mouseleave', this._onCanvasLeave);
        stopMaterialTween(this._flashOwner);
        stopMaterialTween(this._waveOwner);
        if (this._card && this._card.isValid) this._card.customMaterial = this._originalMat;
        this._slots.length = 0;
        this._thumbWarmupQueue.length = 0;
        this._pendingLoads = {};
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

/** Giá trị Auto Animate tại thời điểm t (không cấp phát). */
function autoValue(entry: ShaderCatalogEntry, t: number): number {
    const a = entry.auto!;
    if (a.mode === 'pulse') {
        const ph = t % a.speed;
        return a.min + (a.max - a.min) * Math.exp(-ph * 5);
    }
    return a.min + (a.max - a.min) * (0.5 - 0.5 * Math.cos(t * a.speed * 2));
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
