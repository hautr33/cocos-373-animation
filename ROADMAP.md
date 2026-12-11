# Interactive Animation Hub — Roadmap (Top 50 demo / category)

Hub hiện có 6 demo chủ lực, phủ đủ 5 category (đánh dấu ✅). Mỗi mục dưới đây là một demo plugin tương lai: viết class kế thừa
`BaseAnimationDemo`, khai báo `DemoMeta` và thêm 1 dòng vào `assets/scripts/hub/DemoRegistry.ts`.
Mọi demo vẫn phải tuân thủ chuẩn Cocos Creator 3.7.3 (không API 3.8+, Zero-GC, `NodePool`, `.effect` std140 + `uvRect`).

Ký hiệu độ ưu tiên: **P1** = làm tiếp theo · **P2** = giá trị cao · **P3** = mở rộng.

---

## 1. Combat Juice (`combat-juice`)

| # | Demo | Kỹ thuật chính | Ưu tiên |
|--:|:--|:--|:-:|
| 1 | ✅ Cyber Dash — Juice Switch | Anticipation, Bezier arc, Hit-Stop (scale dt), Trauma shake, Ghost trail, Sparks, Verlet cape | — |
| 2 | Critical Hit Combo Timeline | Hit-stop + flash + shake + knockback + crit text theo timeline ms | P1 |
| 3 | Directional Knockback & Recoil | Kick camera theo hướng đòn, recoil vũ khí, damp hồi vị | P1 |
| 4 | Sword Slash Ribbon (Mesh) | `utils.MeshUtils.createDynamicMesh`, UV ribbon, taper | P1 |
| 5 | Combo Counter Escalation | Scale/hue tăng dần theo combo, punch, decay timer | P1 |
| 6 | Parry Perfect-Timing Flash | Slow-mo 0.3s, vignette, ring thu hẹp, sound-sync hook | P1 |
| 7 | Boss Death Disintegration | Dissolve + particle burst + time dilation + camera zoom | P1 |
| 8 | Damage Number Styles | Pooled numbers: arc, stack, shake, crit outline | P1 |
| 9 | Screen Freeze-Frame Impact | Freeze 80ms + invert flash + zoom punch | P2 |
| 10 | Projectile Juice Lab | Muzzle flash, tracer, impact decal, shell eject | P2 |
| 11 | Homing Missile Swarm | `HomingSteering2D` giới hạn góc lái, smoke trail pool | P2 |
| 12 | Charge-Up Attack | Squash tích lực, vòng hội tụ, rung tăng dần, release burst | P2 |
| 13 | Dash Afterimage Variants | Ghost màu RGB tách kênh, ghost scale-down, ghost dissolve | P2 |
| 14 | Ground Slam Shockwave | Vòng sóng + debris bật nảy + dust pool | P2 |
| 15 | Hit Reaction Wobble | Spring rotation + squash theo hướng va chạm | P2 |
| 16 | Shield Block Ripple | Shockwave shader cục bộ + spark tiếp tuyến | P2 |
| 17 | Lightning Chain | Polyline jitter, branch đệ quy, flicker alpha | P2 |
| 18 | Explosion Layer Cake | Flash → fireball → smoke → embers → scorch (5 lớp) | P2 |
| 19 | Bullet Time Toggle | Global time scale 0.1x + motion blur giả bằng ghost | P2 |
| 20 | Enemy Spawn Portal | Iris shader + particle hút vào + pop-in BackOut | P2 |
| 21 | Health Pickup Magnet | Bezier hút về player, trail, heal flash | P2 |
| 22 | Weapon Swing Arc Preview | Fan Graphics + easing so sánh windup/active/recovery | P2 |
| 23 | Recoil Camera Kick (Shooter) | Kick lên + spring hồi + random yaw | P2 |
| 24 | Stun Stars Orbit | Orbit ellipse 2.5D, sort theo y, wobble | P3 |
| 25 | Poison/Burn DOT Ticks | Tint pulse + số nhỏ + bong bóng pool | P3 |
| 26 | Freeze Encase | Shader frost + crack Graphics + shatter pieces | P3 |
| 27 | Rage Mode Aura | Outline glow pulse + heat haze giả + spark | P3 |
| 28 | Combo Finisher Cinematic | Letterbox + zoom + slow-mo + title stamp | P3 |
| 29 | Dodge Roll i-Frames | Blink alpha + ghost + dust puff | P3 |
| 30 | Grapple Hook Rope | Verlet rope + pull tween + snap | P3 |
| 31 | Ground Pound Dust | Radial dust pool + camera dip | P3 |
| 32 | Melee Hit Spark Shapes | Star / cross / slash sprite procedural | P3 |
| 33 | Critical Zoom Bubble | Zoom cục bộ bằng RenderTexture (3.7.3 camera phụ) | P3 |
| 34 | Laser Beam Charge & Fire | Width spring, scroll UV shader, end-cap flare | P3 |
| 35 | Shell Casings Physics-lite | Ballistic + bounce damp + pool | P3 |
| 36 | Enemy Flinch Directional | Lean + slide back + flash theo vector | P3 |
| 37 | Overkill Ragdoll-lite | Verlet stick figure văng ra | P3 |
| 38 | Multi-hit Rapid Jabs | Micro hit-stop 15ms × N, accumulating trauma | P3 |
| 39 | Bomb Fuse & Blink | Blink tăng tần số, scale pulse, countdown | P3 |
| 40 | Thrown Object Arc Preview | Dotted trajectory, gravity preview | P3 |
| 41 | Blood/Ink Splatter Decals | Pooled splat, fade, Graphics blobs | P3 |
| 42 | Tank Tread & Muzzle | Scroll UV + recoil + smoke ring | P3 |
| 43 | Shockwave Pushback Field | Radial impulse lên nhiều node | P3 |
| 44 | Lock-On Reticle | Rotate + shrink + snap BackOut | P3 |
| 45 | Death Slow-Mo Ragfall | Time curve, desaturate, ghost | P3 |
| 46 | Rhythm Hit Feedback | Beat-sync scale, perfect/great/miss juice | P3 |
| 47 | Thunder Strike Screen Flash | Full-screen flash + light shafts Graphics | P3 |
| 48 | Elemental Hit Variants | Fire/ice/poison/electric preset juice | P3 |
| 49 | Combo Meter Fill & Break | Bar elastic + shatter khi đứt combo | P3 |
| 50 | Juice A/B Blind Test | Random bật/tắt layer, người xem đoán | P3 |

