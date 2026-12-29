import { useEffect, useState } from 'react';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { CalendarClock, ChevronDown, Landmark, Pencil, PiggyBank, Plus, Search, Trash2 } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { cardShadow, smallInputCls } from '../../components/shared/cardStyle';
import { DateInput } from '../../components/shared/DateInput';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { BANK_COLORS, BANKS, type Bank, type Region } from '../../data/banks';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { loadHoldings, tradesOf } from '../../lib/momStock';
import { dateValue } from '../../lib/dadFood';
import { record } from '../../lib/history';
import { BANK_KEY, balance, keepFrom, postDue, formatMoney, interestOf, loadAccounts, maturityOf, MAX_PARTS, openSavings, parseAmount, parseInterest, parseRate, PERIODS, returnedOf, splitAmount, searchBanks, total, type BankAccount, type Deposit, type Income, type Interest, type Saving } from '../../lib/momBank';

// hidden on purpose (see CLAUDE.md): the history is still built and saved, set true to show it again
const SHOW_HISTORY: boolean = false;
const REGIONS: Region[] = ['vn', 'sg']; // list order in the bank dropdown
const bankOf = (id: string) => BANKS.find(b => b.id === id);
const primaryBtn = 'w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-pageBottom text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform';
const label = 'block mb-1 text-sm font-extrabold text-app-text';

// small: inside a form row, where the normal plate would fill the whole box
function Logo({ bank, small }: { bank?: Bank; small?: boolean }) {
  // a white plate in every theme: the logos are drawn for a white background
  return (
    <span className={`shrink-0 ${small ? 'w-7 h-5 rounded' : 'w-10 h-7 rounded-md'} bg-[white] flex items-center justify-center overflow-hidden p-0.5`}>
      {bank?.logo ? <img src={bank.logo} alt="" loading="lazy" className="max-w-full max-h-full object-contain" /> : <Landmark size={14} className="text-pageBottom" />}
    </span>
  );
}

