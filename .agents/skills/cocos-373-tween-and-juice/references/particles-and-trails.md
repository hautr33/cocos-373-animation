# Particles, Ghost Trails & Ribbon Streaks (Cocos Creator 3.7.3)

Các giải pháp tạo vệt chuyển động và bùng nổ hạt tối ưu bộ nhớ (dùng `NodePool`, tránh rò rỉ tween, tối ưu Draw Call) trên Cocos Creator 3.7.3.

---

## 1. `GhostTrail2D` (Tàn Ảnh Nhân Vật Dùng `NodePool` — Đã Vá Lỗi Trùng Tween)

Sửa triệt để các lỗi thường gặp khi dùng lại Node từ Pool: dừng tween cũ trên `UIOpacity`, sao chép màu an toàn (không gán chung reference `Color`), và tự hủy mọi node con đang bay khi `onDestroy()`.

```ts
import { _decorator, Color, Component, Node, NodePool, Sprite, Tween, tween, UIOpacity } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('GhostTrail2D')
export class GhostTrail2D extends Component {
    @property(Sprite) targetSprite: Sprite | null = null;
    @property(Node) trailContainer: Node | null = null;
    @property spawnInterval = 0.035;
    @property fadeDuration = 0.24;
    @property(Color) tintColor = new Color(100, 200, 255, 180);

    private _pool = new NodePool();
    private _activeGhosts = new Set<Node>();
    private _timer = 0;
    private _active = false;

    public setTrailActive(active: boolean) {
        this._active = active;
        this._timer = 0;
    }

    update(dt: number) {
        if (!this._active || !this.targetSprite || !this.trailContainer) return;
        this._timer += dt;
        if (this._timer >= this.spawnInterval) {
            this._timer = 0;
            this.spawnGhost();
        }
    }

    private spawnGhost() {
        let ghost = this._pool.get();
        if (!ghost) {
            ghost = new Node('Ghost');
            ghost.addComponent(Sprite);
            ghost.addComponent(UIOpacity);
        }

        const sp = ghost.getComponent(Sprite)!;
        const op = ghost.getComponent(UIOpacity)!;
        Tween.stopAllByTarget(op);

        sp.spriteFrame = this.targetSprite!.spriteFrame;
        sp.color = new Color(this.tintColor.r, this.tintColor.g, this.tintColor.b, 255);
        op.opacity = this.tintColor.a;

        ghost.setParent(this.trailContainer!);
        ghost.setWorldPosition(this.node.worldPosition);
        ghost.setWorldScale(this.node.worldScale);
        ghost.setWorldRotation(this.node.worldRotation);
        this._activeGhosts.add(ghost);

        tween(op)
            .to(this.fadeDuration, { opacity: 0 }, { easing: 'quadOut' })
            .call(() => {
                this._activeGhosts.delete(ghost!);
                if (ghost && ghost.isValid) {
                    ghost.removeFromParent();
                    this._pool.put(ghost);
                }
            })
            .start();
    }

    onDestroy() {
        this._activeGhosts.forEach((ghost) => {
            if (ghost.isValid) {
                const op = ghost.getComponent(UIOpacity);
                if (op) Tween.stopAllByTarget(op);
                ghost.destroy();
            }
        });
        this._activeGhosts.clear();
        this._pool.clear();
    }
}
```

---

## 2. `MotionStreak` 2D & Reset Khi Dịch Chuyển Tức Thời

`MotionStreak` có sẵn trong Cocos Creator 3.7.3 để kéo dải lụa theo sau kiếm, mũi tên hoặc nhân vật.
- **Lưu ý quan trọng**: Khi nhân vật dịch chuyển tức thời (teleport / respawn), **phải** gọi `streak.reset()` trước khi gán vị trí mới, nếu không vệt kéo sẽ vạch một đường thẳng dài ngang màn hình.

```ts
import { _decorator, Component, MotionStreak, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('MotionStreakHelper')
export class MotionStreakHelper extends Component {
    @property(MotionStreak) streak: MotionStreak | null = null;

    public teleportSafely(newWorldPos: Vec3) {
        if (this.streak) {
            this.streak.reset();
        }
        this.node.setWorldPosition(newWorldPos);
    }
}
```

---

## 3. `ParticleSystem2D` Runtime Control & Pooling Pattern

Thay vì tạo/hủy `Prefab` chứa `ParticleSystem2D` mỗi lần đánh trúng địch, dùng `NodePool` + `resetSystem()` để tái sử dụng tức thì:

