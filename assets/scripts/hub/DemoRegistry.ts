import { BALATRO_CARD_HAND_META, BalatroCardHandDemo } from '../demos/BalatroCardHandDemo';
import { CYBER_DASH_META, CyberDashJuiceDemo } from '../demos/CyberDashJuiceDemo';
import { IK_VERLET_META, IKVerletPlaygroundDemo } from '../demos/IKVerletPlaygroundDemo';
import { SHADER_VFX_META, ShaderVfxLabDemo } from '../demos/ShaderVfxLabDemo';
import { SPIDER_FOOT_STEPPER_META, SpiderFootStepperDemo } from '../demos/SpiderFootStepperDemo';
import { SPRING_EASING_META, SpringEasingLabDemo } from '../demos/SpringEasingLabDemo';
import { STYLIZED_META, StylizedSteppedSmearDemo } from '../demos/StylizedSteppedSmearDemo';
import { UI_MICRO_META, UIMicroInteractionsDemo } from '../demos/UIMicroInteractionsDemo';
import { BaseAnimationDemo } from './BaseAnimationDemo';
import { DemoMeta } from './DemoTypes';

export interface DemoRegistryEntry {
    meta: DemoMeta;
    create(): BaseAnimationDemo;
}

/**
 * Plugin registry: thêm demo mới = viết class kế thừa BaseAnimationDemo + 1 dòng ở đây.
 * Shell HTML tự render sidebar/inspector từ `meta`.
 */
export const DEMO_REGISTRY: DemoRegistryEntry[] = [
    { meta: CYBER_DASH_META, create: () => new CyberDashJuiceDemo() },
    { meta: BALATRO_CARD_HAND_META, create: () => new BalatroCardHandDemo() },
    { meta: SPIDER_FOOT_STEPPER_META, create: () => new SpiderFootStepperDemo() },
    { meta: SPRING_EASING_META, create: () => new SpringEasingLabDemo() },
    { meta: IK_VERLET_META, create: () => new IKVerletPlaygroundDemo() },
    { meta: SHADER_VFX_META, create: () => new ShaderVfxLabDemo() },
    { meta: UI_MICRO_META, create: () => new UIMicroInteractionsDemo() },
    { meta: STYLIZED_META, create: () => new StylizedSteppedSmearDemo() },
];
