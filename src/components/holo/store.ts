"use client";

import { create } from "zustand";

export type HoloDrawer = "none" | "hosting";

export type HoloNavKey = "overview" | "sector" | "hosting" | "portfolio";

export type HoloToastTone = "success" | "danger" | "warning" | "info";
export type HoloToastItem = { id: number; text: string; tone: HoloToastTone; duration: number };

export type HoloLayers = {
  flow: boolean;
  capital: boolean;
  risk: boolean;
  parks: boolean;
};

type HoloDeckState = {
  /** 已选板块（最多 maxPicks，由组件约束） */
  selectedSectorKeys: string[];
  /** 唯一主选中：情报信号 / 节点（互斥） */
  focusedSignalId: string | null;
  focusedNodeId: string | null;
  stake: number;
  /** 右侧抽屉：托管项目详情 */
  drawer: HoloDrawer;
  drawerHostingCode: string | null;
  /** 当前高亮的导航域（板块竞标 / 节能托管 / 我的持仓） */
  activeNav: HoloNavKey;
  /** 沙盘图层 + 自转 */
  layers: HoloLayers;
  autoRotate: boolean;
  globeZoom: number;
  toast: HoloToastItem | null;
  /** 最近一次同步的期号（跨路由保留，用于换期清空残留选择） */
  roundCode: string | null;

  /** 同步期号：期号变化或从其他路由返回时清理过期选择/焦点，返回是否发生了清理 */
  syncRound: (code: string) => boolean;

  showToast: (text: string, tone?: HoloToastTone, duration?: number) => void;
  dismissToast: (id?: number) => void;
  setStake: (value: number) => void;
  addSector: (key: string, maxPicks: number) => boolean;
  removeSector: (key: string) => void;
  toggleSector: (key: string, maxPicks: number) => void;
  clearSectors: () => void;
  selectSignal: (id: string | null) => void;
  selectNode: (id: string | null) => void;
  focusSignal: (id: string) => void;
  focusNode: (id: string) => void;
  clearFocus: () => void;
  openDrawer: (drawer: HoloDrawer, hostingCode?: string | null) => void;
  closeDrawer: () => void;
  setActiveNav: (nav: HoloNavKey) => void;
  toggleLayer: (key: keyof HoloLayers) => void;
  setAutoRotate: (value: boolean) => void;
  zoomGlobe: (delta: number) => void;
  resetView: () => void;
};

const INITIAL_LAYERS: HoloLayers = { flow: true, capital: true, risk: true, parks: true };

export const useHoloDeckStore = create<HoloDeckState>((set, get) => ({
  selectedSectorKeys: [],
  focusedSignalId: null,
  focusedNodeId: null,
  stake: 1000,
  drawer: "none",
  drawerHostingCode: null,
  activeNav: "overview",
  layers: INITIAL_LAYERS,
  autoRotate: true,
  globeZoom: 1,
  toast: null,
  roundCode: null,

  syncRound: (code) => {
    if (!code) return false;
    const state = get();
    if (!state.roundCode) {
      set({ roundCode: code });
      return false;
    }
    if (state.roundCode === code) return false;
    const had =
      state.selectedSectorKeys.length > 0 ||
      state.focusedSignalId !== null ||
      state.focusedNodeId !== null ||
      state.drawer !== "none";
    set({
      roundCode: code,
      selectedSectorKeys: [],
      focusedSignalId: null,
      focusedNodeId: null,
      drawer: "none",
      drawerHostingCode: null,
    });
    return had;
  },

  showToast: (text, tone = "info", duration = 3000) =>
    set({ toast: { id: Date.now() + Math.random(), text, tone, duration: Math.max(1200, duration) } }),

  dismissToast: (id) =>
    set((state) => {
      if (id !== undefined && state.toast && state.toast.id !== id) return state;
      return { toast: null };
    }),

  setStake: (value) => set({ stake: value }),

  addSector: (key, maxPicks) => {
    const prev = get().selectedSectorKeys;
    if (prev.includes(key)) return true;
    if (prev.length >= maxPicks) return false;
    set({ selectedSectorKeys: [...prev, key] });
    return true;
  },

  removeSector: (key) =>
    set((state) => ({ selectedSectorKeys: state.selectedSectorKeys.filter((k) => k !== key) })),

  toggleSector: (key, maxPicks) => {
    const state = get();
    if (state.selectedSectorKeys.includes(key)) {
      set({ selectedSectorKeys: state.selectedSectorKeys.filter((k) => k !== key) });
      return;
    }
    if (state.selectedSectorKeys.length >= maxPicks) return;
    set({ selectedSectorKeys: [...state.selectedSectorKeys, key] });
  },

  clearSectors: () => set({ selectedSectorKeys: [] }),

  selectSignal: (id) =>
    set((state) => ({
      focusedSignalId: state.focusedSignalId === id ? null : id,
      focusedNodeId: null,
    })),

  selectNode: (id) =>
    set((state) => ({
      focusedNodeId: state.focusedNodeId === id ? null : id,
      focusedSignalId: null,
    })),

  focusSignal: (id) => set({ focusedSignalId: id, focusedNodeId: null }),

  focusNode: (id) => set({ focusedNodeId: id, focusedSignalId: null }),

  clearFocus: () => set({ focusedSignalId: null, focusedNodeId: null }),

  openDrawer: (drawer, hostingCode = null) => set({ drawer, drawerHostingCode: hostingCode }),

  closeDrawer: () => set({ drawer: "none", drawerHostingCode: null }),

  setActiveNav: (nav) => set({ activeNav: nav }),

  toggleLayer: (key) =>
    set((state) => ({ layers: { ...state.layers, [key]: !state.layers[key] } })),

  setAutoRotate: (value) => set({ autoRotate: value }),

  zoomGlobe: (delta) =>
    set((state) => ({ globeZoom: Math.max(1, Math.min(1.8, Math.round((state.globeZoom + delta) * 100) / 100)) })),

  resetView: () =>
    set({
      focusedSignalId: null,
      focusedNodeId: null,
      autoRotate: true,
      globeZoom: 1,
      layers: INITIAL_LAYERS,
    }),
}));
