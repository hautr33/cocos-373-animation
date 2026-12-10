# 12 Nguyên Lý Diễn Hoạt & Công Thức Combo Đa Lớp (Cocos Creator 3.7.3)

Tài liệu này ánh xạ **12 Nguyên Lý Diễn Hoạt của Disney** sang các kỹ thuật code cụ thể trong Cocos Creator 3.7.3, đồng thời cung cấp **4 bản thiết kế Combo đa lớp** (Multi-Layer Juice Blueprints) sẵn sàng lắp ghép.

---

## Phần 1: 12 Nguyên Lý Diễn Hoạt Ánh Xạ Sang Code Cocos 3.7.3

| # | Nguyên lý | Ý nghĩa trong Game Feel | Cách triển khai bằng code trên Cocos 3.7.3 |
| :- | :--- | :--- | :--- |
| 1 | **Squash & Stretch** (Nén & Giãn) | Truyền tải khối lượng, độ dẻo và lực va chạm mà vẫn giữ nguyên thể tích (`scaleX * scaleY ≈ 1`). | - UI Click/Tiếp đất: `tween(node)` đổi `scale` sang `(1.22, 0.82, 1)` rồi `(0.94, 1.07, 1)` rồi `(1, 1, 1)`.<br>- Nhân vật di chuyển liên tục: dùng `VelocitySquashLean2D` (skill `cocos-373-procedural-motion`).<br>- Mềm như thạch: shader `Vertex Jelly` (skill `cocos-373-shaders-2d`). |
| 2 | **Anticipation** (Chuẩn bị / Lấy đà) | Báo hiệu cho người chơi trước khi đòn đánh hoặc cú nhảy xảy ra, tăng lực phóng. | Trước khi dash/tấn công: kéo ngược hướng chuyển động `10–20px` + nén `scale(0.85, 1.15, 1)` trong `0.06s–0.12s` (`quadIn`) trước khi bung lực. |
| 3 | **Staging** (Dàn cảnh & Trọng tâm) | Đảm bảo mắt người chơi nhìn đúng đối tượng quan trọng giữa hỗn loạn chiến đấu. | Làm tối nền bằng lớp Dimmer `UIOpacity` / shader Vignette, bật **Hit Flash** trắng trên mục tiêu vừa trúng đòn, hoặc đẩy `zIndex`/`siblingIndex` lên trên cùng. |
| 4 | **Straight Ahead & Pose to Pose** | Cân bằng giữa chuyển động mô phỏng liên tục (vật lý) và chuyển động có keyframe kiểm soát chặt. | - **Pose to Pose**: `AnimationClip` / Spine / `tween` chuỗi trạng thái.<br>- **Straight Ahead**: `VerletChain2D` (áo choàng, tóc), `ParticleSystem2D` hoặc `PooledBurstVFX`. |
| 5 | **Follow-Through & Overlapping** (Theo đà & Chồng lớp) | Các bộ phận phụ (vũ khí, tóc, mũ, thanh HP) dừng chậm hơn thân chính để tạo cảm giác có quán tính. | Gắn `SecondOrderDynamicsVec3` (`f = 2.5, z = 0.45, r = 0`) hoặc `VerletChain2D` lên phụ kiện/vũ khí; dùng `uiStaggerIn` lệch `0.04s–0.06s` cho danh sách UI. |
| 6 | **Slow In & Slow Out** (Easing) | Chuyển động tự nhiên luôn có gia tốc đầu và giảm tốc cuối, tránh tuyến tính thô cứng. | Chọn easing đúng ý đồ: `backOut` (bật UI), `expoOut` (lao nhanh dừng gấp), `cubicInOut` (chuyển cảnh), `elasticOut` (lò xo vui nhộn). Tránh `'linear'` trừ vòng xoay liên tục. |
| 7 | **Arcs** (Chuyển động vòng cung) | Vật thể sống, tiền xu, đạn ném luôn đi theo đường cong thay vì đường thẳng. | Dùng `tweenQuadraticBezier` / `tweenCubicBezier`, `CatmullRomPath` (spline), hoặc cộng thêm góc nghiêng `angle` theo vận tốc ngang (`bankAngle = clamp(-vx * k, -18, 18)`). |
| 8 | **Secondary Action** (Hành động phụ) | Chi tiết bổ trợ tăng cá tính mà không lấn át hành động chính. | Nút đang chờ bấm: **Streamer** quét ánh sáng mỗi 3 giây + thở nhẹ `scale ± 0.02`. Nhân vật chạy: bụi chân `NodePool` + vệt `GhostTrail2D`. |
| 9 | **Timing** (Nhịp độ & Khoảng dừng) | Thời lượng quyết định cảm giác nặng/nhẹ. Đòn nặng cần **Anticipation dài + Hit-Stop**. | Đòn nhẹ: `0.08s`, hit-stop `25ms`. Đòn chí mạng: `0.15s` lấy đà, `0.05s` vung, **Hit-Stop `65ms`** đóng băng tại khung chạm, `0.2s` hồi. |
| 10 | **Exaggeration** (Cường điệu hóa) | Đẩy biên độ vượt thực tế để hành động rõ ràng trên màn hình nhỏ / tốc độ cao. | Đẩy góc nghiêng dash lên `20°–30°`, flash trắng `100%` trong 2 frame, thêm **Smear Frame** khi vung kiếm, hoặc `TraumaCameraShake` kèm zoom punch `orthoHeight`. |
| 11 | **Solid Drawing / Volume** | Giữ cảm giác khối 3D và phối cảnh ngay cả trên sprite 2D phẳng. | Dùng shader **Fake 3D Card Tilt** khi rê/nghiêng thẻ bài, **Card Flip 2.5D** kết hợp dịch chuyển `y` và đổ bóng co giãn bên dưới. |
| 12 | **Appeal** (Sức hút & Đọc vị) | Chuyển động có cá tính, dễ đọc, tạo sự thỏa mãn khi tương tác. | Kết hợp **Stepped Animation ("On Twos" 12fps)** cho nhân vật phong cách anime/pixel nhưng giữ Camera và VFX ở 60fps để vừa sắc nét vừa mượt. |

