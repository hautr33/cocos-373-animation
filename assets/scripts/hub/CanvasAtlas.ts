import { ImageAsset, Rect, Size, SpriteFrame, Texture2D, Vec2 } from 'cc';

/**
 * Atlas runtime vẽ bằng HTML <canvas> → 1 Texture2D dùng chung cho nhiều SpriteFrame.
 *
 * Vì sao cần: ở 3.7.3 mỗi component `Graphics` được commit bằng `commitModel` → luôn tốn
 * ≥ 1 draw call và KHÔNG bao giờ batch. Sprite cùng texture + cùng material nằm liền nhau
 * trong cây node thì Auto-Batching gộp thành 1 draw call. Vẽ shape động một lần vào atlas
 * rồi hiển thị bằng Sprite giúp giảm DC mà vẫn 100% procedural (không PNG ngoài).
 *
 * Chỉ dùng lúc khởi tạo demo. `destroy()` khi demo thoát (sau khi node đã bị hủy).
 */
export interface AtlasEntry {
    name: string;
    /** Kích thước logic (đơn vị Stage); vẽ ở `scale` lần để sắc nét. */
    w: number;
    h: number;
    /** Vẽ trong hệ tọa độ logic, gốc ở góc trên-trái của ô (0..w, 0..h). */
    draw(c: CanvasRenderingContext2D, w: number, h: number): void;
}

const PAD = 3;

export class CanvasAtlas {
    private _frames: Record<string, SpriteFrame> = {};
    private _texture: Texture2D | null = null;
    private _image: ImageAsset | null = null;

    constructor(entries: AtlasEntry[], scale = 2, maxWidth = 1024) {
        if (typeof document === 'undefined') return;
        // Shelf packing: xếp theo hàng, ô cao nhất trước.
        const sorted = entries.slice().sort((a, b) => b.h - a.h);
        const places: { e: AtlasEntry; x: number; y: number; pw: number; ph: number }[] = [];
        let x = PAD;
        let y = PAD;
        let rowH = 0;
        let width = 0;
        for (const e of sorted) {
            const pw = Math.ceil(e.w * scale);
            const ph = Math.ceil(e.h * scale);
            if (x + pw + PAD > maxWidth) {
                x = PAD;
                y += rowH + PAD * 2;
                rowH = 0;
            }
            places.push({ e, x, y, pw, ph });
            x += pw + PAD * 2;
            rowH = Math.max(rowH, ph);
            width = Math.max(width, x);
        }
        const height = y + rowH + PAD;
        const cv = document.createElement('canvas');
        cv.width = pow2(width);
        cv.height = pow2(height);
        const c = cv.getContext('2d');
        if (!c) return;
        for (const p of places) {
            c.save();
            c.translate(p.x, p.y);
            c.scale(scale, scale);
            p.e.draw(c, p.e.w, p.e.h);
            c.restore();
        }

        this._image = new ImageAsset(cv);
        const tex = new Texture2D();
        tex.image = this._image;
        tex.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
        this._texture = tex;
        for (const p of places) {
            const sf = new SpriteFrame();
            sf.reset({
                texture: tex,
                rect: new Rect(p.x, p.y, p.pw, p.ph),
                originalSize: new Size(p.pw, p.ph),
                offset: new Vec2(0, 0),
            });
            // Giữ nguyên texture atlas này (không gộp vào Dynamic Atlas) → mọi Sprite dùng chung 1 texture.
            sf.packable = false;
            this._frames[p.e.name] = sf;
        }
    }

    public get(name: string): SpriteFrame | null {
        return this._frames[name] || null;
    }

    public destroy(): void {
        const frames = this._frames;
        const tex = this._texture;
        const img = this._image;
        this._frames = {};
        this._texture = null;
        this._image = null;
        // Hủy sau khi node dùng frame đã bị destroy trong frame hiện tại.
        setTimeout(() => {
            for (const k in frames) frames[k].destroy();
            tex?.destroy();
            img?.destroy();
        }, 0);
    }
}

function pow2(n: number): number {
    let p = 64;
    while (p < n) p <<= 1;
    return p;
}

/** Tiện ích vẽ canvas 2D cho atlas. */
export function roundRectPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.lineTo(x + w - rr, y);
    c.arcTo(x + w, y, x + w, y + rr, rr);
    c.lineTo(x + w, y + h - rr);
    c.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    c.lineTo(x + rr, y + h);
    c.arcTo(x, y + h, x, y + h - rr, rr);
    c.lineTo(x, y + rr);
    c.arcTo(x, y, x + rr, y, rr);
    c.closePath();
}

export function cssColor(hex: string, alpha = 1): string {
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
}
