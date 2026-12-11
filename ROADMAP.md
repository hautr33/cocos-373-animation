# Interactive Animation Hub — Roadmap (Top 100 demo × 8 categories = 800 demos)

Hiện đã có **18 demo chạy thật** across **8/8 category** (đánh dấu ✅). Mỗi mục dưới đây là một demo plugin: viết class kế thừa `BaseAnimationDemo`, khai báo `DemoMeta` và thêm 1 dòng vào `assets/scripts/hub/DemoRegistry.ts`.
Mọi demo tuân thủ chuẩn **Cocos Creator 3.7.3** (không API 3.8+, Zero-GC trong `update(dt)`, `NodePool` / `CanvasAtlas`, `.effect` std140 + `uvRect`).

Ký hiệu độ ưu tiên: **P1** = làm tiếp theo · **P2** = giá trị cao · **P3** = mở rộng chuyên sâu.

---

## 1. Combat Juice (`combat-juice`)

| # | Demo | Kỹ thuật chính | Ưu tiên |
|--:|:--|:--|:-:|
| 1 | ✅ Cyber Dash — Juice Switch | Anticipation, Bezier arc, Hit-Stop (scale dt), Trauma shake, Ghost trail, Sparks, Verlet cape | — |
| 2 | Critical Hit Combo Timeline | Hit-stop + flash + shake + knockback + crit text theo timeline ms | P1 |
| 3 | Directional Knockback & Recoil | Kick camera theo hướng đòn, recoil vũ khí, damp hồi vị | P1 |
| 4 | Sword Slash Ribbon (Mesh) | `utils.MeshUtils.createDynamicMesh`, UV ribbon, taper | P1 |
| 5 | Combo Counter Escalation | Scale/hue tăng dần theo combo, punch, decay timer | P1 |
| 6 | ✅ Parry Perfect-Timing Flash | Slow-mo 0.3s, vignette, ring thu hẹp, sound-sync hook | — |
| 7 | Boss Death Disintegration | Dissolve + particle burst + time dilation + camera zoom | P1 |
| 8 | ✅ Damage Number Styles | Pooled numbers: arc, stack, shake, crit outline | — |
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
| 51 | Guard Break Shatter | Shield crack polyline + 8 mảnh văng + hit-stop 70ms | P2 |
| 52 | Counter-Slash Dash Through | Lướt xuyên mục tiêu + đường cắt chậm 0.2s rồi nổ chém | P2 |
| 53 | Dual-Wield Cross Slash | 2 vệt chém X giao nhau + flash giao điểm + spark | P2 |
| 54 | Heavy Hammer Ground Crater | Windup dài + squash thân + camera dip + vết nứt tỏa | P2 |
| 55 | Sniper Scope Breath & Recoil | Sway hình số 8 + zoom snap + kick nòng súng | P2 |
| 56 | Shotgun Spread & Knockback | 7 pellet tracer + stagger recoil + knockback tích lũy | P2 |
| 57 | Boomerang Return Catch | Bezier khứ hồi + spin + catch squash trên tay | P2 |
| 58 | Whip Crack Snap | Verlet chain quất tới + shockwave nhỏ ở đầu roi | P2 |
| 59 | Backstab Stealth Crit | Vignette tối nhanh + mark tam giác + flash chớp ngược | P2 |
| 60 | Air Juggle Combo | Trọng lực giảm khi trúng đòn + bounce hit-stop liên hoàn | P2 |
| 61 | Wall Slam Bounce | Đâm tường + flash mép màn hình + dust rơi dọc tường | P3 |
| 62 | Finisher Execution Stamp | Zoom sát mục tiêu + dấu ấn đỏ + slow-mo kết liễu | P3 |
| 63 | Bullet Ricochet Ping | Tia nảy 3 lần qua tường + spark tại mỗi góc phản xạ | P3 |
| 64 | Reflector Mirror Shield | Đảo hướng đạn + ring xanh phản đòn + flash gương | P3 |
| 65 | Berserk Heartbeat Overlay | Viền đỏ đập theo BPM tăng dần khi HP < 25% | P3 |
| 66 | Chain Hook Reel-In | Bắn móc + dây căng + kéo mục tiêu theo expoIn | P3 |
| 67 | Blink Teleport Strike | Tan pixel tại chỗ + xuất hiện sau lưng + vệt nối | P3 |
| 68 | Meteor Impact Telegraph | Vòng cảnh báo thu hẹp + bóng đổ to dần + nổ đất | P3 |
| 69 | Blade Beam Wave | Sóng kiếm bay theo hướng vung + trail mờ dần | P3 |
| 70 | Armor Break Pop-Off | Mảnh giáp bay parabol xoay tròn dùng NodePool | P3 |
| 71 | Crit Screen Chromatic Pulse | Sắc sai RGB viền màn hình qua RenderTexture khi crit | P3 |
| 72 | Healing Drain Tether | Dây Bezier sống hút hạt xanh từ địch về player | P3 |
| 73 | Stamina Exhaustion Pant | Co giật chậm + giọt mồ hôi pool + grayscale nhẹ | P3 |
| 74 | Weapon Clash Sparks | 2 kiếm chạm nhau giữ freeze + tia lửa bắn 2 bên | P3 |
| 75 | Bow Draw Tension & Release | Dây cung uốn đàn hồi + rung tay khi căng tối đa | P3 |
| 76 | Grenade Pin & Arc Bounce | Nảy 2 nhịp giảm biên độ + blink đỏ nhanh dần | P3 |
| 77 | Turret Barrel Spin-Up | Gia tốc xoay nòng + rung thân khi bắn liên thanh | P3 |
| 78 | Boss Phase Roar Wave | Sóng âm tròn đa lớp đẩy lùi hạt + trauma dài | P3 |
| 79 | Execution Bar Threshold | Thanh máu chớp vàng khi địch dưới ngưỡng kết liễu | P3 |
| 80 | Invulnerability Shield Blink | Nhấp nháy alpha bước nhảy + viền cyan bảo hộ | P3 |
| 81 | Katana Sheathe Delay Cut | Đóng vỏ kiếm → màn hình lóe sáng + vệt cắt ngang | P2 |
| 82 | Flail Ball Chain Swing | Con lắc Verlet nặng + va đập quán tính xoay | P3 |
| 83 | Spear Thrust Multi-Poke | Đâm liên hoàn 4 mũi lệch góc nhẹ + trail ngắn | P3 |
| 84 | Shock Baton Stun Jitter | Giật ngẫu nhiên vị trí tần số cao + tia điện bao quanh | P3 |
| 85 | Railgun Overcharge Blast | Tia ngắm hội tụ → giật màn hình ngang → khói tản | P2 |
| 86 | Shadow Clone Ambush | 3 bóng phân thân lao từ 3 hướng hội tụ một điểm | P3 |
| 87 | Dive Kick Diagonal Slam | Lao chéo + vệt gió + tiếp đất squash mạnh | P3 |
| 88 | Poison Cloud Lingering | Đám mây lục phập phồng + hạt bọt nổi trong vùng | P3 |
| 89 | Parry Window Bar | Thanh thời gian phản đòn thu nhỏ kèm vùng ngọt sáng | P3 |
| 90 | Reload Active Timing | Con trỏ chạy ngang thanh nạp đạn + flash khi bấm trúng | P3 |
| 91 | Crit Multiplier Zoom | Zoom tăng dần theo bội số x2/x4/x8 trong chuỗi | P3 |
| 92 | Ground Spike Eruption | Gai trồi lên tuần tự (stagger 0.04s) theo đường thẳng | P3 |
| 93 | Energy Drain Nova | Vòng hút ngược vào tâm rồi bung nổ ngược lại | P3 |
| 94 | Sonic Boom Cone | Nón sóng siêu thanh mở rộng theo vận tốc lao | P3 |
| 95 | Micro-Stagger Footwork | Bước giật lùi ngắn + bụi gót chân khi đỡ đòn | P3 |
| 96 | Weakpoint Target Lock | Dấu X xoay khóa đúng điểm yếu trước khi kích nổ | P3 |
| 97 | Boss Armor Plates Orbit | 4 khiên quay che thân + tách văng từng tấm khi vỡ | P3 |
| 98 | Vengeance Counter Glow | Tích sát thương nhận vào → phát sáng đỏ rực rồi xả | P3 |
| 99 | Melee Hitbox Debug Overlay | Bật/tắt khung hitbox màu theo pha Startup/Active/Recovery | P3 |
| 100 | Boss Kill Slow-Mo Panorama | Kéo chậm 0.15x + zoom ra toàn cảnh + burst hạt vàng | P2 |

---

## 2. UI & Tween (`ui-tween`)