## 2. UI & Tween (`ui-tween`)

| # | Demo | Kỹ thuật chính | Ưu tiên |
|--:|:--|:--|:-:|
| 1 | ✅ UI Micro-interactions Kit | Delayed HP, Card Flip 2.5D, Rolling Number, Stagger, Typewriter, Coin Arc | — |
| 2 | Popup Gallery (12 styles) | Pop, slide, zoom-blur, elastic, drop-bounce, fold | P1 |
| 3 | Juicy Button Lab | Hover lift, press squash, release overshoot, disabled shake | P1 |
| 4 | Gacha Card Reveal | Flip + rarity glow + burst + sheen | P1 |
| 5 | Reward Chest Opening | Anticipation shake → lid pop → item fountain | P1 |
| 6 | Toast & Notification Stack | Queue, push-down, swipe dismiss | P1 |
| 7 | Tab Switch Indicator | Spring underline, content slide parallax | P1 |
| 8 | Inventory Drag & Drop | Pick lift, snap BackOut, invalid shake | P1 |
| 9 | Level Up Celebration | Ribbon, confetti pool, number rollup | P2 |
| 10 | Daily Login Calendar | Stagger stamp, claim punch | P2 |
| 11 | Progress Bar Styles | Segmented, striped scroll, glow tip, overfill | P2 |
| 12 | Star Rating Fill | Sequential pop + sparkle | P2 |
| 13 | Loading Spinners × 10 | Procedural Graphics spinners | P2 |
| 14 | Skeleton Shimmer Loading | Sheen shader trên placeholder | P2 |
| 15 | Carousel Snap | Velocity fling + spring snap | P2 |
| 16 | Pull-to-Refresh | Elastic stretch + release spin | P2 |
| 17 | Accordion / Expand | Height tween + content fade | P2 |
| 18 | Badge Counter Bump | Punch + color flash | P2 |
| 19 | Currency HUD Rollup | Multi-currency, coin + gem arcs | P2 |
| 20 | Quest Complete Banner | Slide-in, stamp, slide-out chain | P2 |
| 21 | Shop Item Purchase Flow | Button → spend arc → item fly to bag | P2 |
| 22 | Settings Toggle Switches | Thumb spring, track color tween | P2 |
| 23 | Radial Menu | Stagger fan-out, hover magnify | P2 |
| 24 | Tooltip Follow | Damped follow + edge flip | P2 |
| 25 | Dialogue Portraits | Talk bob, emotion swap squash | P2 |
| 26 | Countdown 3-2-1-GO | Scale slam + ring + flash | P3 |
| 27 | Leaderboard Rank Change | Row swap tween, rank arrow | P3 |
| 28 | Battle Pass Track | Scroll + unlock pop + glow | P3 |
| 29 | Energy Refill Timer | Clock wipe shader + tick pulse | P3 |
| 30 | Number Ticker Odometer | Digit wheel roll per column | P3 |
| 31 | Text Effects Lab | Wave, shake, rainbow per-char (Label per glyph pool) | P3 |
| 32 | Combo Text Stamp | Rotate-in, impact squash, smear | P3 |
| 33 | Swipe Card Stack | Tinder-like throw + spring return | P3 |
| 34 | Modal Backdrop Blur | RenderTexture blur 3.7.3 | P3 |
| 35 | Screen Transitions × 6 | Iris, clock, diamond, slide, fade, pixelate | P3 |
| 36 | Map Pin Drop | Drop bounce + ripple | P3 |
| 37 | Heart Like Burst | Scale pop + particle ring | P3 |
| 38 | Form Validation Shake | Error shake + red flash + hint slide | P3 |
| 39 | Chat Bubble Typing | Dot wave + bubble grow | P3 |
| 40 | Pagination Dots | Worm stretch between dots | P3 |
| 41 | Stat Comparison Bars | Up/down arrows, delta numbers | P3 |
| 42 | Achievement Unlock | Medal spin 2.5D + sheen | P3 |
| 43 | Unlock Lock Shatter | Shake → crack → shatter pool | P3 |
| 44 | Scroll List Recycle | Virtual list + item enter stagger | P3 |
| 45 | Card Hand Fan | Arc layout, hover raise, drag play | P3 |
| 46 | Timer Urgency | Pulse speed-up, color shift | P3 |
| 47 | Ingredient Merge | Two items fly + merge flash | P3 |
| 48 | Gift Box Unwrap | Ribbon pull + lid fly | P3 |
| 49 | Volume Slider Juice | Wave visual + knob squash | P3 |
| 50 | Easing Playground (UI) | So sánh 30 easing trên UI thật | P3 |