// a dropdown with a search box, banks grouped by region
function BankSelect({ value, onChange }: { value?: Bank; onChange: (b: Bank) => void }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const found = searchBanks(q);

  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => { setOpen(o => !o); setQ(''); }} className="w-full h-9 flex items-center gap-2 rounded-lg border border-peachLight bg-cream px-3 text-left">
        {value && <Logo bank={value} small />}
        <span className={`flex-1 text-sm ${value ? 'font-semibold text-app-text' : 'text-textMuted'}`}>{value?.name ?? t('bank.pick')}</span>
        <ChevronDown size={16} className={`text-textMuted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-2 rounded-lg border border-peachLight bg-cream p-2">
          <div className="relative">
            <Search size={16} strokeWidth={2.4} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={t('bank.search')} aria-label={t('bank.search')} className={`${smallInputCls} pl-9`} />
          </div>
          <div className="mt-2 max-h-[45vh] overflow-y-auto">
            {REGIONS.map(r => {
              const banks = found.filter(b => b.region === r);
              return banks.length > 0 && (
                <div key={r}>
                  <p className="sticky top-0 bg-cream px-1 py-1.5 text-xs font-extrabold uppercase text-peachDark">{t(`bank.${r}`)}</p>
                  {banks.map(b => (
                    <button key={b.id} type="button" onClick={() => { onChange(b); setOpen(false); }} className={`w-full flex items-center gap-3 rounded-xl px-2 py-1.5 text-left ${b.id === value?.id ? 'bg-peachLight' : ''}`}>
                      <Logo bank={b} />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-app-text">{b.name}</span>
                        {b.full && <span className="block truncate text-xs text-textMuted">{b.full}</span>}
                      </span>
                    </button>
                  ))}
                </div>
              );
            })}
            {found.length === 0 && <p className="py-3 text-center text-sm text-textMuted">{t('bank.noMatch')}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

// a new account, or an edit of one (the bank cannot change: it decides the currency of the deposits)
function AccountForm({ account, onSave, onClose }: { account?: BankAccount; onSave: (a: BankAccount) => void; onClose: () => void }) {
  const { t } = useLang();
  const [bank, setBank] = useState(account && bankOf(account.bankId));
  const [name, setName] = useState(account?.name ?? '');
  const [number, setNumber] = useState(account?.number ?? '');
  const [tried, setTried] = useState(false);
  const bankId = account?.bankId ?? bank?.id;
  const error = !tried ? null : !bankId ? 'bank.needBank' : !name.trim() ? 'bank.needName' : null;

  function save() {
    setTried(true);
    if (!bankId || !name.trim()) return;
    onSave({ id: account?.id ?? crypto.randomUUID(), bankId, deposits: account?.deposits ?? [], savings: account?.savings ?? [], name: name.trim(), number: number.trim() || undefined });
  }

  return (
    <FullPageForm title={t(account ? 'bank.editTitle' : 'bank.add')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('eat.save')}</button>}>
      <div className="space-y-3">
        <div>
          <span className={label}>{t('bank.bank')}</span>
          {account ? (
            <div className="flex h-9 items-center gap-2 text-sm font-semibold text-textMuted"><Logo bank={bank} small />{bank?.name}</div>
          ) : (
            <BankSelect value={bank} onChange={setBank} />
          )}
        </div>
        <label className="block">
          <span className={label}>{t('bank.name')}</span>
          <input value={name} onChange={e => setName(e.target.value)} placeholder={t('bank.namePh')} className={smallInputCls} />
        </label>
        <label className="block">
          <span className={label}>{t('bank.number')}</span>
          <input value={number} onChange={e => setNumber(e.target.value)} placeholder={t('bank.optional')} className={smallInputCls} />
        </label>
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

// a deposit, or (saving) a move of the account's own money to saving
function MoneyForm({ account, saving, onSave, onClose }: { account: BankAccount; saving: boolean; onSave: (entries: Deposit[] | Saving[]) => void; onClose: () => void }) {
  const { t } = useLang();
  const [text, setText] = useState('');
  const [date, setDate] = useState(() => dateValue(new Date().toISOString()));
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const region = bankOf(account.bankId)?.region ?? 'sg';
  const amount = parseAmount(text, region);
  const [rateText, setRateText] = useState('');
  const [months, setMonths] = useState(0);
  const [partsText, setPartsText] = useState('1');
  const [deduct, setDeduct] = useState(true);
  const rate = parseRate(rateText);
  const left = balance(account, tradesOf(loadHoldings(), account.id));
  const short = saving && deduct && !!amount && amount > left; // shown right away, not only on save
  const parts = amount ? splitAmount(amount, saving ? Number(partsText) : 1, region) : null;
  const error = short ? 'bank.notEnough'
    : !tried ? null
    : !amount ? 'bank.needAmount'
    : saving && !rate ? 'bank.needRate'
    : saving && !months ? 'bank.needPeriod'
    : !parts ? 'bank.needParts'
    : null;

  function save() {
    setTried(true);
    if (!parts || short || (saving && (!rate || !months))) return;
    const extra = saving ? { rate: rate!, months, noDeduct: deduct ? undefined : true } : {};
    // each part is its own deposit
    onSave(parts.map(part => ({ id: crypto.randomUUID(), date, amount: part, note: note.trim() || undefined, ...extra })));
  }

  return (
    <FullPageForm title={t(saving ? 'bank.move' : 'bank.deposit')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('eat.save')}</button>}>
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-extrabold text-app-text">
          <Logo bank={bankOf(account.bankId)} small />
          <span className="flex-1">{account.name || bankOf(account.bankId)?.name}</span>
          {saving && <span className="tabular-nums text-textMuted">{formatMoney(left, region)}</span>}
        </div>
        <label className="block">
          <span className={label}>{t('bank.amount')} ({region === 'vn' ? 'VND' : 'SGD'})</span>
          <input autoFocus inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={text} onChange={e => setText(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
          {/* the parsed number, so a slip of a zero is easy to see */}
          {amount && <span className="block mt-1 text-sm font-bold text-peachDark">{saving ? '' : '+'}{formatMoney(amount, region)}</span>}
        </label>
        {saving && (
          <div role="group" aria-label={t('bank.deduct')}>
            <span className={label}>{t('bank.deduct')}</span>
            <div className="grid grid-cols-2 gap-2">
            {[true, false].map(v => (
              <button key={String(v)} type="button" aria-pressed={deduct === v} onClick={() => setDeduct(v)} className={`min-h-10 px-2 rounded-full border text-xs font-extrabold active:scale-95 transition ${deduct === v ? 'border-peachDark bg-peachDark text-pageBottom' : 'border-peachLight bg-surface text-textMuted'}`}>
                {t(v ? 'bank.yes' : 'bank.no')}
              </button>
            ))}
            </div>
          </div>
        )}
        {saving && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className={label}>{t('bank.rate')}</span>
                <input inputMode="decimal" value={rateText} onChange={e => setRateText(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
              </label>
              <label className="block">
                <span className={label}>{t('bank.period')}</span>
                <select value={months || ''} onChange={e => setMonths(Number(e.target.value))} className={`${smallInputCls} h-[34px] appearance-none`}>
                  <option value="" disabled>{t('bank.pickPeriod')}</option>
                  {PERIODS.map(m => <option key={m} value={m}>{t('bank.months', { n: m })}</option>)}
                </select>
              </label>
            </div>
            <label className="block">
              <span className={label}>{t('bank.parts')}</span>
              <input type="number" inputMode="numeric" min={1} max={MAX_PARTS} value={partsText} onChange={e => setPartsText(e.target.value)} className={`${smallInputCls} tabular-nums`} />
              {parts && parts.length > 1 && (
                <span className="block mt-1 text-sm font-bold text-peachDark">
                  {/* the parts differ by one unit at most */}
                  {parts.length} × {parts[0] !== parts[parts.length - 1] && '~'}{formatMoney(parts[parts.length - 1], region)}
                </span>
              )}
            </label>
          </>
        )}
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} />
        </div>
        <label className="block">
          <span className={label}>{t('bank.note')}</span>
          <input value={note} onChange={e => setNote(e.target.value)} placeholder={t('bank.optional')} className={smallInputCls} />
        </label>
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error, { max: MAX_PARTS })}</p>}
      </div>
    </FullPageForm>
  );
}

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const selectCls = `${smallInputCls} h-[34px] appearance-none`;

// Sunday first, like Date.getDay(); 2023-01-01 was a Sunday
const weekday = (n: number, lang: string) => new Date(2023, 0, 1 + n).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'long' });

function DayOfMonth({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { t } = useLang();
  return (
    <label className="block">
      <span className={label}>{t('bank.payDay')}</span>
      <select value={value} onChange={e => onChange(Number(e.target.value))} className={selectCls}>
        {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
      </select>
    </label>
  );
}

// the fixed incomes and the interest of one account
function AutoForm({ account, onSave, onClose }: { account: BankAccount; onSave: (incomes: Income[], interest?: Interest) => void; onClose: () => void }) {
  const { t, lang } = useLang();
  const region = bankOf(account.bankId)?.region ?? 'sg';
  const today = dateValue(new Date().toISOString());
  const [rows, setRows] = useState(() => (account.incomes ?? []).map(i => ({ id: i.id, day: i.day, name: i.name ?? '', text: region === 'vn' ? String(i.amount) : i.amount.toFixed(2) })));
  const [rateText, setRateText] = useState(() => String(account.interest?.rate ?? ''));
  const [every, setEvery] = useState<Interest['every']>(account.interest?.every ?? 'month');
  const [day, setDay] = useState(account.interest?.day ?? 1);
  const [tried, setTried] = useState(false);
  const rate = parseRate(rateText);
  const badRate = rateText.trim() !== '' && !rate; // empty: no interest
  const badAmount = rows.some(r => !parseAmount(r.text, region));
  const error = !tried ? null : badAmount ? 'bank.needAmount' : badRate ? 'bank.needRate' : null;
  const set = (id: string, change: Partial<(typeof rows)[number]>) => setRows(list => list.map(r => (r.id === id ? { ...r, ...change } : r)));

  function save() {
    setTried(true);
    if (badAmount || badRate) return;
    const incomes = rows.map(r => keepFrom<Income>(
      { id: r.id, every: 'month', day: r.day, from: today, amount: parseAmount(r.text, region)!, name: r.name.trim() || undefined },
      account.incomes?.find(i => i.id === r.id),
    ));
    const old = account.interest;
    onSave(incomes, rate ? keepFrom<Interest>({ id: old?.id ?? crypto.randomUUID(), every, day: every === 'day' ? 0 : day, from: today, rate }, old) : undefined);
  }

  return (
    <FullPageForm title={t('bank.auto')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('eat.save')}</button>}>
      <p className="mb-2 text-xs text-textMuted">{t('bank.autoHint')}</p>
      <div className="space-y-3">
        <span className={label}>{t('bank.income')}</span>
        {rows.map(r => (
          <div key={r.id} className="space-y-2 rounded-lg bg-peachLight/50 p-2">
            <div className="flex gap-2">
              <input value={r.name} onChange={e => set(r.id, { name: e.target.value })} placeholder={t('bank.incomePh')} aria-label={t('bank.incomeName')} className={smallInputCls} />
              <button onClick={() => setRows(list => list.filter(x => x.id !== r.id))} aria-label={t('eat.delete')} className="px-1 text-textMuted active:scale-90 transition">
                <Trash2 size={16} />
              </button>
            </div>
            <div className="grid grid-cols-[2fr_1fr] gap-2">
              <label className="block">
                <span className={label}>{t('bank.amount')} ({region === 'vn' ? 'VND' : 'SGD'})</span>
                <input inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={r.text} onChange={e => set(r.id, { text: e.target.value })} placeholder="0" className={`${smallInputCls} tabular-nums`} />
              </label>
              <DayOfMonth value={r.day} onChange={d => set(r.id, { day: d })} />
            </div>
            {parseAmount(r.text, region) && <span className="block text-sm font-bold text-peachDark">+{formatMoney(parseAmount(r.text, region)!, region)}</span>}
          </div>
        ))}
        <button onClick={() => setRows(list => [...list, { id: crypto.randomUUID(), day: 1, name: '', text: '' }])} className="w-full h-9 rounded-full border-2 border-peachDark text-peachDark text-xs font-extrabold flex items-center justify-center gap-1.5">
          <Plus size={16} strokeWidth={2.6} />
          {t('bank.addIncome')}
        </button>
      </div>
      <div className="mt-3 border-t border-peach/20 pt-3 space-y-3">
        <label className="block">
          <span className={label}>{t('bank.accountRate')}</span>
          <input inputMode="decimal" value={rateText} onChange={e => setRateText(e.target.value)} placeholder={t('bank.optional')} className={`${smallInputCls} tabular-nums`} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className={label}>{t('bank.every')}</span>
            <select value={every} onChange={e => { const next = e.target.value as Interest['every']; setEvery(next); setDay(1); }} className={selectCls}>
              {(['day', 'week', 'month'] as const).map(v => <option key={v} value={v}>{t(`bank.every_${v}`)}</option>)}
            </select>
          </label>
          {every === 'month' && <DayOfMonth value={day} onChange={setDay} />}
          {every === 'week' && (
            <label className="block">
              <span className={label}>{t('bank.payDay')}</span>
              <select value={day} onChange={e => setDay(Number(e.target.value))} className={selectCls}>
                {[1, 2, 3, 4, 5, 6, 0].map(d => <option key={d} value={d}>{weekday(d, lang)}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>
      {error && <p role="alert" className="mt-2 text-center text-xs font-bold text-red-500">{t(error)}</p>}
    </FullPageForm>
  );
}

// the "in savings" row: tap to see each saving
function Savings({ savings, region, onCloseEarly }: { savings: Saving[]; region: Region; onCloseEarly: (s: Saving) => void }) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const today = dateValue(new Date().toISOString());
  const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  const sum = total(savings);
  const interest = total(savings.map(s => ({ ...s, amount: interestOf(s, region) })));
  const line = (name: string, value: string, strong?: boolean) => (
    <div className="flex justify-between gap-2 text-xs">
      <span className="text-textMuted">{name}</span>
      <span className={`tabular-nums ${strong ? 'font-extrabold text-peachDark' : 'font-bold text-app-text'}`}>{value}</span>
    </div>
  );

  // the one that ends first is on top
  const rows = [...savings]
    .sort((a, b) => maturityOf(a).localeCompare(maturityOf(b)))
    .map(s => ({ s, end: maturityOf(s), daysLeft: differenceInCalendarDays(parseISO(maturityOf(s)), parseISO(today)) }));
  const status = (daysLeft: number) => (daysLeft > 0 ? t('bank.daysLeft', { n: daysLeft }) : t('bank.matured'));

  return (
    <div className="mt-2 rounded-lg bg-peachLight/50">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="w-full flex items-center gap-1.5 px-2 py-1.5 text-left text-xs font-bold text-app-text">
        <PiggyBank size={14} strokeWidth={2.4} className="shrink-0 text-peachDark" />
        <span className="flex-1">{t('bank.inSaving')} ({savings.length})</span>
        <span className="tabular-nums">{formatMoney(sum, region)}</span>
        <ChevronDown size={14} strokeWidth={2.5} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {/* closed: two short lines per saving. A tap anywhere on the list opens the detail */}
      {!open && (
        <div onClick={() => setOpen(true)} className="cursor-pointer px-2 pb-2 space-y-1">
          {rows.map(({ s, end, daysLeft }) => (
            <div key={s.id} className="rounded-lg bg-surface px-3 py-1.5">
              <div className="flex justify-between gap-2 text-xs font-extrabold">
                <span className="tabular-nums text-app-text">{formatMoney(s.amount, region)}</span>
                <span className="text-peachDark">{status(daysLeft)}</span>
              </div>
              <div className="flex justify-between gap-2 text-[11px] text-textMuted">
                <span>{t('bank.months', { n: s.months })} · {t('bank.perYear', { rate: s.rate })}</span>
                <span>{day(end)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      {open && (
        <div className="fade-in px-2 pb-2 space-y-1.5">
          {rows.map(({ s, end, daysLeft }) => {
            return (
              <div key={s.id} className="rounded-lg bg-surface px-3 py-2 space-y-1">
                <div className="flex justify-between items-center gap-2">
                  <span className="text-sm font-extrabold tabular-nums text-app-text">{formatMoney(s.amount, region)}</span>
                  <span className="text-[11px] font-bold text-peachDark">{status(daysLeft)}</span>
                </div>
                {line(t('bank.period'), `${t('bank.months', { n: s.months })} · ${t('bank.perYear', { rate: s.rate })}`)}
                {line(t('bank.start'), day(s.date))}
                {line(t('bank.end'), day(end))}
                {line(t('bank.interest'), `+${formatMoney(interestOf(s, region), region)}`)}
                {line(t('bank.payout'), formatMoney(total([s, { ...s, amount: interestOf(s, region) }]), region), true)}
                {s.note && <p className="text-xs text-textMuted break-words">{s.note}</p>}
                {daysLeft > 0 && (
                  <button onClick={() => onCloseEarly(s)} className="!mt-2 w-full h-8 rounded-full border border-peachDark text-xs font-extrabold text-peachDark active:scale-95 transition-transform">
                    {t('bank.closeEarly')}
                  </button>
                )}
              </div>
            );
          })}
          <div className="px-3 pt-1">{line(t('bank.totalInterest'), `+${formatMoney(interest, region)}`, true)}</div>
        </div>
      )}
    </div>
  );
}

// end a saving before its date: the money goes back to the account with the interest the bank really paid
function CloseForm({ saving, region, onSave, onClose }: { saving: Saving; region: Region; onSave: (closed: NonNullable<Saving['closed']>) => void; onClose: () => void }) {
  const { t } = useLang();
  // pre-filled with the saved money
  const [amountText, setAmountText] = useState(() => (region === 'vn' ? String(saving.amount) : saving.amount.toFixed(2)));
  const amount = parseAmount(amountText, region);
  const badAmount = amount === null || amount > saving.amount; // anything extra is interest
  const [text, setText] = useState('0');
  const interest = parseInterest(text, region);
  const today = dateValue(new Date().toISOString());
  const [date, setDate] = useState(today);
  const badDate = date < saving.date || date > today; // it cannot end before it started, or in the future

  return (
    <FullPageForm title={t('bank.closeEarly')} onClose={onClose} footer={<button onClick={() => interest !== null && !badAmount && !badDate && onSave({ date, interest, amount: amount === saving.amount ? undefined : amount! })} className={primaryBtn}>{t('eat.save')}</button>}>
      <div className="space-y-3">
        <div className="flex justify-between text-sm font-extrabold text-app-text">
          <span>{t('bank.months', { n: saving.months })} · {t('bank.perYear', { rate: saving.rate })}</span>
          <span className="tabular-nums">{formatMoney(saving.amount, region)}</span>
        </div>
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} />
          {badDate && <p role="alert" className="mt-1 text-center text-xs font-bold text-red-500">{t('bank.badCloseDate')}</p>}
        </div>
        <label className="block">
          <span className={label}>{t('bank.amountBack')} ({region === 'vn' ? 'VND' : 'SGD'})</span>
          <input inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={amountText} onChange={e => setAmountText(e.target.value)} className={`${smallInputCls} tabular-nums`} />
          {badAmount ? (
            <span role="alert" className="block mt-1 text-xs font-bold text-red-500">{t('bank.badAmountBack', { max: formatMoney(saving.amount, region) })}</span>
          ) : amount < saving.amount && (
            // so that a partial number is not taken for a partial withdrawal
            <span className="block mt-1 text-xs font-bold text-red-500">{t('bank.lost', { amount: formatMoney(total([saving, { ...saving, amount: -amount }]), region) })}</span>
          )}
        </label>
        <label className="block">
          <span className={label}>{t('bank.received')} ({region === 'vn' ? 'VND' : 'SGD'})</span>
          <input inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={text} onFocus={e => e.target.select()} onChange={e => setText(e.target.value)} className={`${smallInputCls} tabular-nums`} />
        </label>
        {interest === null ? (
          <p role="alert" className="text-center text-xs font-bold text-red-500">{t('bank.needAmount')}</p>
        ) : !badAmount && (
          <div className="flex justify-between text-sm font-bold">
            <span className="text-textMuted">{t('bank.payout')}</span>
            <span className="tabular-nums text-peachDark">{formatMoney(total([{ ...saving, amount }, { ...saving, amount: interest }]), region)}</span>
          </div>
        )}
      </div>
    </FullPageForm>
  );
}

function AccountCard({ account, onAuto, onEdit, onDeposit, onMove, onDelete, onCloseEarly }: { account: BankAccount; onCloseEarly: (s: Saving) => void; onAuto: () => void; onDelete: () => void; onEdit: () => void; onDeposit: () => void; onMove: () => void }) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const bank = bankOf(account.bankId);
  const region = bank?.region ?? 'sg';
  // newest first; same day: the last added first
  const active = openSavings(account);
  const trades = tradesOf(loadHoldings(), account.id);
  const history = [
    ...trades.map(x => ({ key: x.key, date: x.date, amount: Math.abs(x.amount), out: x.amount < 0, text: `${t(x.amount < 0 ? 'stock.buy' : 'stock.sell')} · ${x.symbol}`, note: undefined })),
    ...account.deposits.map(d => ({ key: d.id, date: d.date, amount: d.amount, out: false, text: d.kind ? t(`bank.kind_${d.kind}`) : '', note: d.note })),
    ...account.savings.filter(s => !s.noDeduct).map(s => ({ key: s.id, date: s.date, amount: s.amount, out: true, text: `${t('bank.move')} · ${t('bank.months', { n: s.months })} · ${t('bank.perYear', { rate: s.rate })}`, note: s.note })),
    // last, so that on the same day a close shows above its own move
    ...account.savings.flatMap(s => (s.closed ? [{ key: `${s.id}-closed`, date: s.closed.date, amount: returnedOf(s), out: false, text: `${t('bank.closeEarly')} · ${t('bank.interestOnly', { amount: formatMoney(s.closed.interest, region) })}`, note: undefined }] : [])),
  ].reverse().sort((a, b) => b.date.localeCompare(a.date));

  const color = BANK_COLORS[account.bankId];
  // a soft glow behind the logo; a little white keeps navy visible on the dark card
  const glow = color && { backgroundImage: `radial-gradient(75% 140px at 0% 0%, color-mix(in srgb, color-mix(in srgb, ${color}, white 15%) 55%, transparent), transparent)` };

  return (
    <div style={glow || undefined} className={`bg-surface border border-peachLight rounded-2xl px-4 py-3 ${cardShadow}`}>
      <div className="flex items-center gap-3">
        <Logo bank={bank} />
        <div className="flex-1 min-w-0">
          <p className="truncate text-sm font-extrabold text-app-text">{account.name || bank?.name}</p>
          <p className="truncate text-xs text-textMuted">{[bank?.name, account.number].filter(Boolean).join(' · ')}</p>
        </div>
        <button onClick={onEdit} aria-label={t('eat.edit')} className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition">
          <Pencil size={16} strokeWidth={2} />
        </button>
        <button onClick={onDelete} aria-label={t('eat.delete')} className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition">
          <Trash2 size={16} strokeWidth={2} />
        </button>
      </div>
      <p className="mt-3 text-2xl font-extrabold tabular-nums text-app-text">{formatMoney(balance(account, trades), region)}</p>
      <button onClick={onAuto} className="mt-1 w-full flex items-center gap-1.5 rounded-lg bg-peachLight/50 px-2 py-1.5 text-left text-xs font-bold text-app-text">
        <CalendarClock size={14} strokeWidth={2.4} className="shrink-0 text-peachDark" />
        <span className="flex-1 whitespace-nowrap">{t('bank.auto')}</span>
        <span className="min-w-0 truncate text-textMuted">
          {[
            account.incomes?.length ? `${t('bank.income')} (${account.incomes.length})` : '',
            account.interest ? t('bank.perYear', { rate: account.interest.rate }) : '',
          ].filter(Boolean).join(' · ') || t('bank.autoOff')}
        </span>
      </button>
      {active.length > 0 && <Savings savings={active} region={region} onCloseEarly={onCloseEarly} />}
      <div className="mt-3 flex gap-2">
        <button onClick={onDeposit} className={`${primaryBtn} flex-1`}>
          <Plus size={16} strokeWidth={2.6} />
          {t('bank.deposit')}
        </button>
        <button onClick={onMove} className="flex-1 h-10 rounded-full border-2 border-peachDark text-peachDark text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform">
          <PiggyBank size={16} strokeWidth={2.4} />
          {t('bank.move')}
        </button>
      </div>
      {SHOW_HISTORY && (
        <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="mt-1 w-full h-8 text-xs font-extrabold text-textMuted flex items-center justify-center gap-1">
          {t('eat.history')} ({history.length})
          <ChevronDown size={16} strokeWidth={2.5} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
      {SHOW_HISTORY && open && (
        <div className="fade-in mt-2 space-y-1.5">
          {history.map(h => (
            <div key={h.key}>
              <div className="flex justify-between text-sm font-bold">
                <span className="text-textMuted">{new Date(`${h.date}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                <span className={`tabular-nums ${h.out ? 'text-textMuted' : 'text-peachDark'}`}>{h.out ? '-' : '+'}{formatMoney(h.amount, region)}</span>
              </div>
              {h.text && <p className="text-xs text-textMuted">{h.text}</p>}
              {h.note && <p className="text-xs text-textMuted break-words">{h.note}</p>}
            </div>
          ))}
          {history.length === 0 && <p className="text-center text-xs text-textMuted">{t('bank.noDeposits')}</p>}
        </div>
      )}
    </div>
  );
}