| # | Demo | Kỹ thuật chính | Ưu tiên |
|--:|:--|:--|:-:|
| 1 | ✅ UI Micro-interactions Kit | Delayed HP, Card Flip 2.5D, Rolling Number, Stagger, Typewriter, Coin Arc | — |
| 2 | Popup Gallery (12 styles) | Pop, slide, zoom-blur, elastic, drop-bounce, fold | P1 |
| 3 | Juicy Button Lab | Hover lift, press squash, release overshoot, disabled shake | P1 |
| 4 | ✅ Gacha Card Reveal | Flip + rarity glow + burst + sheen | — |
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
| 51 | Hold-to-Confirm Button | Vòng tròn fill tăng dần + rung nhẹ + burst khi đầy 100% | P1 |
| 52 | Floating Action Menu | Nút + xoay 45° + bung 4 nút con theo cung tròn | P2 |
| 53 | Skill Cooldown Sweep | Overlay radial clock wipe + flash sẵn sàng khi hết hồi | P2 |
| 54 | Buff/Debuff Icon Stack | Trượt chèn icon mới + blink nhanh khi sắp hết hạn | P2 |
| 55 | Crafting Progress Anvil | Thanh rèn nảy theo nhịp búa + tia lửa đầu thanh | P2 |
| 56 | Upgrade Stat Delta Preview | Nhấp nháy phần chỉ số tăng thêm trước khi bấm nâng | P2 |
| 57 | Item Equip Slot Pulse | Vòng sáng quét ô trang bị + squash khi thả đồ vào | P2 |
| 58 | Loot Filter Tag Pop | Chip lọc bật/tắt với spring scale + đổi màu mượt | P3 |
| 59 | Minimap Ping Ripple | Vòng sóng mở rộng tại điểm ping + fade | P3 |
| 60 | Quest Tracker Collapse | Thu/mở danh sách nhiệm vụ mượt với stagger ẩn | P3 |
| 61 | XP Bar Level Overflow | Đầy 100% → flash vàng → tràn sang cấp tiếp theo liên hoàn | P1 |
| 62 | Boss HP Multi-Bar Stack | Thanh máu nhiều tầng màu tụt lần lượt với white-bar | P2 |
| 63 | Shield + HP Split Bar | Lớp giáp xanh bọc ngoài vỡ mảnh trước khi trừ máu đỏ | P2 |
| 64 | Floating Damage Stack | Nhiều số sát thương tự dạt vị trí để không đè nhau | P2 |
| 65 | Staggered Grid Exit | Rời màn hình theo đường chéo ngược lại khi đóng bảng | P3 |
| 66 | Context Radial Pie | Menu bánh xe chọn nhanh theo góc kéo chuột | P3 |
| 67 | Drag Ghost Preview | Bóng bán trong suốt đi theo con trỏ + highlight ô hợp lệ | P3 |
| 68 | Currency Insufficient Shake | Lắc ngang icon tiền + nháy đỏ nút khi không đủ vàng | P2 |
| 69 | Audio Equalizer Bars | 12 cột nhảy theo nhịp nhạc giả lập bằng sin đa tần | P3 |
| 70 | Stepper Wizard Progress | Đường nối lấp đầy giữa các bước 1 → 2 → 3 → 4 | P3 |
| 71 | Circular Radar Stat Chart | Đa giác 6 chỉ số biến hình mượt khi đổi nhân vật | P2 |
| 72 | Split-Flap Scoreboard | Bảng lật số kiểu sân bay cho đồng hồ/tỉ số | P3 |
| 73 | Magnifier Dock Bar | Thanh icon kiểu macOS Dock phóng to theo khoảng cách chuột | P2 |
| 74 | Segmented Pill Slider | Con trượt nền trượt đàn hồi giữa các tab chọn | P2 |
| 75 | Keybind Press Highlight | Phím bấm ảo lún xuống + lóe sáng khi gõ phím thật | P3 |
| 76 | Copy-to-Clipboard Morph | Icon copy biến thành dấu tick xanh rồi hồi lại | P3 |
| 77 | Empty State Bobbing | Hình minh họa trôi nhẹ + nút CTA thở mời gọi | P3 |
| 78 | Victory Banner Unfurl | Cuộn giấy/ruy băng mở từ giữa ra 2 bên kèm sao | P2 |
| 79 | Defeat Crack Vignette | Chữ vỡ nhẹ + màn tối dần + nút Retry nảy vào | P3 |
| 80 | Tutorial Spotlight Mask | Lỗ tròn cắt sáng thu phóng dẫn mắt tới nút mục tiêu | P2 |
| 81 | Finger Tap Guide Loop | Bàn tay hướng dẫn chạm + vòng gợn sóng lặp | P3 |
| 82 | Swipe-to-Unlock Slider | Kéo thanh trượt tới cuối bung khóa + particle | P3 |
| 83 | Multi-Select Check Cascade | Nút "Chọn tất cả" tích lần lượt từng ô cách nhau 30ms | P3 |
| 84 | Price Tag Slash Discount | Gạch chéo giá cũ + nảy giá mới màu xanh lá | P3 |
| 85 | VIP Tier Badge Shine | Huy hiệu quay nghiêng nhẹ + vệt sáng sheen định kỳ | P3 |
| 86 | Server Ping Pulse Dot | Chấm trạng thái phát sóng tỏa tròn theo độ trễ | P3 |
| 87 | Drawer Edge Peek | Kéo nhẹ mép màn hình hé mở ngăn kéo với lực cản | P3 |
| 88 | Notification Bell Ring | Chuông lắc tắt dần (damped sin) + chấm đỏ nảy | P3 |
| 89 | Bookmark Ribbon Drop | Dải ruy băng thả xuống từ mép trên với bounceOut | P3 |
| 90 | Floating Score Combo Pill | Pill "x5" rung mạnh theo mỗi lần cộng dồn mới | P3 |
| 91 | Dialog Choice Hover Fan | 3 lựa chọn hội thoại xòe nhẹ khi rê chuột | P3 |
| 92 | Character Select Spotlight | Đèn rọi trượt sang nhân vật vừa chọn + idle pop | P2 |
| 93 | Guild War Banner Wave | Cờ bang hội rung nhẹ theo gió kết hợp badge số | P3 |
| 94 | Patch Notes Reveal Card | Thẻ cập nhật lật từng mục kèm tag NEW nảy | P3 |
| 95 | Patchwork Mosaic Preloader | Mảnh ghép bay về tâm ghép thành logo | P3 |
| 96 | Kinetic Scroll Header | Thu nhỏ tiêu đề & mờ nền mượt theo vị trí cuộn | P3 |
| 97 | Elastic Pull Tab | Thẻ kéo mép phải dãn cong Bezier theo lực kéo | P3 |
| 98 | Staggered Trophy Shelf | Trưng bày cúp sáng bóng lần lượt kèm sao lấp lánh | P3 |
| 99 | Countdown Timer Urgent Shake | Rung nhẹ toàn bộ đồng hồ trong 3 giây cuối | P3 |
| 100 | Complete HUD Boot Sequence | Trình tự dựng toàn bộ HUD trận đấu từ 0ms → 800ms | P1 |

---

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
| 51 | Inner Glow Pulsing | SDF/alpha erosion tạo phát sáng bên trong sprite | P2 |
| 52 | Chromatic Trail Echo | Sample 3 UV trễ màu R/G/B tạo tàn ảnh cầu vồng | P2 |
| 53 | Radial Speed Blur | Sample 8 bước dọc vector từ tâm màn hình | P2 |
| 54 | Directional Motion Blur | Sample dọc vector vận tốc truyền qua uniform `vec2` | P2 |
| 55 | Kaleidoscope Mirror | Gấp góc cực (polar fold) tạo kính vạn hoa | P3 |
| 56 | Fisheye / Magnify Lens | Bẻ cong UV lồi quanh tâm con trỏ | P2 |
| 57 | Black Hole Gravity Lens | Hút xoắn UV quanh tâm tối kèm viền phát sáng | P3 |
| 58 | God Rays 2D | Tia sáng hướng tâm (radial occlusion blur) | P2 |
| 59 | Underwater Caustic Screen | Áp chiếu sáng gợn nước toàn khung qua RenderTexture | P3 |
| 60 | Frost Breath Corner | Băng kết tinh dần từ 4 góc vào trong | P3 |
| 61 | Burn Paper Edge | Mép giấy cháy đen + tro hồng trước khi mất | P3 |
| 62 | Pixel Grid LCD | Giả lập lưới subpixel RGB máy GameBoy/LCD | P3 |
| 63 | GameBoy 4-Color Quantize | Ánh xạ độ sáng về 4 sắc xanh cổ điển | P3 |
| 64 | Sepia Old Film | Tông nâu cổ + hạt nhiễu + vệt xước dọc | P3 |
| 65 | Night Vision Green | Tăng sáng + nhiễu hạt + vòng ống nhòm | P3 |
| 66 | Thermal Heatmap | Ánh xạ độ sáng sang phổ nhiệt xanh-vàng-đỏ | P3 |
| 67 | Sobel Edge Neon | Phát hiện biên Sobel tô màu neon trên nền tối | P2 |
| 68 | Halftone Comic Dots | Chấm tram in báo xoay góc theo luma | P3 |
| 69 | Crosshatch Pen Shader | Gạch chéo theo độ tối không cần texture ngoài | P3 |
| 70 | Glitch Block Displacement | Khối vuông nhảy UV ngẫu nhiên theo tick | P3 |
| 71 | Scanline Reveal Vertical | Kéo mành lộ hình từ trên xuống kèm vạch laser | P2 |
| 72 | Dual-Texture Blend Mask | Trộn 2 lớp ảnh theo mask động | P3 |
| 73 | Scrolling Cloud Shadow | Bóng mây cuộn chéo phủ lên bản đồ 2D | P3 |
| 74 | Flag Ripples Vertex+Frag | Kết hợp biến dạng đỉnh + bóng nếp vải | P2 |
| 75 | Grass Blade Wind Shear | Nghiêng phần trên (`a_texCoord.y`) theo sóng gió | P2 |
| 76 | Water Line Reflection | Phản chiếu lật Y dưới đường mực nước kèm sóng | P3 |
| 77 | Neon Tube Flicker | Phát sáng lõi trắng + quầng màu + chập chờn điện | P3 |
| 78 | Laser Core Gradient | Lõi trắng chói + halo màu + nhấp nhô plasma | P2 |
| 79 | Electric Arc Shader | Tia sét FBM 1D dọc đường UV giữa 2 đầu | P2 |
| 80 | Force Field Impact | Vòng tròn va chạm sáng cục bộ tại `hitPos` trên khiên | P2 |
| 81 | Stealth Cloak Refraction | Khúc xạ nền méo nhẹ + viền lấp lánh tàng hình | P2 |
| 82 | Sandstorm / Dust Scroll | Hai lớp nhiễu cuộn lệch tốc độ phủ màn | P3 |
| 83 | Rainbow Spectrum Sweep | Dải cầu vồng HSV chạy chéo cho vật phẩm Mythic | P2 |
| 84 | Metallic Specular Glint | Phản xạ gương sắc nét quét theo hướng ánh sáng | P3 |
| 85 | Emboss / Relief 2D | Chạm nổi bằng hiệu 2 mẫu texture lệch 1 texel | P3 |
| 86 | Tilt-Shift Miniature | Blur trên/dưới theo băng ngang giữ nét vùng giữa | P3 |
| 87 | Pixelated Dissolve Blocks | Tan biến theo từng ô pixel vuông thay vì mượt | P2 |
| 88 | Shattered Mirror UV | Phân mảnh Voronoi lệch hướng UV từng mảnh vỡ | P3 |
| 89 | Spiral Wipe Transition | Xoay xoắn ốc biến hình chuyển cảnh | P3 |
| 90 | Heartbeat Pulse Ring | Phóng to nhẹ UV theo nhịp tim đồng bộ | P3 |
| 91 | UI Glassmorphism Blur | Mờ hậu cảnh cục bộ (RT blur + viền sáng) | P2 |
| 92 | Aura Flame Border | Ngọn lửa FBM liếm quanh viền alpha của nhân vật | P2 |
| 93 | Subsurface Glow Leaf | Ánh sáng xuyên qua lá cây theo hướng mặt trời | P3 |
| 94 | Raindrop Screen Streaks | Giọt nước chảy dọc trên kính làm nhòe nhẹ hậu cảnh | P3 |
| 95 | Starburst Lens Flare | Tia sáng lóe hình sao từ điểm sáng nhất | P3 |
| 96 | Paper Fold Corner Curl | Uốn góc trang giấy theo tọa độ kéo chuột | P3 |
| 97 | Matrix Digital Rain | Cột ký tự/vệt sáng rơi procedural trong fragment | P3 |
| 98 | Stained Glass Outline | Ô màu rực rỡ ngăn bởi viền chì đen | P3 |
| 99 | Dynamic UV Scroll Ribbon | Cuộn UV mượt cho vệt kiếm/nước chảy không giật | P2 |
| 100 | Multi-Pass Shader Composer | Bật/tắt 4 lớp hậu kỳ nối tiếp qua RenderTexture | P1 |