---

## Phần 2: 4 Công Thức Combo Đa Lớp (Multi-Layer Juice Blueprints)

Nguyên tắc vàng của *"Juice It or Lose It"*: **Một sự kiện quan trọng nên kích hoạt ít nhất 3–5 lớp phản hồi đồng bộ** (Hình khối + Màu sắc/Shader + Camera/Thời gian + Hạt/Vệt + Âm thanh).

### Combo 1: Đòn Đánh Chí Mạng (Critical Melee Hit)
```text
Timeline (ms):
0ms    ──► [Anticipation kết thúc] Va chạm xảy ra
0ms    ──► [Shader] Mục tiêu bật Hit Flash (flashAmount = 1.0, màu trắng)
0ms    ──► [Time]   triggerHitStop(65, 0.03) — đóng băng 65ms (thời gian thực)
0ms    ──► [VFX]    Spawn PooledBurstVFX (tia lửa văng theo góc ngược hướng đánh)
0ms    ──► [Camera] cameraShake.addTrauma(0.55) + Camera Zoom Punch (-6% orthoHeight rồi hồi)
0ms    ──► [Audio]  Lớp bass thump + tiếng kim loại sắc
45ms   ──► [Tween]  Mục tiêu bị đẩy lùi (knockback tween expoOut) + squashStretch(0.25)
65ms   ──► [Time]   TimeScale tự khôi phục về 1.0
90ms   ──► [Shader] Hit Flash hạ về 0.0 trong 0.08s và khôi phục customMaterial = null (giữ batching)
100ms  ──► [UI]     Spawn Damage Number (NodePool) bay lên theo quỹ đạo parabol + scale backOut
```

### Combo 2: Mở Thẻ Bài Hiếm / Gacha Reveal (SSR Card)
```text
Timeline (ms):
0ms    ──► [UI]     Làm tối nền (Dimmer opacity 0 -> 200 trong 0.2s)
0ms    ──► [Motion] Thẻ bay từ hộp lên giữa màn hình bằng tweenQuadraticBezier (0.45s, cubicOut)
                    + bật GhostTrail2D trong lúc bay
450ms  ──► [Anticipation] Thẻ rung nhẹ (tweenShakePosition) + co lại scale 0.9 trong 0.15s
600ms  ──► [Reveal] Lật thẻ 2.5D (scaleX: 1 -> 0 -> 1 trong 0.24s), đổi SpriteFrame ở mốc scaleX = 0
680ms  ──► [Camera] addTrauma(0.4) + Shader Shockwave bung từ tâm thẻ (progress 0 -> 1 trong 0.55s)
720ms  ──► [VFX]    PooledBurstVFX (pháo giấy / tia sáng vàng)
800ms  ──► [Idle]   Bật shader Fake 3D Tilt + Streamer quét ánh sáng lặp vô hạn trên mặt thẻ SSR
```

### Combo 3: Boss Tan Rã Khi Bị Tiêu Diệt (Boss Disintegration)
```text
Timeline (ms):
0ms    ──► [Time]   triggerHitStop(90, 0.02) + Hit Flash trắng rực
90ms   ──► [Camera] addTrauma(0.8) + Vignette tối viền màn hình
120ms  ──► [Tween]  Rung thân Boss biên độ giảm dần trong 0.4s
250ms  ──► [Shader] Kích hoạt Procedural Dissolve (threshold: 0 -> 1 trong 1.2s, burnColor cam rực)
                    Lưu ý: đồng bộ syncSpriteUVRect(sprite) trước khi tween
300ms  ──► [VFX]    Spawn tàn tro/đốm sáng bay lên từ vùng thân Boss (NodePool)
1450ms ──► [Cleanup] Dừng VFX, trả material gốc / đưa Boss về pool hoặc destroy an toàn
```

### Combo 4: Lướt Nhanh / Dash (Player Mobility Juice)
```text
Timeline (ms):
0ms    ──► [Anticipation] Nén nhẹ theo hướng vuông góc (scale: 0.85, 1.15) trong 0.03s (hoặc bỏ qua nếu cần input cực nhạy)
0ms    ──► [Procedural] Kéo giãn theo hướng lướt (VelocitySquashLean2D) + nghiêng 18 độ
0ms    ──► [Trail]  ghostTrail.setActive(true) (spawn mỗi 0.025s) + MotionStreak bật
0ms    ──► [Shader] Tùy chọn: bật Chromatic Aberration nhẹ trên RenderTexture nếu là siêu tốc độ
160ms  ──► [Recover] Kết thúc dash: ghostTrail.setActive(false), VelocitySquashLean2D tự hồi volume về (1, 1)
```
