import { useEffect, useState } from 'react';
import { MoreHorizontal, Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { cardShadow, smallInputCls } from '../../components/shared/cardStyle';
import { DateInput } from '../../components/shared/DateInput';
import { EmptyState } from '../../components/shared/EmptyState';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { BANKS } from '../../data/banks';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { dateValue } from '../../lib/gymFood';
import { record } from '../../lib/history';
import { formatMoney, loadAccounts, parseAmount } from '../../lib/financeBank';
import { CATEGORIES, EXPENSE_KEY, loadExpenses, type Category, type Expense } from '../../lib/financeExpense';
import { BigInput, Chips, label } from './formParts';
import { AccountSelect } from './AccountSelect';
import { useAccount } from './useAccount';
import { CATEGORY_ICONS } from './categoryIcons';

const primaryBtn = 'w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-pageBottom text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform';
const action = 'flex items-center gap-1.5 rounded-full border border-peachLight px-3 py-1.5 text-xs font-bold text-app-text active:scale-95 transition-transform';
const today = () => dateValue(new Date().toISOString());

const accountName = (a?: { name: string; bankId: string }) => a && (a.name || BANKS.find(b => b.id === a.bankId)?.name);

function ExpenseForm({ expense, onSave, onClose }: { expense?: Expense; onSave: (e: Expense) => void; onClose: () => void }) {
  const { t } = useLang();
  const [date, setDate] = useState(expense?.date ?? today);
  const bank = useAccount('any', true, expense?.accountId);
  const { account, region } = bank;
  const [category, setCategory] = useState<Category | undefined>(expense?.category);
  const [text, setText] = useState(expense ? String(expense.amount) : '');
  const [note, setNote] = useState(expense?.note ?? '');
  const [tried, setTried] = useState(false);
  const amount = parseAmount(text, region);
  const badDate = date > today();
  // the saved amount is already out of its account, so an edit can use it again
  const available = account ? account.left + (expense && account.id === expense.accountId ? expense.amount : 0) : 0;
  const short = !!account && !!amount && Math.round(amount * 100) > Math.round(available * 100);
  const error = short ? 'bank.notEnough' : !tried ? null : badDate ? 'stock.badDate' : !account ? 'expense.needBank' : !category ? 'expense.needCategory' : !amount ? 'expense.needAmount' : null;
  const year = new Date().getFullYear();

  function save() {
    setTried(true);
    if (short || badDate || !account || !category || !amount) return;
    onSave({ id: expense?.id ?? crypto.randomUUID(), date, accountId: account.id, region, category, amount, note: note.trim() || undefined });
  }

  return (
    <FullPageForm title={t(expense ? 'expense.edit' : 'expense.add')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t(expense ? 'eat.save' : 'expense.add')}</button>}>
      <div className="space-y-3">
        <BigInput title={t('expense.amount')} inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={text} onChange={e => setText(e.target.value)} preview={amount ? formatMoney(amount, region) : undefined} />
        <div>
          <span className={label}>{t('expense.date')}</span>
          <DateInput compact value={date} onChange={setDate} min={`${year - 10}-01-01`} max={today()} />
        </div>
        <AccountSelect {...bank} />
        <Chips title={t('expense.category')} cols="grid-cols-2" value={category ?? ''} onChange={v => v && setCategory(v)} options={CATEGORIES.map(c => [c, t(`expense.cat_${c}`)])} />
        <label className="block">
          <span className={label}>{t('expense.note')}</span>
          <input value={note} onChange={e => setNote(e.target.value)} maxLength={200} className={smallInputCls} />
        </label>
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

export function ExpenseScreen() {
  const { t, lang } = useLang();
  const [expenses, setExpenses] = useState(loadExpenses);
  const [form, setForm] = useState<{ expense?: Expense } | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [openId, setOpenId] = useState('');
  const accounts = loadAccounts();
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';

  // a cloud sync may change the saved data while this page is open
  useEffect(() => {
    const reload = () => setExpenses(loadExpenses());
    window.addEventListener(APPLIED_EVENT, reload);
    return () => window.removeEventListener(APPLIED_EVENT, reload);
  }, []);

  // change the freshly loaded list, so a synced change is never overwritten by stale state
  function update(change: (list: Expense[]) => Expense[]) {
    const before = loadExpenses();
    const next = change(before);
    try { localStorage.setItem(EXPENSE_KEY, JSON.stringify(next)); record('expense', before, next); } catch { /* private mode: it just won't persist */ }
    setExpenses(next);
    setForm(null);
  }

  const sorted = [...expenses].reverse().sort((a, b) => b.date.localeCompare(a.date));
  const months = [...new Set(sorted.map(e => e.date.slice(0, 7)))];

  return (
    <>
      <div className="fade-in px-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-app-text">{t('nav.financeExpense')}</h1>
            <p className="text-sm text-textMuted mt-1">{t('expense.subtitle')}</p>
          </div>
          <button onClick={() => setForm({})} className={`${primaryBtn} !w-auto shrink-0 px-4`}>
            <Plus size={16} strokeWidth={2.6} />
            {t('finance.add')}
          </button>
        </div>
        {months.length === 0 && <EmptyState Icon={Receipt} title={t('expense.empty')} hint={t('expense.emptyHint')} />}
        {months.map(month => {
          const rows = sorted.filter(e => e.date.startsWith(month));
          // one total per currency, they are never added together
          const totals = (['vn', 'sg'] as const).flatMap(region => {
            const sum = rows.filter(e => e.region === region).reduce((n, e) => n + Math.round(e.amount * 100), 0) / 100;
            return sum ? [formatMoney(sum, region)] : [];
          });
          return (
            <div key={month} className="mt-5">
              <div className="flex justify-between gap-2 mb-1 text-xs font-bold text-textMuted">
                <span className="first-letter:uppercase">{new Date(`${month}-01T00:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</span>
                <span className="tabular-nums">{totals.join(' + ')}</span>
              </div>
              <div className={`bg-surface border border-peachLight rounded-2xl divide-y divide-peachLight ${cardShadow}`}>
                {rows.map(e => {
                  const Icon = CATEGORY_ICONS[e.category] ?? MoreHorizontal;
                  const open = openId === e.id;
                  const bank = accounts.find(a => a.id === e.accountId);
                  const details = [
                    [t('expense.date'), new Date(`${e.date}T00:00`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })],
                    [t('stock.account'), bank ? [accountName(bank), BANKS.find(b => b.id === bank.bankId)?.name].join(' · ') : t('expense.deletedBank')],
                    ...(e.note ? [[t('expense.noteLabel'), e.note]] : []),
                  ];
                  return (
                    <div key={e.id} className="px-3">
                      <button aria-expanded={open} onClick={() => setOpenId(open ? '' : e.id)} className="w-full flex items-center gap-3 py-3 text-left">
                        <span className="size-9 shrink-0 rounded-full flex items-center justify-center bg-peachDark/15 text-peachDark">
                          <Icon size={18} strokeWidth={2.4} />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-bold text-app-text">{t(`expense.cat_${e.category}`)}</span>
                          <span className="block truncate text-xs text-textMuted">
                            {new Date(`${e.date}T00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}
                          </span>
                          {!open && e.note && <span className="block truncate text-xs text-textMuted">{e.note}</span>}
                        </span>
                        <span className="text-sm font-extrabold tabular-nums text-app-text">{formatMoney(e.amount, e.region)}</span>
                      </button>
                      {open && (
                        <div className="fade-in pb-3">
                          <dl className="space-y-1 text-xs">
                            {details.map(([name, value]) => (
                              <div key={name} className="flex justify-between gap-3">
                                <dt className="shrink-0 text-textMuted">{name}</dt>
                                <dd className="min-w-0 break-words text-right font-bold text-app-text">{value}</dd>
                              </div>
                            ))}
                          </dl>
                          <div className="mt-3 flex justify-end gap-2">
                            <button onClick={() => setForm({ expense: e })} className={action}>
                              <Pencil size={14} />
                              {t('expense.edit')}
                            </button>
                            <button onClick={() => setDeleteId(e.id)} className={action}>
                              <Trash2 size={14} />
                              {t('eat.delete')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {deleteId && (
        <ConfirmDialog
          onConfirm={() => { update(list => list.filter(x => x.id !== deleteId)); setDeleteId(null); }}
          onCancel={() => setDeleteId(null)}
        />
      )}
      {form && <ExpenseForm expense={form.expense} onClose={() => setForm(null)} onSave={e => update(list => (form.expense ? list.map(x => (x.id === e.id ? e : x)) : [...list, e]))} />}
    </>
  );
}