---

## 4. Procedural (`procedural`)

| # | Demo | Kỹ thuật chính | Ưu tiên |
|--:|:--|:--|:-:|
| 1 | ✅ Spring & Easing Lab | Second-Order (f, z, r) + step response + Easing Racer | — |
| 2 | ✅ IK & Verlet Playground | Two-Bone IK, FABRIK, FollowChain snake, Verlet cape/rope | — |
| 3 | ✅ Spider Foot Stepper | `ProceduralFootStepper2D`, bước luân phiên (tripod gait), 2-Bone IK chân + dust | — |
| 4 | ✅ Catmull-Rom Path Follower | Arc-length LUT, tốc độ đều, orient (`spline-boids-lab`) | — |
| 5 | Smooth Camera Follow 2D | Look-ahead, deadzone, damp | P1 |
| 6 | Velocity Squash & Lean | Volume-preserving squash theo vận tốc | P1 |
| 7 | Tentacle Creature | FABRIK + wave + suction cups | P1 |
| 8 | ✅ Boids Flocking | Separation/alignment/cohesion, Zero-GC (`spline-boids-lab`) | — |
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
| 51 | Quadruped Gallop Gait | 4 chân pha phi nước đại + uốn sống lưng | P2 |
| 52 | Centipede Undulation | 16 đốt thân lượn sóng + 32 chân bước theo pha | P2 |
| 53 | Bipedal Foot Planting | Đặt chân lên địa hình dốc (raycast giả lập + IK) | P2 |
| 54 | Grappling Hook Swing | Con lắc dây có độ dài thay đổi + lực ly tâm | P2 |
| 55 | Spring Camera Deadzone | Hộp vùng chết + look-ahead mượt theo vận tốc | P2 |
| 56 | Fluid 2D SPH-Lite | 80 hạt chất lỏng nảy trong bình nghiêng theo chuột | P3 |
| 57 | Voronoi Fracture Pieces | Vỡ đa giác thành mảnh bay theo xung lực | P3 |
| 58 | Magnetic Field Lines | Hạt sắt xếp hướng dọc 2 cực nam châm kéo thả | P3 |
| 59 | Gravity Well Slingshot | Phóng hành tinh bay vòng cung quanh hố đen | P3 |
| 60 | Elastic Sling Shot | Kéo dây ná 2 nhánh + tính quỹ đạo ném dự đoán | P2 |
| 61 | Ragdoll Puppet Strings | Con rối treo 5 dây Verlet điều khiển từ trên | P3 |
| 62 | Worm Crawling Peristalsis | Co giãn từng đốt giun đất tiến tới | P3 |
| 63 | Flapping Bird Wing IK | Vỗ cánh 2 đốt + lực nâng + lông đuôi trễ | P3 |
| 64 | Car Drift Tire Marks | Lái xe góc trượt + vệt bánh xe fade | P2 |
| 65 | Motorcycle Wheelie Spring | Giảm xóc trước/sau + bốc đầu theo gia tốc | P3 |
| 66 | Skateboard Ollie & Grind | Nghiêng ván theo điểm chạm + cân bằng | P3 |
| 67 | Springy Antenna / Ears | Tai thỏ/ăng-ten nảy bậc 2 theo gia tốc đầu | P2 |
| 68 | Liquid Slosh Beaker | Cốc nước nghiêng theo con lắc 2D + bọt | P3 |
| 69 | Buoyancy Floating Crates | Hộp gỗ nổi bập bềnh trên sóng nước sin | P3 |
| 70 | Chain Reaction Dominoes | Đổ domino theo đường cong spline | P3 |
| 71 | Newton's Cradle Sim | Va chạm bảo toàn động lượng 5 quả cầu | P3 |
| 72 | Gear Train Kinematics | Hệ bánh răng ăn khớp tỷ số truyền động | P3 |
| 73 | Theo Jansen Strandbeest | Cơ cấu liên kết 8 thanh bước đi cơ khí | P3 |
| 74 | Procedural Cloud Morph | Đám mây từ các vòng tròn giao thoa dãn nở | P3 |
| 75 | Lightning Arc Between Nodes | Tia sét nối 2 cực kéo thả + phân nhánh | P2 |
| 76 | Rope Ladder Climb | Thang dây Verlet đung đưa khi nhân vật leo | P3 |
| 77 | Flagellum / Tadpole Swim | Bơi lượn hình sin biên độ tăng dần về đuôi | P3 |
| 78 | Fireflies Swarm Behavior | Đom đóm bay ngẫu nhiên + nhấp nháy pha lệch | P3 |
| 79 | Predator-Prey Boids | Đàn cá né kẻ săn mồi theo thời gian thực | P2 |
| 80 | Flow Field Pathfinding | Mũi tên trường dòng chảy dẫn hàng trăm hạt | P3 |
| 81 | Verlet Hair Ponytail | Tóc đuôi ngựa phản ứng khi nhân vật nhảy/lướt | P2 |
| 82 | Spring-Damper Door Swing | Cửa tự đóng bật lố rồi dừng mượt | P3 |
| 83 | Procedural Vine Growth | Dây leo mọc xoắn + nở hoa dọc đường đi | P3 |
| 84 | Magnetic Letters Repel | Chữ né con trỏ chuột rồi lò xo quay về vị trí | P2 |
| 85 | Constellation Line Connect | Nối dây tự động khi các điểm lại gần nhau | P3 |
| 86 | Acoustic Chladni / Wave Grid | Lưới điểm dao động theo 2 nguồn sóng giao thoa | P3 |
| 87 | Elastic Web Trampoline | Mạng nhện biến dạng theo trọng lượng vật rơi | P3 |
| 88 | Crane Cable & Swinging Load | Cần cẩu xoay + dây cáp đung đưa vật nặng | P3 |
| 89 | Procedural Stair Climbing | Bước chân tự khớp bậc thang nhiều độ cao | P3 |
| 90 | Metronome Synchronization | 5 con lắc đồng bộ dần pha trên bệ lò xo | P3 |
| 91 | Orbiting Shield Satellites | Vệ tinh xoay + tránh va chạm + phóng khi click | P3 |
| 92 | Ribbon Flag in Gusty Wind | Cờ dải lụa 2D mô phỏng lực gió xoáy | P3 |
| 93 | Slime Mold / Physarum Trail | Tác nhân bám đường sáng tạo mạng lưới | P3 |
| 94 | Breathing Ribcage & Cape | Phối hợp 3 lớp dao động tạo dáng đứng sống | P3 |
| 95 | Angular Velocity Bank | Máy bay nghiêng cánh & kéo vệt khói đầu cánh | P2 |
| 96 | Procedural Footstep Audio Sync | Tự phát âm thanh đúng mốc chân chạm đất | P3 |
| 97 | Multi-Target Camera Framing | Tự zoom & dịch tâm bao trọn 2–4 nhân vật | P2 |
| 98 | Spring-Based Scroll Snap | Danh sách kéo nảy qua từng trang không dùng tween | P3 |
| 99 | Constraint-Based Chain Bridge | Cầu treo đứt mắt xích khi kéo lực vượt ngưỡng | P3 |
| 100 | Complete Procedural Boss | Thân + 6 chân IK + xúc tu FABRIK + đuôi Verlet | P1 |

