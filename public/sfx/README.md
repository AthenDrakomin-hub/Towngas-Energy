# 极简玻璃触感 UI 音效包

主音色：**柔玻璃叮（soft glass tick）**。统一用短促、低刺激的玻璃泛音 + 极轻低频支撑，不使用长旋律、人声、emoji 音色、强混响或刺耳高频。

规格：48 kHz / 16-bit PCM 单声道 WAV（附同名 MP3，方便小程序），时长 95–400 ms，K 加权测量响度 -17.9 ～ -15.0 LUFS，峰值 -8.6 ～ -4.6 dBFS，首尾淡入淡出 5–20 ms，DC 偏移 < 0.0002。

> 说明：单条音效均 ≤400 ms，ffmpeg `ebur128` 的 integrated LUFS 需要 400 ms 门限块，短音会显示 -70；本包使用 ITU-R BS.1770 K 加权滤波器在完整片段上测量 RMS 后换算 LUFS，适合短交互音效验收。

## 1. 音效表

| 文件（键名去掉 .wav） | 用途 | 时长 | 情绪/听感 | 响度（LUFS） | 峰值（dBFS） | 循环 |
|---|---|---:|---|---:|---:|---|
| `click_soft_v1` | 主按钮、标签切换、普通点击 | 95 ms | 清脆、克制、玻璃触感 | -17.5 | -5.7 | 否 |
| `click_soft_v2` | 次要点击、图标按钮（轻一档） | 110 ms | 柔和、略低、不抢注意力 | -17.9 | -5.8 | 否 |
| `success_submit_v1` | 提交成功、保存成功、支付完成 | 360 ms | 柔和升调、完成感、不欢庆过头 | -15.5 | -5.4 | 否 |
| `error_input_v1` | 输入错误、校验失败、操作被拒 | 210 ms | 短降调、温和提醒、不刺耳 | -15.0 | -4.6 | 否 |
| `warning_input_v1` | 风险/额度不足/截止提醒（可选） | 250 ms | 两次轻提示、克制警觉 | -15.6 | -5.1 | 否 |
| `loading_process_v1` | 处理中/加载中/异步等待（可选） | 400 ms | 低噪空气感、短循环、不疲劳 | -17.5 | -4.6 | 是 |
| `modal_open_v1` | 弹窗/抽屉/详情面板展开 | 220 ms | 轻微上扬、空间展开感 | -16.0 | -6.2 | 否 |
| `switch_slide_v1` | 选项卡切换、滑动切换、步骤切换 | 120 ms | 极短玻璃滑音、轻巧 | -17.8 | -8.6 | 否 |
| `notify_ping_v1` | 通知/消息到达/客服新消息（可选） | 300 ms | 轻短双音、友好提示 | -16.0 | -7.0 | 否 |
| `notify_message_v1` | 站内信/聊天气泡/系统提醒（可选） | 260 ms | 柔和单提示、低打扰 | -16.5 | -7.2 | 否 |
| `countdown_tick_v1` | 竞标倒计时每秒提示（最后 5 秒） | 90 ms | 短钝玻璃滴答，不疲劳 | -17.2 | -4.8 | 否 |
| `countdown_tick_last_v1` | 倒计时最后 3 秒/最后 1 秒（略亮） | 120 ms | 轻提醒、不刺耳 | -16.3 | -4.3 | 否 |
| `lock_close_v1` | 封盘/截止/提交关闭 | 260 ms | 下沉阻尼，锁定完成感 | -15.3 | -4.2 | 否 |
| `result_reveal_v1` | 公布结果（中性揭晓，不预设输赢） | 320 ms | 两音上扬、揭晓感 | -15.8 | -5.8 | 否 |
| `result_win_v1` | 自己命中/中标 | 390 ms | 柔和上行四音、完成感 | -14.5 | -5.0 | 否 |
| `result_miss_v1` | 自己未命中（可选） | 280 ms | 柔和下行、不刺耳 | -16.0 | -5.0 | 否 |

## 2. 给音频 AI 的精确生成提示词

通用系统提示：

> Create a minimal, modern product UI sound effect using a single consistent "soft glass tick" timbre. Clean, tactile, slightly warm, not musical, no melody, no voice, no emoji/cartoon character, no long reverb, no harsh high frequencies above 8 kHz, no clipping. Mono, 48 kHz, 16-bit WAV, peak below -1 dBFS, integrated loudness between -18 and -12 LUFS, 5–20 ms fade-in/out, zero DC offset, duration 80–400 ms.

