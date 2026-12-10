# UI Micro-interactions & Hiệu Ứng Giao Diện (Cocos Creator 3.7.3)

Tổng hợp các hiệu ứng UI giàu cảm giác tương tác: Popup bật/tắt, nút bấm đàn hồi, danh sách hiện tuần tự, nhảy số an toàn, thanh HP trễ kiểu RPG/Fighting, lật thẻ 2.5D, chữ chạy Typewriter và gom tiền xu bay vòng cung dùng `NodePool`.

---

## 1. Presets UI Cơ Bản (Pop-in/Out, Squash & Stretch, Staggered List, Nhảy Số)

```ts
import { Label, Node, Tween, tween, UIOpacity, Vec3 } from 'cc';
import { startTrackedProxyTween } from './tween-patterns';

/** Popup bật ra có độ nảy */
export function uiPopIn(node: Node, duration = 0.32): Promise<void> {
    if (!node || !node.isValid) return Promise.resolve();
    const opacity = node.getComponent(UIOpacity) || node.addComponent(UIOpacity);
    Tween.stopAllByTarget(node);
    Tween.stopAllByTarget(opacity);

    node.active = true;
    node.setScale(0.2, 0.2, 1);
    opacity.opacity = 0;

    tween(opacity).to(duration * 0.55, { opacity: 255 }).start();
    return new Promise((resolve) => {
        tween(node)
            .to(duration, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .call(() => resolve())
            .start();
    });
}

/** Popup thu nhỏ và ẩn sạch */
export function uiPopOut(node: Node, duration = 0.22): Promise<void> {
    if (!node || !node.isValid) return Promise.resolve();
    const opacity = node.getComponent(UIOpacity) || node.addComponent(UIOpacity);
    Tween.stopAllByTarget(node);
    Tween.stopAllByTarget(opacity);

    tween(opacity).to(duration * 0.8, { opacity: 0 }).start();
    return new Promise((resolve) => {
        tween(node)
            .to(duration, { scale: new Vec3(0.2, 0.2, 1) }, { easing: 'backIn' })
            .call(() => {
                if (node.isValid) node.active = false;
                resolve();
            })
            .start();
    });
}

/** Nảy đàn hồi khi nhấn hoặc tiếp đất */
export function uiSquashStretch(node: Node, squashX = 1.2, squashY = 0.8, duration = 0.24): void {
    if (!node || !node.isValid) return;
    Tween.stopAllByTarget(node);
    tween(node)
        .to(duration * 0.3, { scale: new Vec3(squashX, squashY, 1) }, { easing: 'quadOut' })
        .to(duration * 0.35, { scale: new Vec3(0.94, 1.06, 1) }, { easing: 'quadInOut' })
        .to(duration * 0.35, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
        .start();
}

/** Hiện lần lượt từng item (trượt lên + mờ dần) */
export function uiStaggerIn(items: Node[], delayStep = 0.05, offsetY = -28): void {
    items.forEach((item, idx) => {
        if (!item || !item.isValid) return;
        const opacity = item.getComponent(UIOpacity) || item.addComponent(UIOpacity);
        Tween.stopAllByTarget(item);
        Tween.stopAllByTarget(opacity);

        const targetPos = item.position.clone();
        item.setPosition(targetPos.x, targetPos.y + offsetY, targetPos.z);
        opacity.opacity = 0;

        const delay = idx * delayStep;
        tween(item)
            .delay(delay)
            .to(0.28, { position: targetPos }, { easing: 'cubicOut' })
            .start();
        tween(opacity)
            .delay(delay)
            .to(0.22, { opacity: 255 })
            .start();
    });
}

/** Nhảy số mượt có chống xung đột proxy tween */
export function tweenNumber(
    label: Label,
    from: number,
    to: number,
    duration = 0.5,
    formatFn?: (v: number) => string
): Promise<void> {
    if (!label || !label.isValid) return Promise.resolve();
    const proxy = { val: from };
    return startTrackedProxyTween(label, proxy, (tw) =>
        tw.to(duration, { val: to }, {
            easing: 'cubicOut',
            onUpdate: () => {
                if (!label.isValid) return;
                const v = Math.round(proxy.val);
                label.string = formatFn ? formatFn(v) : v.toLocaleString();
            },
        })
    );
}
```

---

## 2. `JuicyButton` (Component Nút Bấm Có Độ Nhún & Nảy)

Gắn trực tiếp lên Node chứa `Button`: khi nhấn xuống co nhẹ, nhả tay bung đàn hồi và xử lý cả trường hợp kéo ngón tay ra ngoài (`TOUCH_CANCEL`).