---

## 5. Stylized (`stylized`)

| # | Demo | Kỹ thuật chính | Ưu tiên |
|--:|:--|:--|:-:|
| 1 | ✅ Stepped 12fps vs 60fps & Smear Frame | So sánh smooth 60 FPS vs stepped "on twos" (`targetFps`), smear crescent, onion skin, hit-stop | — |
| 2 | ✅ Smear Frames | Gộp vào demo #1 (lưỡi liềm smear kéo dài 2 khung vung nhanh) | — |
| 3 | Programmatic AnimationClip | `VectorTrack` / `RealTrack` tạo từ code | P1 |
| 4 | Spine Multi-Track Mixer | Track 0 locomotion + track 1 aim (khi có asset) | P1 |
| 5 | DragonBones Runtime Swap | Slot/skin swap + timeScale | P1 |
| 6 | Squash & Stretch Cartoon | Rubber-hose limbs | P1 |
| 7 | ✅ Anime Speed Lines | Radial/linear atlas speed lines giữ nhịp 12 Hz (`anime-impact-frames`) | P1 |
| 8 | ✅ Impact Frames (Manga) | Đảo đen/trắng và giữ khung theo thời gian ở 24 fps (`anime-impact-frames`) | P2 |
| 9 | Paper Cutout Puppet | Hinge rotation + jitter | P2 |
| 10 | ✅ Boil Lines | Viền silhouette dùng seed giữ trong ba khung (`anime-impact-frames`) | P2 |
| 11 | Hand-Drawn Wobble UI | Noise offset strokes | P2 |
| 12 | Limited Animation Holds | Key pose + hold + snap | P2 |
| 13 | Rubber Hose Walk | Bezier limbs walking | P2 |
| 14 | Chibi Bounce Idle | Big head lag + spring | P2 |
| 15 | Silhouette Readability | Toggle silhouette preview | P2 |
| 16 | ✅ Motion Lines & Puffs | Speed lines và bụi comic từ pool (`anime-impact-frames`) | P2 |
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
| 51 | Spider-Verse Comic Halftone | Kết hợp bước 12fps + chấm halftone chuyển động | P2 |
| 52 | Cuphead Film Grain & Gate | Nhấp nháy sáng + hạt bụi phim nhựa thập niên 1930 | P3 |
| 53 | Multiple-Limb Smear Blur | Vẽ 3 tay mờ song song thay vì 1 tay lúc đấm liên hoàn | P2 |
| 54 | Anime Hair Highlight Band | Dải bóng tóc trắng nhảy theo nảy đầu | P3 |
| 55 | Manga Onomatopoeia Pop | Chữ tượng thanh ("BAM!", "WHOOSH!") bật nảy theo đòn | P2 |
| 56 | Dry Brush Stroke Trail | Vệt mực khô xước khi vung vũ khí | P3 |
| 57 | Chalkboard Dust Sketch | Vẽ từng nét phấn trên bảng xanh kèm bụi rơi | P3 |
| 58 | Blueprint Technical Draw | Nét vẽ CAD trắng trên nền xanh dương tự dựng hình | P3 |
| 59 | Flipbook Page Corner Flip | Lật từng trang sách vẽ tay bằng mesh/scale | P3 |
| 60 | Stencil Spray Paint | Phun sơn lớp demi + hạt sương mép | P3 |
| 61 | Woodblock Ukiyo-e Wave | Sóng vẽ nét viền đậm kiểu Nhật nhảy nhịp chậm | P3 |
| 62 | Neon Cyberpunk Wireframe | Lưới khung dây phát sáng biến hình theo beat | P3 |
| 63 | Retro Vector Oscilloscope | Đường vẽ tia xanh phosphor có dư ảnh | P3 |
| 64 | Pixelated Fire & Smoke | Lửa lượng tử hóa theo ô lưới pixel 8x8 | P3 |
| 65 | Stop-Motion Clay Wobble | Biến dạng nhẹ bề mặt mỗi khi giữ khung đất nặn | P3 |
| 66 | Gouache Paint Reveal | Chổi cọ quét lộ tranh từng lớp | P3 |
| 67 | Morse / Glitch Morse Sign | Bảng đèn tín hiệu nhấp nháy có độ trễ sợi đốt | P3 |
| 68 | Paper Tear Transition | Xé đôi màn hình răng cưa lệch 2 phía | P3 |
| 69 | Comic Speech Tail Bounce | Đuôi bong bóng thoại co giãn theo vị trí nhân vật | P3 |
| 70 | Stickman Parkour Chain | Người que lộn nhào với 12 tư thế keyframe stepped | P2 |
| 71 | Eye Blink & Saccade Lab | Đảo mắt nhanh + chớp mí giữ 2 frame biểu cảm | P3 |
| 72 | Sweat Drop & Anger Vein | Biểu tượng cảm xúc anime bật nảy trên trán | P3 |
| 73 | Ghostly Spirit Wisp | Ngọn lửa ma trôi bước 15fps kèm vệt chấm | P3 |
| 74 | Shatter Impact Silhouette | Đen trắng tương phản cao trong 3 frame nổ | P2 |
| 75 | Lo-Fi Rain Window | Mưa nét thẳng + cửa sổ ấm rung nhẹ 12fps | P3 |
| 76 | Pinball Bumper Pop Art | Chấm nổ kiểu truyện tranh khi bóng chạm | P3 |
| 77 | 8-Bit Jump & Dust Poof | Nhân vật pixel nhảy giữ dáng + 4 hạt khói vuông | P3 |
| 78 | Chalk Hopscotch Trail | Dấu chân phấn hiện dần rồi mờ khi chạy | P3 |
| 79 | Pop-Up Book Diorama | Gập/mở các lớp giấy 2.5D dựng đứng từ mặt phẳng | P2 |
| 80 | Kaleido Mandala Draw | Vẽ đối xứng 8 trục tự động theo thời gian | P3 |
| 81 | Type-On Code Terminal | Chữ gõ + con trỏ nháy + dòng quét CRT | P3 |
| 82 | Cartoon Dizzy Bird Orbit | Chim bay vòng trên đầu khi nhân vật choáng | P3 |
| 83 | Elastic Eye Pop Take | Mắt lồi to 2.5x trong 2 frame rồi giật về | P3 |
| 84 | Dynamic Comic Gutter Zoom | Phóng to 1 ô truyện trong khi 3 ô kia tối lại | P3 |
| 85 | Sketch-to-Color Morph | Từ nét chì phác thảo dần tô màu hoàn chỉnh | P2 |
| 86 | Cutout Shadow Parallax | Rối bóng đa lớp với nguồn sáng đung đưa | P3 |
| 87 | Retro Arcade Attract Mode | Chữ nháy "INSERT COIN" + nền sao trượt | P3 |
| 88 | Ink Blot Rorschach Morph | Mực đối xứng biến hình liên tục | P3 |
| 89 | Comic Speed-Blur Background | Nền sọc ngang cuộn cực nhanh sau nhân vật đứng | P2 |
| 90 | Hand-Lettered Title Bounce | Từng chữ cái nhảy lệch pha + rung viền boil | P3 |
| 91 | Vinyl Record Scratch | Đĩa than quay + kim nhảy + giật lùi khi chạm | P3 |
| 92 | VHS Pause Static Band | Dải nhiễu ngang chạy qua khi bấm Pause | P3 |
| 93 | Stepped Cloth Flutter | Áo choàng bay ở 12fps trong khi người chạy 60fps | P2 |
| 94 | Action Pose Freeze Banner | Cắt khung nhân vật chéo màn hình kiểu Persona 5 | P1 |
| 95 | Brush Calligraphy Stroke | Nét bút lông dày mỏng theo tốc độ vẽ | P3 |
| 96 | Paper Airplane Fold & Glide | Gấp máy bay 3 bước rồi bay lượn Bezier | P3 |
| 97 | Glitch Silhouette Double | Bóng đỏ/xanh lệch 1 frame phía sau đòn đánh | P2 |
| 98 | Cartoon Anvil Drop | Rơi nhanh + nén bẹp 0.2x chiều cao + nảy | P3 |
| 99 | Beat-Synced Pose Snap | Chuyển pose cứng đúng nhịp trống BPM | P2 |
| 100 | Hybrid 12fps + Shader Combo | Stepped nhân vật + Halftone + Impact Frame | P1 |

---

## 6. Casual, Card & Gacha (`casual-card`)

