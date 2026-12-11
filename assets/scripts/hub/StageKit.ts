import { Color, EventTouch, Graphics, HorizontalTextAlignment, Label, Node, Sprite, SpriteFrame, Tween, tween, UIOpacity, UITransform, Vec3 } from 'cc';

/**
 * Bộ dựng node UI tối giản cho các demo (100% code, không cần prefab/PNG).
 * Chỉ dùng lúc khởi tạo — không gọi trong update(dt).
 */

export function hexColor(hex: string, alpha = 255): Color {
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    return new Color(r, g, b, alpha);
}

export const PALETTE = {
    bg: hexColor('#0b1020'),
    panel: hexColor('#131a2e', 235),
    panelStroke: hexColor('#2a3658', 255),
    grid: hexColor('#1f2a48', 110),
    text: hexColor('#e8f0ff'),
    textDim: hexColor('#8ea3c8'),
    cyan: hexColor('#2ee6ff'),
    pink: hexColor('#ff5c9a'),
    yellow: hexColor('#ffd65c'),
    green: hexColor('#4be39a'),
    violet: hexColor('#9b7bff'),
    orange: hexColor('#ff9a3c'),
    red: hexColor('#ff4d5e'),
};

export function makeNode(name: string, parent: Node, x = 0, y = 0): Node {
    const n = new Node(name);
    n.layer = parent.layer;
    n.setParent(parent);
    n.setPosition(x, y, 0);
    return n;
}

export function makeGfx(name: string, parent: Node, x = 0, y = 0): Graphics {
    return makeNode(name, parent, x, y).addComponent(Graphics);
}

export function makeAtlasSprite(
    name: string, parent: Node, frame: SpriteFrame | null, width: number, height: number, x = 0, y = 0
): Sprite {
    const node = makeNode(name, parent, x, y);
    node.addComponent(UITransform).setContentSize(width, height);
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = frame;
    return sprite;
}

export interface LabelOptions {
    bold?: boolean;
    align?: 'left' | 'center' | 'right';
    /** Label đổi nội dung liên tục → CHAR cache để dùng chung atlas & batch. */
    dynamic?: boolean;
    width?: number;
    lineHeight?: number;
}

export function makeLabel(
    parent: Node,
    text: string,
    fontSize: number,
    color: Color,
    x = 0,
    y = 0,
    opts: LabelOptions = {}
): Label {
    const n = makeNode('Label', parent, x, y);
    const lbl = n.addComponent(Label);
    lbl.string = text;
    lbl.fontSize = fontSize;
    lbl.lineHeight = opts.lineHeight ?? Math.round(fontSize * 1.3);
    lbl.isBold = !!opts.bold;
    lbl.color = color;
    if (opts.dynamic) lbl.cacheMode = Label.CacheMode.CHAR;
    if (opts.align === 'left') lbl.horizontalAlign = HorizontalTextAlignment.LEFT;
    else if (opts.align === 'right') lbl.horizontalAlign = HorizontalTextAlignment.RIGHT;
    if (opts.width) {
        lbl.overflow = Label.Overflow.RESIZE_HEIGHT;
        n.getComponent(UITransform)!.setContentSize(opts.width, lbl.lineHeight);
        if (opts.align === 'left') n.getComponent(UITransform)!.setAnchorPoint(0, 1);
    }
    return lbl;
}

export function drawPanel(g: Graphics, x: number, y: number, w: number, h: number, radius = 14, fill = PALETTE.panel, stroke = PALETTE.panelStroke): void {
    g.fillColor = fill;
    g.strokeColor = stroke;
    g.lineWidth = 1.5;
    g.roundRect(x, y, w, h, radius);
    g.fill();
    g.stroke();
}

export type ListenFn = (node: Node, type: string, cb: (ev: EventTouch) => void) => void;

const _pressScale = new Vec3(0.92, 0.92, 1);
const _oneScale = new Vec3(1, 1, 1);

/**
 * Nút bấm có squash khi nhấn + backOut khi thả. Chặn propagation để không lọt xuống TouchCatcher.
 */
export function makeButton(
    parent: Node,
    text: string,
    x: number,
    y: number,
    w: number,
    h: number,
    accent: Color,
    onClick: () => void,
    listen: ListenFn
): Node {
    const btn = makeNode('Btn_' + text, parent, x, y);
    btn.addComponent(UITransform).setContentSize(w, h);
    const g = btn.addComponent(Graphics);
    g.fillColor = hexColor('#18223d', 245);
    g.strokeColor = accent;
    g.lineWidth = 2;
    g.roundRect(-w / 2, -h / 2, w, h, Math.min(12, h / 2));
    g.fill();
    g.stroke();
    makeLabel(btn, text, Math.min(16, Math.round(h * 0.4)), PALETTE.text, 0, 0, { bold: true });

    listen(btn, Node.EventType.TOUCH_START, (ev) => {
        ev.propagationStopped = true;
        Tween.stopAllByTarget(btn);
        tween(btn).to(0.07, { scale: _pressScale }, { easing: 'quadOut' }).start();
    });
    listen(btn, Node.EventType.TOUCH_END, (ev) => {
        ev.propagationStopped = true;
        Tween.stopAllByTarget(btn);
        tween(btn).to(0.24, { scale: _oneScale }, { easing: 'backOut' }).start();
        onClick();
    });
    listen(btn, Node.EventType.TOUCH_CANCEL, (ev) => {
        ev.propagationStopped = true;
        Tween.stopAllByTarget(btn);
        tween(btn).to(0.2, { scale: _oneScale }, { easing: 'backOut' }).start();
    });
    return btn;
}

export function ensureOpacity(node: Node): UIOpacity {
    return node.getComponent(UIOpacity) || node.addComponent(UIOpacity);
}
