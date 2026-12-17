#!/usr/bin/env python3
"""Generate a restrained glass-tick UI sound pack.

Output: public/sfx/*.wav (48 kHz, 16-bit PCM mono)
Design: soft glass tick as the single core timbre; short, warm, no melodies.
"""
from __future__ import annotations

import json
import math
import wave
from pathlib import Path

import numpy as np

SR = 48000
OUT_DIR = Path(__file__).resolve().parents[1] / "public" / "sfx"
RNG = np.random.default_rng(20261217)


def biquad(x: np.ndarray, b: tuple[float, float, float], a: tuple[float, float, float]) -> np.ndarray:
    b0, b1, b2 = b
    a0, a1, a2 = a
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i, v in enumerate(x):
        out = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
        x2, x1 = x1, v
        y2, y1 = y1, out
        y[i] = out
    return y


def k_weight(x: np.ndarray) -> np.ndarray:
    """ITU-R BS.1770 K-weighting biquads at 48 kHz."""
    # Stage 1 high shelf
    y = biquad(x, (1.53512485958697, -2.69169618940638, 1.19839281085285), (1.0, -1.69065929318241, 0.73248077421585))
    # Stage 2 RLB high-pass
    y = biquad(y, (1.0, -2.0, 1.0), (1.0, -1.99004745483398, 0.99007225036621))
    return y


def lufs_ungated(x: np.ndarray) -> float:
    y = k_weight(x)
    ms = float(np.mean(y * y))
    if ms <= 1e-12:
        return -70.0
    return -0.691 + 10.0 * math.log10(ms)


def soft_clip(x: np.ndarray, ceiling: float = 0.92) -> np.ndarray:
    return np.tanh(x / ceiling) * ceiling