| # | Demo | Kỹ thuật chính | Ưu tiên |
|--:|:--|:--|:-:|
| 1 | ✅ Deckbuilder Card Hand & Score Slam | Fan arc, Second-Order Spring, drag + Bezier arrow, Base × Mult slam (`CanvasAtlas` + `NodePool`) | — |
| 2 | ✅ Match-3 Swap, Match & Cascade | Swap spring, scale pop + burst hạt, rơi trọng lực theo cột + nảy tiếp đất (`match3-cascade-juice`) | — |
| 3 | Merge-2 Combine & Upgrade | Kéo 2 item nhập làm 1 → hút vào tâm + flash + pop-out cấp mới | P1 |
| 4 | Gacha 10-Pull Showcase | 10 thẻ bay vòng cung xếp lưới + lật từng lá + nổ vàng SSR | P1 |
| 5 | Prize Wheel Spin & Tick | Gia tốc góc → ma sát giảm tốc + chốt gõ nảy mỗi vạch chia | P1 |
| 6 | Slot Machine Reel Spin | 3–5 cột cuộn loop mờ + dừng lệch nhịp + overshoot cuối | P1 |
| 7 | Dice Roll 2.5D Bounce | Ném xúc xắc parabol + nảy bàn + xoay mặt + flash kết quả | P2 |
| 8 | Solitaire Card Cascade | Thác bài nảy đập mép dưới rơi tàn ảnh kiểu thắng Solitaire | P2 |
| 9 | Bubble Shooter Aim & Pop | Tia phản xạ tường chấm tròn + nổ chuỗi bong bóng rơi | P2 |
| 10 | Tile Connect / Mahjong Pair | Đường nối gấp khúc vuông góc lóe sáng rồi biến mất | P2 |
| 11 | Booster Rocket & Bomb Clear | Tên lửa bay thẳng dọn hàng/cột + rung bảng | P2 |
| 12 | Coin Pusher / Pachinko Pegs | Hạt rơi va chạm chốt nảy + tích điểm khay dưới | P2 |
| 13 | Card Pack Tear & Open | Kéo rách mép túi bài → tia sáng bung từ khe hở | P1 |
| 14 | Idle Tycoon Cash Fountain | Máy sinh tiền phun xu đều đặn nhảy số liên tục | P2 |
| 15 | Bingo Ball Draw & Daub | Bóng nảy vào khay + đóng dấu mực nảy trên ô bảng | P2 |
| 16 | Crossword / Word Tile Snap | Chữ kéo vào ô nam châm snap + sáng sóng cả từ đúng | P2 |
| 17 | Jigsaw Piece Lock Flash | Ghép đúng mảnh → lóe đường viền sáng nối liền cụm | P2 |
| 18 | Pinata / Egg Tap Crack | Mỗi cú tap rung + nứt thêm vết → vỡ tung quà | P2 |
| 19 | Claw Machine Grab & Drop | Càng hạ xuống, kẹp gắp lắc Verlet khi kéo lên | P2 |
| 20 | Board Game Token Hop | Quân cờ nhảy từng ô theo bước tung xúc xắc | P2 |
| 21 | Dominoes Tile Place & Score | Đặt quân khớp số + tia nối cộng điểm | P3 |
| 22 | Plinko Peg Bounce Multiplier | Bi rơi qua lưới đinh rớt vào ô nhân x0.5..x10 | P2 |
| 23 | Scratch-Off Foil Card | Cào lớp bạc lộ biểu tượng bên dưới + tia sáng | P3 |
| 24 | Candy / Jelly Wobble Grid | Ô kẹo nảy thạch đồng loạt khi hàng bên cạnh nổ | P2 |
| 25 | Tower Stack Drop & Slice | Thả tầng đúng khớp → giữ nguyên + lệch → cắt rơi | P2 |
| 26 | Fruit Merge (Suika-style) | Va chạm phồng to + biểu cảm vui khi hợp nhất | P2 |
| 27 | Pet Feed & Heart Pop | Kéo thức ăn tới miệng + nhai squash + tim bay | P3 |
| 28 | Farm Harvest Swipe | Lướt ngón tay thu hoạch hàng loạt lúa/quả bay về kho | P2 |
| 29 | Cooking Pan Toss & Sizzle | Hất chảo parabol + khói bốc + thanh nhiệt ngọt | P3 |
| 30 | Fishing Reel Tension | Cá kéo dây cong cần câu + vùng kéo an toàn | P2 |
| 31 | Treasure Map Path Unlock | Đường chấm đỏ vẽ nối từng chặng qua 5 đảo | P3 |
| 32 | Lucky Chest Pick 1 of 3 | 3 rương nảy mời gọi → mở 1 rương, 2 rương kia hé lộ | P2 |
| 33 | Multiplier Fever Mode | Nền cháy viền vàng + thẻ nảy theo nhịp khi Fever | P2 |
| 34 | Card Burn / Exhaust | Thẻ bị thiêu hủy bằng shader Dissolve khi dùng xong | P2 |
| 35 | Card Freeze / Lock Chain | Xích sắt/băng phủ lên thẻ không cho kéo | P3 |
| 36 | Deck Shuffle Riffle | Xào bài 2 chồng đan xen nhau theo nhịp nhanh | P2 |
| 37 | Discard Pile Swoop | Thẻ bay thu nhỏ xoay tròn vào chồng bài bỏ | P3 |
| 38 | Poker Hand Rank Banner | Bắn thông báo "FULL HOUSE!" + gạch chân phát sáng | P2 |
| 39 | Joker Trigger Chain | 5 lá Joker nảy tuần tự từ trái sang phải cộng dồn xMult | P1 |
| 40 | Chip Stack Toss | Chồng phỉnh bay vòng cung xếp chồng lún nhẹ | P3 |
| 41 | Roulette Ball Orbit | Bi quay ngược chiều vòng xoay rồi nảy vào ô số | P3 |
| 42 | Energy Bolt Refill Arc | Tia năng lượng bay từ bình sang thanh chơi | P3 |
| 43 | Color Sort Tube Pour | Nghiêng ống + dòng nước rót mượt vào ống đích | P2 |
| 44 | Screw Puzzle Unscrew | Vặn ốc xoay lên + tấm kính rơi theo trọng lực | P2 |
| 45 | Parking Jam Car Slide | Xe trượt va chạm nhún nhẹ + chạy thoát ra đường | P3 |
| 46 | Block Blast Line Clear | Hàng đủ ô sáng trắng rồi vỡ thành mảnh vuông | P2 |
| 47 | Rhythm Tile Tap Hit | Nốt rơi trúng vạch → vòng sáng + PERFECT stamp | P2 |
| 48 | Sticker Album Stick | Kéo sticker đặt vào sách → ép phẳng + lấp lánh | P3 |
| 49 | Potion Craft Stirring | Khuấy vạc xoáy màu + bong bóng + khói kết quả | P3 |
| 50 | Room Decor Pop-In | Nội thất rơi từ trên + squash khi đặt xuống phòng | P2 |
| 51 | Shop Shelf Restock | Hàng cũ trượt ra, hàng mới nảy stagger vào kệ | P3 |
| 52 | Conveyor Belt Factory | Sản phẩm chạy băng chuyền + đóng dấu nảy | P3 |
| 53 | Coin Magnet Sweep | Hút toàn bộ xu rơi trên màn hình về ví | P2 |
| 54 | Card Foil Hologram Tilt | Thẻ hiếm đổi màu cầu vồng theo góc nghiêng chuột | P2 |
| 55 | Boss Blind Debuff Shake | Thẻ bị vô hiệu hóa lắc ngang + xámRec709 | P3 |
| 56 | Relic Passive Proc Flash | Cổ vật trên thanh trên nháy sáng nhảy nhẹ khi kích hoạt | P2 |
| 57 | Mana Crystal Refill | Viên pha lê nạp đầy ánh sáng từng viên mỗi lượt | P3 |
| 58 | Turn Banner "YOUR TURN" | Băng chữ lao ngang dừng gấp giữa màn hình | P2 |
| 59 | Gem Socket Insert | Gắn ngọc vào nhẫn → tỏa sóng + đổi màu hào quang | P3 |
| 60 | Card Upgrade Anvil | Thẻ đập búa lóe sáng đổi viền thường → vàng | P2 |
| 61 | Bubble Pop Chain Combo | Nổ dây chuyền chậm 40ms mỗi bước tăng cao độ âm | P2 |
| 62 | Digging Dirt Tile Reveal | Cào từng lớp đất cát lộ kho báu bên dưới | P3 |
| 63 | Origami Gift Ribbon | Kéo tuột dây ruy băng mở nắp hộp quà | P3 |
| 64 | Daily Streak Flame | Ngọn lửa chuỗi ngày cháy to dần theo số ngày | P3 |
| 65 | Card Draw Fan Refill | Bù đủ bài trên tay sau khi đánh 2 lá | P2 |
| 66 | Battle Card Clash | 2 thẻ lao vào giữa va chạm → thẻ thua vỡ tan | P2 |
| 67 | Wheel Fever Segment Grow | Ô trúng thưởng phồng to nổi bật trước khi phát quà | P3 |
| 68 | Star Chest Milestone | Mở mốc 10/20/30 sao trên thanh phần thưởng | P3 |
| 69 | Card Tooltip Hover Card | Bảng giải thích trượt mượt cạnh lá bài đang giữ | P2 |
| 70 | Tile Flip Memory Match | Lật 2 ô giống nhau → chớp xanh bay biến; sai → lật úp | P3 |
| 71 | Hammer Booster Smash | Búa khổng lồ từ trên đập xuống 1 ô bảng | P2 |
| 72 | Rainbow Disco Ball Clear | Quả cầu bắn tia laser tới toàn bộ ô cùng màu | P2 |
| 73 | Gold Bar Stack Counter | Đếm thỏi vàng xếp tháp tăng dần độ cao | P3 |
| 74 | Mini-Golf Putt & Cup | Kéo lực đánh bóng nảy tường rơi lỗ cờ rung | P3 |
| 75 | Archery Target Bullseye | Mũi tên cắm rung đuôi + tâm bia nảy | P3 |
| 76 | Brick Breaker Ball Trail | Bóng đập gạch vỡ mảnh + thanh đỡ co giãn | P3 |
| 77 | 2048 Tile Merge Slide | Ô trượt mượt + nhập đôi phồng to 1.25x backOut | P2 |
| 78 | Minesweeper Flood Reveal | Mở loang BFS từng vòng cách nhau 25ms | P3 |
| 79 | Sudoku Row Complete Wave | Sóng sáng quét qua 9 ô khi hoàn thành hàng | P3 |
| 80 | Bingo Full-House Confetti | Nổ pháo giấy toàn màn hình + nháy dòng thắng | P3 |
| 81 | Card Discard Burn Trail | Thẻ trượt ra mép phải kèm vệt tro nóng | P3 |
| 82 | Pet Evolution Flash | Bóng trắng rung nhanh → chớp màn → hình dạng mới | P2 |
| 83 | Tycoon Truck Delivery | Xe tải chạy vào kho + nảy nhả hàng + tiền bay | P3 |
| 84 | Bakery Cake Layer Stack | Thả lớp bánh + kem phồng + trang trí dâu rơi | P3 |
| 85 | Jewelry Polish Shine | Đánh bóng viên kim cương tạo tia lấp lánh chéo | P3 |
| 86 | Balloon Dart Pop | Phi tiêu bay cong đâm nổ bóng lộ phần thưởng | P3 |
| 87 | Card Mulligan Swap | Đánh dấu lá muốn đổi → bay đi & rút lá thay thế | P2 |
| 88 | Mystery Box Shake & Peek | Hộp quà nhảy lắc hé nắp ló sáng trước khi bung | P2 |
| 89 | Season Pass Claim All | Bấm nhận tất cả → chuỗi quà bay dồn vào túi | P2 |
| 90 | Piggy Bank Break | Đập heo đất vỡ mảnh + mưa xu nảy sàn | P2 |
| 91 | Match-3 Hint Pulse | 2 ô gợi ý nhấp nhô tráo nhẹ mời người chơi kéo | P3 |
| 92 | Card Target Reticle Lock | Kéo bài tấn công khóa tia ngắm vào đúng quái | P2 |
| 93 | Boss Blind Score Target | Thanh điểm bùng lửa vượt mốc Blind Score | P2 |
| 94 | Sticker Stamp Book | Đóng dấu "COLLECTED" đập mạnh + bụi mực | P3 |
| 95 | Fortune Cookie Crack | Bẻ đôi bánh may mắn mở dải giấy lời chúc | P3 |
| 96 | Auction Bid Countdown | Đồng hồ đấu giá bật xanh lại mỗi lần tăng giá | P3 |
| 97 | Card Rarity Border Glow | Quét ánh sáng quanh viền thẻ SSR/UR | P2 |
| 98 | Arcade Coin Insert | Đẩy đồng xu vào khe máy game lóe đèn khởi động | P3 |
| 99 | Trophy Spin Showcase | Cúp xoay 2.5D + 4 đốm sáng lấp lánh xoay quanh | P3 |
| 100 | Complete Gacha + Deck Combo | Mở túi → rút 5 thẻ → quạt bài → đánh đòn nổ điểm | P1 |

