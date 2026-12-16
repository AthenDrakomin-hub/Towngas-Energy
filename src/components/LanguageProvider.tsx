"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import * as OpenCC from "opencc-js";
import styles from "./language.module.css";

export type Lang = "zh-Hans" | "zh-Hant";

const toSimplified = OpenCC.Converter({ from: "tw", to: "cn" });
const toTraditional = OpenCC.Converter({ from: "cn", to: "tw" });

const TRAD_FIXES: [string, string][] = [
  ["平臺", "平台"],
  ["賬戶", "帳戶"],
  ["賬號", "帳號"],
  ["登錄", "登入"],
  ["後臺", "後台"],
  ["服務器", "伺服器"],
];

const SIMP_FIXES: [string, string][] = [
  ["帐户", "账户"],
  ["帐号", "账号"],
  ["登入", "登录"],
  ["伺服器", "服务器"],
];

export function convertText(text: string, lang: Lang): string {
  if (!text) return text;
  try {
    let out = lang === "zh-Hant" ? toTraditional(text) : toSimplified(text);
    const fixes = lang === "zh-Hant" ? TRAD_FIXES : SIMP_FIXES;
    for (const [from, to] of fixes) {
      if (out.includes(from)) out = out.split(from).join(to);
    }
    return out;
  } catch {
    return text;
  }
}

function convertDeep<T>(value: T, lang: Lang): T {
  if (typeof value === "string") return convertText(value, lang) as T;
  if (Array.isArray(value)) return value.map((item) => convertDeep(item, lang)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = convertDeep(item, lang);
    }
    return out as T;
  }
  return value;
}

type LanguageContextValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  convert: (text: string) => string;
  convertDeep: <T>(value: T) => T;
};

const LanguageContext = createContext<LanguageContextValue>({
  lang: "zh-Hans",
  setLang: () => {},
  toggleLang: () => {},
  convert: (text) => text,
  convertDeep: (value) => value,
});

export function useLanguage() {
  return useContext(LanguageContext);
}

const STORAGE_KEY = "tse.lang";
const ATTRS = ["placeholder", "title", "aria-label", "alt"] as const;

type TextState = { orig: string; applied: string };
type AttrState = Record<string, TextState>;

function shouldSkip(node: Node): boolean {
  const parent = node.parentElement;
  if (!parent) return true;
  if (parent.closest("[data-no-i18n]")) return true;
  return /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|CODE|PRE)$/i.test(parent.tagName);
}

function applyDocumentLanguage(lang: Lang) {
  const textState = new WeakMap<Text, TextState>();
  const attrState = new WeakMap<Element, AttrState>();

  const processText = (node: Text) => {
    if (shouldSkip(node)) return;
    const cur = node.nodeValue ?? "";
    if (!cur) return;
    let st = textState.get(node);
    if (!st || st.applied !== cur) {
      st = { orig: cur, applied: cur };
      textState.set(node, st);
    }
    const next = convertText(st.orig, lang);
    if (next !== cur) {
      node.nodeValue = next;
      st.applied = next;
    }
  };

  const processAttrs = (el: Element) => {
    if (el.closest("[data-no-i18n]") || /^(SCRIPT|STYLE|NOSCRIPT)$/i.test(el.tagName)) return;
    let states = attrState.get(el);
    if (!states) {
      states = {};
      attrState.set(el, states);
    }
    for (const attr of ATTRS) {
      const cur = el.getAttribute(attr);
      if (cur == null || !cur) continue;
      let st = states[attr];
      if (!st || st.applied !== cur) {
        st = { orig: cur, applied: cur };
        states[attr] = st;
      }
      const next = convertText(st.orig, lang);
      if (next !== cur) {
        el.setAttribute(attr, next);
        st.applied = next;
      }
    }
  };

  const processTree = (root: Node) => {
    if (root.nodeType === Node.TEXT_NODE) {
      processText(root as Text);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
    if (root.nodeType === Node.ELEMENT_NODE) processAttrs(root as Element);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let current: Node | null = walker.nextNode();
    while (current) {
      if (current.nodeType === Node.TEXT_NODE) processText(current as Text);
      else if (current.nodeType === Node.ELEMENT_NODE) processAttrs(current as Element);
      current = walker.nextNode();
    }
  };

  processTree(document.documentElement);

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === "characterData") {
        processText(mutation.target as Text);
      } else if (mutation.type === "attributes") {
        processAttrs(mutation.target as Element);
      } else if (mutation.type === "childList") {
        for (const added of Array.from(mutation.addedNodes)) processTree(added);
      }
    }
  });

  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...ATTRS],
  });

  return () => observer.disconnect();
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [lang, setLangState] = useState<Lang>("zh-Hans");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "zh-Hans" || saved === "zh-Hant") setLangState(saved);
    } catch {
      /* localStorage unavailable */
    }
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "zh-Hans" ? "zh-Hant" : "zh-Hans");
  }, [lang, setLang]);

  const isAdmin = Boolean(pathname?.startsWith("/admin"));
  const effectiveLang: Lang = isAdmin ? "zh-Hans" : lang;

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = effectiveLang === "zh-Hant" ? "zh-Hant-HK" : "zh-CN";
    return applyDocumentLanguage(effectiveLang);
  }, [effectiveLang, pathname]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang: effectiveLang,
      setLang,
      toggleLang,
      convert: (text: string) => convertText(text, effectiveLang),
      convertDeep: <T,>(value: T) => convertDeep(value, effectiveLang),
    }),
    [effectiveLang, setLang, toggleLang],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function LanguageToggle({
  theme = "dark",
  className,
}: {
  theme?: "dark" | "light";
  className?: string;
}) {
  const { lang, setLang } = useLanguage();
  return (
    <span
      className={`${styles.toggle} ${theme === "light" ? styles.light : styles.dark} ${className ?? ""}`}
      role="group"
      aria-label="语言切换"
      data-no-i18n="true"
    >
      <button
        type="button"
        className={`${styles.option} ${lang === "zh-Hans" ? styles.active : ""}`}
        aria-pressed={lang === "zh-Hans"}
        aria-label="简体中文"
        title="简体中文"
        onClick={() => setLang("zh-Hans")}
      >
        简
      </button>
      <button
        type="button"
        className={`${styles.option} ${lang === "zh-Hant" ? styles.active : ""}`}
        aria-pressed={lang === "zh-Hant"}
        aria-label="繁體中文"
        title="繁體中文"
        onClick={() => setLang("zh-Hant")}
      >
        繁
      </button>
    </span>
  );
}