```ts
import { _decorator, Component, Node, Tween, tween, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('JuicyButton')
export class JuicyButton extends Component {
    @property pressScale = 0.9;
    @property pressDuration = 0.08;
    @property releaseDuration = 0.22;

    private _baseScale = new Vec3(1, 1, 1);

    onLoad() {
        this._baseScale.set(this.node.scale);
        this.node.on(Node.EventType.TOUCH_START, this.onPress, this);
        this.node.on(Node.EventType.TOUCH_END, this.onRelease, this);
        this.node.on(Node.EventType.TOUCH_CANCEL, this.onRelease, this);
    }

    private onPress() {
        Tween.stopAllByTarget(this.node);
        tween(this.node)
            .to(
                this.pressDuration,
                { scale: new Vec3(this._baseScale.x * this.pressScale, this._baseScale.y * this.pressScale, 1) },
                { easing: 'quadOut' }
            )
            .start();
    }

    private onRelease() {
        Tween.stopAllByTarget(this.node);
        tween(this.node)
            .to(this.releaseDuration, { scale: this._baseScale }, { easing: 'backOut' })
            .start();
    }

    onDestroy() {
        Tween.stopAllByTarget(this.node);
        this.node.off(Node.EventType.TOUCH_START, this.onPress, this);
        this.node.off(Node.EventType.TOUCH_END, this.onRelease, this);
        this.node.off(Node.EventType.TOUCH_CANCEL, this.onRelease, this);
    }
}
```

---

## 3. Thanh Máu Trễ Kiểu Game Đối Kháng / RPG (`DelayedProgressBar`)

Thanh chính (`frontSprite.fillRange`) tụt ngay lập tức để phản hồi sát thương; thanh trắng/vàng phía sau (`trailSprite.fillRange`) đứng lại một nhịp (`delayBeforeCatchup`) rồi trượt đuổi theo mượt mà.

```ts
import { _decorator, Component, Sprite, Tween, tween } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('DelayedProgressBar')
export class DelayedProgressBar extends Component {
    @property(Sprite) frontBar: Sprite = null!;
    @property(Sprite) trailBar: Sprite = null!;
    @property delayBeforeCatchup = 0.28;
    @property catchupDuration = 0.35;

    private _currentRatio = 1;
    private _trailProxy = { val: 1 };
    private _trailTween: Tween<{ val: number }> | null = null;

    public setProgress(ratio: number, immediate = false) {
        const clamped = Math.max(0, Math.min(1, ratio));
        this._currentRatio = clamped;

        if (!this.frontBar || !this.trailBar) return;
        this.frontBar.fillRange = clamped;

        if (this._trailTween) {
            this._trailTween.stop();
            this._trailTween = null;
        }

        if (immediate || clamped >= this._trailProxy.val) {
            this._trailProxy.val = clamped;
            this.trailBar.fillRange = clamped;
            return;
        }

        this._trailTween = tween(this._trailProxy)
            .delay(this.delayBeforeCatchup)
            .to(this.catchupDuration, { val: clamped }, {
                easing: 'cubicOut',
                onUpdate: () => {
                    if (this.trailBar && this.trailBar.isValid) {
                        this.trailBar.fillRange = this._trailProxy.val;
                    }
                },
            })
            .start();
    }

    onDestroy() {
        if (this._trailTween) this._trailTween.stop();
    }
}
```

---

## 4. Lật Thẻ Bài 2.5D (`flipCard25D`)

Lật thẻ mượt bằng cách thu `scale.x` về `0` đồng thời nhấc nhẹ `position.y` lên cao tạo cảm giác nổi 2.5D, tráo mặt trước/sau tại đúng điểm `scale.x === 0`, rồi bung `backOut`.

```ts
import { Node, Tween, tween, Vec3 } from 'cc';

export function flipCard25D(
    cardNode: Node,
    frontNode: Node,
    backNode: Node,
    showFront: boolean,
    duration = 0.34,
    liftHeight = 24
): Promise<void> {
    if (!cardNode || !cardNode.isValid) return Promise.resolve();
    Tween.stopAllByTarget(cardNode);

    const originPos = cardNode.position.clone();
    const originScale = cardNode.scale.clone();
    const half = duration * 0.5;

    return new Promise((resolve) => {
        tween(cardNode)
            .to(half, {
                scale: new Vec3(0.01, originScale.y * 1.06, originScale.z),
                position: new Vec3(originPos.x, originPos.y + liftHeight, originPos.z),
            }, { easing: 'quadIn' })
            .call(() => {
                if (!cardNode.isValid) return;
                if (frontNode.isValid) frontNode.active = showFront;
                if (backNode.isValid) backNode.active = !showFront;
            })
            .to(half, {
                scale: originScale,
                position: originPos,
            }, { easing: 'backOut' })
            .call(() => resolve())
            .start();
    });
}
```

