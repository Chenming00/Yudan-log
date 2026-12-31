import type { ReactNode } from 'react';
import { ArrowRight, Bell, ChevronDown, ChevronRight, HeartPulse, Plus, Scale, Syringe } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { healthDatePositions } from '@/src/lib/health-records';
import type { BlogCardPost } from '@/src/lib/astro-blog';
import type { GrowthEntry, VaccineEntry } from '@/src/lib/health-model';
import { daysBetween, formatDate } from '@/src/lib/health-model';
import { journalDate } from '@/src/lib/journal';
import { ZHENGZHENG_CARE_MILESTONES } from '@/src/lib/yudan-profile';
import { FamilyJournal } from './family-journal';
import WeightChart from './lazy-weight-chart';
import { Standards } from './standards';

type OverviewProps = {
  today: string;
  birthday: string;
  measurements: GrowthEntry[];
  vaccines: VaccineEntry[];
  stories: BlogCardPost[];
  sync: ReactNode;
  onRecord?: () => void;
};

export function WeightValue({ measurements, today }: Pick<OverviewProps, 'measurements' | 'today'>) {
  const latest = measurements.at(-1);
  const previous = measurements.at(-2);
  if (!latest) return null;
  const change = previous ? Number((latest.weight - previous.weight).toFixed(3)) : null;
  return (
    <div className="weight-readout">
      <strong>{latest.weight.toFixed(Math.round(latest.weight * 1000) % 10 ? 3 : 2)}<span>kg</span></strong>
      <div>
        {change !== null && <p>较上次 {change === 0 ? '持平' : `${change > 0 ? '+' : ''}${change} kg`}</p>}
        <time dateTime={latest.date}>
          {latest.date.slice(0, 4) === today.slice(0, 4) ? journalDate(latest.date) : formatDate(latest.date)}测量
        </time>
      </div>
    </div>
  );
}

function Agenda({ today, vaccines }: Pick<OverviewProps, 'today' | 'vaccines'>) {
  const pending = vaccines.filter((item) => !item.doneDate);
  const next = pending[0];
  const care = ZHENGZHENG_CARE_MILESTONES.find((item) => item.date >= today);
  const items = [
    ...(next ? [{ date: next.plannedDate, title: `${next.vaccine} ${next.dose}`, tab: 'vaccine' }] : []),
    ...(care ? [{ date: care.date, title: `${care.label}儿保`, tab: 'care' }] : []),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = pending.slice(1).filter((item) => daysBetween(today, item.plannedDate) <= 14);

  return (
    <aside className="agenda" aria-label="近期安排">
      <h2><Bell size={19} aria-hidden="true" />接下来，要记得</h2>
      {items.map(({ date, title, tab }) => {
        const days = daysBetween(today, date);
        const relative = days < 0 ? '待核对' : days === 0 ? '今天' : days === 1 ? '明天' : `${days} 天后`;
        const Icon = tab === 'care' ? HeartPulse : Syringe;
        return (
          <a className="agenda-item" key={tab} href={`/health?tab=${tab}`}>
            <span className={`agenda-icon ${tab}`}><Icon size={18} aria-hidden="true" /></span>
            <div>
              <h3>{title}</h3>
              <p>
                <time dateTime={date}>
                  {date.slice(0, 4) !== today.slice(0, 4) && date.slice(0, 4) + '年'}
                  {journalDate(date)}
                </time>
                {days < 0 && ' · 已过建议日期'}
              </p>
            </div>
            <span className={days < 0 ? 'pending' : 'later'}>{relative}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        );
      })}
      {!items.length && <p className="py-6 text-sm text-muted-foreground">暂无近期安排</p>}
      <details className="agenda-more">
        <summary className="text-link"><span className="sr-only">查看</span>全部<span className="sr-only">近期事项</span><ChevronDown size={15} /></summary>
        <div className="grid gap-3 pb-2 pt-1 text-sm leading-6">
          <a className="hover:underline" href="/health?tab=vaccine">接种记录 · 已完成 {vaccines.length - pending.length} / {vaccines.length} 项</a>
          {upcoming.map((item) => (
            <a className="flex justify-between gap-3 hover:underline" href="/health?tab=vaccine" key={item.id}>
              <span>{item.vaccine} {item.dose}</span>
              <time className="shrink-0 text-muted-foreground" dateTime={item.plannedDate}>{formatDate(item.plannedDate)}</time>
            </a>
          ))}
          <a className="hover:underline" href="/health?tab=care">查看儿保时间表</a>
        </div>
      </details>
    </aside>
  );
}

function MiniTrend({ measurements }: Pick<OverviewProps, 'measurements'>) {
  const positions = healthDatePositions(measurements.map(({ date }) => date));
  const values = measurements.map(({ weight }) => weight);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const points = values.map((value, i) => ({
    x: 8 + (values.length === 1 ? 0.5 : positions[i]) * 132,
    y: max === min ? 27 : 43 - (value - min) / (max - min) * 32,
  }));
  const last = points.at(-1);
  if (!last) return null;
  return (
    <svg viewBox="0 0 148 54" aria-hidden="true">
      <polyline points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
        stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" fill="none" />
      {points.length < 10 && points.map(({ x, y }, i) => <circle key={i} cx={x} cy={y} r={3.5} fill="currentColor" />)}
      <circle cx={last.x} cy={last.y} r="5.5" fill="#f6b85e" stroke="#fff9df" strokeWidth="2" />
    </svg>
  );
}

function WeightNote({ today, birthday, measurements, sync, onRecord }: OverviewProps) {
  const latest = measurements.at(-1);
  return (
    <section className="weight-note">
      <div className="note-row">
        <a href="/health?tab=weight" className="weight-link">
          <h2><Scale size={18} aria-hidden="true" />最新体重</h2>
          {latest ? <WeightValue measurements={measurements} today={today} /> : (
            <p className="first-weight">记下鱼蛋的第一次测量</p>
          )}
        </a>
        {latest && <Dialog>
          <DialogTrigger className="open-curve">
            <MiniTrend measurements={measurements} />
            <span>成长曲线<ChevronRight size={15} /></span>
          </DialogTrigger>
          <DialogContent className="weight-dialog max-w-3xl gap-4 rounded-2xl p-5 sm:p-7">
            <DialogHeader>
              <DialogTitle>体重成长曲线</DialogTitle>
              <DialogDescription>按实际测量日期绘制，选择一个点查看当天的记录。</DialogDescription>
            </DialogHeader>
            <WeightChart data={measurements} birthday={birthday} id="dashboardWeight" overview />
            <div className="flex flex-wrap items-start justify-between gap-x-3">
              <a href="/health?tab=weight" className="text-link">查看完整档案<ArrowRight size={16} /></a>
              <Standards measurement={latest} birthday={birthday} collapsible />
            </div>
          </DialogContent>
        </Dialog>}
      </div>
      <div className="note-actions">
        {onRecord
          ? <button className="record-button" type="button" onClick={onRecord}><Plus size={16} />记录体重</button>
          : <a href="/health?tab=weight">查看完整档案<ArrowRight size={15} /></a>}
        {sync}
      </div>
    </section>
  );
}

export function Overview(props: OverviewProps) {
  const { today, vaccines, stories } = props;
  return (
    <div className={`today-grid ${stories.length ? '' : 'without-stories'}`}>
      <section aria-label="今日重点" className="overview">
        <WeightNote {...props} />
        <Agenda today={today} vaccines={vaccines} />
      </section>
      {stories.length > 0 && <FamilyJournal stories={stories} today={today} />}
    </div>
  );
}