## 3. 2D Shaders (`shaders-2d`)

| # | Demo | Kỹ thuật chính | Ưu tiên |
|--:|:--|:--|:-:|
| 1 | ✅ Shader VFX Lab | Hit Flash, Dissolve, Sheen, Fake 3D Tilt, Shockwave, Glitch, Hologram, Liquid Fill | — |
| 2 | Outline & Pulsing Glow | 8-tap alpha outline + pulse | P1 |
| 3 | Wind Sway Foliage | Vertex sway theo uv.y, gust | P1 |
| 4 | Water Surface & Caustics | Ripple UV + caustic procedural | P1 |
| 5 | Pixelate Reveal | Quantize uv, tween block size | P1 |
| 6 | Vertex Jelly Wobble | Vertex offset spring | P1 |
| 7 | Grayscale / Desaturate | Rec.709 luma + tween | P1 |
| 8 | Post-FX via RenderTexture | Camera phụ → RT → fullscreen Sprite + `SAMPLE_FROM_RT` | P1 |
| 9 | Gaussian Blur (2-pass RT) | Separable blur 3.7.3 | P2 |
| 10 | Vignette & Chromatic | Full-screen post 2D | P2 |
| 11 | Screen Transition Pack | Iris, clock wipe, diamond, noise wipe | P2 |
| 12 | Palette Swap (LUT 1D) | Đổi màu team không cần atlas mới | P2 |
| 13 | Color Grading Tint | Hue/sat/contrast uniform | P2 |
| 14 | Heat Haze Distortion | Noise offset UV | P2 |
| 15 | Fire Procedural | FBM noise + gradient ramp | P2 |
| 16 | Smoke Puff Soft | Radial falloff + noise | P2 |
| 17 | Rim Light 2D (Normal map) | Normal map lighting cho sprite | P2 |
| 18 | Dynamic 2D Lights | Point lights trên tilemap (uniform array) | P2 |
| 19 | Fog of War Mask | Mask texture + soft edge | P2 |
| 20 | Rain on Glass | Droplet UV refraction | P2 |
| 21 | Dissolve Directional | Gradient + noise theo hướng | P2 |
| 22 | Teleport Scanline | Slice reveal + glow line | P2 |
| 23 | Frozen Ice Overlay | Fresnel giả + crack noise | P3 |
| 24 | Poison Bubbling | Animated cell noise tint | P3 |
| 25 | Gold Foil Card | Anisotropic sheen theo tilt | P3 |
| 26 | Holographic Rainbow Foil | Iridescence theo tilt (thẻ gacha) | P3 |
| 27 | Ink Wash / Sumi-e | Edge darken + paper grain | P3 |
| 28 | Toon Posterize | Quantize luma bands | P3 |
| 29 | CRT Monitor | Barrel distort + scanline + mask | P3 |
| 30 | VHS Tape | Jitter + chroma bleed | P3 |
| 31 | Dither Fade | Bayer 4×4 dissolve | P3 |
| 32 | Radial Progress Clock | Angle mask shader | P3 |
| 33 | Circle Mask Avatar | SDF circle + border AA | P3 |
| 34 | Rounded Rect SDF UI | Bo góc không cần 9-slice | P3 |
| 35 | Shadow Drop 2D | Offset + blur alpha | P3 |
| 36 | Reflection Puddle | Flip + ripple + fade | P3 |
| 37 | Lava Flow | Scroll + noise + emissive | P3 |
| 38 | Energy Shield Hex | Hex grid + hit ripple | P3 |
| 39 | Portal Swirl | Polar UV twist | P3 |
| 40 | Starfield Parallax | Procedural stars 3 lớp | P3 |
| 41 | Aurora Sky | Layered sin noise ribbons | P3 |
| 42 | Sketch / Pencil | Edge + hatching | P3 |
| 43 | Sprite Sheet Flipbook Shader | Frame index uniform (không cần Animation) | P3 |
| 44 | Mosaic Glass | Voronoi cells | P3 |
| 45 | Petrify / Stone | Desat + noise + crack | P3 |
| 46 | Damage Overlay Vignette | Pulse đỏ theo HP | P3 |
| 47 | Silhouette Through Wall | Stencil 2D giả qua mask | P3 |
| 48 | Gradient Map Recolor | Ramp texture từ canvas | P3 |
| 49 | Bloom-lite 2D | Threshold + blur RT + add | P3 |
| 50 | Shader Uniform Profiler | Đo draw call khi bật/tắt material instance | P3 |

