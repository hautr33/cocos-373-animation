import { Material, Sprite, SpriteFrame, Tween, tween, Vec4 } from 'cc';

const _activeShaderTweens = new WeakMap<object, Tween<any>>();
const _tmpUvRect = new Vec4();

/**
 * Đồng bộ uvRect (uMin, vMin, uWidth, vHeight) của SpriteFrame vào shader để
 * localUV = (uv0 - uvRect.xy) / uvRect.zw luôn nằm trong [0, 1] kể cả khi bị gộp Dynamic Atlas.
 */
export function syncSpriteUVRect(sprite: Sprite, mat?: Material | null, uniformName = 'uvRect'): void {
    if (!sprite || !sprite.isValid) return;
    const sf = sprite.spriteFrame;
    const material = mat ?? sprite.getMaterialInstance(0);
    if (!sf || !material) return;

    material.setProperty(uniformName, getSpriteFrameUVRect(sf, _tmpUvRect));
}

/** Đọc uvRect của frame khi chuẩn bị material dùng chung, trước khi gắn vào Sprite. */
export function getSpriteFrameUVRect(frame: SpriteFrame, out: Vec4): Vec4 {
    const uv = frame.uv;
    const uMin = Math.min(uv[0], uv[2], uv[4], uv[6]);
    const uMax = Math.max(uv[0], uv[2], uv[4], uv[6]);
    const vMin = Math.min(uv[1], uv[3], uv[5], uv[7]);
    const vMax = Math.max(uv[1], uv[3], uv[5], uv[7]);

    return out.set(uMin, vMin, Math.max(1e-5, uMax - uMin), Math.max(1e-5, vMax - vMin));
}

/**
 * Tween một uniform float trên Material instance.
 * - Hủy tween uniform trước đó cùng `owner` (WeakMap) — `Tween.stopAllByTarget(node)` KHÔNG dừng tween proxy.
 * - Guard `isValid` trong onUpdate.
 */
export function tweenMaterialFloat(
    owner: object,
    mat: Material,
    propName: string,
    from: number,
    to: number,
    duration: number,
    easing: any = 'linear',
    isAlive: () => boolean = () => true
): Promise<void> {
    stopMaterialTween(owner);
    const proxy = { val: from };
    mat.setProperty(propName, from);

    return new Promise((resolve) => {
        const tw = tween(proxy)
            .to(duration, { val: to }, {
                easing,
                onUpdate: () => {
                    if (!isAlive()) return;
                    mat.setProperty(propName, proxy.val);
                },
            })
            .call(() => {
                if (_activeShaderTweens.get(owner) === tw) {
                    _activeShaderTweens.delete(owner);
                }
                resolve();
            });
        _activeShaderTweens.set(owner, tw);
        tw.start();
    });
}

export function stopMaterialTween(owner: object): void {
    const prev = _activeShaderTweens.get(owner);
    if (prev) {
        prev.stop();
        _activeShaderTweens.delete(owner);
    }
}

/**
 * Tween uniform float trên Sprite, tùy chọn khôi phục `customMaterial` gốc khi kết thúc
 * để Sprite quay lại Auto-Batching (Hit Flash tạm thời...).
 */
export function tweenShaderFloat(
    sprite: Sprite,
    propName: string,
    from: number,
    to: number,
    duration: number,
    easing: any = 'linear',
    restoreMaterialOnEnd = false,
    originalMat: Material | null = null
): Promise<void> {
    if (!sprite || !sprite.isValid) return Promise.resolve();
    const mat = sprite.getMaterialInstance(0);
    if (!mat) return Promise.resolve();
    return tweenMaterialFloat(sprite, mat, propName, from, to, duration, easing, () => sprite.isValid).then(() => {
        if (restoreMaterialOnEnd && sprite.isValid) {
            sprite.customMaterial = originalMat;
        }
    });
}
