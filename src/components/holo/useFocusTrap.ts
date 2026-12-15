"use client";

import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * 轻量焦点陷阱：激活时把焦点移入容器并循环 Tab；ESC 触发回调；关闭后把焦点归还触发元素。
 * 回调存入 ref，避免父组件每次渲染都重新绑定/抢焦点。
 */
export function useFocusTrap(
  active: boolean,
  containerRef: RefObject<HTMLElement | null>,
  options?: {
    initialFocusRef?: RefObject<HTMLElement | null>;
    onEscape?: () => void;
    canEscape?: () => boolean;
    restoreFocus?: boolean;
  },
) {
  const onEscapeRef = useRef(options?.onEscape);
  const canEscapeRef = useRef(options?.canEscape);
  const initialFocusRef = useRef(options?.initialFocusRef);
  const restoreFocusRef = useRef(options?.restoreFocus ?? true);

  useEffect(() => {
    onEscapeRef.current = options?.onEscape;
    canEscapeRef.current = options?.canEscape;
    initialFocusRef.current = options?.initialFocusRef;
    restoreFocusRef.current = options?.restoreFocus ?? true;
  });

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    const previous = typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;

    const focusFirst = () => {
      const target = initialFocusRef.current?.current ?? container?.querySelector<HTMLElement>(FOCUSABLE) ?? container;
      target?.focus?.();
    };
    const timer = window.setTimeout(focusFirst, 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (canEscapeRef.current ? canEscapeRef.current() : true) {
          e.preventDefault();
          onEscapeRef.current?.();
        }
        return;
      }
      if (e.key !== "Tab") return;
      const root = containerRef.current;
      if (!root) return;
      const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (items.length === 0) {
        e.preventDefault();
        root.focus?.();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (current === first || !root.contains(current)) {
          e.preventDefault();
          last.focus();
        }
      } else if (current === last || !root.contains(current)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      if (restoreFocusRef.current && previous && typeof previous.focus === "function" && document.contains(previous)) {
        window.setTimeout(() => previous.focus(), 0);
      }
    };
  }, [active, containerRef]);
}
