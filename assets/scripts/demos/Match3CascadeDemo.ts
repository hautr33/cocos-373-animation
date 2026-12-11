import { Color, Graphics, Label, math, Node, NodePool, Sprite, SpriteFrame, Tween, tween, UITransform, Vec3 } from 'cc';
import { damp, tweenPunchScale } from '../core/AnimationUtils';
import { playCoin, playFlip, playImpact, playPop, playWhoosh } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { CanvasAtlas, roundRectPath } from '../hub/CanvasAtlas';
import { DemoContext, DemoMeta } from '../hub/DemoTypes';
import { drawPanel, hexColor, makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';

export const MATCH3_CASCADE_META: DemoMeta = {
    id: 'match3-cascade-juice',
    title: 'Match-3 Swap, Cascade & Combo',
    category: 'casual-card',
    description:
        'Bảng kim cương 6×6 vẽ bằng 1 CanvasAtlas (~5 Draw Call): hoán đổi đàn hồi, từ chối rubber-band khi sai, nổ hạt pooled NodePool, rơi trọng lực theo cột kèm Squash & Stretch khi tiếp đất và nổ bom 3×3.',
    tags: ['Match-3', 'Cascade', 'Squash & Stretch', 'Combo Juice', 'CanvasAtlas', 'NodePool'],
    sourcePath: 'assets/scripts/demos/Match3CascadeDemo.ts',
    skillRef: '.agents/skills/cocos-373-tween-and-juice/references/ui-microinteractions.md',
    params: [
        { type: 'action', key: 'auto-move', label: 'Play Valid Move', style: 'primary', group: 'Board' },
        { type: 'action', key: 'bomb-blast', label: '3×3 Bomb Blast', style: 'danger', group: 'Board' },
        { type: 'action', key: 'shuffle', label: 'Elastic Shuffle', group: 'Board' },
        { type: 'slider', key: 'dropGravity', label: 'Drop Gravity', min: 1200, max: 3600, step: 100, value: 2400, group: 'Feel' },
        { type: 'slider', key: 'swapDuration', label: 'Swap Speed', min: 0.1, max: 0.35, step: 0.02, value: 0.18, unit: 's', group: 'Feel' },
        { type: 'slider', key: 'squash', label: 'Land Squash', min: 0, max: 0.45, step: 0.05, value: 0.24, group: 'Feel' },
        { type: 'toggle', key: 'autoPlay', label: 'Auto Showcase', value: true, group: 'Playback' },
    ],
};

const ROWS = 6;
const COLS = 6;
const CELL = 72;
const HALF_BOARD = (COLS * CELL) * 0.5; // 216
const BOARD_X = -115;
const BOARD_Y = -6;
const GEM_TYPES = 6;

const GEM_COLORS = ['#ff4d6d', '#2ee6ff', '#4be39a', '#ffd65c', '#b47bff', '#ff9a3c'];

type BoardState = 'idle' | 'swapping' | 'popping' | 'falling';

interface GemCell {
    type: number;
    node: Node;
    sprite: Sprite;
    x: number;
    y: number;
    vy: number;
    targetY: number;
    falling: boolean;
    matched: boolean;
}

interface Spark {
    node: Node;
    sprite: Sprite;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    r: number;
    g: number;
    b: number;
}

/**
 * Demo #11 — Casual & Card: Match-3 Swap, Gravity Cascade & Combo Juice.
 * Gom mọi sprite (gem, selection ring, spark, shockwave) vào 1 CanvasAtlas + 1 Graphics nền → ~4–6 Draw Calls.
 */
export class Match3CascadeDemo extends BaseAnimationDemo {
    public readonly meta = MATCH3_CASCADE_META;

    private _atlas: CanvasAtlas | null = null;
    private _gemFrames: (SpriteFrame | null)[] = [];
    private _boardGfx!: Graphics;
    private _visualLayer!: Node;
    private _labelLayer!: Node;

    private _grid: (GemCell | null)[][] = [];
    private _state: BoardState = 'idle';
    private _boardGen = 0;

    private _selRing!: Node;
    private _selR = -1;
    private _selC = -1;
    private _dragStartX = 0;
    private _dragStartY = 0;
    private _dragging = false;

    private _score = 0;
    private _displayedScore = 0;
    private _combo = 0;
    private _autoTimer = 1.1;

    private _scoreLabel!: Label;
    private _comboLabel!: Label;
    private _statusLabel!: Label;

    private _sparkPool!: NodePool;
    private _floatPool!: NodePool;
    private _sparks: Spark[] = [];

    /** Đích squash khi gem tiếp đất (dùng chung, set lại trước mỗi tween → không cấp phát trong onUpdate). */
    private _landSquash = new Vec3();
    /** Bấm Bomb khi board đang bận → nổ ngay khi về 'idle'. */
    private _pendingBomb = false;
    private _shownScore = -1;
    private _tmpColor = new Color();

    protected onEnter(_ctx: DemoContext): void {
        this.buildAtlas();
        this._gemFrames = [];
        for (let i = 0; i < GEM_TYPES; i++) {
            this._gemFrames.push(this._atlas!.get(`gem_${i}`));
        }

        this._boardGfx = makeGfx('BoardBg', this.root);
        this.drawBoardPanels();

        this._visualLayer = makeNode('VisualAtlasLayer', this.root);
        this._labelLayer = makeNode('LabelLayer', this.root);

        this._selRing = makeNode('SelectionRing', this._visualLayer);
        this._selRing.addComponent(UITransform).setContentSize(CELL + 4, CELL + 4);
        const selSp = this._selRing.addComponent(Sprite);
        selSp.sizeMode = Sprite.SizeMode.CUSTOM;
        selSp.spriteFrame = this._atlas!.get('sel_ring');
        this._selRing.active = false;

        this._sparkPool = this.createPool();
        this._floatPool = this.createPool();

        // Right HUD labels (tất cả dynamic dùng CacheMode.CHAR để batch)
        const hudX = 278;
        makeLabel(this._labelLayer, 'SCORE', 12, PALETTE.textDim, hudX, 128, { bold: true });
        this._scoreLabel = makeLabel(this._labelLayer, '0', 34, PALETTE.yellow, hudX, 92, { bold: true, dynamic: true });

        makeLabel(this._labelLayer, 'CHAIN COMBO', 12, PALETTE.textDim, hudX, 26, { bold: true });
        this._comboLabel = makeLabel(this._labelLayer, 'READY', 26, PALETTE.cyan, hudX, -10, { bold: true, dynamic: true });
        this._statusLabel = makeLabel(this._labelLayer, 'Click or drag 2 adjacent gems', 13, PALETTE.textDim, hudX, -98, {
            dynamic: true,
            width: 220,
        });
        makeLabel(this.root, 'Match-3 Cascade · Gravity drop + landing squash & stretch + pooled sparks', 13, PALETTE.textDim, 0, -278, {
            dynamic: true,
        });

        this.initBoard(true);
    }

    private buildAtlas(): void {
        const entries = [];
        for (let i = 0; i < GEM_TYPES; i++) {
            const hex = GEM_COLORS[i];
            entries.push({
                name: `gem_${i}`,
                w: 64,
                h: 64,
                draw(c: CanvasRenderingContext2D, w: number, h: number) {
                    const cx = w * 0.5;
                    const cy = h * 0.5;
                    const rad = 24;
                    const sides = i === 0 ? 6 : i === 1 ? 4 : i === 2 ? 8 : i === 3 ? 5 : i === 4 ? 6 : 4;
                    const rotOffset = i === 3 ? -Math.PI * 0.5 : i === 5 ? Math.PI * 0.25 : 0;

                    // Soft drop shadow
                    c.fillStyle = 'rgba(0,0,0,0.28)';
                    c.beginPath();
                    c.arc(cx, cy + 3, rad - 1, 0, Math.PI * 2);
                    c.fill();

                    // Faceted polygon gem
                    c.beginPath();
                    for (let k = 0; k < sides; k++) {
                        const a = rotOffset + (k * Math.PI * 2) / sides;
                        const rx = i === 4 && k % 2 === 1 ? rad * 0.65 : rad;
                        const px = cx + Math.cos(a) * rx;
                        const py = cy + Math.sin(a) * rx;
                        if (k === 0) c.moveTo(px, py);
                        else c.lineTo(px, py);
                    }
                    c.closePath();

                    const grad = c.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
                    grad.addColorStop(0, '#ffffff');
                    grad.addColorStop(0.28, hex);
                    grad.addColorStop(1, '#10182b');
                    c.fillStyle = grad;
                    c.fill();
                    c.strokeStyle = 'rgba(255,255,255,0.85)';
                    c.lineWidth = 2.2;
                    c.stroke();

                    // Inner specular facet
                    c.beginPath();
                    for (let k = 0; k < sides; k++) {
                        const a = rotOffset + (k * Math.PI * 2) / sides;
                        const rx = (i === 4 && k % 2 === 1 ? rad * 0.65 : rad) * 0.45;
                        const px = cx + Math.cos(a) * rx;
                        const py = cy - 2 + Math.sin(a) * rx;
                        if (k === 0) c.moveTo(px, py);
                        else c.lineTo(px, py);
                    }
                    c.closePath();
                    c.fillStyle = 'rgba(255,255,255,0.28)';
                    c.fill();
                },
            });
        }
        entries.push({
            name: 'sel_ring',
            w: 76,
            h: 76,
            draw(c: CanvasRenderingContext2D, w: number, h: number) {
                roundRectPath(c, 4, 4, w - 8, h - 8, 14);
                c.strokeStyle = '#ffffff';
                c.lineWidth = 3.5;
                c.stroke();
            },
        });
        entries.push({
            name: 'spark',
            w: 28,
            h: 28,
            draw(c: CanvasRenderingContext2D, w: number, h: number) {
                const g = c.createRadialGradient(w * 0.5, h * 0.5, 1, w * 0.5, h * 0.5, 12);
                g.addColorStop(0, 'rgba(255,255,255,1)');
                g.addColorStop(0.45, 'rgba(255,255,255,0.85)');
                g.addColorStop(1, 'rgba(255,255,255,0)');
                c.fillStyle = g;
                c.fillRect(0, 0, w, h);
            },
        });
        entries.push({
            name: 'ring_wave',
            w: 96,
            h: 96,
            draw(c: CanvasRenderingContext2D, w: number, h: number) {
                c.strokeStyle = 'rgba(255,214,92,0.95)';
                c.lineWidth = 5;
                c.beginPath();
                c.arc(w * 0.5, h * 0.5, 40, 0, Math.PI * 2);
                c.stroke();
            },
        });
        this._atlas = new CanvasAtlas(entries);
    }

    private drawBoardPanels(): void {
        const g = this._boardGfx;
        g.clear();
        const pad = 14;
        drawPanel(
            g,
            BOARD_X - HALF_BOARD - pad,
            BOARD_Y - HALF_BOARD - pad,
            COLS * CELL + pad * 2,
            ROWS * CELL + pad * 2,
            18,
            PALETTE.panel,
            PALETTE.panelStroke
        );
        // Lưới ô bàn cờ nhẹ
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const dark = (r + c) % 2 === 0;
                g.fillColor = dark ? hexColor('#0c1224', 180) : hexColor('#141d38', 180);
                g.roundRect(
                    BOARD_X - HALF_BOARD + c * CELL + 3,
                    BOARD_Y - HALF_BOARD + r * CELL + 3,
                    CELL - 6,
                    CELL - 6,
                    10
                );
                g.fill();
            }
        }
        // Right HUD card
        drawPanel(g, 152, -165, 252, 340, 16, PALETTE.panel, PALETTE.panelStroke);
    }

    private cellX(c: number): number {
        return BOARD_X - HALF_BOARD + (c + 0.5) * CELL;
    }

    private cellY(r: number): number {
        return BOARD_Y - HALF_BOARD + (r + 0.5) * CELL;
    }

    private clearGridNodes(): void {
        for (let r = 0; r < this._grid.length; r++) {
            for (let c = 0; c < (this._grid[r]?.length ?? 0); c++) {
                const cell = this._grid[r][c];
                if (cell && cell.node.isValid) {
                    Tween.stopAllByTarget(cell.node);
                    cell.node.destroy();
                }
            }
        }
        this._grid = [];
    }

    private createGemCell(r: number, c: number, type: number, startY?: number): GemCell {
        const n = makeNode(`Gem_${r}_${c}`, this._visualLayer, this.cellX(c), startY ?? this.cellY(r));
        n.addComponent(UITransform).setContentSize(62, 62);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.spriteFrame = this._gemFrames[type];
        return {
            type,
            node: n,
            sprite: sp,
            x: this.cellX(c),
            y: startY ?? this.cellY(r),
            vy: 0,
            targetY: this.cellY(r),
            falling: false,
            matched: false,
        };
    }

    private initBoard(animatePop: boolean): void {
        this._boardGen++;
        const gen = this._boardGen;
        this.clearDelays();
        this.clearGridNodes();
        this._state = 'idle';
        this._selR = -1;
        this._selC = -1;
        this._selRing.active = false;
        this._combo = 0;
        this._autoTimer = 1.0;

        for (let r = 0; r < ROWS; r++) {
            this._grid[r] = [];
            for (let c = 0; c < COLS; c++) {
                let t = Math.floor(Math.random() * GEM_TYPES);
                // Tránh tạo sẵn match-3 khi khởi tạo
                while (
                    (c >= 2 && this._grid[r][c - 1]!.type === t && this._grid[r][c - 2]!.type === t) ||
                    (r >= 2 && this._grid[r - 1][c]!.type === t && this._grid[r - 2][c]!.type === t)
                ) {
                    t = (t + 1) % GEM_TYPES;
                }
                const cell = this.createGemCell(r, c, t);
                if (animatePop) {
                    cell.node.setScale(0.01, 0.01, 1);
                    tween(cell.node)
                        .delay((r * COLS + c) * 0.01)
                        .to(0.24, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
                        .start();
                }
                this._grid[r][c] = cell;
            }
        }

        // Đảm bảo luôn có ít nhất 1 nước đi hợp lệ
        if (!this.findValidMove()) {
            this.forceGuaranteedMove();
        }
        if (animatePop) {
            this._state = 'swapping';
            // Khóa ngắn trong lúc pop-in để action (bomb, auto-move) không bị nuốt lâu
            this.delay(0.25, () => {
                if (this.alive && gen === this._boardGen) this._state = 'idle';
            });
        }
    }

    private forceGuaranteedMove(): void {
        // Tạo pattern A A _ A ở hàng 2 để (2,2) <-> (2,3) chắc chắn ăn 3
        const t = this._grid[2][0]!.type;
        this.setCellType(2, 1, t);
        this.setCellType(2, 3, t);
        if (this._grid[2][2]!.type === t) this.setCellType(2, 2, (t + 1) % GEM_TYPES);
    }

    private setCellType(r: number, c: number, type: number): void {
        const cell = this._grid[r][c];
        if (!cell) return;
        cell.type = type;
        cell.sprite.spriteFrame = this._gemFrames[type];
    }

    protected onAction(actionId: string): void {
        if (actionId === 'auto-move') {
            this.playAutoValidMove();
        } else if (actionId === 'bomb-blast') {
            this.triggerBombBlast();
        } else if (actionId === 'shuffle') {
            playWhoosh();
            this.initBoard(true);
        }
    }

    protected onReplay(): void {
        this._score = 0;
        this._displayedScore = 0;
        this._shownScore = 0;
        this._pendingBomb = false;
        this._scoreLabel.string = '0';
        this._comboLabel.string = 'READY';
        this._statusLabel.string = 'Click or drag 2 adjacent gems';
        playWhoosh();
        this.initBoard(true);
    }

    public onPointerDown(x: number, y: number): void {
        if (this._state !== 'idle') return;
        const c = Math.floor((x - (BOARD_X - HALF_BOARD)) / CELL);
        const r = Math.floor((y - (BOARD_Y - HALF_BOARD)) / CELL);
        if (r < 0 || r >= ROWS || c < 0 || c >= COLS) {
            this._selR = -1;
            this._selC = -1;
            this._selRing.active = false;
            return;
        }

        this._autoTimer = 2.6;
        this._dragStartX = x;
        this._dragStartY = y;
        this._dragging = true;

        if (this._selR >= 0 && Math.abs(this._selR - r) + Math.abs(this._selC - c) === 1) {
            const r0 = this._selR;
            const c0 = this._selC;
            this._selR = -1;
            this._selC = -1;
            this._selRing.active = false;
            this._dragging = false;
            this.trySwap(r0, c0, r, c);
            return;
        }

        this._selR = r;
        this._selC = c;
        this._selRing.setPosition(this.cellX(c), this.cellY(r), 0);
        this._selRing.active = true;
        tweenPunchScale(this._selRing, new Vec3(0.18, 0.18, 0), 0.18, 2);
        this.trackProxyOwner(this._selRing);
        playPop();
    }

    public onPointerMove(x: number, y: number, isDown: boolean): void {
        if (!isDown || !this._dragging || this._state !== 'idle' || this._selR < 0) return;
        const dx = x - this._dragStartX;
        const dy = y - this._dragStartY;
        const thresh = CELL * 0.35;
        if (Math.abs(dx) < thresh && Math.abs(dy) < thresh) return;

        let nr = this._selR;
        let nc = this._selC;
        if (Math.abs(dx) > Math.abs(dy)) nc += dx > 0 ? 1 : -1;
        else nr += dy > 0 ? 1 : -1;

        this._dragging = false;
        const r0 = this._selR;
        const c0 = this._selC;
        this._selR = -1;
        this._selC = -1;
        this._selRing.active = false;
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
            this.trySwap(r0, c0, nr, nc);
        }
    }

    public onPointerUp(_x: number, _y: number): void {
        this._dragging = false;
    }

    private playAutoValidMove(): void {
        if (this._state !== 'idle') return;
        const mv = this.findValidMove();
        if (mv) {
            this.trySwap(mv[0], mv[1], mv[2], mv[3]);
        } else {
            this.initBoard(true);
        }
    }

    private findValidMove(): [number, number, number, number] | null {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (c + 1 < COLS && this.wouldMatchAfterSwap(r, c, r, c + 1)) return [r, c, r, c + 1];
                if (r + 1 < ROWS && this.wouldMatchAfterSwap(r, c, r + 1, c)) return [r, c, r + 1, c];
            }
        }
        return null;
    }

    private wouldMatchAfterSwap(r1: number, c1: number, r2: number, c2: number): boolean {
        const a = this._grid[r1][c1];
        const b = this._grid[r2][c2];
        if (!a || !b || a.type === b.type) return false;
        this._grid[r1][c1] = b;
        this._grid[r2][c2] = a;
        const ok = this.collectMatches().length > 0;
        this._grid[r1][c1] = a;
        this._grid[r2][c2] = b;
        return ok;
    }

    private trySwap(r1: number, c1: number, r2: number, c2: number): void {
        const a = this._grid[r1][c1];
        const b = this._grid[r2][c2];
        if (!a || !b) return;
        this._state = 'swapping';
        this._combo = 0;
        const gen = this._boardGen;
        const dur = this.num('swapDuration');

        this._grid[r1][c1] = b;
        this._grid[r2][c2] = a;
        const p1 = new Vec3(this.cellX(c1), this.cellY(r1), 0);
        const p2 = new Vec3(this.cellX(c2), this.cellY(r2), 0);

        Tween.stopAllByTarget(a.node);
        Tween.stopAllByTarget(b.node);
        tween(a.node).to(dur, { position: p2 }, { easing: 'quadOut' }).start();
        tween(b.node).to(dur, { position: p1 }, { easing: 'quadOut' }).start();
        playFlip();

        this.delay(dur + 0.02, () => {
            if (!this.alive || gen !== this._boardGen) return;
            a.x = p2.x;
            a.y = p2.y;
            a.targetY = p2.y;
            b.x = p1.x;
            b.y = p1.y;
            b.targetY = p1.y;

            const matches = this.collectMatches();
            if (matches.length > 0) {
                this.resolveMatches(matches);
            } else {
                // Invalid move: rubber-band quay lại vị trí cũ
                this._grid[r1][c1] = a;
                this._grid[r2][c2] = b;
                Tween.stopAllByTarget(a.node);
                Tween.stopAllByTarget(b.node);
                tween(a.node).to(dur, { position: p1 }, { easing: 'backOut' }).start();
                tween(b.node).to(dur, { position: p2 }, { easing: 'backOut' }).start();
                playFlip();
                this.delay(dur + 0.02, () => {
                    if (!this.alive || gen !== this._boardGen) return;
                    a.x = p1.x;
                    a.y = p1.y;
                    a.targetY = p1.y;
                    b.x = p2.x;
                    b.y = p2.y;
                    b.targetY = p2.y;
                    this._state = 'idle';
                });
            }
        });
    }

    private collectMatches(): [number, number][] {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (this._grid[r][c]) this._grid[r][c]!.matched = false;
            }
        }
        // Horizontal runs
        for (let r = 0; r < ROWS; r++) {
            let run = 1;
            for (let c = 1; c <= COLS; c++) {
                const prev = this._grid[r][c - 1];
                const cur = c < COLS ? this._grid[r][c] : null;
                if (cur && prev && cur.type === prev.type) {
                    run++;
                } else {
                    if (run >= 3) {
                        for (let k = c - run; k < c; k++) this._grid[r][k]!.matched = true;
                    }
                    run = 1;
                }
            }
        }
        // Vertical runs
        for (let c = 0; c < COLS; c++) {
            let run = 1;
            for (let r = 1; r <= ROWS; r++) {
                const prev = this._grid[r - 1][c];
                const cur = r < ROWS ? this._grid[r][c] : null;
                if (cur && prev && cur.type === prev.type) {
                    run++;
                } else {
                    if (run >= 3) {
                        for (let k = r - run; k < r; k++) this._grid[k][c]!.matched = true;
                    }
                    run = 1;
                }
            }
        }
        const out: [number, number][] = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (this._grid[r][c]?.matched) out.push([r, c]);
            }
        }
        return out;
    }

    private resolveMatches(cells: [number, number][]): void {
        this._state = 'popping';
        const gen = this._boardGen;
        this._combo++;

        let sumX = 0;
        let sumY = 0;
        for (let i = 0; i < cells.length; i++) {
            const [r, c] = cells[i];
            const cell = this._grid[r][c];
            if (!cell) continue;
            sumX += cell.x;
            sumY += cell.y;
            this.spawnGemSparks(cell.x, cell.y, cell.type, 7);
            Tween.stopAllByTarget(cell.node);
            tween(cell.node)
                .to(0.08, { scale: new Vec3(1.24, 1.24, 1) }, { easing: 'quadOut' })
                .to(0.14, { scale: new Vec3(0.01, 0.01, 1) }, { easing: 'backIn' })
                .start();
        }

        const pts = cells.length * 40 * this._combo;
        // Số hiển thị cuộn liên tục trong onUpdate (damp) → combo nối tiếp không bị giật về mốc mới
        this._score += pts;
        this._comboLabel.string = this._combo > 1 ? `COMBO x${this._combo}!` : 'x1 MATCH';
        this._statusLabel.string = `+${pts} pts · ${cells.length} gems cleared`;
        tweenPunchScale(this._comboLabel.node, new Vec3(0.28, 0.28, 0), 0.28, 4);
        this.trackProxyOwner(this._comboLabel.node);

        const cx = sumX / cells.length;
        const cy = sumY / cells.length;
        this.spawnFloatingText(cx, cy, this._combo > 1 ? `+${pts} (x${this._combo})` : `+${pts}`);

        if (this._combo >= 2 || cells.length >= 4) {
            this.ctx.fx.addTrauma(Math.min(0.45, 0.14 + this._combo * 0.08));
            playCoin();
        } else {
            playPop();
        }

        this.delay(0.23, () => {
            if (!this.alive || gen !== this._boardGen) return;
            for (const [r, c] of cells) {
                const cell = this._grid[r][c];
                if (cell && cell.node.isValid) {
                    Tween.stopAllByTarget(cell.node);
                    cell.node.destroy();
                }
                this._grid[r][c] = null;
            }
            this.collapseAndRefill();
        });
    }

    private triggerBombBlast(): void {
        if (this._state !== 'idle') {
            this._pendingBomb = true;
            this._statusLabel.string = 'Bomb queued — detonates when the board settles';
            return;
        }
        this._pendingBomb = false;
        this._combo = 0;
        this._autoTimer = 2.6;
        const cr = 2 + Math.floor(Math.random() * 2);
        const cc = 2 + Math.floor(Math.random() * 2);
        const victims: [number, number][] = [];
        for (let r = Math.max(0, cr - 1); r <= Math.min(ROWS - 1, cr + 1); r++) {
            for (let c = Math.max(0, cc - 1); c <= Math.min(COLS - 1, cc + 1); c++) {
                if (this._grid[r][c]) victims.push([r, c]);
            }
        }
        // Expanding golden wave sprite
        const ring = makeNode('BombRing', this._visualLayer, this.cellX(cc), this.cellY(cr));
        ring.addComponent(UITransform).setContentSize(96, 96);
        const sp = ring.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.spriteFrame = this._atlas!.get('ring_wave');
        ring.setScale(0.3, 0.3, 1);
        tween(ring)
            .to(0.32, { scale: new Vec3(2.8, 2.8, 1) }, { easing: 'cubicOut' })
            .call(() => {
                if (ring.isValid) ring.destroy();
            })
            .start();

        this.ctx.fx.addTrauma(0.5);
        this.ctx.fx.zoomPunch(14);
        playImpact();
        this.resolveMatches(victims);
    }

    private collapseAndRefill(): void {
        this._state = 'falling';
        for (let c = 0; c < COLS; c++) {
            let writeR = 0;
            for (let r = 0; r < ROWS; r++) {
                const cell = this._grid[r][c];
                if (cell) {
                    if (r !== writeR) {
                        this._grid[writeR][c] = cell;
                        this._grid[r][c] = null;
                        cell.targetY = this.cellY(writeR);
                        cell.falling = true;
                        cell.vy = -80;
                    }
                    writeR++;
                }
            }
            // Spawn gem mới phía trên bảng
            let spawnIdx = 0;
            while (writeR < ROWS) {
                const t = Math.floor(Math.random() * GEM_TYPES);
                const startY = BOARD_Y + HALF_BOARD + 48 + spawnIdx * CELL;
                const cell = this.createGemCell(writeR, c, t, startY);
                cell.targetY = this.cellY(writeR);
                cell.falling = true;
                cell.vy = -120;
                this._grid[writeR][c] = cell;
                writeR++;
                spawnIdx++;
            }
        }
    }

    private spawnGemSparks(x: number, y: number, gemType: number, count: number): void {
        const hex = GEM_COLORS[gemType % GEM_COLORS.length].replace('#', '');
        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);
        const frame = this._atlas!.get('spark');

        for (let i = 0; i < count; i++) {
            let n = this._sparkPool.get();
            if (!n) {
                n = makeNode('Spark', this._visualLayer);
                n.addComponent(UITransform).setContentSize(26, 26);
                const sp = n.addComponent(Sprite);
                sp.sizeMode = Sprite.SizeMode.CUSTOM;
                sp.spriteFrame = frame;
            } else {
                n.setParent(this._visualLayer);
                n.active = true;
            }
            n.setPosition(x, y, 0);
            n.setScale(1, 1, 1);
            const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
            const spd = 110 + Math.random() * 190;
            this._sparks.push({
                node: n,
                sprite: n.getComponent(Sprite)!,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd + 55,
                life: 0.42 + Math.random() * 0.16,
                maxLife: 0.58,
                r,
                g,
                b,
            });
        }
    }

    private spawnFloatingText(x: number, y: number, text: string): void {
        let n = this._floatPool.get();
        if (!n) {
            const lbl = makeLabel(this._labelLayer, text, 20, PALETTE.yellow, x, y, { bold: true, dynamic: true });
            n = lbl.node;
        } else {
            n.setParent(this._labelLayer);
            n.active = true;
            n.getComponent(Label)!.string = text;
        }
        n.setPosition(x, y, 0);
        n.setScale(0.5, 0.5, 1);
        Tween.stopAllByTarget(n);
        tween(n)
            .to(0.14, { scale: new Vec3(1.1, 1.1, 1) }, { easing: 'backOut' })
            .to(0.45, { position: new Vec3(x, y + 48, 0), scale: new Vec3(0.9, 0.9, 1) }, { easing: 'cubicOut' })
            .call(() => {
                if (n!.isValid) {
                    n!.active = false;
                    this._floatPool.put(n!);
                }
            })
            .start();
    }

    protected onUpdate(dt: number): void {
        // 0. Score cuộn mượt (FPS-independent) + bomb đang chờ
        if (this._displayedScore !== this._score) {
            this._displayedScore = damp(this._displayedScore, this._score, 9, dt);
            if (Math.abs(this._score - this._displayedScore) < 0.5) this._displayedScore = this._score;
            const shown = Math.round(this._displayedScore);
            if (shown !== this._shownScore) {
                this._shownScore = shown;
                this._scoreLabel.string = shown.toLocaleString();
            }
        }
        if (this._pendingBomb && this._state === 'idle') this.triggerBombBlast();

        // 1. Gravity drop & landing squash
        if (this._state === 'falling') {
            const grav = this.num('dropGravity');
            const sq = this.num('squash');
            let anyFalling = false;
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    const cell = this._grid[r][c];
                    if (!cell || !cell.falling) continue;
                    anyFalling = true;
                    cell.vy -= grav * dt;
                    cell.y += cell.vy * dt;
                    if (cell.y <= cell.targetY) {
                        cell.y = cell.targetY;
                        cell.vy = 0;
                        cell.falling = false;
                        cell.node.setPosition(cell.x, cell.y, 0);
                        if (sq > 0.01) {
                            Tween.stopAllByTarget(cell.node);
                            cell.node.setScale(1 + sq, 1 - sq, 1);
                            this._landSquash.set(1 - sq * 0.35, 1 + sq * 0.35, 1);
                            tween(cell.node)
                                .to(0.11, { scale: this._landSquash }, { easing: 'quadOut' })
                                .to(0.14, { scale: Vec3.ONE }, { easing: 'backOut' })
                                .start();
                        }
                    } else {
                        cell.node.setPosition(cell.x, cell.y, 0);
                    }
                }
            }
            if (!anyFalling) {
                const cascadeMatches = this.collectMatches();
                if (cascadeMatches.length > 0) {
                    this.resolveMatches(cascadeMatches);
                } else {
                    this._state = 'idle';
                    if (!this.findValidMove()) {
                        this._statusLabel.string = 'No moves left → Auto Shuffle!';
                        this.initBoard(true);
                    }
                }
            }
        }

        // 2. Pooled Sparks (Zero-GC update)
        for (let i = this._sparks.length - 1; i >= 0; i--) {
            const spk = this._sparks[i];
            spk.life -= dt;
            if (spk.life <= 0) {
                spk.node.active = false;
                this._sparkPool.put(spk.node);
                this._sparks.splice(i, 1);
                continue;
            }
            spk.vy -= 420 * dt;
            const p = spk.node.position;
            spk.node.setPosition(p.x + spk.vx * dt, p.y + spk.vy * dt, 0);
            const k = math.clamp01(spk.life / spk.maxLife);
            spk.node.setScale(k, k, 1);
            this._tmpColor.set(spk.r, spk.g, spk.b, Math.round(255 * k));
            spk.sprite.color = this._tmpColor;
        }

        // 3. Auto Showcase
        if (this._state === 'idle' && this.bool('autoPlay')) {
            this._autoTimer -= dt;
            if (this._autoTimer <= 0) {
                this._autoTimer = 1.6;
                this.playAutoValidMove();
            }
        }
    }

    public getCodeSnippet(): string {
        return [
            `// ${this.meta.title} — Cocos Creator 3.7.3 (Cascade + Squash & Stretch)`,
            `import { tween, Vec3 } from 'cc';`,
            ``,
            `const dropGravity = ${fmtValue(this.num('dropGravity'))};`,
            `const swapDuration = ${fmtValue(this.num('swapDuration'))};`,
            `const squash = ${fmtValue(this.num('squash'))};`,
            ``,
            `// Rơi trọng lực theo cột + squash & stretch khi tiếp đất`,
            `cell.vy -= dropGravity * dt;`,
            `cell.y += cell.vy * dt;`,
            `if (cell.y <= cell.targetY) {`,
            `    cell.y = cell.targetY;`,
            `    cell.node.setPosition(cell.x, cell.y, 0);`,
            `    cell.node.setScale(1 + squash, 1 - squash, 1);`,
            `    tween(cell.node)`,
            `        .to(0.11, { scale: new Vec3(1 - squash * 0.35, 1 + squash * 0.35, 1) }, { easing: 'quadOut' })`,
            `        .to(0.14, { scale: Vec3.ONE }, { easing: 'backOut' })`,
            `        .start();`,
            `}`,
        ].join('\n');
    }

    protected onExit(): void {
        this._sparks.length = 0;
        this._grid = [];
        this._atlas?.destroy();
        this._atlas = null;
    }
}