---

## 7. Camera, Transitions & Cinematics (`camera-transitions`)

| # | Demo | Kỹ thuật chính | Ưu tiên |
|--:|:--|:--|:-:|
| 1 | ✅ Smooth Follow & Look-Ahead | Exponential damp + deadzone + nhìn trước hướng chạy (`camera-director-lab`) | — |
| 2 | ✅ Multi-Target Framing Cam | Tự tính bounding box 2–4 nhân vật để zoom & căn tâm (`camera-director-lab`) | — |
| 3 | ✅ RenderTexture Screen Wipes | Iris, diamond và clock dùng Mask Graphics stencil thay cho RenderTexture (`screen-transition-gallery`) | P1 |
| 4 | Trauma Shake Lab | So sánh Perlin/Multi-Sine Trauma, Linear vs Trauma² | P1 |
| 5 | ✅ Directional Kick & Recoil | Giật camera theo vector bắn + zoom punch hồi mượt (`camera-director-lab`) | — |
| 6 | ✅ Parallax 5-Layer Scroller | Trời, núi xa, rừng, sàn, tiền cảnh lệch tốc độ (`camera-director-lab`) | — |
| 7 | ✅ Cutscene Letterbox Bars | Hai dải đen điện ảnh trượt vào + đổi khung hình (`camera-director-lab`) | — |
| 8 | Camera Rail / Spline Pan | Camera trượt đều dọc đường cong Catmull-Rom giới thiệu map | P2 |
| 9 | Split-Screen 2-Player Cam | 2 Camera render 2 nửa màn hình hoặc 2 RenderTexture | P2 |
| 10 | Minimap Live Camera | Camera phụ render góc nhỏ qua RenderTexture bo tròn | P2 |
| 11 | Sniper Scope Zoom Lens | Vùng ống ngắm phóng đại 2.5x + viền tối xung quanh | P2 |
| 12 | Camera Confiner Bounds | Kẹp mượt camera không vượt ra ngoài biên bản đồ | P2 |
| 13 | ✅ Boss Intro Pan & Title | Lia camera tới Boss + chậm lại + hiện tên Boss lớn (`camera-director-lab`) | — |
| 14 | Handheld Breath Sway | Rung nhẹ tần số thấp tạo cảm giác máy quay cầm tay | P2 |
| 15 | Dutch Angle / Combat Tilt | Nghiêng nhẹ góc camera khi nhân vật tăng tốc/chí mạng | P3 |
| 16 | Impact Zoom & Hold | Zoom vào 20% trong lúc Hit-Stop rồi bung ra | P2 |
| 17 | ✅ Room-to-Room Zelda Scroll | Hai cảnh trượt ngang liền nhau với quadInOut (`screen-transition-gallery`) | P2 |
| 18 | Pixelate Scene Transition | Màn hình vỡ dần thành ô pixel lớn rồi rõ lại ở cảnh mới | P2 |
| 19 | ✅ Ink Blot Screen Wipe | Các đốm mực stencil với viền gợn theo seed (`screen-transition-gallery`) | P3 |
| 20 | ✅ Venetian Blinds Wipe | Mười dải màn sáo tiết lộ cảnh đích (`screen-transition-gallery`) | P3 |
| 21 | ✅ Curtain Stage Open | Rèm đỏ kéo sang hai bên và nhún mép dưới (`screen-transition-gallery`) | P3 |
| 22 | Shatter Glass Transition | Màn hình cũ nứt và rơi từng mảnh để lộ cảnh mới | P3 |
| 23 | ✅ Motion-Blurred Whip Pan | Lia qua hai cảnh với speed streak từ atlas (`screen-transition-gallery`) | P3 |
| 24 | Dialogue Focus Shift | Lia camera & zoom nhẹ sang nhân vật đang nói | P2 |
| 25 | Slow-Mo Death Cam | Camera xoay chậm quanh nhân vật ngã + desaturate | P3 |
| 26 | Camera Shake Directionality | Rung ngang khi đấm ngang, rung dọc khi dậm đất | P2 |
| 27 | Sub-Pixel Camera Snap | So sánh camera pixel-perfect với camera sub-pixel | P3 |
| 28 | Weather Camera Vignette | Mưa/tuyết dày hơn ở rìa khung camera | P3 |
| 29 | Camera Flashbang Whiteout | Chớp trắng giảm dần về bình thường + ù tai giả lập | P3 |
| 30 | Picture-in-Picture Replay | Khung nhỏ góc phải phát lại cú đánh vừa rồi | P3 |
| 31 | Dynamic Cam Lead on Aim | Kéo tâm ngắm về phía nào camera dịch thêm 25% hướng đó | P2 |
| 32 | Chase Sequence Cam | Camera lùi nhẹ khi có vật khổng lồ đuổi phía sau | P3 |
| 33 | Elevator Vertical Scroll | Nền cuộn tốc độ tăng dần + rung nhẹ cabin thang máy | P3 |
| 34 | Dream / Flashback Blur | Viền mờ trắng + sóng lượn nhẹ + chữ nghiêng | P3 |
| 35 | Page Turn Transition | Lật trang sách chuyển từ chương 1 sang chương 2 | P3 |
| 36 | Burn-Out Film Transition | Phim cháy sáng ở giữa rồi tối đen chuyển cảnh | P3 |
| 37 | Hexagon Grid Transition | Lưới tổ ong lật từng ô theo sóng chéo | P3 |
| 38 | Radial Star Wipe | Ngôi sao 5 cánh thu phóng ở tâm màn hình | P3 |
| 39 | Camera Anchor Zones | Chuyển mượt vùng giới hạn khi bước vào đấu trường Boss | P2 |
| 40 | Turntable Turret Preview | Xoay vòng giới thiệu vật phẩm 2.5D + nền sáng | P3 |
| 41 | Underwater Camera Bob | Nhấp nhô chậm + sắc sai nhẹ + hạt nổi | P3 |
| 42 | Earthquake Persistent Shake | Rung nền liên tục kết hợp đá rơi từ trần | P3 |
| 43 | Sniper Bullet Cam Follow | Camera bay bám theo viên đạn tới mục tiêu slow-mo | P2 |
| 44 | UI-to-World Camera Sync | Chiếu vị trí Node 3D/World sang tọa độ HUD chính xác | P2 |
| 45 | Parallax Tilt on Mouse | Toàn bộ 4 lớp cảnh nghiêng theo vị trí con trỏ menu | P2 |
| 46 | Radar Sweep Overlay | Tia quét xanh xoay tròn quét lộ mục tiêu ẩn | P3 |
| 47 | Time-Rewind Glitch Wipe | Tua ngược kèm nhiễu sọc ngang + đổi màu | P3 |
| 48 | Cinematic Title Card Intro | Nền tối + vệt sáng cắt ngang + logo nảy vào | P2 |
| 49 | Camera Heartbeat Zoom | Nhịp thu phóng nhẹ 2 nhịp khi còn ít máu | P3 |
| 50 | Staggered Tile Reveal | Màn hình chia 8×6 ô lần lượt thu nhỏ biến mất | P3 |
| 51 | Focus Pull Depth Blur | Làm mờ tiền cảnh hoặc hậu cảnh bằng RenderTexture | P3 |
| 52 | Isometric Cam Pan & Zoom | Kéo pan quán tính + zoom mượt về vị trí con trỏ | P2 |
| 53 | Dual-Stage Boss Transition | Vỡ sàn → camera rơi theo dọc trục Y xuống tầng 2 | P3 |
| 54 | Lightning Bolt Silhouette | Chớp sáng lộ toàn bộ bóng đen nhân vật trong 3 frame | P3 |
| 55 | Comic Strip Split Cutscene | 3 khung cảnh hoạt động đồng thời lệch nhịp | P3 |
| 56 | Telescope Pan & Vignette | Nhìn qua ống nhòm di chuyển mượt tìm mục tiêu | P3 |
| 57 | Shockwave Camera Ripple | Sóng xung kích lan toàn màn hình qua RenderTexture | P2 |
| 58 | Freeze & Shatter Pause | Khi bấm Pause, đóng băng khung hình thành kính vỡ | P3 |
| 59 | Victory Podium Zoom | Lia camera lên bục trao giải + pháo hoa hậu cảnh | P3 |
| 60 | Radar Minimap Rotate | Bản đồ nhỏ xoay theo hướng nhìn của nhân vật | P3 |
| 61 | Warp Speed Star Tunnel | Các vệt sao giãn dài ra ngoài mép khi tăng tốc | P2 |
| 62 | Mirror World Flip | Lật ngược camera 180° mượt kèm hiệu ứng sóng | P3 |
| 63 | Vignette Spotlight Follow | Vòng sáng bám theo nhân vật trong hầm tối | P2 |
| 64 | Knockback Wall Bounce Cam | Camera giật nảy ngược khi mục tiêu văng vào mép | P3 |
| 65 | Card Battle Overhead Tilt | Góc nhìn hơi nghiêng khi vào trận đấu bài | P3 |
| 66 | Thermal Vision Mode | Bật/tắt chế độ nhìn nhiệt toàn màn hình via RT | P3 |
| 67 | Stealth Alert Zoom Snap | Giật zoom nhanh vào lính gác khi dấu `!` bật lên | P2 |
| 68 | Crossfade Dissolve Scene | Cảnh cũ tan biến noise lộ cảnh mới bên dưới | P3 |
| 69 | Swirl Portal Transition | Xoắn ốc hút toàn bộ màn hình vào tâm cổng | P3 |
| 70 | Step-Zoom Tactical Map | Zoom từng nấc 1x / 2x / 4x mượt kiểu game chiến thuật | P3 |
| 71 | Speed-Line Border Cam | Đường tốc độ xuất hiện quanh viền khi chạy nước rút | P2 |
| 72 | Water Surface Split View | Nửa trên không khí, nửa dưới méo sóng nước | P3 |
| 73 | Cinematic End-Credits Scroll | Cuộn danh sách kèm vignette trên/dưới | P3 |
| 74 | Day-to-Night Lighting Pan | Đổi màu nền trời + ánh đèn bật sáng dần | P3 |
| 75 | Glitch Channel Cut | Cắt cảnh tức thì bằng 4 frame nhiễu RGB | P3 |
| 76 | Camera Spring Tether | Camera nối với player qua Second-Order Spring | P2 |
| 77 | Dialogue Typing Cam Micro-Nod | Camera nhích rất nhẹ mỗi khi nhân vật nhấn mạnh câu | P3 |
| 78 | Boss Weakpoint Spotlight | Tối toàn cảnh chỉ giữ sáng điểm yếu vừa lộ | P3 |
| 79 | Train Window Parallax | Khung cảnh ngoài cửa sổ tàu trôi nhanh lặp vô hạn | P3 |
| 80 | Falling Sequence Tunnel | Nhân vật rơi dọc qua các tầng mây & đá lướt lên | P3 |
| 81 | Radial Wipe Countdown | Đồng hồ chuyển cảnh quét hết 360° là vào trận | P3 |
| 82 | Mosaic Pixel Transition | Ảnh cũ hóa pixel dần rồi giải mã thành ảnh mới | P3 |
| 83 | Camera Recoil Stack | Bắn liên thanh làm độ giật camera cộng dồn có giới hạn | P2 |
| 84 | Dynamic Aspect Letterbox | Chuyển mượt từ 16:9 sang 2.39:1 khi vào combat | P3 |
| 85 | Portrait / Landscape Adapt | Mô phỏng căn chỉnh HUD & Camera khi xoay màn hình | P3 |
| 86 | Orbiting Drone Cam | Camera bay vòng nhẹ quanh nhân vật đang gồng chiêu | P3 |
| 87 | Security Cam CRT Overlay | Khung góc REC đỏ + timestamp + scanline CRT | P3 |
| 88 | Periscope Crosshair Pan | Kéo tìm tàu trên mặt biển qua ống kính chia vạch | P3 |
| 89 | Book Chapter Wipe | Bóng trang sách quét ngang chuyển chương | P3 |
| 90 | Ink Drop Mask Reveal | Nhỏ 5 giọt mực lan rộng lộ bản đồ thế giới | P3 |
| 91 | Shattered Diamond Iris | Lỗ ngắm hình thoi xoay 45° mở rộng | P3 |
| 92 | Camera Bounce on Landing | Camera nhún nhẹ xuống 8px rồi hồi khi nhảy cao đáp đất | P2 |
| 93 | Boss Stagger Slow-Mo Cut | Chậm 0.25x + nghiêng 4° + flash khi Boss choáng | P2 |
| 94 | Zoom-Out Map Overview | Phóng thu nhanh từ nhân vật ra toàn cảnh bản đồ | P2 |
| 95 | Curtain Iris Keyhole | Lỗ khóa hình người phóng to kết thúc màn chơi | P3 |
| 96 | Audio-Reactive Cam Pulse | Camera thở theo beat trống | P3 |
| 97 | Dual-Camera Bloom Fake | Camera phụ blur nhẹ cộng sáng vào màn hình chính | P3 |
| 98 | Time-Freeze Desaturate | Khi dừng thời gian, màu tụt về xám từ tâm tỏa ra | P2 |
| 99 | Interactive Transition Tester | Bảng thử 10 kiểu chuyển cảnh có slider smoothness | P1 |
| 100 | Full Cutscene Director Sequencer | Chuỗi pan → letterbox → slow-mo → title → zoom vào game | P1 |

