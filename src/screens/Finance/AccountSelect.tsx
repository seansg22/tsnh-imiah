import { ArrowRight, Landmark } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { EmptyState } from '../../components/shared/EmptyState';
import { formatMoney } from '../../lib/financeBank';
import { AccountRow } from './formParts';
import { OTHER, type useAccount } from './useAccount';

// every account as a logo in one row; under it the picked one's balance, and what it turns into
export function AccountSelect({ any, region, accounts, account, setChosen, outside, allowOther, move }: ReturnType<typeof useAccount> & { allowOther?: boolean; move?: number | null }) { // move: money in (+) or out (-) of the picked account
  const { t } = useLang();
  if (accounts.length === 0 && !allowOther) {
    return <EmptyState compact Icon={Landmark} title={t(any ? 'expense.noBank' : region === 'vn' ? 'stock.noVnAccount' : 'stock.noSgAccount')} />;
  }
  return (
    <AccountRow title={t('stock.account')} accounts={accounts} value={outside ? OTHER : account?.id} onPick={setChosen} other={allowOther}>
      {outside && <p className="mt-1 text-center text-sm font-bold text-textMuted">{t('bank.otherHint')}</p>}
      {account && (
        <p aria-live="polite" className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-sm font-bold tabular-nums text-textMuted">
          {formatMoney(account.left, account.region)}
          {!!move && <><ArrowRight size={14} strokeWidth={3} aria-hidden /><span className={`font-extrabold ${account.left + move < 0 ? 'text-red-500' : 'text-peachDark'}`}>{formatMoney(account.left + move, account.region)}</span></>}
        </p>
      )}
    </AccountRow>
  );
}
