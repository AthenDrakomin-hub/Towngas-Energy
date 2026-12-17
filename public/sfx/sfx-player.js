/**
 * 极简 UI 音效播放器（可直接复制到公共脚本）
 * 音效文件位于 /sfx/<key>.wav；小程序可改用同名 .mp3。
 *
 * 用法：
 *   playSfx('click_soft_v1');              // 默认音量 0.25
 *   playSfx('success_submit_v1', 0.22);
 *   preloadSfx(['click_soft_v1', 'success_submit_v1']);
 */
const SFX = {
  enabled: true,
  cache: {},
  lastPlayed: {},
  minGapMs: 45,
  basePath: "/sfx/",
};

const SFX_KEYS = [
  "click_soft_v1",
  "click_soft_v2",
  "success_submit_v1",
  "error_input_v1",
  "warning_input_v1",
  "loading_process_v1",
  "modal_open_v1",
  "switch_slide_v1",
  "notify_ping_v1",
  "notify_message_v1",
  "countdown_tick_v1",
  "countdown_tick_last_v1",
  "lock_close_v1",
  "result_reveal_v1",
  "result_win_v1",
  "result_miss_v1",
];

function preloadSfx(keys = SFX_KEYS) {
  if (typeof Audio === "undefined") return;
  keys.forEach((key) => {
    if (SFX.cache[key]) return;
    const audio = new Audio(`${SFX.basePath}${key}.wav`);
    audio.preload = "auto";
    audio.volume = 0.25;
    SFX.cache[key] = audio;
  });
}

function playSfx(key, vol = 0.25, minGapMs = SFX.minGapMs) {
  if (!SFX.enabled || typeof Audio === "undefined" || document.hidden) return;
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (now - (SFX.lastPlayed[key] || 0) < minGapMs) return;
  SFX.lastPlayed[key] = now;
  if (!SFX.cache[key]) SFX.cache[key] = new Audio(`${SFX.basePath}${key}.wav`);
  const audio = SFX.cache[key].cloneNode();
  audio.volume = Math.max(0, Math.min(1, vol));
  audio.play().catch(() => {});
}

/* ---- 静音开关：默认静音权限由浏览器策略控制，用户手势后即可播放 ---- */
function initSfxMuteButton(selector = ".mute-btn", storageKey = "ui.sfx.enabled") {
  const btn = document.querySelector(selector);
  const saved = typeof localStorage !== "undefined" ? localStorage.getItem(storageKey) : null;
  SFX.enabled = saved === null ? true : saved === "1";

  const render = () => {
    if (!btn) return;
    btn.setAttribute("aria-pressed", SFX.enabled ? "false" : "true");
    btn.setAttribute("aria-label", SFX.enabled ? "关闭音效" : "开启音效");
    btn.dataset.muted = SFX.enabled ? "false" : "true";
  };

  if (btn) {
    btn.addEventListener("click", () => {
      SFX.enabled = !SFX.enabled;
      try {
        localStorage.setItem(storageKey, SFX.enabled ? "1" : "0");
      } catch {
        /* ignore */
      }
      render();
      if (SFX.enabled) playSfx("click_soft_v1", 0.18);
    });
    render();
  }
}

/* ---- 首次交互后预加载，避免首屏抢占带宽 ---- */
if (typeof document !== "undefined") {
  const warm = () => preloadSfx();
  document.addEventListener("pointerdown", warm, { once: true, passive: true });
  document.addEventListener("keydown", warm, { once: true });
  initSfxMuteButton();
}

/* 可选：通过 data-sfx 属性绑定触发，无需写逐个监听 */
if (typeof document !== "undefined") {
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-sfx]") : null;
    if (!target) return;
    playSfx(target.dataset.sfx, Number(target.dataset.sfxVolume || 0.25));
  });
}

if (typeof window !== "undefined") {
  window.SFX = SFX;
  window.playSfx = playSfx;
  window.preloadSfx = preloadSfx;
  window.initSfxMuteButton = initSfxMuteButton;
}
