import { useState } from 'react';
import { Check, ChevronDown, Landmark, Send } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { EmptyState } from '../../components/shared/EmptyState';
import { glowOf } from '../../data/banks';
import { formatMoney } from '../../lib/financeBank';
import { label, Logo } from './formParts';
import { OTHER, type useAccount } from './useAccount';

// collapsed to the chosen account; a tap shows them all
export function AccountSelect({ any, region, accounts, account, setChosen, outside, allowOther }: ReturnType<typeof useAccount> & { allowOther?: boolean }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const row = 'w-full min-h-[60px] flex items-center gap-3 rounded-2xl border-2 bg-surface bg-origin-border px-4 py-2.5 text-left active:scale-[0.98] transition';
  const content = (a: (typeof accounts)[number]) => (
    <>
      <Logo bank={a.bank} />
      <span className="flex-1 min-w-0">
        <span className="block truncate text-sm font-extrabold text-app-text">{a.name}</span>
        <span className="block truncate text-xs text-textMuted">{a.bank.name} · {formatMoney(a.left, a.region)}</span>
      </span>
    </>
  );
  const other = (
    <>
      <span className="size-10 shrink-0 rounded-full bg-peachLight flex items-center justify-center text-app-text">
        <Send size={18} strokeWidth={2.4} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-extrabold text-app-text">{t('bank.other')}</span>
        <span className="block text-xs text-textMuted">{t('bank.otherHint')}</span>
      </span>
    </>
  );
  return (
    <div role="group" aria-label={t('stock.account')}>
      <span className={label}>{t('stock.account')}</span>
      {accounts.length === 0 && !allowOther ? (
        <EmptyState compact Icon={Landmark} title={t(any ? 'expense.noBank' : region === 'vn' ? 'stock.noVnAccount' : 'stock.noSgAccount')} />
      ) : (
        <>
          <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} style={account && glowOf(account.bankId)} className={`${row} border-peachLight`}>
            {account ? content(account) : outside ? other : <span className="flex-1 text-sm text-textMuted">{t('stock.pickAccount')}</span>}
            <ChevronDown size={16} className={`shrink-0 text-textMuted transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
          {open && (
            <div className="fade-in mt-2 space-y-2">
              {accounts.map(a => (
                <button key={a.id} type="button" aria-pressed={account?.id === a.id} onClick={() => { setChosen(a.id); setOpen(false); }} style={glowOf(a.bankId)} className={`${row} ${account?.id === a.id ? 'border-peachDark' : 'border-peachLight opacity-70'}`}>
                  {content(a)}
                  {account?.id === a.id && <Check size={18} strokeWidth={3} className="shrink-0 text-peachDark" />}
                </button>
              ))}
              {allowOther && (
                <button type="button" aria-pressed={outside} onClick={() => { setChosen(OTHER); setOpen(false); }} className={`${row} ${outside ? 'border-peachDark' : 'border-peachLight opacity-70'}`}>
                  {other}
                  {outside && <Check size={18} strokeWidth={3} className="shrink-0 text-peachDark" />}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