---

## 8. Particles, Weather & Spell VFX (`particles-vfx`)

| # | Demo | Kỹ thuật chính | Ưu tiên |
|--:|:--|:--|:-:|
| 1 | ✅ Pooled Burst Sparks & Confetti | Manager `NodePool` + đạn đạo trọng lực + 1 Draw Call (`CanvasAtlas`, `elemental-spell-vfx`) | — |
| 2 | ✅ Campfire Procedural Flames | Lửa nhiều lớp + tàn lửa bay xoắn sin + khói mềm (`elemental-spell-vfx`) | — |
| 3 | ✅ Rain, Splash & Puddle Ripples | Hạt mưa nghiêng theo gió + vòng tròn nước vỡ khi chạm đất (`elemental-spell-vfx`) | — |
| 4 | Snowfall & Wind Gusts | Tuyết 3 lớp độ sâu + gió thổi xoáy từng đợt | P1 |
| 5 | ✅ Firework Launcher & Shells | Pháo bay lên có đuôi → nổ đa tầng hình cầu/hoa (`elemental-spell-vfx`) | — |
| 6 | ✅ Magic Circle Summoning | Vòng tròn phép xoay ngược chiều các lớp + rune phát sáng (`elemental-spell-vfx`) | — |
| 7 | ✅ Portal Vortex Particles | Hạt hút xoắn ốc vào tâm cổng dịch chuyển (`elemental-spell-vfx`) | — |
| 8 | Waterfall & Mist Foam | Dòng chảy dọc + bọt trắng nảy chân thác | P2 |
| 9 | Sakura / Autumn Leaves Fall | Lá rơi lượn hình sin nghiêng góc + xoay 2.5D | P2 |
| 10 | Comet & Meteor Shower | Sao băng chéo màn hình kèm đuôi lửa mờ dần | P2 |
| 11 | ✅ Electric Tesla Coil Arcs | Tia điện nối giữa các cột + đánh ra con trỏ chuột (`elemental-spell-vfx`) | — |
| 12 | Poison Swamp Bubbles | Bong bóng phồng lên vỡ vòng tròn trên mặt đầm | P2 |
| 13 | Healing Fountain Sparkles | Luồng sáng xanh dâng lên xoắn nhẹ + dấu `+` bay | P2 |
| 14 | Smoke Plume & Explosions | Cụm khói nở to giảm tốc + đổi màu sáng → xám | P2 |
| 15 | Dust Motes in Sunbeam | Hạt bụi lơ lửng sáng lên khi đi qua luồng nắng | P3 |
| 16 | Rising Embers & Ash | Tàn tro đỏ bay lượn theo trường nhiễu nhẹ | P2 |
| 17 | ✅ Ice Shard Shatter Burst | Mảnh băng tam giác xoay, nảy và mờ dần (`arcane-missile-barrage`) | P2 |
| 18 | ✅ Arcane Missile Trails | Seek hoặc proportional navigation và vệt ribbon 60 Hz (`arcane-missile-barrage`) | P2 |
| 19 | Shockwave Debris Ring | Đất đá văng theo hình nón quanh vụ nổ | P2 |
| 20 | Swarm of Fireflies | Đom đóm bay tự do đổi độ sáng mềm | P3 |
| 21 | Laser Impact Sparks | Tia lửa bắn liên tục theo góc phản xạ bề mặt | P2 |
| 22 | Blood/Slime Droplet Splash | Giọt văng dính lên sàn tạo vũng nhỏ tan dần | P3 |
| 23 | Confetti Cannon Celebration | Bắn pháo giấy 2 bên cạnh màn hình xoay dải ruy băng | P2 |
| 24 | Tornado / Whirlwind Funnel | Lốc xoáy hút hạt bụi quay vòng theo hình phễu | P2 |
| 25 | Meteor Strike Rain | Mưa thiên thạch rơi liên tục tạo hố lửa | P2 |
| 26 | Shield Bubble Shimmer | Hạt năng lượng chạy dọc bề mặt khiên tròn | P3 |
| 27 | Black Hole Accretion Disk | Vòng hạt xoáy tốc độ cao quanh lõi đen | P3 |
| 28 | Starburst Level-Up Ring | Vòng sao bung ra theo hình tròn + quay chậm | P2 |
| 29 | Frost Nova Ring | Vòng băng tỏa ra đóng băng các tinh thể trên đường | P2 |
| 30 | Solar Flare Corona | Tia lửa mặt trời phun cong rồi hút ngược về cầu | P3 |
| 31 | Waterfall Spray Arc | Hạt nước bắn vòng cung theo lực cản | P3 |
| 32 | Dandelion Seeds Wind | Hạt bồ công anh bay tản theo chiều gió | P3 |
| 33 | Bubble Wand Blowing | Thổi chuỗi bong bóng cầu vồng dãn nở nảy nhẹ | P3 |
| 34 | Neon Matrix Rain | Giọt chữ sáng rơi với đầu trắng đuôi xanh | P3 |
| 35 | Flame Thrower Stream | Luồng hạt lửa nở rộng dần + khói đen ở cuối | P2 |
| 36 | Poison Gas Cloud Pool | Khí độc lan sát đất và loãng dần | P3 |
| 37 | Sword Aura Wind Slash | Lưỡi gió xanh cắt qua kèm hạt lá cuốn theo | P2 |
| 38 | Summon Spirit Orbs | 5 linh hồn bay vòng rồi nhập vào nhân vật | P2 |
| 39 | Lava Fountain Eruption | Phun nham thạch đỏ rực rơi văng giọt nóng | P3 |
| 40 | Lightning Storm Clouds | Mây tối chớp sáng nội tại + tia sét đánh xuống | P3 |
| 41 | Sparkler Wand Trail | Que pháo bông vẽ vệt sáng theo con trỏ chuột | P2 |
| 42 | Sand Footprint Dust | Bụi nhỏ bay ra mỗi bước chạy trên cát | P3 |
| 43 | Paper Ash Disintegration | Mảnh giấy cháy bay lên tan biến | P3 |
| 44 | Energy Charge Implosion | Hút 40 hạt từ ngoài tụ về tâm trước khi nổ | P2 |
| 45 | Acid Pool Fizzing | Hạt nhỏ bắn lách tách trên mặt hồ axit | P3 |
| 46 | Holy Light Pillar | Cột sáng giáng xuống + vòng rune + hạt bay lên | P2 |
| 47 | Void Rift Tear | Vết rách không gian rung + hút hạt tối | P3 |
| 48 | Rainbow Trail Ribbon | Dải hạt 7 màu bám theo con trỏ chuột | P2 |
| 49 | Water Ripple on Touch | Click mặt hồ tạo nhiều vòng sóng giao thoa | P2 |
| 50 | Rocket Thruster Exhaust | Luồng lửa phản lực rung + khói vòng đẩy ngược | P2 |
| 51 | Gunpowder Smoke Ring | Vòng khói tròn phóng ra mở rộng dần | P3 |
| 52 | Cherry Blossom Wind Gust | Cơn gió lùa cả đám cánh hoa bay ngang | P3 |
| 53 | Plasma Ball Touch Arcs | Quả cầu plasma bắn tia điện theo ngón tay chạm | P2 |
| 54 | Coin Shower Rain | Mưa tiền xu rơi nảy 2 nhịp trên nền | P2 |
| 55 | Heart Emitter Float | Tim hồng trôi hình sin nhỏ dần lên trên | P3 |
| 56 | Ghost Ectoplasm Mist | Sương lạnh chảy xuống quanh nhân vật ma | P3 |
| 57 | Ice Breath Cone | Luồng hơi lạnh hình quạt đóng băng hạt | P3 |
| 58 | Sonic Ring Cannon | Chuỗi 5 vòng sóng âm bắn liên tiếp | P3 |
| 59 | Solar Eclipse Corona | Nhật thực phát tia sáng quanh viền đen | P3 |
| 60 | Glitter Dust Brush | Vẽ bụi kim tuyến lấp lánh bằng chuột | P2 |
| 61 | Gravity Fountain Toggle | Đảo chiều trọng lực toàn bộ hệ hạt tức thì | P3 |
| 62 | Bouncing Sparks on Floor | Tia lửa va sàn nảy theo hệ số đàn hồi | P2 |
| 63 | Wind-Blown Snow Drift | Tuyết bám mép dưới rồi bị thổi bay | P3 |
| 64 | Fireworks Heart & Star | Pháo hoa nổ đúng hình trái tim / ngôi sao | P3 |
| 65 | Laser Welding Sparks | Mối hàn bắn tia lửa cam rơi dài | P3 |
| 66 | Fairy Dust Trail | Bụi tiên 3 kích cỡ bay lơ lửng sau đũa phép | P3 |
| 67 | Underwater Air Bubbles | Bọt khí lắc ngang nổi nhanh lên mặt nước | P3 |
| 68 | Steam Pipe Leak | Ống hơi xì khói trắng theo áp suất | P3 |
| 69 | Magnetic Particle Swirl | Hạt xoay theo cực nam châm đổi chiều | P3 |
| 70 | Shattered Crystal Rain | Tinh thể rơi vỡ tiếp thành mảnh nhỏ hơn | P3 |
| 71 | Rune Circle Cast Sequence | Vẽ từng nét vòng phép → xoay → phóng | P2 |
| 72 | Chain Lightning Multi-Node | Tia điện nhảy lần lượt qua 6 mục tiêu | P2 |
| 73 | Firefly Jar Release | Mở nắp lọ giải phóng đàn đom đóm bay tỏa | P3 |
| 74 | Volcanic Ash Storm | Bầu trời tối + tro nóng bay ngang | P3 |
| 75 | Confetti Explosion Slow-Mo | Bùng pháo giấy rồi làm chậm giữa không trung | P3 |
| 76 | Energy Shield Shatter | Vỡ khiên thành 24 mảnh lục giác văng | P2 |
| 77 | Neon Ribbon Fireworks | Pháo hoa để lại đường ribbon dài trước khi tắt | P3 |
| 78 | Water Droplet Condensation | Hạt nước tụ dần rồi trượt nhanh xuống dưới | P3 |
| 79 | Leaf Vortex Tornado | Lốc lá xoay tròn quanh nhân vật gồng chiêu | P3 |
| 80 | Bullet Tracer & Smoke | Đường đạn phát sáng kèm vệt khói mỏng tan | P2 |
| 81 | Healing Aura Rings | 3 vòng sáng dâng từ chân lên đầu | P2 |
| 82 | Frostbite Crystal Grow | Tinh thể băng mọc tỏa nhánh quanh viền | P3 |
| 83 | Spirit Lantern Float | Đèn lồng bay lên trời kèm ánh sáng ấm | P3 |
| 84 | Starfall Wish Trail | Ngôi sao rơi chéo màn hình nổ thành bụi vàng | P3 |
| 85 | Gravity Shockwave Dust | Vòng bụi bật tung theo sóng nổ | P3 |
| 86 | Swarm Bats / Birds Scatter | Bầy dơi bay tán loạn khi có tiếng nổ | P3 |
| 87 | Pixel Explosion 8-Bit | Vụ nổ từ các ô vuông đổi màu trắng→vàng→cam→xám | P2 |
| 88 | Ink Drop Diffusion | Giọt mực loang trong nước thành cụm mềm | P3 |
| 89 | Electric Fence Sparks | Tia điện chạy dọc dây hàng rào bảo vệ | P3 |
| 90 | Meteor Trail Smoke | Thiên thạch cháy kéo đuôi khói dày | P3 |
| 91 | Warp Portal Ring Pulse | Vòng cổng co giãn nhịp + phóng tia sáng | P3 |
| 92 | Bioluminescent Waves | Sóng biển phát sáng xanh khi hạt khuấy động | P3 |
| 93 | Gold Aura Ascension | Hào quang vàng bốc thẳng + nhân vật bay nhẹ | P2 |
| 94 | Candle Flame Flicker | Ngọn nến lắc theo gió chuột + halo ấm | P3 |
| 95 | Paper Lantern Sparks | Tàn lửa nhỏ thoát lên từ đèn giấy | P3 |
| 96 | Thunderhead Cloud Flash | Sấm chớp lóe trong đám mây nhiều lớp | P3 |
| 97 | Acid Rain Corrosion | Hạt mưa xanh bốc khói nhỏ khi chạm sàn | P3 |
| 98 | Galaxy Spiral Emitter | 200 hạt quay theo tay xoắn ốc thiên hà | P3 |
| 99 | Particle Stress Benchmark | Đẩy lên 500–2000 hạt `NodePool` đo FPS & Draw Call | P1 |
| 100 | Elemental Spellbook Combo | Chọn Fire / Ice / Lightning / Arcane phóng toàn bộ VFX | P1 |
