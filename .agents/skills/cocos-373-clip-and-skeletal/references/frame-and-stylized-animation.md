# Frame-by-Frame Animator, Stepped "On Twos" & Smear Frame (Cocos Creator 3.7.3)

---

## 1. `SpriteFrameAnimator` (Nhẹ Hơn `AnimationClip`, Hỗ Trợ Thời Lượng Từng Frame & Event)

`AnimationClip.createWithSpriteFrames()` cố định FPS đều cho mọi frame. Với hoạt ảnh chiến đấu (vung kiếm nhanh 0.04s rồi giữ tư thế kết thúc 0.18s), dùng component nhẹ tự quản lý `SpriteFrame` giúp chỉnh nhịp chuẩn xác và pause/resume sạch sẽ.

```ts
import { _decorator, CCInteger, Component, Sprite, SpriteFrame } from 'cc';
const { ccclass, property } = _decorator;

export enum FramePlayMode {
    Once = 0,
    Loop = 1,
    PingPong = 2,
}

@ccclass('SpriteFrameData')
export class SpriteFrameData {
    @property(SpriteFrame) frame: SpriteFrame | null = null;
    @property duration = 0.08;
    @property eventTag = '';
}

@ccclass('SpriteFrameAnimator')
export class SpriteFrameAnimator extends Component {
    @property(Sprite) targetSprite: Sprite | null = null;
    @property([SpriteFrameData]) frames: SpriteFrameData[] = [];
    @property({ type: CCInteger }) playMode: FramePlayMode = FramePlayMode.Loop;
    @property playOnStart = true;

    private _index = 0;
    private _dir = 1;
    private _timer = 0;
    private _playing = false;
    private _paused = false;
    private _onEvent?: (tag: string, index: number) => void;
    private _onComplete?: () => void;

    onLoad() {
        if (!this.targetSprite) {
            this.targetSprite = this.getComponent(Sprite);
        }
    }

    start() {
        if (this.playOnStart && this.frames.length > 0) {
            this.play();
        }
    }

    public play(
        fromIndex = 0,
        onEvent?: (tag: string, index: number) => void,
        onComplete?: () => void
    ) {
        if (this.frames.length === 0) return;
        this._index = Math.max(0, Math.min(this.frames.length - 1, fromIndex));
        this._dir = 1;
        this._timer = 0;
        this._playing = true;
        this._paused = false;
        this._onEvent = onEvent;
        this._onComplete = onComplete;
        this.applyCurrentFrame();
    }

    public setPaused(paused: boolean) {
        this._paused = paused;
    }

    update(dt: number) {
        if (!this._playing || this._paused || this.frames.length === 0) return;
        this._timer += dt;
        const curDuration = Math.max(0.01, this.frames[this._index].duration);
        if (this._timer < curDuration) return;

        this._timer -= curDuration;
        this.advanceFrame();
    }

    private advanceFrame() {
        const last = this.frames.length - 1;
        if (this.playMode === FramePlayMode.Loop) {
            this._index = (this._index + 1) % this.frames.length;
        } else if (this.playMode === FramePlayMode.PingPong) {
            if (this._index >= last) this._dir = -1;
            else if (this._index <= 0) this._dir = 1;
            this._index += this._dir;
        } else {
            if (this._index >= last) {
                this._playing = false;
                this._onComplete?.();
                return;
            }
            this._index++;
        }
        this.applyCurrentFrame();
    }

    private applyCurrentFrame() {
        const data = this.frames[this._index];
        if (this.targetSprite && data.frame) {
            this.targetSprite.spriteFrame = data.frame;
        }
        if (data.eventTag) {
            this._onEvent?.(data.eventTag, this._index);
        }
    }
}
```

---

## 2. Stepped Animation ("On Twos" — 12fps / 15fps Stylized Feel)

Kỹ thuật từ *Spider-Verse* và *Guilty Gear*: nhân vật chỉ nhảy khung ở tốc độ 12–15 FPS (tạo cảm giác vẽ tay sắc bén, giàu cá tính) trong khi chuyển động vật lý, Camera và Particle vẫn chạy mượt 60 FPS!

```ts
import { _decorator, Animation, Component, sp } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('SteppedStyleController')
export class SteppedStyleController extends Component {
    @property(Animation) anim: Animation | null = null;
    @property(sp.Skeleton) spine: sp.Skeleton | null = null;
    @property targetFps = 12;

    private _acc = 0;

    onEnable() {
        // Đóng băng tốc độ tự chạy của Spine/Animation để tự bước bằng tay theo stepFps
        if (this.spine) {
            this.spine.timeScale = 0;
        }
        if (this.anim) {
            this.anim.pause();
        }
    }

    update(dt: number) {
        const step = 1 / Math.max(1, this.targetFps);
        this._acc += dt;
        if (this._acc < step) return;

        // Nhảy cóc đúng một hoặc nhiều bước cố định
        const steps = Math.floor(this._acc / step);
        const jumpTime = steps * step;
        this._acc -= jumpTime;

        if (this.spine && this.spine.skeleton) {
            const entry = this.spine.getCurrent(0);
            if (entry) {
                entry.trackTime += jumpTime;
                this.spine.getState()?.apply(this.spine.skeleton);
                this.spine.skeleton.updateWorldTransform();
            }
        }
        if (this.anim && this.anim.defaultClip) {
            const state = this.anim.getState(this.anim.defaultClip.name);
            if (state) {
                state.setTime(state.time + jumpTime);
                state.sample();
            }
        }
    }
}
```

---

## 3. Smear Frame & Hit Silhouette (Tăng Lực Vung Kiếm Trong 1–2 Frame)

Khi nhân vật vung vũ khí quá nhanh, thay vì chỉ xoay góc, hãy bật một **Smear Frame** (sprite hình vệt lưỡi liềm) trong đúng `0.03s–0.05s` đồng thời ẩn hoặc kéo giãn vũ khí gốc.

```ts
import { Node, Sprite, SpriteFrame } from 'cc';

export function playSmearSwing(
    weaponNode: Node,
    smearNode: Node,
    smearFrame: SpriteFrame,
    durationMs = 45
): void {
    if (!weaponNode.isValid || !smearNode.isValid) return;
    const smearSprite = smearNode.getComponent(Sprite);
    if (smearSprite) smearSprite.spriteFrame = smearFrame;

    weaponNode.active = false;
    smearNode.active = true;

    setTimeout(() => {
        if (weaponNode.isValid) weaponNode.active = true;
        if (smearNode.isValid) smearNode.active = false;
    }, durationMs);
}
```