分项提示：

- 点击：`Short soft glass tick, 95 ms, glassy transient around 1.7 kHz with a quiet 220 Hz body, fast exponential decay, dry, tactile, quiet premium UI click, -17 LUFS, fade 6/14 ms.`
- 点击变体：`Slightly lower, rounder glass tick, 110 ms, 1.48 kHz core with gentle 196 Hz body, softer than primary click, no reverb, -17.5 LUFS.`
- 提交成功：`Soft rising three-note glass chime, 360 ms total, G5–B5–D6, gentle overlapping decays, warm and satisfied but restrained, no melody beyond three notes, no long tail, -15.5 LUFS.`
- 输入错误：`Short muted descending two-note glass gesture, 210 ms, 523 Hz to 392 Hz, soft low-pass character, clear error feedback without harshness or buzzer, -15 LUFS.`
- 警告（可选）：`Two delicate muted glass ticks, 250 ms, 587 Hz with light 196 Hz body, calm warning, not alarm-like, -15.5 LUFS.`
- 加载循环（可选）：`400 ms seamless low-noise loop, soft filtered air noise 140–1100 Hz with subtle 98 Hz hum and gentle periodic pulse, no tonal melody, quiet, loopable, -17.5 LUFS.`
- 弹窗展开：`220 ms soft upward glass glide from 440 Hz to 660 Hz with light airy noise swell, smooth 10 ms attack, subtle open/reveal feeling, -16 LUFS.`
- 切换/滑动：`Tiny 120 ms glass tick with slight downward pitch slide 1900→1580 Hz, very quiet and clean, switch/tab feedback, -17.5 LUFS.`
- 通知提示：`Light two-note glass ping, 300 ms, D6 then G6, soft rounded attack, friendly but not celebratory, notification feedback, -16 LUFS.`
- 消息提示变体：`Single soft glass ping at 880 Hz with quiet 1318 Hz shimmer, 260 ms, low-distraction message alert, -16.5 LUFS.`
- 倒计时每秒：`Very short soft glass tick, 90 ms, 1100 Hz core with quiet 176 Hz body, blunt and low-fatigue for repeated countdown, no urgency buzz, -17 LUFS.`
- 倒计时最后 3 秒：`Slightly brighter glass tick, 120 ms, 1480 Hz core with light 196 Hz body, restrained urgency for final three seconds, no alarm, -16.3 LUFS.`
- 封盘/截止：`Short muted descending glass gesture with soft low thud, 260 ms, 330 Hz to 262 Hz, damped closed/locked feeling, not an error buzzer, -15.3 LUFS.`
- 出结果（中性）：`Soft two-note rising glass reveal, 320 ms, E5 to B5, light airy swell, neutral result announcement without implying win or loss, -15.8 LUFS.`
- 出结果（命中）：`Restrained ascending four-note glass chime, 390 ms, E5–G#5–B5–E6, warm satisfied completion, no long melody or fanfare, -14.5 LUFS.`
- 出结果（未命中）：`Soft short descending two-note glass, 280 ms, 392 Hz to 294 Hz, muted disappointment without harsh error tone, -16 LUFS.`

## 3. 免费素材库检索词

- Freesound：`soft glass tick`, `ui click glass`, `short glass tap`, `minimal notification ping`, `soft ui error tone`, `low noise loop ui`
- Pixabay Sound Effects：`UI click soft`, `glass click`, `notification bell short`, `success chime soft`
- Zapsplat：`glass UI click`, `soft UI notification`, `subtle interface error`, `interface transition tick`
- BBC Sound Effects：`glass tap`, `small bell`, `soft tick`
- Sonniss GDC Audio Bundles：`UI / interface / foley click / glass tick`
- 中文检索：`玻璃点击音效`、`极简 UI 点击`、`柔和提示音`、`轻量通知叮`、`界面错误提示短音`

筛选时优先：干声/无长混响、时长 <500 ms、单声道、48 kHz、无版权限制可商用。

## 4. 接入示例

### 网页（增强版，可直接复制）

见同目录 `sfx-player.js`。最小核心：

