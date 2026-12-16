"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { HoloPageShell } from "./HoloPageShell";
import { HoloPanel, Pill } from "./ui";
import { AppIcon } from "@/components/AppIcon";
import holo from "./holo.module.css";
import sub from "./subpage.module.css";

type Notice = {
  id: number;
  title: string;
  content: string;
  type: string;
  publishedAt: string | null;
  createdAt: string;
};

const TYPE_META: Record<string, { label: string; tone: "cyan" | "amber" | "green" | "red" }> = {
  info: { label: "平台公告", tone: "cyan" },
  warning: { label: "重要提醒", tone: "amber" },
  maintenance: { label: "系统维护", tone: "amber" },
  signal: { label: "运营动态", tone: "green" },
};

function fmtTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("zh-CN", { hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function HoloNoticesPage() {
  const query = useQuery<Notice[]>({
    queryKey: ["public-announcements"],
    queryFn: async () => {
      const res = await fetch("/api/announcements", { cache: "no-store" });
      const json = (await res.json()) as { ok: boolean; data?: Notice[]; message?: string };
      if (!json.ok || !json.data) throw new Error(json.message ?? "读取失败");
      return json.data;
    },
    refetchInterval: 60000,
    retry: 1,
  });

  const notices = query.data ?? [];

  return (
    <HoloPageShell active="overview">
      <div className={sub.pageHead}>
        <div>
          <span className={sub.eyebrow}>NOTICE CENTER</span>
          <h1 className={sub.pageTitle}>平台公告</h1>
          <p className={sub.pageDesc}>港华能源·零碳智慧园区能源运营平台公告、系统维护与规则提醒。</p>
        </div>
        <div className={sub.headActions}>
          <button type="button" className={holo.secondaryBtn} disabled={query.isFetching} onClick={() => void query.refetch()}>
            <AppIcon name="refresh" size={13} />
            {query.isFetching ? "刷新中…" : "刷新"}
          </button>
          <Link href="/signal" className={holo.secondaryBtn}>
            <AppIcon name="arrowLeft" size={13} />
            返回运营总览
          </Link>
        </div>
      </div>

      {query.isLoading ? (
        <HoloPanel title="平台公告" en="LOADING">
          <div className={sub.emptyState}>正在读取平台公告…</div>
        </HoloPanel>
      ) : query.isError ? (
        <HoloPanel title="平台公告" en="ERROR">
          <div className={sub.emptyState}>
            公告读取失败。
            <button type="button" className={holo.textLinkBtn} style={{ marginLeft: 8 }} onClick={() => void query.refetch()}>
              重试
            </button>
          </div>
        </HoloPanel>
      ) : notices.length === 0 ? (
        <HoloPanel title="平台公告" en="NO DATA">
          <div className={sub.emptyState}>暂无已发布公告。</div>
        </HoloPanel>
      ) : (
        <div className={sub.noticeList}>
          {notices.map((n) => {
            const meta = TYPE_META[n.type] ?? TYPE_META.info;
            return (
              <article key={n.id} className={sub.noticeCard}>
                <div className={sub.noticeHead}>
                  <Pill tone={meta.tone}>{meta.label}</Pill>
                  <span className={sub.noticeTime}>{fmtTime(n.publishedAt ?? n.createdAt)}</span>
                </div>
                <h2 className={sub.noticeTitle}>{n.title}</h2>
                <p className={sub.noticeBody}>{n.content}</p>
              </article>
            );
          })}
        </div>
      )}

      <p className={sub.note}>
        平台积分仅用于记录园区节能贡献、参与能源板块竞标与兑换能效权益，不可提现、不可转让、不具货币属性；历史指标与全球情报仅作参考，不构成投资建议或收益承诺。
      </p>
    </HoloPageShell>
  );
}
