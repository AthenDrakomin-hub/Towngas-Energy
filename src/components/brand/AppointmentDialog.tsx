"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/Shell";
import { CONTACT } from "./content";
import { ArrowUpRight } from "./icons";
import styles from "./brand.module.css";

type ServiceChoice = string[];

const SERVICE_OPTIONS = [
  "分佈式光伏",
  "工商業儲能",
  "虛擬電廠",
  "碳管理",
  "智慧平台",
] as const;

export function AppointmentDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data } = useSession();
  const me = data?.data ?? null;
  const [form, setForm] = useState({
    company: "",
    contact: "",
    phone: "",
    city: "",
    annualLoad: "",
    note: "",
  });
  const [services, setServices] = useState<ServiceChoice>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({
      company: me?.nickname ?? "",
      contact: me?.nickname ?? "",
      phone: "",
      city: "",
      annualLoad: "",
      note: "",
    });
    setServices([]);
    setErrors({});
    setSubmitted(false);
    setSending(false);
  }, [open, me?.nickname]);

  if (!open) return null;

  const toggleService = (value: string) => {
    setServices((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]));
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.company.trim()) next.company = "請填寫園區或企業名稱";
    if (!form.contact.trim()) next.contact = "請填寫聯絡人姓名";
    if (!form.phone.trim()) next.phone = "請填寫電話或電郵";
    if (!form.city.trim()) next.city = "請填寫所在城市";
    if (services.length === 0) next.services = "請至少選擇一項服務";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const mailHref = `mailto:${CONTACT.email}?subject=${encodeURIComponent(
    CONTACT.ctaMailSubject,
  )}&body=${encodeURIComponent([
    CONTACT.ctaMailBody.replace(/%0D%0A/g, "\n"),
    `園區名稱：${form.company}`,
    `聯絡人：${form.contact}`,
    `聯繫方式：${form.phone}`,
    `所在城市：${form.city}`,
    `年用電量：${form.annualLoad}`,
    `服務方向：${services.join("、")}`,
    `備註：${form.note}`,
  ].join("\n"))}`;

  const submit = async () => {
    if (!validate() || sending) return;
    setSending(true);
    await new Promise((resolve) => setTimeout(resolve, 420));
    setSending(false);
    setSubmitted(true);
  };

  const field = (key: keyof typeof form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className={styles.field}>
      <span>{label}</span>
      <input
        value={form[key] as string}
        onChange={(event) => setForm((prev) => ({ ...prev, [key]: event.target.value }))}
        {...props}
      />
      {errors[key] ? <em>{errors[key]}</em> : null}
    </label>
  );

  return (
    <div className={styles.dialogBackdrop} role="presentation">
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-label="預約零碳診斷">
        <button className={styles.dialogClose} type="button" onClick={onClose} aria-label="關閉">
          ×
        </button>

        {submitted ? (
          <div className={styles.dialogDone}>
            <h3>預約資料已就緒</h3>
            <p>
              我們收到你的零碳診斷需求：{form.company}，服務方向 {services.join("、")}。點擊下方按鈕把資料送到業務團隊，或關閉視窗稍後補交。
            </p>
            <div className={styles.dialogActions}>
              <a className={styles.cta} href={mailHref} target="_blank" rel="noreferrer">
                用電郵發送
                <span className={styles.ctaArrow} aria-hidden="true">
                  <ArrowUpRight size={18} />
                </span>
              </a>
              <button className={styles.ctaGhost} type="button" onClick={onClose}>
                完成
                <ArrowUpRight size={16} />
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.dialogHead}>
              <h2>預約零碳診斷</h2>
              <p>填完基本用能資料，業務團隊會先算清可行路徑，再給出裝機與收益判斷。</p>
            </div>

            <div className={styles.dialogBody}>
              <div className={styles.fieldGrid}>
                {field("company", "園區 / 企業名稱", { placeholder: "例如：某某工業園區" })}
                {field("city", "所在城市", { placeholder: "城市 / 地區" })}
                {field("contact", "聯絡人", { placeholder: "姓名" })}
                {field("phone", "聯繫方式", { placeholder: "電話或電郵" })}
                {field("annualLoad", "年用電量", { placeholder: "例如：1,200 萬度" })}
              </div>

              <div className={styles.field}>
                <span>感興趣的服務</span>
                <div className={styles.chipGrid}>
                  {SERVICE_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      className={`${styles.chip} ${services.includes(option) ? styles.chipOn : ""}`}
                      aria-pressed={services.includes(option)}
                      onClick={() => toggleService(option)}
                    >
                      {option}
                    </button>
                  ))}
                </div>
                {errors.services ? <em>{errors.services}</em> : null}
              </div>

              <label className={styles.field}>
                <span>補充說明（可選）</span>
                <textarea
                  value={form.note}
                  onChange={(event) => setForm((prev) => ({ ...prev, note: event.target.value }))}
                  placeholder="屋頂、場地面積、現有光伏或儲能、峰谷電價等補充資訊"
                />
              </label>

              <div className={styles.dialogActions}>
                <button className={styles.cta} type="button" onClick={submit} disabled={sending}>
                  {sending ? "整理中" : "提交預約"}
                  <span className={styles.ctaArrow} aria-hidden="true">
                    <ArrowUpRight size={18} />
                  </span>
                </button>
                <a className={styles.ctaGhost} href={mailHref} target="_blank" rel="noreferrer">
                  改用電郵
                  <ArrowUpRight size={16} />
                </a>
              </div>
              <p className={styles.dialogNote}>
                提交前可先用「改用電郵」把同一份資料帶到郵件客戶端；正式後端預約數據接入後，這裡會保存並由管理端跟進。
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