---

## 5. Typewriter Text (Chữ Chạy Hội Thoại Có Ngắt Nhịp Dấu Câu)

```ts
import { _decorator, Component, Label } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('TypewriterLabel')
export class TypewriterLabel extends Component {
    @property(Label) label: Label = null!;
    @property charsPerSecond = 35;
    @property punctuationPause = 0.14;

    private _fullText = '';
    private _index = 0;
    private _timer = 0;
    private _playing = false;
    private _onComplete?: () => void;

    public playText(text: string, onComplete?: () => void) {
        this._fullText = text;
        this._index = 0;
        this._timer = 0;
        this._playing = true;
        this._onComplete = onComplete;
        if (this.label) this.label.string = '';
    }

    public skipToEnd() {
        if (!this._playing) return;
        this._playing = false;
        this._index = this._fullText.length;
        if (this.label) this.label.string = this._fullText;
        this._onComplete?.();
    }

    update(dt: number) {
        if (!this._playing || !this.label) return;
        this._timer -= dt;
        if (this._timer > 0) return;

        this._index++;
        this.label.string = this._fullText.slice(0, this._index);

        if (this._index >= this._fullText.length) {
            this._playing = false;
            this._onComplete?.();
            return;
        }

        const lastChar = this._fullText[this._index - 1];
        const baseStep = 1 / Math.max(1, this.charsPerSecond);
        const isPause = lastChar === '.' || lastChar === ',' || lastChar === '!' || lastChar === '?';
        this._timer = baseStep + (isPause ? this.punctuationPause : 0);
    }
}
```

---

## 6. Pooled Coin Collector Arc (Tiền Xu Bay Vòng Cung Về HUD Dùng `NodePool`)

Kết hợp tỏa tròn ban đầu (`burst`) + bay Bezier bậc 2 về biểu tượng ví tiền trên HUD + kích hoạt `uiSquashStretch` ví khi chạm đích.

```ts
import { _decorator, Component, Node, NodePool, Prefab, instantiate, Vec3, UITransform, tween } from 'cc';
import { tweenQuadraticBezier } from './tween-patterns';
import { uiSquashStretch } from './ui-microinteractions';
const { ccclass, property } = _decorator;

@ccclass('CoinCollectorFX')
export class CoinCollectorFX extends Component {
    @property(Prefab) coinPrefab: Prefab = null!;
    @property(Node) hudTarget: Node = null!;
    @property(Node) fxLayer: Node = null!;

    private _pool = new NodePool();
    private _tmpWorld = new Vec3();
    private _tmpStart = new Vec3();
    private _tmpEnd = new Vec3();

    public spawnCoins(fromWorldPos: Vec3, count = 8, onEachArrive?: () => void) {
        if (!this.coinPrefab || !this.hudTarget || !this.fxLayer) return;
        const uiTrans = this.fxLayer.getComponent(UITransform);
        if (!uiTrans) return;

        uiTrans.convertToNodeSpaceAR(fromWorldPos, this._tmpStart);
        this.hudTarget.getWorldPosition(this._tmpWorld);
        uiTrans.convertToNodeSpaceAR(this._tmpWorld, this._tmpEnd);

        const startLocal = this._tmpStart.clone();
        const endLocal = this._tmpEnd.clone();

        for (let i = 0; i < count; i++) {
            const coin = this._pool.get() || instantiate(this.coinPrefab);
            coin.setParent(this.fxLayer);
            coin.setPosition(startLocal);
            coin.setScale(0.3, 0.3, 1);

            const scatterX = startLocal.x + (Math.random() * 2 - 1) * 70;
            const scatterY = startLocal.y + (Math.random() * 2 - 1) * 70;
            const scatterPos = new Vec3(scatterX, scatterY, 0);
            const ctrlPos = new Vec3(
                (scatterX + endLocal.x) * 0.5 + (Math.random() * 2 - 1) * 120,
                Math.max(scatterY, endLocal.y) + 90,
                0
            );

            tween(coin)
                .delay(i * 0.03)
                .to(0.18, { position: scatterPos, scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
                .call(() => {
                    if (!coin.isValid) return;
                    tweenQuadraticBezier(coin, 0.45 + Math.random() * 0.12, scatterPos, ctrlPos, endLocal, 'cubicIn')
                        .then(() => {
                            if (!coin.isValid) return;
                            coin.removeFromParent();
                            this._pool.put(coin);
                            if (this.hudTarget.isValid) {
                                uiSquashStretch(this.hudTarget, 1.18, 0.85, 0.18);
                            }
                            onEachArrive?.();
                        });
                })
                .start();
        }
    }

    onDestroy() {
        this._pool.clear();
    }
}
```
