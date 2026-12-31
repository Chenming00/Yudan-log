import { ChevronRight } from 'lucide-react';
import { transactionTitle } from '@/lib/ledger';
import { formatMoney } from './summary-cards';
import type { Transaction } from '../types';

type RecentTransactionsProps = {
  transactions: Transaction[];
  loading: boolean;
  error: string | null;
  onSelect: (transaction: Transaction) => void;
  onSeeAll: () => void;
  onRetry: () => void;
};

export function RecentTransactions({ transactions, loading, error, onSelect, onSeeAll, onRetry }: RecentTransactionsProps) {
  return (
    <section>
      <div className="page-title-row">
        <h2 className="section-title">最近记录</h2>
        <button className="text-link" type="button" onClick={onSeeAll}>查看明细<ChevronRight size={15} /></button>
      </div>
      {error && <p className="text-sm text-destructive" role="alert">最近记录加载失败 <button className="text-link ml-2" onClick={onRetry}>重试</button></p>}
      {loading && <p role="status" className="py-4 text-sm text-muted-foreground">正在读取账单…</p>}
      {!loading && !transactions.length && !error && <p className="py-5 text-sm text-muted-foreground">这个月还没有收支记录。</p>}
      {transactions.map((item) => (
        <button className="recent-transaction" key={item.id} type="button" onClick={() => onSelect(item)}>
          <time className="text-muted-foreground" dateTime={item.transaction_time || item.created_at}>
            {new Date(item.transaction_time || item.created_at).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', timeZone: 'Asia/Shanghai' })}
          </time>
          <span className="truncate">{transactionTitle(item)}</span>
          <span className="font-semibold">{item.type === 'income' ? '+' : '−'}{formatMoney(item.amount)}</span>
        </button>
      ))}
    </section>
  );
}
