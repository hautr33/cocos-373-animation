import { Node, Vec3 } from 'cc';

/** Nhóm demo hiển thị trên Gallery Shell (filter pill). */
export type DemoCategory =
    | 'combat-juice'
    | 'ui-tween'
    | 'shaders-2d'
    | 'procedural'
    | 'stylized'
    | 'casual-card'
    | 'camera-transitions'
    | 'particles-vfx';

export type DemoParamValue = number | boolean | string;

/** Chỉ hiện control khi param `key` đang mang một trong các giá trị `values`. */
export interface DemoParamCondition {
    key: string;
    values: DemoParamValue[];
}

interface DemoParamBase {
    /** Với `action`, `key` chính là actionId gửi qua `triggerAction`. */
    key: string;
    label: string;
    hint?: string;
    /** Tên nhóm để Inspector gom control (VD: "Juice Layers"). */
    group?: string;
    visibleWhen?: DemoParamCondition;
}

export interface DemoSliderParam extends DemoParamBase {
    type: 'slider';
    min: number;
    max: number;
    step: number;
    value: number;
    unit?: string;
}

export interface DemoToggleParam extends DemoParamBase {
    type: 'toggle';
    value: boolean;
}

export interface DemoSelectParam extends DemoParamBase {
    type: 'select';
    options: { value: string; label: string }[];
    value: string;
}

export interface DemoActionParam extends DemoParamBase {
    type: 'action';
    style?: 'primary' | 'default' | 'danger';
}

export type DemoParamDef = DemoSliderParam | DemoToggleParam | DemoSelectParam | DemoActionParam;

export interface DemoMeta {
    id: string;
    title: string;
    category: DemoCategory;
    description: string;
    tags: string[];
    /** Đường dẫn file nguồn tính từ gốc repo (dùng cho nút "View Code"). */
    sourcePath: string;
    /** Skill tham chiếu trong `.agents/skills/`. */
    skillRef: string;
    params: DemoParamDef[];
}

export type DemoParamValues = Record<string, DemoParamValue>;

/** Dịch vụ camera juice do Hub sở hữu, reset sạch khi chuyển demo. */
export interface StageFxApi {
    addTrauma(amount: number): void;
    zoomPunch(amount: number): void;
    reset(): void;
}

/** Ngữ cảnh Hub cấp cho mỗi demo khi `onEnter`. */
export interface DemoContext {
    /** Node gốc riêng của demo (Hub tạo / hủy). */
    root: Node;
    /** Kích thước Stage (design resolution). */
    width: number;
    height: number;
    fx: StageFxApi;
    /** Demo tự đổi giá trị param (preset...) → đồng bộ ngược lên Inspector của Shell. */
    notifyParam(key: string, value: DemoParamValue): void;
    /** Chuyển tọa độ UI (getUILocation) sang tọa độ cục bộ Stage. */
    uiToStage(uiX: number, uiY: number, out: Vec3): Vec3;
}
