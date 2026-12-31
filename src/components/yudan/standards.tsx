import { ChevronDown } from 'lucide-react';
import { getMaleWeightAssessments } from '@/src/lib/growth-standards';
import type { GrowthEntry } from '@/src/lib/health-model';

interface StandardsProps {
  birthday: string;
  measurement: GrowthEntry;
  collapsible?: boolean;
}

export function Standards({ birthday, measurement, collapsible }: StandardsProps) {
  const assessments = getMaleWeightAssessments(birthday, measurement.date, measurement.weight);
  if (!assessments.length) return null;
  const content = (
    <div className="space-y-4 py-4">
      {assessments.map((item) => (
        <div key={item.source} className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold underline decoration-border underline-offset-4 hover:decoration-current">{item.sourceLabel}</a>
            <span className="text-xs text-muted-foreground">{item.ageLabel}</span>
          </div>
          <p className="flex flex-wrap items-center gap-x-3">
            <strong className="text-xl font-semibold">{item.percentileLabel}</strong>
            <span className="text-sm">{item.position}</span>
          </p>
          <p className="text-[13px] leading-6 text-muted-foreground">
            {item.source === 'WHO' ? '±2 SD' : 'P3–P97'} 范围 {item.low.toFixed(1)}–{item.high.toFixed(1)} kg · 中位 {item.median.toFixed(1)} kg
          </p>
        </div>
      ))}
      <p className="text-[13px] leading-6 text-muted-foreground">对照结果用于观察位置和趋势，单次测量需结合身长、喂养和儿保评估。</p>
    </div>
  );
  if (!collapsible) return content;
  return (
    <details className="standards-details">
      <summary className="text-link">同龄对照<ChevronDown size={15} /></summary>
      {content}
    </details>
  );
}
