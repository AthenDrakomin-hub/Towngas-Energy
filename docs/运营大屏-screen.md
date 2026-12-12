# 能源运营驾驶舱（/screen）实施说明

> 目标：把「浅色后台」升级成深色科技大屏。**数据层与展示层解耦**这条原则完全成立，
> 但落地方式不需要换技术栈——本仓库的 Next.js 应用本身就是「API + 展示」分离的结构，
> 大屏只是新增一个只读视图，不碰采集、结算、账本任何一行。

## 一、与参考方案的对照

| 参考方案的建议 | 本仓库的落地 | 说明 |
|---|---|---|
| 用 MyEMS / GOEMS 的 RESTful 入口取数 | 用本项目既有的 `/api/*`（`/api/car/history`、`/api/signal/current`、`/api/rounds/current`、`/api/invest/products`、`/api/leaderboard`、`/api/announcements`） | 本仓库没有部署 MyEMS/GOEMS；但「前端只调数据接口、不搬后端页面」的做法一致 |
| 新建 Vue 3 工程 + SystemPro 底座 | 在现有 Next.js 应用里新增 `/screen` 路由 | 换框架意味着把已完成的研判/托管/账本全部重写；而大屏是只读视图，复用现有鉴权与数据更省 |
| `datav-lumen` / `@lumal/datav` 提供发光外框 | 自建 `Panel` 组件（1px 描边 + 四角装饰 + 内发光） | 这两个库是 Vue 组件，React 侧不可直接用；装饰规则照着「暗底发光」的语言实现，约 60 行 |
| CSS 变量统一控色 | `screen.module.css` 里 `--bg/#03050C`、`--panel/#0B0F1A`、`--text/#F8FAFC`、`--sub/#9696A0`、`--primary/#38BDF8`、`--ok/#22C55E`、`--warn/#F59E0B` | 与方案给的色板一致 |
| GeoJSON + ECharts map（或 `DvMap25D`） | ECharts `geo` + `effectScatter`，GeoJSON 来自阿里 DataV `100000_full.json`，**下载到 `public/geo/china.json` 本地托管** | 不依赖第三方运行时接口；`registerMap` 在 fetch 完成后再 `setOption`（方案里点出的坑） |
| `echarts.registerTheme` 深色主题 | `ensureDashboardTheme()` 一次性注册 `dashboard` 主题，所有图表 `init(el, "dashboard")` | 与方案一致 |
| `autofit.js` 等比缩放 | `useAutoFit(1920, 1080)`：`scale = min(vw/1920, vh/1080)` + 居中偏移 | 等价实现，约 30 行；1080p/2K/4K 同一份布局 |
| 用 SVG/DOM 拼大屏装饰 | 网格底纹 + 扫描线 + 四角装饰全部用 CSS | 无图片依赖，缩放不失真 |

## 二、页面结构（1920×1080 设计稿）

```
┌ 顶栏：品牌 + 数据源在线 + 采集记录 + 本地时钟 ──────────────────────┐
│ 综合能源指数趋势   │                                    │ 节能托管项目  │
│ （ECharts line）   │      全国园区与项目分布（geo）       │ （进度条）    │
├───────────────────┤      4 个站点 effectScatter         ├──────────────┤
│ 五因子研判（radar）│                                    │ 园区能效榜    │
│                   ├──────────┬──────────┬──────────────┤              │
│                   │ 本期周期  │ 本期激励池│ 托管募集总额  │              │
└───────────────────┴──────────┴──────────┴──────────────┴──────────────┘
┌ 运营播报（公告 marquee）────────────────────────────────────────────┐
```

数据刷新：15s（公告与托管 60s）。全部为只读接口，不触发任何写操作。

## 三、踩过的两个坑（都写进代码注释了）

1. **`import * as echarts from "echarts"` 整包引入在该构建下会抛 `nW[a] is not a constructor`**，
   整页白屏。改成 `echarts/core` + 显式 `echarts.use([...])` 注册（line/map/radar/scatter/effectScatter +
   geo/radar/grid/tooltip/legend/title/visualMap），与业务页 `components/EChart.tsx` 同一套路。
2. **服务端渲染时间导致 React #418（hydration 文本不一致）**：时钟改成挂载后再走秒表，
   SSR 与首帧都输出占位符。

## 四、素材与依赖

- 地图：`public/geo/china.json`（阿里 DataV GeoAtlas，569 KB，随仓库托管）
- 无新增 npm 依赖：ECharts 已在依赖里；发光外框、扫描线、网格底纹都是 CSS
- 项目点位：杭州萧山 / 深圳前海 / 成都天府 / 香港总部（与托管项目 `siteName` 对应）

## 五、访问

- 本地隧道：`http://127.0.0.1:3300/screen`
- 公网：需在 Vultr 放行 3000，或在 80/443 反代上加一条 `/screen` 路由