// load, add what came due, and save it
function loadAndPost() {
  const today = dateValue(new Date().toISOString());
  const saved = loadAccounts();
  const lots = loadHoldings();
  const next = saved.map(a => postDue(a, today, bankOf(a.bankId)?.region ?? 'sg', tradesOf(lots, a.id)));
  if (next.some((a, i) => a !== saved[i])) store(next);
  return next;
}

function store(list: BankAccount[]) {
  const before = loadAccounts();
  try { localStorage.setItem(BANK_KEY, JSON.stringify(list)); record('bank', before, list); } catch { /* private mode: it just won't persist */ }
}

export function BankScreen() {
  const { t } = useLang();
  const [accounts, setAccounts] = useState(loadAndPost);
  const [form, setForm] = useState<{ type: 'account'; account?: BankAccount } | { type: 'deposit' | 'move' | 'auto'; account: BankAccount } | { type: 'close'; account: BankAccount; saving: Saving } | null>(null);

  const [deleteId, setDeleteId] = useState<string | null>(null); // the account waiting for "are you sure"

  // a cloud sync may change the saved data while this page is open, and a new day may start while the app is in the background
  useEffect(() => {
    const reload = () => setAccounts(loadAndPost());
    window.addEventListener(APPLIED_EVENT, reload);
    document.addEventListener('visibilitychange', reload);
    return () => {
      window.removeEventListener(APPLIED_EVENT, reload);
      document.removeEventListener('visibilitychange', reload);
    };
  }, []);

  // change the freshly loaded list, so a synced change is never overwritten by stale state
  function update(change: (list: BankAccount[]) => BankAccount[]) {
    const next = change(loadAccounts());
    store(next);
    setAccounts(next);
    setForm(null);
  }

  return (
    <>
      <div className="fade-in px-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-app-text">{t('nav.momBank')}</h1>
            <p className="text-sm text-textMuted mt-1">{t('bank.subtitle')}</p>
          </div>
          <button onClick={() => setForm({ type: 'account' })} className={`${primaryBtn} !w-auto shrink-0 px-4`}>
            <Plus size={16} strokeWidth={2.6} />
            {t('mom.add')}
          </button>
        </div>
        <div className="mt-4 flex flex-col gap-4">
          {accounts.map(a => (
            <AccountCard key={a.id} account={a} onCloseEarly={s => setForm({ type: 'close', account: a, saving: s })} onAuto={() => setForm({ type: 'auto', account: a })} onDelete={() => setDeleteId(a.id)} onEdit={() => setForm({ type: 'account', account: a })} onDeposit={() => setForm({ type: 'deposit', account: a })} onMove={() => setForm({ type: 'move', account: a })} />
          ))}
        </div>
      </div>
      {deleteId && (
        <ConfirmDialog
          onConfirm={() => { update(list => list.filter(x => x.id !== deleteId)); setDeleteId(null); }}
          onCancel={() => setDeleteId(null)}
        />
      )}
      {form?.type === 'account' && (
        <AccountForm
          account={form.account}
          onClose={() => setForm(null)}
          onSave={a => update(list => (form.account ? list.map(x => (x.id === a.id ? { ...x, name: a.name, number: a.number } : x)) : [...list, a]))}
        />
      )}
      {form?.type === 'close' && (
        <CloseForm
          saving={form.saving}
          region={bankOf(form.account.bankId)?.region ?? 'sg'}
          onClose={() => setForm(null)}
          onSave={closed => update(list => list.map(x => (x.id !== form.account.id ? x : {
            ...x,
            savings: x.savings.map(s => (s.id === form.saving.id ? { ...s, closed } : s)),
          })))}
        />
      )}
      {form?.type === 'auto' && (
        <AutoForm
          account={form.account}
          onClose={() => setForm(null)}
          onSave={(incomes, interest) => update(list => list.map(x => (x.id === form.account.id ? { ...x, incomes, interest } : x)))}
        />
      )}
      {(form?.type === 'deposit' || form?.type === 'move') && (
        <MoneyForm
          account={form.account}
          saving={form.type === 'move'}
          onClose={() => setForm(null)}
          onSave={entries => update(list => list.map(x => {
            if (x.id !== form.account.id) return x;
            return form.type === 'move'
              ? { ...x, savings: [...x.savings, ...entries as Saving[]] }
              : { ...x, deposits: [...x.deposits, ...entries] };
          }))}
        />
      )}
    </>
  );
}