```js
const SFX = { enabled: true, cache: {}, last: {} };
function preloadSfx(keys) {
  keys.forEach((k) => {
    if (!SFX.cache[k]) {
      const a = new Audio(`/sfx/${k}.wav`);
      a.preload = "auto";
      SFX.cache[k] = a;
    }
  });
}
function playSfx(key, vol = 0.25) {
  if (!SFX.enabled || document.hidden) return;
  const now = performance.now();
  if (now - (SFX.last[key] || 0) < 45) return; // 45ms 防抖
  SFX.last[key] = now;
  if (!SFX.cache[key]) SFX.cache[key] = new Audio(`/sfx/${key}.wav`);
  const a = SFX.cache[key].cloneNode();
  a.volume = Math.max(0, Math.min(1, vol));
  a.play().catch(() => {});
}
document.querySelector(".mute-btn").onclick = (e) => {
  SFX.enabled = !SFX.enabled;
  localStorage.setItem("ui.sfx.enabled", SFX.enabled ? "1" : "0");
  e.currentTarget.setAttribute("aria-pressed", String(!SFX.enabled));
};
// 首次手势后预加载（仅需一次）
document.addEventListener("pointerdown", () => preloadSfx([
  "click_soft_v1","click_soft_v2","success_submit_v1","error_input_v1",
  "warning_input_v1","loading_process_v1","modal_open_v1","switch_slide_v1",
  "notify_ping_v1","notify_message_v1"
]), { once: true, passive: true });
```

常用触发：按钮 `onClick={() => playSfx('click_soft_v1')}`；提交成功 `success_submit_v1`；校验失败 `error_input_v1`；弹窗打开 `modal_open_v1`；Tab 切换 `switch_slide_v1`；新消息 `notify_message_v1`；处理中最多每 1.5s 触发一次或不循环播放（避免打扰）。

### 微信小程序（可选）

```js
// app.js 或 utils/sfx.js
const SFX = { enabled: true, contexts: {}, last: {} };
const KEYS = ['click_soft_v1','success_submit_v1','error_input_v1','modal_open_v1','notify_message_v1'];

function initSfx() {
  SFX.enabled = wx.getStorageSync('ui.sfx.enabled') !== '0';
  KEYS.forEach((key) => {
    const ctx = wx.createInnerAudioContext();
    ctx.src = `/assets/sfx/${key}.mp3`; // 建议使用同名 MP3，包体更小
    ctx.volume = 0.25;
    ctx.onError(() => {});
    SFX.contexts[key] = ctx;
  });
}
function playSfx(key, vol = 0.25) {
  if (!SFX.enabled) return;
  const now = Date.now();
  if (now - (SFX.last[key] || 0) < 45) return;
  SFX.last[key] = now;
  const ctx = SFX.contexts[key];
  if (!ctx) return;
  ctx.stop();
  ctx.seek(0);
  ctx.volume = Math.max(0, Math.min(1, vol));
  ctx.play();
}
function toggleSfx() {
  SFX.enabled = !SFX.enabled;
  wx.setStorageSync('ui.sfx.enabled', SFX.enabled ? '1' : '0');
}
module.exports = { initSfx, playSfx, toggleSfx };
```

## 5. 验收清单

- [ ] 点击后 50 ms 内起音（本地 WAV 预加载，首帧延迟通常 <20 ms）
- [ ] 单次事件只播一次；45 ms 防抖，快速连点不叠音
- [ ] 成功/错误/通知音不盖人声：播放期间语音/视频通话音量不降低、不循环
- [ ] 可一键关闭：`.mute-btn` 有 `aria-pressed`，静音状态写入 localStorage，刷新后保持
- [ ] 首个用户手势后才预加载，避免浏览器自动播放策略拦截与首屏带宽浪费
- [ ] 页面隐藏（`document.hidden`）不播放；切后台不循环
- [ ] 音量默认 0.25，用户可在 0.15–0.2 区间调低；不自动放大
- [ ] 峰值 ≤ -1 dBFS、无爆音、无直流偏移；5–20 ms 淡入淡出
- [ ] 时长 80–400 ms；加载循环为 400 ms 且不会在视觉结束后继续播放
- [ ] 倒计时只在最后 5 秒每秒响一次（最后 3 秒可换 `countdown_tick_last_v1`），切后台/离开页面立即停止
- [ ] 封盘只在阶段从 `betting` 变为 `locked/已截止` 时响一次；不重复叠加
- [ ] 出结果只在每期结果首次到达时响一次：中性 `result_reveal_v1`；若展示个人输赢再叠加 `result_win_v1`/`result_miss_v1`，不循环
- [ ] 所有音效使用同一「柔玻璃叮」主音色，不出现多套风格
- [ ] 移动端与桌面端外放/耳机试听通过；不出现尖锐高频刺耳
