"use client";

import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { ChevronDown, Cloud, CloudOff, LoaderCircle, LogOut } from "lucide-react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { isGitHubProvider, isOwnerEmail } from "@/lib/auth";
import { getBrowserSupabaseClient } from "@/lib/supabase-browser";
import { daysBetween, previewData } from "@/src/lib/health-model";
import type { GrowthEntry, VaccineEntry, SyncStatus, YudanDashboardProps } from "@/src/lib/health-model";
import type { BlogCardPost } from "@/src/lib/astro-blog";
import { HealthArchive } from "./health-archive";
import { TodayCover } from "./family-journal";
import { Overview } from "./overview";
import { useHealthSync } from "./use-health-sync";
import { useShanghaiToday } from "./use-shanghai-today";
import "@/src/styles/growth.css";
import "@/src/styles/today.css";

const HealthRecordDialogs = lazy(() => import("./record-dialogs"));

export default function YudanDashboard({
  supabaseUrl = "",
  supabasePublishableKey = "",
  view = "dashboard",
  stories = [],
  initialToday,
  initialTab,
}: YudanDashboardProps & { stories?: BlogCardPost[]; initialToday: string; initialTab?: string }) {
  const hasSupabase = Boolean(supabaseUrl && supabasePublishableKey);
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const today = useShanghaiToday(initialToday);
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [loginPending, setLoginPending] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [recordingVaccineId, setRecordingVaccineId] = useState<string | null>(null);
  const [weightDialogOpen, setWeightDialogOpen] = useState(false);
  const isOwner = isOwnerEmail(session?.user.email) && isGitHubProvider(session?.user.app_metadata);
  const isPreview = Boolean(hasSupabase && (!session || !isOwner));
  const { data: personalData, cloudReady, syncStatus, cloudError, conflict, submit, retry, resolveConflict } = useHealthSync(supabase, session, isOwner, hasSupabase);
  const data = isPreview ? previewData : personalData;
  const canEdit = !hasSupabase || Boolean(session && isOwner && cloudReady);
  const dashboard = view === "dashboard";

  useEffect(() => {
    let active = true;
    void getBrowserSupabaseClient(supabaseUrl, supabasePublishableKey).then((client) => {
      if (active) setSupabase(client);
    }).catch(() => {
      if (active) setLoginError("暂时无法连接登录服务，请刷新重试。");
    });
    return () => {
      active = false;
    };
  }, [supabasePublishableKey, supabaseUrl]);

  useEffect(() => {
    if (!hasSupabase) {
      setAuthReady(true);
      return;
    }
    if (!supabase) return;

    let active = true;
    setAuthReady(false);

    void supabase.auth.getSession().then(({ data: authData, error }) => {
      if (!active) return;
      if (error) setLoginError("登录状态已过期，请重新登录。");
      setSession(authData.session);
      setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setAuthReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [hasSupabase, supabase]);

  const sortedGrowth = useMemo(
    () => [...data.growth].sort((a, b) => a.date.localeCompare(b.date)),
    [data.growth]
  );

  const sortedVaccines = useMemo(
    () => [...data.vaccines].sort((a, b) => a.plannedDate.localeCompare(b.plannedDate)),
    [data.vaccines]
  );

  function saveWeight(date: string, weight: number) {
    const existing = data.growth.find((item) => item.date === date);
    return submit({ request_id: crypto.randomUUID(), kind: "weight", key: date, action: "save", expected_updated_at: existing?.updatedAt ?? null, changes: { weight_kg: weight } });
  }

  function saveVaccine(item: VaccineEntry, doneDate: string) {
    return submit({ request_id: crypto.randomUUID(), kind: "vaccine", key: item.planId || item.id, action: doneDate ? "save" : "delete", expected_updated_at: item.updatedAt ?? null, changes: doneDate ? { administered_on: doneDate } : {} });
  }

  function removeEntry(item: GrowthEntry) {
    submit({ request_id: crypto.randomUUID(), kind: "weight", key: item.date, action: "delete", expected_updated_at: item.updatedAt ?? null, changes: {} });
  }

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
  }

  async function handleLogin() {
    if (!supabase) return;
    setLoginPending(true);
    setLoginError("");

    if (session && !isOwner) {
      await supabase.auth.signOut();
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "github",
      options: { redirectTo: window.location.href.split("#")[0] },
    });

    if (error) {
      setLoginPending(false);
      setLoginError(error.message);
    }
  }

  if (authReady && supabase && session && isOwner && !cloudReady) {
    return (
      <main className="page-shell grid min-h-[65vh] place-items-center text-muted-foreground">
        <p className="flex items-center gap-2 text-sm" role="status">
          <LoaderCircle className="h-4 w-4 animate-spin" />正在读取鱼蛋的数据
        </p>
      </main>
    );
  }

  const recordingVaccine = sortedVaccines.find((item) => item.id === recordingVaccineId);
  const babyAgeDays = Math.max(0, daysBetween(data.birthday, today));
  const common = { birthday: data.birthday, today, measurements: sortedGrowth, vaccines: sortedVaccines };
  const recordWeight = () => setWeightDialogOpen(true);
  const sync = !isPreview && (
    <div className="sync-controls">
      <SyncIndicator status={syncStatus} />
      {supabase && isOwner && <Button type="button" variant="ghost" size="icon" onClick={handleSignOut} aria-label="退出登录" title="退出登录"><LogOut size={17} /></Button>}
    </div>
  );

  return (
    <>
      <main className={`page-shell growth-page ${dashboard ? 'today-page' : 'health-page'}`}>
        <header className="growth-header">
          {dashboard ? <TodayCover today={today} age={babyAgeDays} /> : (
            <div className="page-title-row">
              <div className="illustrated-title">
                <img src="/artwork/bear.webp" width="72" height="68" alt="" />
                <h1 className="page-heading">鱼蛋的保健档案</h1>
              </div>
              {sync}
            </div>
          )}
          {isPreview && (
            <div className="growth-access">
              <details className="preview-note">
                <summary>
                  <span className="hidden sm:inline">示例预览</span>
                  <span className="hidden sm:inline">当前体重和接种内容为示例，鱼蛋的云端记录没有公开</span>
                  <span className="sm:hidden">示例数据，真实记录未公开</span>
                  <ChevronDown size={14} />
                </summary>
                <p>{session ? "当前账号没有查看权限，请切换至已授权的 GitHub 账号。" : "使用已授权的 GitHub 账号登录后，才能查看和修改真实的体重与接种记录。"}</p>
              </details>
              <Button size="sm" variant="outline" disabled={loginPending || !supabase} onClick={() => void handleLogin()}>
                {loginPending && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {session ? "切换账号" : "GitHub 登录"}
              </Button>
            </div>
          )}
          {loginError && <p role="alert" className="mt-3 text-sm text-destructive">{loginError}</p>}
          {canEdit && cloudError && (
            <div className="mt-4 space-y-2 text-sm" role="status">
              <p className="text-destructive">{cloudError}</p>
              <div className="flex flex-wrap items-center gap-3">
                {hasSupabase && <Button size="sm" variant="outline" onClick={() => void retry()}>{conflict ? "重新读取并核对" : "重试同步"}</Button>}
                {conflict?.reviewed && <>
                  <span>云端：{String(conflict.current?.value ?? "无记录")}，本次：{conflict.mutation.action === "delete" ? "删除" : conflict.mutation.changes.weight_kg ?? conflict.mutation.changes.administered_on}</span>
                  <Button size="sm" onClick={() => resolveConflict(true)}>确认保存我的修改</Button>
                  <Button size="sm" variant="outline" onClick={() => resolveConflict(false)}>采用云端记录</Button>
                </>}
              </div>
            </div>
          )}
        </header>

        {dashboard ? (
          <Overview {...common} stories={stories} sync={sync} onRecord={canEdit ? recordWeight : undefined} />
        ) : (
          <HealthArchive
            {...common} initialTab={initialTab} canEdit={canEdit}
            onLogin={() => void handleLogin()} onRecordWeight={recordWeight}
            onRemove={removeEntry} onVaccine={(item) => setRecordingVaccineId(item.id)}
          />
        )}
      </main>
      {canEdit && (weightDialogOpen || recordingVaccine) && (
        <Suspense fallback={<div role="status" className="fixed bottom-24 left-4 rounded-lg bg-white p-3 shadow">正在打开记录表单…</div>}>
          <HealthRecordDialogs
            userId={session?.user.id || "local"} today={today} weightOpen={weightDialogOpen}
            onWeightOpenChange={setWeightDialogOpen} vaccine={recordingVaccine}
            onVaccineClose={() => setRecordingVaccineId(null)} onSaveWeight={saveWeight} onSaveVaccine={saveVaccine}
          />
        </Suspense>
      )}
    </>
  );
}

function SyncIndicator({ status }: { status: SyncStatus }) {
  const labels: Record<SyncStatus, string> = {
    local: "本机保存", loading: "读取中", saving: "保存中", saved: "已同步",
    error: "同步失败", pending: "待同步", conflict: "需要核对",
  };
  const busy = status === "loading" || status === "saving";
  const Icon = busy ? LoaderCircle : status === "error" || status === "local" ? CloudOff : Cloud;
  return (
    <span role="status" className="sync-status" data-status={status}>
      <Icon size={16} className={busy ? "animate-spin" : ""} />{labels[status]}
    </span>
  );
}
