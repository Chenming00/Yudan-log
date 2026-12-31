import { useState } from 'react';
import { Check, ChevronDown, HeartPulse, Plus, Scale, Syringe, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { daysBetween, formatDate } from '@/src/lib/health-model';
import type { GrowthEntry, VaccineEntry, VaccineFilter } from '@/src/lib/health-model';
import { ZHENGZHENG_CARE_MILESTONES } from '@/src/lib/yudan-profile';
import WeightChart from './lazy-weight-chart';
import { WeightValue } from './overview';
import { Standards } from './standards';

const tabs = [
  { id: 'weight', label: '体重', Icon: Scale },
  { id: 'vaccine', label: '疫苗', Icon: Syringe },
  { id: 'care', label: '卓正儿保', Icon: HeartPulse },
] as const;

interface ArchiveProps {
  initialTab?: string;
  measurements: GrowthEntry[];
  vaccines: VaccineEntry[];
  birthday: string;
  today: string;
  canEdit: boolean;
  onLogin: () => void;
  onRecordWeight: () => void;
  onRemove: (item: GrowthEntry) => void;
  onVaccine: (item: VaccineEntry) => void;
}

export function HealthArchive(props: ArchiveProps) {
  const { birthday, today, initialTab, vaccines } = props;
  const [tab, setTab] = useState(initialTab === 'vaccines' ? 'vaccine' : tabs.find((item) => item.id === initialTab)?.id ?? 'weight');
  const [filter, setFilter] = useState<VaccineFilter>('all');

  function selectTab(id: typeof tabs[number]['id']) {
    setTab(id);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', id);
    window.history.replaceState(window.history.state, '', url);
  }

  return (
    <>
      <div className="archive-tabs">
        <nav aria-label="保健档案分类" className="chapter-tabs">
          {tabs.map(({ id, label, Icon }) => (
            <button type="button" key={id} aria-pressed={tab === id} onClick={() => selectTab(id)}>
              <Icon size={16} aria-hidden="true" />{label}
            </button>
          ))}
        </nav>
        <p>{formatDate(birthday)}出生 · {Math.max(0, daysBetween(birthday, today))} 天</p>
      </div>
      {tab === 'weight' && <WeightArchive {...props} />}
      {tab === 'vaccine' && <VaccineSchedule
        vaccines={vaccines} today={today} filter={filter} onFilter={setFilter}
        onEdit={props.canEdit ? props.onVaccine : undefined}
      />}
      {tab === 'care' && <CareSchedule today={today} birthday={birthday} />}
    </>
  );
}

function WeightArchive({ measurements, today, birthday, canEdit, onLogin, onRecordWeight, onRemove }: ArchiveProps) {
  const latest = measurements.at(-1);
  return (
    <div className="archive-columns">
      <section className="min-w-0">
        <div className="page-title-row">
          <h2 className="section-title">体重成长曲线</h2>
          {canEdit ? <Button className="rounded-full px-4" onClick={onRecordWeight}><Plus size={18} />记录体重</Button>
            : <button className="text-link" onClick={onLogin}>登录后记录</button>}
        </div>
        {latest ? (
          <>
            <WeightValue measurements={measurements} today={today} />
            <WeightChart data={measurements} birthday={birthday} id="healthWeight" />
            <div className="mt-6 border-t border-border pt-5">
              <h3 className="font-semibold">最近一次测量与同龄男童对照</h3>
              <Standards measurement={latest} birthday={birthday} />
            </div>
          </>
        ) : <div className="empty-chart">
          <p>还没有体重记录</p>
          <p>记下第一次测量，就能在这里查看体重曲线。</p>
        </div>}
      </section>
      <section className="archive-side">
        <div className="page-title-row">
          <h2 className="section-title">测量记录</h2>
          <span className="text-sm text-muted-foreground">共 {measurements.length} 次</span>
        </div>
        <ul className="mt-2 divide-y divide-border">
          {measurements.slice().reverse().map((item) => (
            <li key={item.id} className="flex items-center gap-2 py-4">
              <div className="min-w-0 flex-1">
                <time className="text-sm font-medium" dateTime={item.date}>{formatDate(item.date)}</time>
                <p className="mt-1 text-xs text-muted-foreground">出生 {Math.max(0, daysBetween(birthday, item.date))} 天</p>
              </div>
              <p className="text-lg font-semibold">{item.weight} <span className="text-sm font-normal">kg</span></p>
              {canEdit && <Button variant="ghost" size="icon" aria-label="删除体重记录" title="删除体重记录" className="text-muted-foreground hover:text-destructive"
                onClick={() => { if (window.confirm(`删除${formatDate(item.date)}的测量记录（${item.weight} kg）？`)) onRemove(item); }}>
                <Trash2 size={16} />
              </Button>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

type ScheduleProps = {
  vaccines: VaccineEntry[];
  today: string;
  filter: VaccineFilter;
  onFilter: (filter: VaccineFilter) => void;
  onEdit?: (item: VaccineEntry) => void;
};

function VaccineSchedule({ vaccines, today, filter, onFilter, onEdit }: ScheduleProps) {
  const filtered = vaccines.filter((item) => filter === 'all' || item.type === filter);
  const pending = filtered.filter((item) => !item.doneDate);
  const completed = filtered.filter((item) => item.doneDate).sort((a, b) => b.doneDate.localeCompare(a.doneDate));
  const due = pending.filter((item) => daysBetween(today, item.plannedDate) <= 14).length;
  const free = filtered.filter((item) => item.type === 'free');
  const shown = pending.slice(0, completed.length ? 2 : 3);

  function renderItem(item: VaccineEntry) {
    const days = daysBetween(today, item.plannedDate);
    return (
      <article className="vaccine-row" key={item.id}>
        <div className="min-w-0 flex-1">
          <h3 className="flex items-start gap-2 font-semibold">
            {item.doneDate && <Check size={18} className="mt-1 shrink-0 text-primary" />}
            <span>{item.vaccine} {item.dose}</span>
          </h3>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[13px] leading-5 text-muted-foreground">
            {item.doneDate && <span className="text-primary">实际日期 {formatDate(item.doneDate)}</span>}
            <span>建议日期 {formatDate(item.plannedDate)}</span>
            {!item.doneDate && days <= 14 && <span className="text-[#91541a]">
              {days < 0 ? '已过建议日期，待核对' : days === 0 ? '今天' : `${days} 天后`}
            </span>}
          </div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {item.type === 'free' ? '免费' : '自费'} · {item.ageLabel}{item.disease && ` · 预防${item.disease}`}
          </p>
        </div>
        {onEdit && <Button size="sm" variant="outline" onClick={() => onEdit(item)}>{item.doneDate ? '修改' : '登记'}</Button>}
      </article>
    );
  }

  return (
    <section className="pt-5 sm:pt-7">
      <div className="page-title-row">
        <h2 className="section-title">接种计划</h2>
        <div role="group" className="tab-line compact" aria-label="按费用筛选">
          {(['all', 'free', 'paid'] as const).map((key) => (
            <button type="button" key={key} aria-pressed={filter === key} onClick={() => onFilter(key)}>
              {key === 'all' ? '全部' : key === 'free' ? '免费' : '自费'}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-[13px] leading-6 text-muted-foreground" aria-live="polite">
        已接种 {completed.length}/{filtered.length} 项
        {filter === 'all' && ` · 免费计划 ${free.filter((item) => item.doneDate).length}/${free.length} 项`}
        {due > 0 && ` · 临近或待核对 ${due} 项`}
      </p>
      <div className="archive-columns">
        <div>
          {shown.map(renderItem)}
          {!pending.length && <p className="py-6 text-sm text-muted-foreground">没有待登记的项目</p>}
          {pending.length > shown.length && (
            <details key={filter} className="schedule-more">
              <summary className="text-link">查看其余 {pending.length - shown.length} 项计划<ChevronDown size={15} /></summary>
              {pending.slice(shown.length).map(renderItem)}
            </details>
          )}
          <p className="mt-4 text-[13px] leading-6 text-muted-foreground">五联、四联属于替代方案，不是额外加打。具体品牌、程序和补种安排请由接种门诊确认。</p>
        </div>
        <section className="archive-side">
          <h2 className="section-title">已接种</h2>
          {completed.length ? completed.map(renderItem) : <p className="py-5 text-sm text-muted-foreground">还没有接种记录</p>}
        </section>
      </div>
    </section>
  );
}

function CareSchedule({ today, birthday }: { today: string; birthday: string }) {
  const upcomingId = ZHENGZHENG_CARE_MILESTONES.find((item) => item.date >= today)?.id;
  return (
    <section className="pt-6 sm:pt-8">
      <h2 className="section-title">卓正儿童保健时间</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">按出生日期 {formatDate(birthday)} 计算，具体预约以卓正门诊安排为准。</p>
      <ol className="mt-5 grid gap-x-12 md:grid-cols-2">
        {ZHENGZHENG_CARE_MILESTONES.map((item) => {
          const upcoming = item.id === upcomingId;
          return (
            <li key={item.id} className={`flex items-center justify-between gap-3 border-b border-border py-4 text-sm sm:text-base ${upcoming ? 'font-semibold text-primary' : item.date < today ? 'text-muted-foreground' : ''}`}>
              <span>{item.label}{upcoming && <span className="ml-2 border-b-2 border-[#f5ad45] text-xs">{item.date === today ? '今天' : '下次儿保'}</span>}</span>
              <time dateTime={item.date}>{formatDate(item.date)} · {item.weekday}</time>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