def fade(x: np.ndarray, fade_in_ms: float = 8.0, fade_out_ms: float = 14.0) -> np.ndarray:
    n = len(x)
    fi = min(n // 3, int(SR * fade_in_ms / 1000))
    fo = min(n // 2, int(SR * fade_out_ms / 1000))
    y = x.copy()
    if fi > 0:
        y[:fi] *= 0.5 - 0.5 * np.cos(np.linspace(0, math.pi, fi))
    if fo > 0:
        y[-fo:] *= 0.5 + 0.5 * np.cos(np.linspace(0, math.pi, fo))
    return y


def band_noise(n: int, lo: float, hi: float, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    x = rng.standard_normal(n)
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    # smooth band mask
    edge = 0.18
    with np.errstate(divide="ignore"):
        l0 = 1.0 / (1.0 + np.exp(-np.log(np.maximum(f, 1e-6) / lo) / edge))
        l1 = 1.0 / (1.0 + np.exp(np.log(np.maximum(f, 1e-6) / hi) / edge))
    mask = l0 * l1
    y = np.fft.irfft(spec * mask, n=n)
    m = np.max(np.abs(y)) or 1.0
    return y / m


def normalize(x: np.ndarray, target_lufs: float, peak_limit_db: float = -1.0) -> tuple[np.ndarray, float, float]:
    x = x - np.mean(x)
    gain = 1.0
    for _ in range(4):
        y = x * gain
        y = soft_clip(y)
        cur = lufs_ungated(y)
        gain *= 10.0 ** ((target_lufs - cur) / 20.0)
    y = x * gain
    y = soft_clip(y)
    # ensure true-peak margin; 16-bit sample peak <= -1 dBFS
    peak = float(np.max(np.abs(y))) or 1.0
    limit = 10.0 ** (peak_limit_db / 20.0)
    if peak > limit:
        y *= limit / peak
    y = y - np.mean(y)
    y = fade(y, 8.0, 16.0)
    # fade may change loudness slightly; verify and nudge once
    return y, lufs_ungated(y), 20.0 * math.log10(max(1e-9, float(np.max(np.abs(y)))))


def glass_tone(n: int, f0: float, decay: float, amp: float = 1.0, detune: float = 0.0) -> np.ndarray:
    t = np.arange(n) / SR
    y = np.zeros(n)
    # Airy glass partials: soft fundamental, quiet inharmonic upper partials
    partials = [(1.0, 1.0, 1.0), (2.01, 0.24, 0.60), (3.02, 0.10, 0.40), (4.37, 0.045, 0.28)]
    for ratio, p_amp, p_decay in partials:
        freq = f0 * ratio * (1.0 + detune)
        if freq > 12000:
            continue
        y += p_amp * np.sin(2 * math.pi * freq * t) * np.exp(-t / (decay * p_decay))
    return amp * y


def make_tick(dur_ms: float, f0: float, decay: float, body_hz: float = 220.0, body_amp: float = 0.16, noise_amp: float = 0.05) -> np.ndarray:
    n = int(SR * dur_ms / 1000)
    t = np.arange(n) / SR
    tone = glass_tone(n, f0, decay)
    # short low body for tactile warmth
    body = body_amp * np.sin(2 * math.pi * body_hz * t) * np.exp(-t / 0.022)
    # filtered micro transient
    nz = band_noise(n, 900.0, 5200.0, int(f0 * 10) + 1) * np.exp(-t / 0.0045) * noise_amp
    env = (1.0 - np.exp(-t / 0.0035)) * np.exp(-t / max(decay, 0.02))
    y = (tone + body + nz) * env
    y = y - np.mean(y)
    return fade(y, 6.0, min(14.0, dur_ms * 0.25))


def make_success() -> np.ndarray:
    dur = 0.36
    n = int(SR * dur)
    y = np.zeros(n)
    notes = [(0.0, 783.99, 0.12, 0.50), (0.075, 987.77, 0.12, 0.56), (0.155, 1174.66, 0.16, 0.62)]
    for start, f, dec, amp in notes:
        c = int(start * SR)
        m = n - c
        g = glass_tone(m, f, dec, amp)
        t = np.arange(m) / SR
        g += 0.14 * amp * np.sin(2 * math.pi * f * 0.5 * t) * np.exp(-t / 0.09)
        y[c:] += g
    # soft air tail, no long reverb
    t = np.arange(n) / SR
    y += 0.025 * band_noise(n, 500.0, 2500.0, 77) * np.exp(-t / 0.11)
    y *= 1.0 - np.exp(-t / 0.006)
    return fade(y, 8.0, 18.0)


def make_error() -> np.ndarray:
    dur = 0.21
    n = int(SR * dur)
    y = np.zeros(n)
    notes = [(0.0, 523.25, 0.085, 0.55), (0.058, 392.00, 0.11, 0.60)]
    for start, f, dec, amp in notes:
        c = int(start * SR)
        m = n - c
        g = glass_tone(m, f, dec, amp, detune=-0.004)
        t = np.arange(m) / SR
        g += 0.12 * amp * np.sin(2 * math.pi * f * 0.5 * t) * np.exp(-t / 0.06)
        y[c:] += g
    t = np.arange(n) / SR
    y *= 1.0 - np.exp(-t / 0.004)
    return fade(y, 6.0, 14.0)


def make_warning() -> np.ndarray:
    dur = 0.25
    n = int(SR * dur)
    y = np.zeros(n)
    for start, amp in [(0.0, 0.5), (0.105, 0.42)]:
        c = int(start * SR)
        m = n - c
        g = glass_tone(m, 587.33, 0.055, amp, detune=-0.002)
        t = np.arange(m) / SR
        g += 0.16 * amp * np.sin(2 * math.pi * 196.0 * t) * np.exp(-t / 0.03)
        y[c:] += g
    t = np.arange(n) / SR
    y *= 1.0 - np.exp(-t / 0.004)
    return fade(y, 6.0, 15.0)


def make_loading() -> np.ndarray:
    dur = 0.40
    n = int(SR * dur)
    t = np.arange(n) / SR
    # low airy noise + soft low hum; periodic envelope for seamless-ish loop
    nz1 = band_noise(n, 140.0, 680.0, 101)
    nz2 = band_noise(n, 320.0, 1100.0, 202)
    pulse = 0.72 + 0.28 * np.sin(2 * math.pi * (2.0 / dur) * t - math.pi / 2)
    hum = 0.20 * np.sin(2 * math.pi * 98.0 * t) + 0.08 * np.sin(2 * math.pi * 147.0 * t)
    y = (nz1 * 0.42 + nz2 * 0.16 + hum * pulse) * pulse
    return fade(y, 10.0, 10.0)


def make_modal_open() -> np.ndarray:
    dur = 0.22
    n = int(SR * dur)
    t = np.arange(n) / SR
    # soft upward glass glide (short)
    f_start, f_end = 440.0, 660.0
    k = (f_end - f_start) / dur
    phase = 2 * math.pi * (f_start * t + 0.5 * k * t * t)
    glide = 0.7 * np.sin(phase) * np.exp(-t / 0.085)
    glide += 0.18 * np.sin(2.01 * phase) * np.exp(-t / 0.055)
    air = band_noise(n, 500.0, 3200.0, 303) * (0.06 * (1.0 - np.exp(-t / 0.012)) * np.exp(-t / 0.08))
    y = (glide + air) * (1.0 - np.exp(-t / 0.010))
    return fade(y, 10.0, 16.0)


def make_switch() -> np.ndarray:
    dur = 0.12
    n = int(SR * dur)
    t = np.arange(n) / SR
    f0, f1 = 1900.0, 1580.0
    k = (f1 - f0) / dur
    phase = 2 * math.pi * (f0 * t + 0.5 * k * t * t)
    y = 0.62 * np.sin(phase) * np.exp(-t / 0.032)
    y += 0.16 * np.sin(2.01 * phase) * np.exp(-t / 0.020)
    y += 0.06 * band_noise(n, 1200.0, 6000.0, 404) * np.exp(-t / 0.003)
    y *= 1.0 - np.exp(-t / 0.004)
    return fade(y, 5.0, 12.0)


def make_notify_ping() -> np.ndarray:
    dur = 0.30
    n = int(SR * dur)
    y = np.zeros(n)
    for start, f, amp, dec in [(0.0, 1174.66, 0.5, 0.11), (0.095, 1567.98, 0.44, 0.13)]:
        c = int(start * SR)
        m = n - c
        g = glass_tone(m, f, dec, amp)
        t = np.arange(m) / SR
        g += 0.1 * amp * np.sin(2 * math.pi * f * 0.5 * t) * np.exp(-t / 0.07)
        y[c:] += g
    t = np.arange(n) / SR
    y *= 1.0 - np.exp(-t / 0.005)
    return fade(y, 6.0, 18.0)


def make_notify_message() -> np.ndarray:
    dur = 0.26
    n = int(SR * dur)
    y = np.zeros(n)
    for start, f, amp, dec in [(0.0, 880.0, 0.55, 0.105), (0.07, 1318.51, 0.38, 0.11)]:
        c = int(start * SR)
        m = n - c
        g = glass_tone(m, f, dec, amp)
        t = np.arange(m) / SR
        g += 0.10 * amp * np.sin(2 * math.pi * f * 0.5 * t) * np.exp(-t / 0.06)
        y[c:] += g
    t = np.arange(n) / SR
    y *= 1.0 - np.exp(-t / 0.005)
    return fade(y, 6.0, 16.0)


def make_countdown_tick() -> np.ndarray:
    # 倒计时每秒提示：比普通点击更短、更钝，连续播放不疲劳
    n = int(SR * 0.09)
    t = np.arange(n) / SR
    tone = glass_tone(n, 1100.0, 0.028, 0.9)
    body = 0.20 * np.sin(2 * math.pi * 176.0 * t) * np.exp(-t / 0.018)
    nz = 0.04 * band_noise(n, 700.0, 3800.0, 505) * np.exp(-t / 0.0035)
    y = (tone + body + nz) * (1.0 - np.exp(-t / 0.003)) * np.exp(-t / 0.03)
    y = y - np.mean(y)
    return fade(y, 5.0, 12.0)


def make_countdown_last() -> np.ndarray:
    # 最后 3 秒：略亮一档，仍保持克制
    n = int(SR * 0.12)
    t = np.arange(n) / SR
    tone = glass_tone(n, 1480.0, 0.042, 1.0)
    body = 0.18 * np.sin(2 * math.pi * 196.0 * t) * np.exp(-t / 0.022)
    nz = 0.05 * band_noise(n, 900.0, 4800.0, 606) * np.exp(-t / 0.004)
    y = (tone + body + nz) * (1.0 - np.exp(-t / 0.003)) * np.exp(-t / 0.045)
    y = y - np.mean(y)
    return fade(y, 5.0, 14.0)


def make_lock_close() -> np.ndarray:
    # 封盘：短促下沉 + 低频阻尼，明确“关闭/锁定”，不报警
    dur = 0.26
    n = int(SR * dur)
    y = np.zeros(n)
    for start, f, amp, dec in [(0.0, 329.63, 0.62, 0.075), (0.045, 261.63, 0.58, 0.105)]:
        c = int(start * SR)
        m = n - c
        g = glass_tone(m, f, dec, amp, detune=-0.006)
        t = np.arange(m) / SR
        g += 0.16 * amp * np.sin(2 * math.pi * 110.0 * t) * np.exp(-t / 0.035)
        y[c:] += g
    t = np.arange(n) / SR
    y += 0.06 * band_noise(n, 180.0, 1200.0, 707) * np.exp(-t / 0.018)
    y *= 1.0 - np.exp(-t / 0.004)
    return fade(y, 6.0, 18.0)


def make_result_reveal() -> np.ndarray:
    # 出结果：中性揭晓两音，不预设输赢
    dur = 0.32
    n = int(SR * dur)
    y = np.zeros(n)
    for start, f, amp, dec in [(0.0, 659.25, 0.52, 0.11), (0.085, 987.77, 0.50, 0.14)]:
        c = int(start * SR)
        m = n - c
        g = glass_tone(m, f, dec, amp)
        t = np.arange(m) / SR
        g += 0.10 * amp * np.sin(2 * math.pi * f * 0.5 * t) * np.exp(-t / 0.08)
        y[c:] += g
    t = np.arange(n) / SR
    y += 0.035 * band_noise(n, 650.0, 2800.0, 808) * (1.0 - np.exp(-t / 0.012)) * np.exp(-t / 0.09)
    y *= 1.0 - np.exp(-t / 0.006)
    return fade(y, 8.0, 18.0)


def make_result_win() -> np.ndarray:
    # 命中/中奖：柔和上行四音，完成感更完整但不喧闹
    dur = 0.39
    n = int(SR * dur)
    y = np.zeros(n)
    notes = [(0.0, 659.25, 0.11, 0.46), (0.055, 830.61, 0.11, 0.48), (0.115, 987.77, 0.12, 0.52), (0.18, 1318.51, 0.16, 0.56)]
    for start, f, dec, amp in notes:
        c = int(start * SR)
        m = n - c
        g = glass_tone(m, f, dec, amp)
        t = np.arange(m) / SR
        g += 0.12 * amp * np.sin(2 * math.pi * f * 0.5 * t) * np.exp(-t / 0.085)
        y[c:] += g
    t = np.arange(n) / SR
    y += 0.025 * band_noise(n, 500.0, 2600.0, 909) * np.exp(-t / 0.11)
    y *= 1.0 - np.exp(-t / 0.006)
    return fade(y, 8.0, 18.0)


def make_result_miss() -> np.ndarray:
    # 未命中：柔和下行，不用刺耳错误音
    dur = 0.28
    n = int(SR * dur)
    y = np.zeros(n)
    notes = [(0.0, 392.0, 0.10, 0.55), (0.075, 293.66, 0.13, 0.52)]
    for start, f, dec, amp in notes:
        c = int(start * SR)
        m = n - c
        g = glass_tone(m, f, dec, amp, detune=-0.005)
        t = np.arange(m) / SR
        g += 0.12 * amp * np.sin(2 * math.pi * f * 0.5 * t) * np.exp(-t / 0.07)
        y[c:] += g
    t = np.arange(n) / SR
    y *= 1.0 - np.exp(-t / 0.005)
    return fade(y, 7.0, 16.0)


SPECS = [
    ("countdown_tick_v1.wav", make_countdown_tick, -16.5, "countdown", "tick"),
    ("countdown_tick_last_v1.wav", make_countdown_last, -15.8, "countdown", "last_seconds"),
    ("lock_close_v1.wav", make_lock_close, -15.3, "lock", "close"),
    ("result_reveal_v1.wav", make_result_reveal, -15.8, "result", "reveal"),
    ("result_win_v1.wav", make_result_win, -14.5, "result", "win"),
    ("result_miss_v1.wav", make_result_miss, -16.0, "result", "miss"),
    ("click_soft_v1.wav", lambda: make_tick(95, 1760.0, 0.030, 220.0, 0.15, 0.05), -17.0, "click", "primary"),
    ("click_soft_v2.wav", lambda: make_tick(110, 1480.0, 0.038, 196.0, 0.13, 0.045), -17.5, "click", "secondary"),
    ("success_submit_v1.wav", make_success, -15.5, "success", "submit"),
    ("error_input_v1.wav", make_error, -15.0, "error", "input_error"),
    ("warning_input_v1.wav", make_warning, -15.5, "warning", "warning"),
    ("loading_process_v1.wav", make_loading, -17.5, "loading", "process_loop"),
    ("modal_open_v1.wav", make_modal_open, -16.0, "modal", "open"),
    ("switch_slide_v1.wav", make_switch, -17.5, "switch", "slide"),
    ("notify_ping_v1.wav", make_notify_ping, -16.0, "notify", "ping"),
    ("notify_message_v1.wav", make_notify_message, -16.5, "notify", "message"),
]


def write_wav(path: Path, y: np.ndarray) -> None:
    # 16-bit PCM; dither one LSB for smooth tails
    y = np.clip(y, -1.0, 1.0)
    dither = (RNG.random(len(y)) - RNG.random(len(y))) / 65536.0
    pcm = np.round((y + dither) * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = []
    for name, fn, target, typ, action in SPECS:
        raw = fn()
        y, measured, peak_db = normalize(raw, target)
        path = OUT_DIR / name
        write_wav(path, y)
        dur_ms = round(len(y) / SR * 1000)
        dc = float(np.mean(y))
        manifest.append(
            {
                "file": name,
                "type": typ,
                "action": action,
                "durationMs": dur_ms,
                "targetLufs": target,
                "measuredLufs": round(measured, 1),
                "peakDb": round(peak_db, 1),
                "dcOffset": round(dc, 6),
                "loop": action == "process_loop",
            }
        )
        print(f"{name}: {dur_ms}ms LUFS={measured:.1f} peak={peak_db:.1f}dB DC={dc:+.6f}")
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
