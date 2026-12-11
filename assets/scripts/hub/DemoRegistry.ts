import { ARCANE_MISSILE_META, ArcaneMissileBarrageDemo } from '../demos/ArcaneMissileBarrageDemo';
import { SCREEN_TRANSITION_META, ScreenTransitionGalleryDemo } from '../demos/ScreenTransitionGalleryDemo';
import { ANIME_IMPACT_META, AnimeImpactFramesDemo } from '../demos/AnimeImpactFramesDemo';
import { BALATRO_CARD_HAND_META, BalatroCardHandDemo } from '../demos/BalatroCardHandDemo';
import { CAMERA_DIRECTOR_META, CameraDirectorLabDemo } from '../demos/CameraDirectorLabDemo';
import { CYBER_DASH_META, CyberDashJuiceDemo } from '../demos/CyberDashJuiceDemo';
import { DAMAGE_NUMBERS_META, DamageNumberStylesDemo } from '../demos/DamageNumberStylesDemo';
import { ELEMENTAL_SPELL_META, ElementalSpellVfxDemo } from '../demos/ElementalSpellVfxDemo';
import { GACHA_REVEAL_META, GachaCardRevealDemo } from '../demos/GachaCardRevealDemo';
import { IK_VERLET_META, IKVerletPlaygroundDemo } from '../demos/IKVerletPlaygroundDemo';
import { MATCH3_CASCADE_META, Match3CascadeDemo } from '../demos/Match3CascadeDemo';
import { PARRY_TIMING_META, ParryTimingDemo } from '../demos/ParryTimingDemo';
import { SHADER_VFX_META, ShaderVfxLabDemo } from '../demos/ShaderVfxLabDemo';
import { SPIDER_FOOT_STEPPER_META, SpiderFootStepperDemo } from '../demos/SpiderFootStepperDemo';
import { SPLINE_BOIDS_META, SplineBoidsLabDemo } from '../demos/SplineBoidsLabDemo';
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
    { meta: CAMERA_DIRECTOR_META, create: () => new CameraDirectorLabDemo() },
    { meta: ELEMENTAL_SPELL_META, create: () => new ElementalSpellVfxDemo() },
    { meta: MATCH3_CASCADE_META, create: () => new Match3CascadeDemo() },
    { meta: SPLINE_BOIDS_META, create: () => new SplineBoidsLabDemo() },
    { meta: DAMAGE_NUMBERS_META, create: () => new DamageNumberStylesDemo() },
    { meta: PARRY_TIMING_META, create: () => new ParryTimingDemo() },
    { meta: GACHA_REVEAL_META, create: () => new GachaCardRevealDemo() },
    { meta: ANIME_IMPACT_META, create: () => new AnimeImpactFramesDemo() },
    { meta: SCREEN_TRANSITION_META, create: () => new ScreenTransitionGalleryDemo() },
    { meta: ARCANE_MISSILE_META, create: () => new ArcaneMissileBarrageDemo() },
];
