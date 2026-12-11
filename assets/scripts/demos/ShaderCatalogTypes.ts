/** Kiểu dữ liệu catalog shader của Shader VFX Lab (dùng chung cho shader gốc và pack sinh tự động). */

export type ShaderCategoryId = 'combat' | 'transition' | 'lighting' | 'distortion' | 'retro' | 'color' | 'elemental';

/** Uniform float hiện thành slider trong Inspector (key = tên uniform, duy nhất toàn Lab). */
export interface ShaderSliderSpec {
    key: string;
    min: number;
    max: number;
    step: number;
    value: number;
}

/**
 * Auto Animate: onUpdate() tự ghi uniform `key`.
 * - pingpong: dao động min..max, tốc độ góc `speed` (chu kỳ ≈ π / speed giây).
 * - pulse: bật lên `max` mỗi `speed` giây rồi tắt dần theo hàm mũ.
 */
export interface ShaderAutoSpec {
    key: string;
    mode: 'pingpong' | 'pulse';
    min: number;
    max: number;
    speed: number;
}

/** Play FX / click thẻ: tween `key` từ `from` → `to` (mặc định = giá trị slider), tùy chọn tween về slider trong `back` giây. */
export interface ShaderFxSpec {
    key: string;
    from: number;
    to?: number;
    duration: number;
    easing: string;
    back?: number;
}

export interface ShaderCatalogEntry {
    id: string;
    label: string;
    category: ShaderCategoryId;
    hint: string;
    sliders: ShaderSliderSpec[];
    auto?: ShaderAutoSpec;
    fx?: ShaderFxSpec;
}