```ts
import { _decorator, Component, instantiate, Node, NodePool, ParticleSystem2D, Prefab, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('PooledParticle2DManager')
export class PooledParticle2DManager extends Component {
    @property(Prefab) hitParticlePrefab: Prefab = null!;
    @property(Node) vfxRoot: Node = null!;
    @property autoRecycleDelay = 0.8;

    private _pool = new NodePool();

    public playAt(worldPos: Vec3) {
        if (!this.hitParticlePrefab || !this.vfxRoot) return;
        const node = this._pool.get() || instantiate(this.hitParticlePrefab);
        node.setParent(this.vfxRoot);
        node.setWorldPosition(worldPos);

        const ps = node.getComponent(ParticleSystem2D);
        if (ps) {
            ps.resetSystem();
        }

        this.scheduleOnce(() => {
            if (!node.isValid) return;
            ps?.stopSystem();
            node.removeFromParent();
            this._pool.put(node);
        }, this.autoRecycleDelay);
    }

    onDestroy() {
        this.unscheduleAllCallbacks();
        this._pool.clear();
    }
}
```

---

## 4. `PooledBurstVFX` (Tia Lửa / Pháo Giấy UI Siêu Nhẹ Không Tạo Tween Rác)

Thay vì tạo hàng chục `tween()` cho 20–40 mảnh pháo giấy hoặc tia lửa va chạm, một manager duy nhất cập nhật mảng hạt trong `update(dt)` giúp kiểm soát **100% không tạo rác GC** và **tự động gom batch 1 Draw Call** nếu dùng chung một SpriteFrame/Atlas.

```ts
import { _decorator, Color, Component, Node, NodePool, Sprite, SpriteFrame, UIOpacity, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

interface BurstParticle {
    node: Node;
    opacity: UIOpacity;
    vx: number;
    vy: number;
    rotSpeed: number;
    life: number;
    maxLife: number;
    gravity: number;
}

@ccclass('PooledBurstVFX')
export class PooledBurstVFX extends Component {
    @property(SpriteFrame) particleFrame: SpriteFrame = null!;
    @property(Node) container: Node = null!;

    private _pool = new NodePool();
    private _active: BurstParticle[] = [];
    private _tmpPos = new Vec3();

    public emitBurst(
        localPos: Vec3,
        count = 16,
        speedMin = 180,
        speedMax = 420,
        gravity = -720,
        colors: Color[] = [new Color(255, 220, 80, 255), new Color(255, 110, 80, 255)]
    ) {
        if (!this.particleFrame || !this.container) return;

        for (let i = 0; i < count; i++) {
            let node = this._pool.get();
            if (!node) {
                node = new Node('BurstSpark');
                const sp = node.addComponent(Sprite);
                sp.spriteFrame = this.particleFrame;
                node.addComponent(UIOpacity);
            }

            const sp = node.getComponent(Sprite)!;
            const op = node.getComponent(UIOpacity)!;
            const col = colors[i % colors.length];
            sp.color = col;
            op.opacity = 255;

            node.setParent(this.container);
            node.setPosition(localPos);
            const scale = 0.6 + Math.random() * 0.7;
            node.setScale(scale, scale, 1);

            const angle = Math.random() * Math.PI * 2;
            const speed = speedMin + Math.random() * (speedMax - speedMin);

            this._active.push({
                node,
                opacity: op,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed + 120,
                rotSpeed: (Math.random() * 2 - 1) * 540,
                life: 0,
                maxLife: 0.35 + Math.random() * 0.3,
                gravity,
            });
        }
    }

    update(dt: number) {
        if (this._active.length === 0) return;
        const clampedDt = Math.min(dt, 0.05);

        for (let i = this._active.length - 1; i >= 0; i--) {
            const p = this._active[i];
            p.life += clampedDt;
            if (p.life >= p.maxLife || !p.node.isValid) {
                if (p.node.isValid) {
                    p.node.removeFromParent();
                    this._pool.put(p.node);
                }
                this._active.splice(i, 1);
                continue;
            }

            p.vy += p.gravity * clampedDt;
            const pos = p.node.position;
            this._tmpPos.set(pos.x + p.vx * clampedDt, pos.y + p.vy * clampedDt, pos.z);
            p.node.setPosition(this._tmpPos);
            p.node.angle += p.rotSpeed * clampedDt;

            const t = p.life / p.maxLife;
            p.opacity.opacity = Math.round(255 * (1 - t * t));
        }
    }

    onDestroy() {
        for (const p of this._active) {
            if (p.node.isValid) p.node.destroy();
        }
        this._active.length = 0;
        this._pool.clear();
    }
}
```
