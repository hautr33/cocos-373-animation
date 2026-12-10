# Spine (`sp.Skeleton`) & DragonBones (`dragonBones.ArmatureDisplay`) (Cocos Creator 3.7.3)

---

## 1. So Sánh `AnimationCacheMode` Trên Spine (`sp.Skeleton.AnimationCacheMode`)

| Chế độ | Cơ chế | Ưu điểm | Hạn chế | Khi nào dùng |
| :--- | :--- | :--- | :--- | :--- |
| **`REALTIME`** | Tính toán xương CPU mỗi frame qua Spine Runtime | Hỗ trợ đầy đủ `setMix`, multi-track, `findBone` + `updateWorldTransform`, chỉnh góc xương ngắm bắn, event chuẩn | Tốn CPU & khó batch nhiều instance giống nhau | Nhân vật chính, Boss, nhân vật có nhiều skin/trang bị |
| **`PRIVATE_CACHE`** | Bake khung hình riêng cho từng instance | Nhanh hơn `REALTIME` khi ít đổi anim | Tốn RAM hơn `SHARED_CACHE`; không chỉnh xương runtime | Quái vừa phải, ít trạng thái |
| **`SHARED_CACHE`** | Dùng chung buffer bake cho mọi instance cùng `SkeletonData` | Cực nhẹ CPU, giảm mạnh chi phí cho bầy đàn | Không hỗ trợ `setMix`, multi-track, hoặc đọc/sửa xương runtime | Đàn quái đông (50–200+ con), VFX nền bằng Spine |

---

## 2. `sp.Skeleton` Thực Chiến: Multi-Track, `setMix`, Events & Bone Aim Override

```ts
import { _decorator, Component, Node, sp, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('SpineCombatController')
export class SpineCombatController extends Component {
    @property(sp.Skeleton) spine: sp.Skeleton = null!;
    @property(Node) aimTarget: Node | null = null;
    @property aimBoneName = 'arm_upper';

    private _aimBone: sp.spine.Bone | null = null;

    onLoad() {
        if (!this.spine) return;

        // 1. Thiết lập thời gian trộn mượt giữa các animation (yêu cầu REALTIME)
        this.spine.setMix('idle', 'run', 0.15);
        this.spine.setMix('run', 'idle', 0.2);
        this.spine.setMix('idle', 'attack', 0.08);

        // 2. Lắng nghe sự kiện từ Spine (VD: frame chém trúng đòn)
        this.spine.setEventListener((entry, event) => {
            if (event.data.name === 'hit_frame') {
                this.onMeleeHitFrame();
            }
            void entry;
        });

        this.spine.setCompleteListener((entry) => {
            if (entry.trackIndex === 1) {
                // Xóa track phụ (như chớp mặt hoặc vung tay) sau khi chạy xong 1 lần
                this.spine.clearTrack(1);
            }
        });
    }

    public playLocomotion(isMoving: boolean) {
        const targetAnim = isMoving ? 'run' : 'idle';
        const current = this.spine.getCurrent(0);
        if (!current || current.animation?.name !== targetAnim) {
            this.spine.setAnimation(0, targetAnim, true);
        }
    }

    /** Chạy animation tầng trên (Track 1) chồng lên Track 0 (chạy mà vẫn bắn/vung kiếm) */
    public playUpperBodyAttack(speedScale = 1.15) {
        const entry = this.spine.setAnimation(1, 'shoot_upper', false);
        if (entry) {
            entry.timeScale = speedScale;
            entry.mixDuration = 0.08;
        }
    }

    /** Đổi skin hoặc gắn phụ kiện từ code */
    public changeSkin(skinName: string) {
        this.spine.setSkin(skinName);
        this.spine.setSlotsToSetupPose();
    }

    /**
     * Override góc xoay của xương theo mục tiêu ngắm (yêu cầu AnimationCacheMode.REALTIME).
     * Gọi updateWorldTransform() sau khi sửa rotation để xương con cập nhật theo.
     */
    lateUpdate() {
        if (!this.aimTarget || !this.spine || this.spine.defaultCacheMode !== sp.Skeleton.AnimationCacheMode.REALTIME) {
            return;
        }
        const skeleton = this.spine.skeleton;
        if (!skeleton) return;

        if (!this._aimBone) {
            this._aimBone = skeleton.findBone(this.aimBoneName);
        }
        if (!this._aimBone) return;

        const targetLocal = new Vec3();
        this.node.inverseTransformPoint(targetLocal, this.aimTarget.worldPosition);
        const dx = targetLocal.x - this._aimBone.worldX;
        const dy = targetLocal.y - this._aimBone.worldY;
        this._aimBone.rotation = (Math.atan2(dy, dx) * 180) / Math.PI;
        skeleton.updateWorldTransform();
    }

    private onMeleeHitFrame() {
        // Kích hoạt Hit-Stop + Camera Shake + Hitbox đúng frame đánh
    }
}
```

### Gắn Node Cocos Vào Xương Spine Bằng `sp.SpineSocket`:
```ts
// Giúp gắn Particle hoặc Thanh máu theo đầu nhân vật không cần tính tọa độ tay
const socket = new sp.SpineSocket('root/torso/head', this.hatOrVfxNode);
this.spine.sockets.push(socket);
this.spine.sockets = this.spine.sockets; // Trigger setter đồng bộ socket trong 3.7.3
```

---

## 3. DragonBones (`dragonBones.ArmatureDisplay`)

```ts
import { _decorator, Component, dragonBones } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('DragonBonesHelper')
export class DragonBonesHelper extends Component {
    @property(dragonBones.ArmatureDisplay) display: dragonBones.ArmatureDisplay = null!;

    onLoad() {
        if (!this.display) return;
        this.display.on(dragonBones.EventObject.COMPLETE, this.onComplete, this);
        this.display.on(dragonBones.EventObject.FRAME_EVENT, this.onFrameEvent, this);
    }

    /** playTimes: 0 = lặp vô hạn, 1 = chạy 1 lần, -1 = theo config gốc */
    public play(animName: string, playTimes = 0, fadeTime = 0.2) {
        if (!this.display) return;
        const armature = this.display.armature();
        if (armature && fadeTime > 0) {
            // Yêu cầu Animation Cache Mode là REALTIME
            armature.animation.fadeIn(animName, fadeTime, playTimes);
        } else {
            this.display.playAnimation(animName, playTimes);
        }
    }

    private onComplete(event: dragonBones.EventObject) {
        if (event.animationState.name === 'attack') {
            this.play('idle', 0, 0.15);
        }
    }

    private onFrameEvent(event: dragonBones.EventObject) {
        void event.name;
    }

    onDestroy() {
        if (this.display && this.display.isValid) {
            this.display.off(dragonBones.EventObject.COMPLETE, this.onComplete, this);
            this.display.off(dragonBones.EventObject.FRAME_EVENT, this.onFrameEvent, this);
        }
    }
}
```
