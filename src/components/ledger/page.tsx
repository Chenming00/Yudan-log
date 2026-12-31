"use client";

import { Suspense, lazy, useState, useEffect, useCallback, useMemo } from "react";
import { Settings, Plus, ChevronLeft, ChevronRight, LockKeyhole } from "lucide-react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { isGitHubProvider, isOwnerEmail } from "@/lib/auth";
import { getBrowserSupabaseClient } from "@/lib/supabase-browser";
import { buildLedgerListUrl, shanghaiMonthKey, type LedgerListQuery } from "@/lib/ledger-query-client";
import { fetchLedgerPage, fetchLedgerPayload, mergeLedgerPages, type LedgerPageResult } from "@/lib/ledger-request-client";
import { readLedgerStorage, writeLedgerStorage } from "@/lib/ledger-mutation-client";
import { useLedgerDebouncedValue, useLedgerResource } from "./use-ledger-resource";
import { MonthlySummary } from "./dashboard/summary-cards";
import { DetailList } from "./dashboard/detail-list";
import { TransactionDialog } from "./components/transaction-dialog";
import { AddDialog } from "./components/add-dialog";
import { SettingsDialog } from "./components/settings-dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { CategoryBreakdown } from "./dashboard/category-breakdown";
import { RecentTransactions } from "./dashboard/recent-transactions";
import "@/src/styles/ledger.css";
import type { Transaction, MonthlyData } from "./types";

const TrendChart = lazy(() =>
  import("./dashboard/trend-chart").then((module) => ({ default: module.TrendChart }))
);
const CalendarHeatmap = lazy(() =>
  import("./dashboard/calendar-heatmap").then((module) => ({ default: module.CalendarHeatmap }))
);

interface LedgerPageProps {
  supabaseUrl?: string;
  supabasePublishableKey?: string;
}

function LoadingSkeleton() {
  return (
    <div aria-label="月度汇总加载中" className="space-y-5 py-8">
      <Skeleton className="h-6 w-28" />
      <Skeleton className="h-14 w-56" />
      <div className="grid gap-6 border-t border-border pt-6 md:grid-cols-2">
        <Skeleton className="h-44" />
        <Skeleton className="h-44" />
      </div>
    </div>
  );
}

