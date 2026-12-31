import type { MonthlyData } from '../types';

export function formatMoney(value: number) {
  return '¥' + Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
}

export function MonthlySummary({ monthLabel, data }: { monthLabel: string; data: MonthlyData }) {
  const { totalExpense, prevMonthExpense, allTimeExpense, transactionCount } = data;
  const change = Number((totalExpense - prevMonthExpense).toFixed(2));
  return (
    <section className="monthly-summary" aria-label="月度支出">
      <div>
        <h2 className="section-title">{monthLabel}</h2>
        <p className="month-amount">{'¥' + totalExpense.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
        {prevMonthExpense > 0 && <p className="mt-2 text-sm text-muted-foreground">
          {change === 0 ? '与上月持平' : `较上月${change > 0 ? '多' : '少'} ${formatMoney(Math.abs(change))}（${Math.abs(change / prevMonthExpense * 100).toFixed(1)}%）`}
        </p>}
      </div>
      <dl>
        <div><dt>当月记录</dt><dd>{transactionCount} 笔</dd></div>
        <div><dt>累计总支出</dt><dd>{formatMoney(allTimeExpense)}</dd></div>
      </dl>
    </section>
  );
}
