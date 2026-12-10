# Programmatic AnimationClip, SkeletalAnimation & Marionette (Cocos Creator 3.7.3)

---

## 1. Tạo `AnimationClip` Bằng Code (`VectorTrack`, `RealTrack`, `ObjectTrack`)

Hữu ích khi tạo hiệu ứng từ dữ liệu JSON/config hoặc sinh hàng loạt clip chuyển động mà không cần mở Animation Editor.

```ts
import { _decorator, Animation, AnimationClip, animation, Component, SpriteFrame, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('ProgrammaticClipBuilder')
export class ProgrammaticClipBuilder extends Component {
    @property([SpriteFrame]) spriteFrames: SpriteFrame[] = [];

    start() {
        const anim = this.getComponent(Animation) || this.addComponent(Animation);

        // 1. Tạo clip chuỗi hình SpriteFrame nhanh
        if (this.spriteFrames.length > 0) {
            const frameClip = AnimationClip.createWithSpriteFrames(this.spriteFrames, 12);
            frameClip.name = 'idle_frames';
            frameClip.wrapMode = AnimationClip.WrapMode.Loop;
            anim.addClip(frameClip);
        }

        // 2. Tạo clip đa track phức hợp (Position + Scale + Custom Property)
        const clip = new AnimationClip();
        clip.name = 'code_bob_and_pulse';
        clip.duration = 1.2;
        clip.wrapMode = AnimationClip.WrapMode.Loop;

        // VectorTrack cho position (Vec3 -> 3 kênh x, y, z)
        const posTrack = new animation.VectorTrack();
        posTrack.componentsCount = 3;
        posTrack.path = new animation.TrackPath().toProperty('position');
        const [px, py, pz] = posTrack.channels();
        px.curve.assignSorted([[0, { value: 0 }], [0.6, { value: 0 }], [1.2, { value: 0 }]]);
        py.curve.assignSorted([[0, { value: 0 }], [0.6, { value: 24 }], [1.2, { value: 0 }]]);
        pz.curve.assignSorted([[0, { value: 0 }], [0.6, { value: 0 }], [1.2, { value: 0 }]]);
        clip.addTrack(posTrack);

        // RealTrack cho một thuộc tính số trên Component khác (VD: UIOpacity.opacity)
        const opacityTrack = new animation.RealTrack();
        opacityTrack.path = new animation.TrackPath()
            .toComponent('cc.UIOpacity')
            .toProperty('opacity');
        opacityTrack.channel().curve.assignSorted([
            [0, { value: 180 }],
            [0.6, { value: 255 }],
            [1.2, { value: 180 }],
        ]);
        clip.addTrack(opacityTrack);

        // Gắn sự kiện Animation Event tại giây 0.6
        clip.events = [
            { frame: 0.6, func: 'onPeakReached', params: ['bob_peak'] },
        ];

        anim.addClip(clip);
        anim.play('code_bob_and_pulse');
    }

    public onPeakReached(tag: string) {
        // Được gọi tự động bởi AnimationClip event
        void tag;
    }
}
```

### Chú ý về `ObjectTrack`:
Dùng cho dữ liệu rời rạc (như đổi `SpriteFrame` ở mốc thời gian bất kỳ không đều nhau):
```ts
const objTrack = new animation.ObjectTrack();
objTrack.path = new animation.TrackPath().toComponent('cc.Sprite').toProperty('spriteFrame');
objTrack.channel().curve.assignSorted([
    [0.0, { value: frameA }],
    [0.12, { value: frameB }],
    [0.45, { value: frameC }],
]);
```

---

## 2. Điều Khiển `Animation` & `AnimationState` Lúc Chạy

```ts
import { _decorator, Animation, AnimationClip, AnimationState, Component } from 'cc';
const { ccclass } = _decorator;

@ccclass('ClipStateController')
export class ClipStateController extends Component {
    private _anim: Animation | null = null;

    onLoad() {
        this._anim = this.getComponent(Animation);
        this._anim?.on(Animation.EventType.FINISHED, this.onClipFinished, this);
    }

    public playAction(clipName: string, speed = 1.0, crossFadeTime = 0.15) {
        if (!this._anim) return;
        const state: AnimationState | null = this._anim.getState(clipName);
        if (state) {
            state.speed = speed;
        }
        if (crossFadeTime > 0) {
            this._anim.crossFade(clipName, crossFadeTime);
        } else {
            this._anim.play(clipName);
        }
    }

    public setClipLoopMode(clipName: string, mode: AnimationClip.WrapMode) {
        const state = this._anim?.getState(clipName);
        if (state) state.wrapMode = mode;
    }

    private onClipFinished(type: Animation.EventType, state: AnimationState) {
        void type;
        if (state.name === 'attack') {
            this._anim?.crossFade('idle', 0.12);
        }
    }

    onDestroy() {
        this._anim?.off(Animation.EventType.FINISHED, this.onClipFinished, this);
    }
}
```

---

## 3. 3D `SkeletalAnimation` (`useBakedAnimation` & `sockets`)

Trên Cocos Creator 3.7.3, component `SkeletalAnimation` kế thừa từ `Animation` nhưng bổ sung hai tối ưu quan trọng cho 3D:
- **`useBakedAnimation = true`** (Pre-baked GPU Skinning): Chuyển toàn bộ ma trận xương vào texture để GPU Instancing vẽ hàng trăm nhân vật 3D cùng lúc với Draw Call cực thấp. Nhược điểm: không gắn code chỉnh xương thủ công hay `crossFade` mượt giữa chừng tốt bằng chế độ thời gian thực.
- **`useBakedAnimation = false`**: Tính xương CPU mỗi frame; dùng cho nhân vật chính cần `crossFade` mượt, tách lớp hoặc gắn vũ khí chính xác qua `sockets`.

```ts
import { _decorator, Component, Node, SkeletalAnimation } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('Skeletal3DHelper')
export class Skeletal3DHelper extends Component {
    @property(SkeletalAnimation) skelAnim: SkeletalAnimation = null!;
    @property(Node) weaponNode: Node | null = null;

    public attachWeaponToBone(bonePath: string) {
        if (!this.skelAnim || !this.weaponNode) return;
        const socket = new SkeletalAnimation.Socket(bonePath, this.weaponNode);
        this.skelAnim.sockets.push(socket);
        this.skelAnim.rebuildSocketAnimations();
    }
}
```

---

## 4. Marionette `animation.AnimationController` (State Machine & Blend Tree)

Marionette là hệ thống máy trạng thái (`.animgraph`) của Cocos 3.7.x (tương đương Unity `Animator`):
- **Lưu ý 3.7.3**: Không đặt `AnimationController` trên cùng Node đang có `Animation` hoặc `SkeletalAnimation`.
- Hỗ trợ biến `Float`, `Integer`, `Boolean`, `Trigger` và các **1D / 2D Blend Tree** (trộn Idle → Walk → Run theo `speed`).

```ts
import { _decorator, animation, Component } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('MarionetteCharacterDriver')
export class MarionetteCharacterDriver extends Component {
    @property(animation.AnimationController) controller: animation.AnimationController = null!;

    public updateMovement(speed: number, isGrounded: boolean) {
        if (!this.controller) return;
        this.controller.setValue('speed', speed);
        this.controller.setValue('isGrounded', isGrounded);
    }

    public triggerAttack() {
        // Trigger tự động reset sau khi chuyển state trong Animation Graph
        this.controller?.setValue('attackTrigger', true);
    }
}
```
