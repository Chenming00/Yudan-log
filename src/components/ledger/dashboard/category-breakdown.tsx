import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { categoryLabel } from '@/lib/categories';
import { formatMoney } from './summary-cards';
import type { CategorySummary } from '../types';

interface CategoryBreakdownProps {
  categoryBreakdown: CategorySummary[];
  onSelect: (category: string) => void;
}

export function CategoryBreakdown({ categoryBreakdown, onSelect }: CategoryBreakdownProps) {
  const [expanded, setExpanded] = useState(false);
  const categories = categoryBreakdown.slice().sort((a, b) => b.amount - a.amount);
  const total = categories.reduce((sum, item) => sum + Number(item.amount), 0);
  const visible = expanded ? categories : categories.slice(0, 5);
  const ToggleIcon = expanded ? ChevronUp : ChevronDown;
  return (
    <section aria-label="各类支出占比">
      <div className="page-title-row">
        <h2 className="section-title">支出分类</h2>
        {categories.length > 0 && <span className="text-xs text-muted-foreground">选择分类看明细</span>}
      </div>
      {!categories.length && <p className="py-6 text-sm text-muted-foreground">这个月还没有支出。</p>}
      <ul className="mt-3">
        {visible.map(({ category, amount, count }) => {
          const percent = total ? amount / total * 100 : 0;
          const label = categoryLabel(category);
          return (
            <li key={category}>
              <button type="button" className="category-line" onClick={() => onSelect(label)}>
                <span>{label}</span>
                <span className="category-bar" aria-hidden="true"><span style={{ width: `${percent}%` }} /></span>
                <span className="category-amount">{formatMoney(amount)}</span>
                <span className="category-percent">{Math.round(percent)}%</span>
                <span className="category-count">{count} 笔</span>
              </button>
            </li>
          );
        })}
      </ul>
      {categories.length > 5 && <button type="button" className="text-link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? '收起分类' : `全部 ${categories.length} 个分类`} <ToggleIcon size={15} />
      </button>}
    </section>
  );
}