## 4. Procedural (`procedural`)

| # | Demo | Kỹ thuật chính | Ưu tiên |
|--:|:--|:--|:-:|
| 1 | ✅ Spring & Easing Lab | Second-Order (f, z, r) + step response + Easing Racer | — |
| 2 | ✅ IK & Verlet Playground | Two-Bone IK, FABRIK, FollowChain snake, Verlet cape/rope | — |
| 3 | Spider Foot Stepper | `ProceduralFootStepper2D`, bước luân phiên, IK chân | P1 |
| 4 | Catmull-Rom Path Follower | Arc-length LUT, tốc độ đều, orient | P1 |
| 5 | Smooth Camera Follow 2D | Look-ahead, deadzone, damp | P1 |
| 6 | Velocity Squash & Lean | Volume-preserving squash theo vận tốc | P1 |
| 7 | Tentacle Creature | FABRIK + wave + suction cups | P1 |
| 8 | Boids Flocking | Separation/alignment/cohesion, Zero-GC grid | P1 |
| 9 | Cloth Grid Verlet | Lưới 2D, tear, wind | P2 |
| 10 | Soft Body Blob | Pressure + spring ring | P2 |
| 11 | Hair Strands | Nhiều chain Verlet, damping khác nhau | P2 |
| 12 | Procedural Walk Cycle | Sin-based limbs + bob | P2 |
| 13 | Ragdoll Stick Figure | Verlet sticks + angle limits | P2 |
| 14 | Bridge / Chain Physics | Planks Verlet + load | P2 |
| 15 | Pendulum & Double Pendulum | RK4, chaos trail | P2 |
| 16 | Spring Mesh Jelly UI | Spring grid deform Graphics | P2 |
| 17 | Noise Field Particles | Curl noise flow | P2 |
| 18 | Steering Behaviors | Seek/flee/arrive/wander | P2 |
| 19 | L-System Tree Grow | Turtle graphics + grow tween | P2 |
| 20 | Procedural Fish School | Boids + tail wiggle chain | P2 |
| 21 | Rope Swing Platformer | Verlet + player attach | P2 |
| 22 | Look-At Eyes | Clamp pupil, saccade, blink | P2 |
| 23 | Breathing Idle Layers | Multi-sine additive idle | P2 |
| 24 | Wave Equation Water | 1D height field ripple | P3 |
| 25 | Mass-Spring Trampoline | Impulse + damping | P3 |
| 26 | SmoothDamp vs Lerp | So sánh FPS-independent | P3 |
| 27 | Inertial Scroll | Velocity decay + rubber band | P3 |
| 28 | Magnet Snap Grid | Spring snap + overshoot | P3 |
| 29 | Orbit System | Kepler-ish orbits + trail | P3 |
| 30 | Procedural Lightning Tree | Midpoint displacement | P3 |
| 31 | Snake Game AI Body | FollowChain + grid steer | P3 |
| 32 | Wheel Suspension 2D | Spring per wheel | P3 |
| 33 | Grass Field Interaction | Blade bend away from player | P3 |
| 34 | Ivy Grow Along Path | Spline + leaf spawn | P3 |
| 35 | Dragon Kite | Chain + wind + tail ribbons | P3 |
| 36 | Crowd Wobble | Per-agent phase noise | P3 |
| 37 | Bouncing Ball Principles | 12 Disney principles interactive | P3 |
| 38 | Spring Chain UI Menu | Items follow cursor chain | P3 |
| 39 | Ripple Grid Interaction | Distance-based wave on dots | P3 |
| 40 | Magnetic Cursor Buttons | Attract + spring back | P3 |
| 41 | Sine Wave Synth Visual | Sum of sines editor | P3 |
| 42 | Procedural Tank Treads | Path-following links | P3 |
| 43 | Spline Rail Coaster | Cart along spline + G-force tilt | P3 |
| 44 | Bezier Editor | Kéo control points, sample LUT | P3 |
| 45 | Perlin Terrain Scroller | 1D noise ridge + parallax | P3 |
| 46 | Ant Colony Trails | Pheromone grid fade | P3 |
| 47 | Procedural Crab Walk | Multi-leg IK sideways | P3 |
| 48 | Balloon String Cluster | Verlet + buoyancy | P3 |
| 49 | Jellyfish Pulse | Bell spring + tentacles | P3 |
| 50 | Kinematic Robot Arm Pick | FABRIK + gripper sequence | P3 |