export default function LedgerPage({
  supabaseUrl = "",
  supabasePublishableKey = "",
}: LedgerPageProps) {
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  useEffect(() => {
    setApiKey(readLedgerStorage("api_key"));
  }, []);
  const [session, setSession] = useState<Session | null>(null);
  const githubAuthorized =
    isOwnerEmail(session?.user.email) && isGitHubProvider(session?.user.app_metadata);
  const writeToken = githubAuthorized ? session?.access_token || null : apiKey;
  const canManageTransactions = Boolean(writeToken);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [activeView, setActiveView] = useState<"home" | "history">("home");
  const [selectedMonth, setSelectedMonth] = useState(() => shanghaiMonthKey());
  const [viewAll, setViewAll] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState<LedgerListQuery['type']>("");
  const debouncedSearch = useLedgerDebouncedValue(search.trim());

  useEffect(() => {
    let active = true;
    void getBrowserSupabaseClient(supabaseUrl, supabasePublishableKey).then((client) => {
      if (active) setSupabase(client);
    }).catch(() => {
      if (active) setSupabase(null);
    });
    return () => {
      active = false;
    };
  }, [supabasePublishableKey, supabaseUrl]);

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setSession(data.session);
    }).catch(() => {
      if (active) setSession(null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) setSession(nextSession);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  const signInWithGitHub = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signInWithOAuth({
      provider: "github",
      options: { redirectTo: window.location.href.split("#")[0] },
    });
  }, [supabase]);

  const signOutGitHub = useCallback(async () => {
    await supabase?.auth.signOut();
  }, [supabase]);

  const navigateMonth = (delta: number) => {
    setSelectedMonth((prev) => {
      const [y, m] = prev.split("-").map(Number);
      const d = new Date(Date.UTC(y, m - 1 + delta, 1));
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    });
  };

  const [year, month] = selectedMonth.split("-").map(Number);
  const monthLabel = `${year}年${month}月`;
  const isCurrentMonth = selectedMonth === shanghaiMonthKey();
  const query = useMemo<LedgerListQuery>(() => ({
    ...(viewAll ? {} : { year, month }), search: debouncedSearch, category, type,
  }), [viewAll, year, month, debouncedSearch, category, type]);
  const queryUrl = buildLedgerListUrl(query);
  const monthlyUrl = `/api/monthly?year=${year}&month=${month}`;
  const monthlyLoader = useCallback(async (signal: AbortSignal) => {
    const payload = await fetchLedgerPayload<{ data: MonthlyData }>(monthlyUrl, signal);
    return payload.data;
  }, [monthlyUrl]);
  const detailLoader = useCallback((signal: AbortSignal) => fetchLedgerPage<Transaction>(queryUrl, signal), [queryUrl]);
  const monthly = useLedgerResource<MonthlyData>(monthlyUrl, monthlyLoader);
  const detail = useLedgerResource<LedgerPageResult<Transaction>>(activeView === "history" ? queryUrl : null, detailLoader);
  const monthlyData = monthly.data;
  const { reload: reloadMonthly } = monthly;
  const recentUrl = buildLedgerListUrl({ year, month, search: "", type: "", category: "" }, 2);
  const recentLoader = useCallback((signal: AbortSignal) => fetchLedgerPage<Transaction>(recentUrl, signal), [recentUrl]);
  const recent = useLedgerResource<LedgerPageResult<Transaction>>(
    activeView === "home" && monthlyData?.transactionCount ? recentUrl : null, recentLoader
  );
  const { reload: reloadRecent } = recent;
  const { reload: reloadDetail, loadPage } = detail;
  const nextCursor = detail.data?.nextCursor;
  const handleLoadMore = useCallback(() => {
    if (nextCursor) loadPage(nextCursor, (signal) => fetchLedgerPage<Transaction>(buildLedgerListUrl(query, 30, nextCursor), signal, nextCursor), mergeLedgerPages);
  }, [nextCursor, query, loadPage]);
  const handleRefresh = useCallback(() => {
    reloadMonthly();
    reloadDetail();
    reloadRecent();
  }, [reloadMonthly, reloadDetail, reloadRecent]);

  function openDetails(label = "") {
    setCategory(label);
    setType(label ? "expense" : "");
    setSearch("");
    setViewAll(false);
    setActiveView("history");
  }

  function selectTransaction(transaction: Transaction) {
    setSelectedTransaction(transaction);
    setDialogOpen(true);
  }

  return (
    <main className="page-shell ledger-page">
      <header className="page-title-row">
        <div className="illustrated-title">
          <img src="/artwork/purse.webp" width="78" height="72" alt="" />
          <h1 className="page-heading">鱼蛋小账本</h1>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="icon" onClick={() => setSettingsOpen(true)} aria-label="设置"
            title={githubAuthorized ? "GitHub 已授权" : canManageTransactions ? "API Key 已授权" : "设置写入权限"}>
            <Settings size={18} />
          </Button>
          <Button onClick={() => canManageTransactions ? setAddOpen(true) : setSettingsOpen(true)}
            title={canManageTransactions ? "记一笔" : "使用 GitHub 登录或填写 API Key 后记账"}
            className="gap-1 rounded-full px-3 sm:px-5">
            <Plus size={17} /> 记一笔
          </Button>
        </div>
      </header>
      {storageNotice && <p role="status" className="mt-4 rounded-lg bg-muted p-3 text-sm text-muted-foreground">{storageNotice}</p>}

      <div className="ledger-toolbar">
        <Tabs value={activeView} onValueChange={(value) => setActiveView(value as "home" | "history")}>
          <TabsList aria-label="账本视图" className="chapter-tabs">
            <TabsTrigger value="home">概览</TabsTrigger>
            <TabsTrigger value="history">明细</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-1">
          {!(activeView === "history" && viewAll) && (
            <>
              <Button variant="ghost" size="icon" onClick={() => navigateMonth(-1)} aria-label="上个月"><ChevronLeft size={17} /></Button>
              <span className="text-sm font-medium sm:text-base">{monthLabel}</span>
              <Button variant="ghost" size="icon" onClick={() => navigateMonth(1)} disabled={isCurrentMonth} aria-label="下个月"><ChevronRight size={17} /></Button>
            </>
          )}
          {activeView === "history" && (
            <Button variant={viewAll ? "secondary" : "ghost"} size="sm" onClick={() => setViewAll((v) => !v)} className="px-2">
              {viewAll ? "按月" : "全部"}
            </Button>
          )}
        </div>
      </div>

      {activeView === "home" ? (
        <div key={selectedMonth}>
          {monthly.error && (
            <div className="space-y-3 border-b border-border py-8" role="alert">
              <h2 className="section-title">{monthlyData ? "刷新失败" : "暂时无法读取本月账单"}</h2>
              <p className="text-sm text-muted-foreground">
                {import.meta.env.DEV && (!supabaseUrl || !supabasePublishableKey)
                  ? "本地还没有连接 Supabase。配置账本数据源并重启开发服务后，就能查看月度支出。"
                  : monthly.error}
              </p>
              <Button variant="outline" size="sm" onClick={reloadMonthly}>重试月度汇总</Button>
            </div>
          )}
          {monthly.status === "loading" && monthlyData && <p role="status" className="mt-4 text-sm text-muted-foreground">正在刷新月度汇总…</p>}
          {!monthlyData ? (monthly.status !== "error" && <LoadingSkeleton />) : (
            <>
              <MonthlySummary monthLabel={isCurrentMonth ? "本月支出" : `${month}月支出`} data={monthlyData} />
              <div className="ledger-columns">
                <CategoryBreakdown categoryBreakdown={monthlyData.categoryBreakdown} onSelect={openDetails} />
                <RecentTransactions transactions={recent.data?.data.slice(0, 2) ?? []} loading={recent.status === "loading"}
                  error={recent.error} onSelect={selectTransaction} onSeeAll={() => openDetails()} onRetry={reloadRecent} />
              </div>
              <div className="ledger-columns ledger-charts">
                <Suspense fallback={<Skeleton className="h-64" />}>
                  <TrendChart dailyExpenses={monthlyData.dailyExpenses} />
                </Suspense>
                <Suspense fallback={<Skeleton className="h-64" />}>
                  <CalendarHeatmap calendarData={monthlyData.calendarData} year={year} month={month} />
                </Suspense>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="min-w-0 pt-6">
          <DetailList
            transactions={detail.data?.data ?? []}
            categories={detail.data?.categories ?? []}
            query={query}
            search={search}
            onSearchChange={setSearch}
            onCategoryChange={setCategory}
            onTypeChange={setType}
            pendingSearch={search.trim() !== debouncedSearch}
            loading={detail.status === "loading"}
            error={detail.error}
            pageError={detail.pageError}
            onRetry={reloadDetail}
            onSelect={selectTransaction}
            hasMore={detail.data?.hasMore ?? false}
            loadingMore={detail.loadingMore}
            onLoadMore={handleLoadMore}
          />
        </div>
      )}

      {!canManageTransactions && (
        <p className="mt-6 flex items-center justify-center gap-2 text-xs leading-5 text-muted-foreground">
          <LockKeyhole className="h-3.5 w-3.5 shrink-0" /> 当前为只读浏览。授权登录或设置 API Key 后可以记账。
        </p>
      )}

      {/* 交易详情对话框 */}
      <TransactionDialog
        key={`${selectedTransaction?.id ?? "empty"}-${dialogOpen ? "open" : "closed"}`}
        transaction={selectedTransaction}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        authToken={writeToken}
        onUpdated={handleRefresh}
        onAuthorize={() => setSettingsOpen(true)}
      />

      {/* 新增对话框 */}
      <AddDialog
        key={addOpen ? "add-open" : "add-closed"}
        open={addOpen}
        onOpenChange={setAddOpen}
        authToken={writeToken}
        onAdded={handleRefresh}
        onAuthorize={() => setSettingsOpen(true)}
      />

      {/* 设置对话框 */}
      <SettingsDialog
        key={`${settingsOpen ? "settings-open" : "settings-closed"}-${apiKey ?? ""}-${session?.user.email ?? ""}`}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        currentKey={apiKey}
        githubEmail={session?.user.email}
        githubAuthorized={githubAuthorized}
        githubAvailable={Boolean(supabase)}
        onGitHubSignIn={signInWithGitHub}
        onGitHubSignOut={signOutGitHub}
        onSave={(key) => {
          // Session authorization must succeed even when browser storage is blocked/full.
          setApiKey(key);
          const persisted = writeLedgerStorage("api_key", key);
          setStorageNotice(persisted ? null : key
            ? "当前浏览器无法保存 API Key，本次会话仍可正常记账；关闭页面后需要重新填写。"
            : "本次会话已清除 API Key；浏览器存储不可用，历史保存的 Key 可能需要在浏览器设置中清除。");
        }}
      />
    </main>
  );
}
