/**
 * Procedural SFX bằng Web Audio API — 0 file âm thanh.
 * - AudioContext chỉ được tạo/resume ở user gesture đầu tiên → không cảnh báo autoplay.
 * - Thiếu AudioContext (headless, native) → mọi hàm là no-op an toàn.
 * - Chỉ gọi ở sự kiện (click, impact...), KHÔNG gọi trong update(dt).
 */
const MUTE_KEY = 'animHub.muted';
let _ctx: AudioContext | null = null;
let _master: GainNode | null = null;
let _noise: AudioBuffer | null = null;
let _muted = readMuted();
let _gestureBound = false;
const _lastPlay: Record<string, number> = {};

function readMuted(): boolean {
    try {
        return typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1';
    } catch (e) {
        return false;
    }
}

function unlock(): void {
    const AC = typeof window !== 'undefined' ? ((window as any).AudioContext || (window as any).webkitAudioContext) : null;
    if (!AC) return;
    try {
        if (!_ctx) {
            _ctx = new AC() as AudioContext;
            _master = _ctx.createGain();
            _master.gain.value = 0.32;
            _master.connect(_ctx.destination);
            const len = Math.floor(_ctx.sampleRate * 0.5);
            _noise = _ctx.createBuffer(1, len, _ctx.sampleRate);
            const data = _noise.getChannelData(0);
            for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        }
        if (_ctx.state === 'suspended') _ctx.resume();
    } catch (e) {
        _ctx = null;
    }
}

/** Gắn 1 lần: AudioContext tạo ở pointerdown/keydown đầu tiên. */
export function initSoundOnGesture(): void {
    if (_gestureBound || typeof window === 'undefined') return;
    _gestureBound = true;
    const opts = { capture: true, passive: true } as AddEventListenerOptions;
    window.addEventListener('pointerdown', unlock, opts);
    window.addEventListener('keydown', unlock, opts);
    window.addEventListener('touchend', unlock, opts);
}

export function setMuted(muted: boolean): void {
    _muted = !!muted;
    try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(MUTE_KEY, _muted ? '1' : '0');
    } catch (e) {
        /* private mode */
    }
}

export function isMuted(): boolean {
    return _muted;
}

/** Trả về context sẵn sàng phát, hoặc null (muted / chưa có gesture / throttle). */
function ready(id: string, minGapMs: number): AudioContext | null {
    if (_muted || !_ctx || !_master || _ctx.state !== 'running') return null;
    const now = _ctx.currentTime * 1000;
    if (now - (_lastPlay[id] ?? -1e9) < minGapMs) return null;
    _lastPlay[id] = now;
    return _ctx;
}

function env(ac: AudioContext, peak: number, attack: number, decay: number): GainNode {
    const g = ac.createGain();
    const t = ac.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(_master!);
    return g;
}

function tone(ac: AudioContext, type: OscillatorType, f0: number, f1: number, dur: number, peak: number, delay = 0): void {
    const o = ac.createOscillator();
    const t = ac.currentTime + delay;
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    o.connect(env(ac, peak, 0.004, dur));
    o.start(t);
    o.stop(t + dur + 0.05);
}

function noise(ac: AudioContext, filter: BiquadFilterType, f0: number, f1: number, q: number, dur: number, peak: number): void {
    const src = ac.createBufferSource();
    src.buffer = _noise;
    const bq = ac.createBiquadFilter();
    const t = ac.currentTime;
    bq.type = filter;
    bq.Q.value = q;
    bq.frequency.setValueAtTime(f0, t);
    bq.frequency.exponentialRampToValueAtTime(f1, t + dur);
    src.connect(bq);
    bq.connect(env(ac, peak, Math.min(0.03, dur * 0.3), dur));
    src.start(t);
    src.stop(t + dur + 0.05);
}

export function playWhoosh(): void {
    const ac = ready('whoosh', 60);
    if (ac) noise(ac, 'bandpass', 300, 2400, 1.2, 0.22, 0.5);
}

export function playSlash(): void {
    const ac = ready('slash', 50);
    if (!ac) return;
    noise(ac, 'highpass', 5200, 1400, 0.8, 0.14, 0.45);
    tone(ac, 'sawtooth', 1800, 400, 0.1, 0.08);
}

export function playImpact(): void {
    const ac = ready('impact', 70);
    if (!ac) return;
    tone(ac, 'sine', 150, 42, 0.26, 0.9);
    noise(ac, 'lowpass', 2600, 300, 0.7, 0.16, 0.55);
}

export function playPop(): void {
    const ac = ready('pop', 40);
    if (ac) tone(ac, 'sine', 420, 980, 0.09, 0.35);
}

export function playCoin(): void {
    const ac = ready('coin', 45);
    if (!ac) return;
    tone(ac, 'square', 988, 988, 0.07, 0.07);
    tone(ac, 'square', 1319, 1319, 0.14, 0.07, 0.06);
}

export function playFlip(): void {
    const ac = ready('flip', 60);
    if (!ac) return;
    noise(ac, 'bandpass', 1800, 900, 2.5, 0.08, 0.35);
    tone(ac, 'triangle', 520, 760, 0.1, 0.12);
}