## 5. Stylized (`stylized`)

| # | Demo | Kỹ thuật chính | Ưu tiên |
|--:|:--|:--|:-:|
| 1 | ✅ Stepped 12fps vs 60fps & Smear Frame | So sánh song song smooth 60 FPS vs stepped "on twos" (`targetFps` 6..30), smear crescent, onion skin, hit-stop | — |
| 2 | ✅ Smear Frames | Gộp vào demo #1 (lưỡi liềm smear kéo dài 2 khung vung nhanh) | — |
| 3 | Programmatic AnimationClip | `VectorTrack` / `RealTrack` tạo từ code | P1 |
| 4 | Spine Multi-Track Mixer | Track 0 locomotion + track 1 aim (khi có asset) | P1 |
| 5 | DragonBones Runtime Swap | Slot/skin swap + timeScale | P1 |
| 6 | Squash & Stretch Cartoon | Rubber-hose limbs | P1 |
| 7 | Anime Speed Lines | Radial lines + focus zoom | P1 |
| 8 | Impact Frames (Manga) | Black/white invert 2 frame | P2 |
| 9 | Paper Cutout Puppet | Hinge rotation + jitter | P2 |
| 10 | Boil Lines | Line jitter mỗi 3 frame | P2 |
| 11 | Hand-Drawn Wobble UI | Noise offset strokes | P2 |
| 12 | Limited Animation Holds | Key pose + hold + snap | P2 |
| 13 | Rubber Hose Walk | Bezier limbs walking | P2 |
| 14 | Chibi Bounce Idle | Big head lag + spring | P2 |
| 15 | Silhouette Readability | Toggle silhouette preview | P2 |
| 16 | Motion Lines & Puffs | Comic dust clouds pool | P2 |
| 17 | Emote Bubbles | Pop + wobble + icon swap | P2 |
| 18 | Sprite Flipbook Controller | `SpriteFrameAnimator` 3.7.3 | P2 |
| 19 | Pixel Art Sub-pixel Motion | Snap vs smooth comparison | P2 |
| 20 | Ink Splash Transitions | Mask grow blobs | P2 |
| 21 | Cel-Shaded Highlights | Posterized gradients | P3 |
| 22 | Scribble Fill | Animated hatch fill | P3 |
| 23 | Stop-Motion Jitter | Random offset per hold | P3 |
| 24 | Exaggerated Takes | Eye pop, jaw drop timing | P3 |
| 25 | Cartoon Run Cycle | Wheel legs blur | P3 |
| 26 | Sticker Peel | Corner curl fake 3D | P3 |
| 27 | Retro Sprite Palette Cycle | Color cycling waterfall | P3 |
| 28 | Shadow Puppet Theatre | Silhouettes + light flicker | P3 |
| 29 | Origami Fold | Triangle fold transitions | P3 |
| 30 | Comic Panel Transitions | Panel slide + gutter | P3 |
| 31 | Neon Sign Flicker | Glow + random off | P3 |
| 32 | Watercolor Bleed | Soft edge spread | P3 |
| 33 | Low-Poly Morph 2D | Triangle mesh lerp | P3 |
| 34 | Typography Kinetic | Per-letter choreography | P3 |
| 35 | Animated Logo Reveal | Stroke draw-on + fill | P3 |
| 36 | Character Blink & Breath | Secondary action layers | P3 |
| 37 | Overshoot Poses | Key pose overshoot tuning | P3 |
| 38 | Arc Motion Path Viz | Hiển thị arc 12 nguyên lý | P3 |
| 39 | Follow-Through Accessories | Hat/ear lag springs | P3 |
| 40 | Weight Lift Anticipation | Heavy vs light timing | P3 |
| 41 | Tween vs Clip Comparison | Cùng chuyển động 2 cách | P3 |
| 42 | Frame Rate Feel Lab | 8/12/24/60 fps cùng animation | P3 |
| 43 | Sprite Rotation Snapping | 8-dir snap vs smooth | P3 |
| 44 | Zoetrope Loop | Circular frame strip | P3 |
| 45 | Puppet Mouth Sync | Amplitude → mouth shape | P3 |
| 46 | Stylized Water Splash | Shape-based splash keyframes | P3 |
| 47 | Cartoon Explosion Puffs | Circle clusters + hold | P3 |
| 48 | Parallax Diorama | Layered depth + tilt | P3 |
| 49 | Silhouette Morph Shapes | SDF morph | P3 |
| 50 | Style Switcher | Cùng scene, 4 art style toggle | P3 |
