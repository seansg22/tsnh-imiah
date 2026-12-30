import { useEffect, useState } from 'react';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { ArrowDown, ArrowLeftRight, Check, ChevronDown, Landmark, Pencil, PiggyBank, Plus, RefreshCw, Search, Send, Trash2 } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { cardShadow, smallInputCls } from '../../components/shared/cardStyle';
import { DateInput } from '../../components/shared/DateInput';
import { EmptyState } from '../../components/shared/EmptyState';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { BANKS, glowOf, type Bank, type Region } from '../../data/banks';
import { BalanceChart } from './BalanceChart';
import { BigInput, Chips, label, Logo, Result } from './formParts';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { FIELD, useSaved, useSavedForm } from '../../hooks/useSaved';
import { loadHoldings, tradesOf } from '../../lib/financeStock';
import { dateValue } from '../../lib/gymFood';
import { store } from '../../lib/financePost';
import { balance, balanceSeries, closeMatured, convert, transfer, updateBalance, formatMoney, interestOf, interestForDays, loadAccounts, maturityOf, MAX_PARTS, openSavings, parseAmount, parseInterest, parseRate, PERIODS, returnedOf, splitAmount, searchBanks, total, type BankAccount, type Saving } from '../../lib/financeBank';

// hidden on purpose (see CLAUDE.md): the history is still built and saved, set true to show it again
const SHOW_HISTORY: boolean = false;
const REGIONS: Region[] = ['vn', 'sg']; // list order in the bank dropdown
const bankOf = (id: string) => BANKS.find(b => b.id === id);
const primaryBtn = 'w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-pageBottom text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform';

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
            {found.length === 0 && <EmptyState compact Icon={Search} title={t('bank.noMatch')} />}
          </div>
        </div>
      )}
    </div>
  );
}

// a new account, or an edit of one (the bank cannot change: it decides the currency of the deposits)
function AccountForm({ account, onSave, onClose }: { account?: BankAccount; onSave: (a: BankAccount) => void; onClose: () => void }) {
  const { t } = useLang();
  const [pickedId, setPickedId] = useSaved(`${FIELD}bank`, account?.bankId);
  const bank = pickedId ? bankOf(pickedId) : undefined;
  const [name, setName] = useSaved(`${FIELD}name`, account?.name ?? '');
  const [number, setNumber] = useSaved(`${FIELD}number`, account?.number ?? '');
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
            <BankSelect value={bank} onChange={b => setPickedId(b.id)} />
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

function YesNo({ title, value, onChange }: { title: string; value: boolean; onChange: (v: boolean) => void }) {
  const { t } = useLang();
  return (
    <div role="group" aria-label={title}>
      <span className={label}>{title}</span>
      <div className="grid grid-cols-2 gap-2">
        {[true, false].map(v => (
          <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`min-h-10 px-2 rounded-full border text-xs font-extrabold active:scale-95 transition ${value === v ? 'border-peachDark bg-peachDark text-pageBottom' : 'border-peachLight bg-surface text-textMuted'}`}>
            {t(v ? 'bank.yes' : 'bank.no')}
          </button>
        ))}
      </div>
    </div>
  );
}

// the account the money moves in or out of
function AccountHero({ account, value, region }: { account: BankAccount; value: number; region: Region }) {
  const bank = bankOf(account.bankId);
  return (
    <div className="flex items-center gap-3 px-1">
      <Logo bank={bank} />
      <span className="flex-1 min-w-0 truncate text-sm font-extrabold text-app-text">{account.name || bank?.name}</span>
      <span className="text-sm font-extrabold tabular-nums text-app-text">{formatMoney(value, region)}</span>
    </div>
  );
}

function BigAmount({ region, text, onChange, autoFocus }: { region: Region; text: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const { t } = useLang();
  const amount = parseAmount(text, region);
  // the parsed number, so a slip of a zero is easy to see
  return <BigInput autoFocus={autoFocus} title={`${t('bank.amount')} (${region === 'vn' ? 'VND' : 'SGD'})`} inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={text} onChange={e => onChange(e.target.value)} preview={amount ? formatMoney(amount, region) : undefined} />;
}

// type what the bank shows today
function UpdateForm({ account, onSave, onClose }: { account: BankAccount; onSave: (typed: number) => void; onClose: () => void }) {
  const { t } = useLang();
  const [text, setText] = useSaved(`${FIELD}text`, '');
  const [tried, setTried] = useState(false);
  const region = bankOf(account.bankId)?.region ?? 'sg';
  const left = balance(account, tradesOf(loadHoldings(), account.id));
  const typed = text.trim() ? parseInterest(text, region) : null; // 0 is a real balance, nothing is not

  function save() {
    setTried(true);
    if (typed !== null) onSave(typed);
  }

  return (
    <FullPageForm title={t('bank.update')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('bank.update')}</button>}>
      <div className="space-y-3">
        <AccountHero account={account} value={left} region={region} />
        <BigAmount autoFocus region={region} text={text} onChange={setText} />
        <p className="text-center text-xs text-textMuted">{t('bank.updateHint')}</p>
        {tried && typed === null && <p role="alert" className="text-center text-xs font-bold text-red-500">{t('bank.needAmount')}</p>}
      </div>
    </FullPageForm>
  );
}

// a move of the account's own money to saving. from: a matured saving being re-invested with its interest. edit: a saving being changed
function SavingForm({ account, from, edit, onSave, onClose }: { account: BankAccount; from?: Saving; edit?: Saving; onSave: (entries: Saving[]) => void; onClose: () => void }) {
  const { t } = useLang();
  const region = bankOf(account.bankId)?.region ?? 'sg';
  const [text, setText] = useSaved(`${FIELD}text`, () => (edit ? String(edit.amount) : from ? String(total([from, { ...from, amount: interestOf(from, region) }])) : ''));
  const [date, setDate] = useSaved(`${FIELD}date`, () => edit?.date ?? dateValue(new Date().toISOString()));
  const [note, setNote] = useSaved(`${FIELD}note`, edit?.note ?? '');
  const [tried, setTried] = useState(false);
  const amount = parseAmount(text, region);
  const [rateText, setRateText] = useSaved(`${FIELD}rateText`, () => (edit ? String(edit.rate) : from ? String(from.rate) : ''));
  const [months, setMonths] = useSaved(`${FIELD}months`, edit?.months ?? from?.months ?? 0);
  const [partsText, setPartsText] = useSaved(`${FIELD}partsText`, '1');
  const [deduct, setDeduct] = useSaved(`${FIELD}deduct`, !edit?.noDeduct);
  const rate = parseRate(rateText);
  // the matured money counts as already back in the account
  // an edited saving counts as not made yet
  const base = edit ? { ...account, savings: account.savings.filter(s => s.id !== edit.id) } : account;
  const left = balance(from ? closeMatured(account, from.id, region) : base, tradesOf(loadHoldings(), account.id));
  // shown right away, not only on save. Keeping or lowering an edited amount is always fine
  const short = deduct && !!amount && amount > left && !(edit && !edit.noDeduct && amount <= edit.amount);
  const parts = amount ? splitAmount(amount, Number(partsText), region) : null;
  // what all the parts bring back when they end
  const payout = parts && rate && months
    ? total(parts.flatMap(part => [part, interestOf({ id: '', date, amount: part, rate, months }, region)]).map(n => ({ id: '', date, amount: n })))
    : null;
  const error = short ? 'bank.notEnough'
    : !tried ? null
    : !amount ? 'bank.needAmount'
    : !rate ? 'bank.needRate'
    : !months ? 'bank.needPeriod'
    : !parts ? 'bank.needParts'
    : null;

  function save() {
    setTried(true);
    if (!parts || short || !rate || !months) return;
    const extra = { rate, months, noDeduct: deduct ? undefined : true };
    // each part is its own saving
    onSave(parts.map(part => ({ id: edit?.id ?? crypto.randomUUID(), date, amount: part, note: note.trim() || undefined, ...extra })));
  }

  return (
    <FullPageForm title={t(edit ? 'bank.editSaving' : from ? 'bank.reinvest' : 'bank.move')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t(edit ? 'eat.save' : from ? 'bank.reinvest' : 'bank.move')}</button>}>
      <div className="space-y-3">
        <AccountHero account={account} value={left} region={region} />
        <BigAmount autoFocus={!from && !edit} region={region} text={text} onChange={setText} />
        {!from && <YesNo title={t('bank.deduct')} value={deduct} onChange={setDeduct} />}
        <Chips title={t('bank.period')} cols="grid-cols-3" value={months} onChange={setMonths} options={PERIODS.map(m => [m, t('bank.months', { n: m })])} />
        <label className="block">
          <span className={label}>{t('bank.rate')}</span>
          <input inputMode="decimal" value={rateText} onChange={e => setRateText(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
        </label>
        {!edit && (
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
        )}
        {payout !== null && <Result title={t('bank.payout')} value={formatMoney(payout, region)} />}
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

const OTHER = 'other'; // money sent outside the app: it only leaves this account

// the two kinds of row in the destination list
function Destination({ account }: { account: BankAccount }) {
  const bank = bankOf(account.bankId);
  return (
    <>
      <Logo bank={bank} />
      <span className="flex-1 min-w-0">
        <span className="block truncate text-sm font-extrabold text-app-text">{account.name || bank?.name}</span>
        <span className="block truncate text-xs text-textMuted">{bank?.name}</span>
      </span>
    </>
  );
}

function Outside() {
  const { t } = useLang();
  return (
    <>
      <span className="shrink-0 w-10 h-7 flex items-center justify-center text-peachDark">
        <Send size={18} strokeWidth={2.4} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-extrabold text-app-text">{t('bank.other')}</span>
        <span className="block text-xs text-textMuted">{t('bank.otherHint')}</span>
      </span>
    </>
  );
}

// money from this account to another one; between Vietnam and Singapore a rate is needed
function TransferForm({ account, others, onSave, onClose }: { account: BankAccount; others: BankAccount[]; onSave: (toId: string, sent: number, received: number, date: string, note?: string) => void; onClose: () => void }) {
  const { t } = useLang();
  const [toId, setToId] = useSaved(`${FIELD}toId`, '');
  const [open, setOpen] = useState(false);
  const [text, setText] = useSaved(`${FIELD}text`, '');
  const [rateText, setRateText] = useSaved(`${FIELD}rateText`, '');
  const [date, setDate] = useSaved(`${FIELD}date`, () => dateValue(new Date().toISOString()));
  const [note, setNote] = useSaved(`${FIELD}note`, '');
  const [tried, setTried] = useState(false);
  const region = bankOf(account.bankId)?.region ?? 'sg';
  const to = others.find(a => a.id === toId);
  const outside = toId === OTHER;
  const toRegion = to ? bankOf(to.bankId)?.region ?? 'sg' : region;
  const cross = toRegion !== region;
  const amount = parseAmount(text, region);
  const rate = parseAmount(rateText, 'vn'); // VND for 1 SGD: a whole number
  const received = amount && to && (!cross || rate) ? convert(amount, region, toRegion, rate ?? 0) : null;
  const left = balance(account, tradesOf(loadHoldings(), account.id));
  const short = !!amount && amount > left;
  const error = short ? 'bank.notEnough'
    : !tried ? null
    : !to && !outside ? 'bank.needBank'
    : !amount ? 'bank.needAmount'
    : cross && !rate ? 'bank.needFx'
    : to && !received ? 'bank.needAmount' // too small to be worth one cent after the rate
    : null;

  function save() {
    setTried(true);
    if (!toId || !amount || (to && !received) || short) return;
    onSave(toId, amount, received ?? amount, date, note.trim() || undefined);
  }

  return (
    <FullPageForm title={t('bank.transfer')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('bank.transfer')}</button>}>
      <div className="space-y-3">
        <AccountHero account={account} value={left} region={region} />
        <div className="relative z-10 -my-1 flex justify-center">
          <span className="w-9 h-9 rounded-full bg-peachDark text-pageBottom flex items-center justify-center shadow-[0_4px_16px_rgb(var(--c-peachDark)/0.3)]">
            <ArrowDown size={18} strokeWidth={3} />
          </span>
        </div>
        <div role="group" aria-label={t('bank.transferTo')}>
          <span className={label}>{t('bank.transferTo')}</span>
          {/* closed: only the choice. open: every destination */}
          <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} style={to && glowOf(to.bankId)} className={`w-full flex items-center gap-3 rounded-2xl border-2 bg-surface bg-origin-border px-4 py-2.5 min-h-[60px] border-peachLight text-left active:scale-[0.98] transition`}>
            {to ? <Destination account={to} /> : outside ? <Outside /> : <span className="flex-1 text-sm text-textMuted">{t('bank.pickAccount')}</span>}
            <ChevronDown size={16} className={`shrink-0 text-textMuted transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
          {open && (
            <div className="fade-in mt-2 space-y-2">
              {[...others, undefined].map(a => {
                const id = a?.id ?? OTHER;
                return (
                  <button key={id} type="button" aria-pressed={toId === id} onClick={() => { setToId(id); setOpen(false); }} style={a && glowOf(a.bankId)} className={`w-full flex items-center gap-3 rounded-2xl border-2 bg-surface bg-origin-border px-4 py-2.5 text-left active:scale-[0.98] transition ${toId === id ? 'border-peachDark' : 'border-peachLight opacity-70'}`}>
                    {a ? <Destination account={a} /> : <Outside />}
                    {toId === id && <Check size={18} strokeWidth={3} className="shrink-0 text-peachDark" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <BigAmount region={region} text={text} onChange={setText} />
        {cross && (
          <label className="block">
            <span className={label}>{t('bank.fx')}</span>
            <input inputMode="numeric" value={rateText} onChange={e => setRateText(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
          </label>
        )}
        {to && received !== null && <Result title={t('bank.receives')} value={`+${formatMoney(received, toRegion)}`} />}
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} />
        </div>
        <label className="block">
          <span className={label}>{t('bank.note')}</span>
          <input value={note} onChange={e => setNote(e.target.value)} placeholder={t('bank.optional')} className={smallInputCls} />
        </label>
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

const formatDay = (d: string, lang: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
const line = (name: string, value: string, strong?: boolean) => (
  <div className="flex justify-between gap-2 text-xs">
    <span className="text-textMuted">{name}</span>
    <span className={`tabular-nums ${strong ? 'font-extrabold text-peachDark' : 'font-bold text-app-text'}`}>{value}</span>
  </div>
);

// in the header of an open row, so it takes no height of its own; `text` is for screen readers
const AddButton = ({ text, onClick }: { text: string; onClick: () => void }) => {
  const { t } = useLang();
  return (
    <button onClick={onClick} aria-label={text} className="h-6 px-2 shrink-0 rounded-full bg-peachDark text-pageBottom text-[11px] font-extrabold flex items-center gap-0.5 active:scale-95 transition-transform">
      <Plus size={12} strokeWidth={3} />
      {t('bank.addShort')}
    </button>
  );
};

function MaturedButtons({ onTake, onReinvest }: { onTake: () => void; onReinvest: () => void }) {
  const { t } = useLang();
  const cls = 'flex-1 h-7 rounded-full border border-peachDark text-[11px] font-extrabold active:scale-95 transition-transform';
  return (
    <div className="!mt-3 flex gap-2">
      <button onClick={onTake} className={`${cls} bg-peachDark text-pageBottom`}>{t('bank.toBalance')}</button>
      <button onClick={onReinvest} className={`${cls} text-peachDark`}>{t('bank.reinvest')}</button>
    </div>
  );
}

// "in savings": a small box of short rows on the list, one card per saving on the detail page
function Savings({ detail, onEdit, savings, region, onAdd, onCloseEarly, onTake, onReinvest }: { detail?: boolean; onEdit?: (s: Saving) => void; onTake?: (s: Saving) => void; onReinvest?: (s: Saving) => void; onAdd: () => void; savings: Saving[]; region: Region; onCloseEarly?: (s: Saving) => void }) {
  const { t, lang } = useLang();
  const today = dateValue(new Date().toISOString());
  const day = (d: string) => formatDay(d, lang);
  const sum = total(savings);
  const interest = total(savings.map(s => ({ ...s, amount: interestOf(s, region) })));
  // the one that ends first is on top
  const rows = [...savings]
    .sort((a, b) => maturityOf(a).localeCompare(maturityOf(b)))
    .map(s => ({ s, end: maturityOf(s), daysLeft: differenceInCalendarDays(parseISO(maturityOf(s)), parseISO(today)) }));
  // a matured saving waits for the user, so its label is red and blinks
  const status = (daysLeft: number) => (daysLeft > 0 ? t('bank.daysLeft', { n: daysLeft }) : <span className="text-red-500 animate-[pulse_1.2s_ease-in-out_infinite] motion-reduce:animate-none">{t('bank.matured')}</span>);

  const icon = <PiggyBank size={14} strokeWidth={2.4} className="shrink-0 text-peachDark" />;
  const box = 'mt-2 rounded-lg bg-peachLight/50';
  const head = 'min-h-10 flex items-center gap-2 px-2 text-xs font-bold text-app-text';
  if (detail) {
    return (
      <>
        <div className="flex items-center justify-between gap-2 px-1">
          <p className="flex items-center gap-1.5 text-sm font-extrabold text-app-text">
            {icon}{t('bank.inSaving')}{savings.length > 0 && ` (${savings.length})`}
          </p>
          <AddButton text={t('bank.move')} onClick={onAdd} />
        </div>
        {!savings.length && <p className="mt-2 px-1 text-xs text-textMuted">{t('bank.autoOff')}</p>}
        {rows.length > 1 && (
          <div className="mt-2 px-1 space-y-1">
            {line(t('bank.inSaving'), formatMoney(sum, region))}
            {line(t('bank.totalInterest'), `+${formatMoney(interest, region)}`, true)}
          </div>
        )}
        <div className="space-y-3">
          {rows.map(({ s, end, daysLeft }) => (
            <div key={s.id} className={`mt-3 space-y-1 bg-surface border border-peachLight rounded-2xl px-4 py-3 ${cardShadow}`}>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tabular-nums text-app-text">{formatMoney(s.amount, region)}</span>
                <span className="ml-auto text-xs font-bold text-peachDark">{status(daysLeft)}</span>
                <button onClick={() => onEdit?.(s)} aria-label={t('eat.edit')} className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition">
                  <Pencil size={14} strokeWidth={2} />
                </button>
              </div>
              {line(t('bank.period'), `${t('bank.months', { n: s.months })} · ${t('bank.perYear', { rate: s.rate })}`)}
              {line(t('bank.start'), day(s.date))}
              {line(t('bank.end'), day(end))}
              {line(t('bank.interest'), `+${formatMoney(interestOf(s, region), region)}`)}
              {line(t('bank.payout'), formatMoney(total([s, { ...s, amount: interestOf(s, region) }]), region), true)}
              {s.note && (
                <div className="flex justify-between gap-4 text-xs">
                  <span className="shrink-0 text-textMuted">{t('bank.note')}</span>
                  <span className="min-w-0 break-words text-right font-bold text-app-text">{s.note}</span>
                </div>
              )}
              {daysLeft > 0 ? (
                <button onClick={() => onCloseEarly?.(s)} className="block ml-auto !mt-3 h-7 w-[calc(50%-0.25rem)] rounded-full border border-peachDark text-[11px] font-extrabold text-peachDark active:scale-95 transition-transform">
                  {t('bank.closeEarly')}
                </button>
              ) : <MaturedButtons onTake={() => onTake?.(s)} onReinvest={() => onReinvest?.(s)} />}
            </div>
          ))}
        </div>
      </>
    );
  }
  if (!savings.length) {
    return (
      <div className={`${box} ${head}`}>
        {icon}<span className="flex-1">{t('bank.inSaving')}</span><span className="text-textMuted">{t('bank.autoOff')}</span>
        <AddButton text={t('bank.move')} onClick={onAdd} />
      </div>
    );
  }

  return (
    <div className={box}>
      <div className={head}>
        {icon}<span className="flex-1 truncate">{t('bank.inSaving')} ({savings.length})</span><span className="tabular-nums">{formatMoney(sum, region)}</span>
      </div>
      <div className="px-2 pb-2 space-y-1">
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
    </div>
  );
}

// end a saving before its date: the money goes back to the account with the interest the bank really paid
function CloseForm({ saving, region, onSave, onClose }: { saving: Saving; region: Region; onSave: (closed: NonNullable<Saving['closed']>) => void; onClose: () => void }) {
  const { t } = useLang();
  const [text, setText] = useSaved(`${FIELD}text`, '0');
  const [byRate, setByRate] = useSaved(`${FIELD}byRate`, false); // type the interest as money, or as %/year for the days held
  const today = dateValue(new Date().toISOString());
  const [date, setDate] = useSaved(`${FIELD}date`, today);
  const badDate = date < saving.date || date > today; // it cannot end before it started, or in the future
  const [credit, setCredit] = useSaved(`${FIELD}credit`, true);
  const rate = /^0*$/.test(text.trim()) ? 0 : parseRate(text);
  // money kept out of the account: the interest changes nothing, so it is not asked
  const interest = !credit ? 0 : !byRate ? parseInterest(text, region)
    : rate === null ? null : interestForDays(saving.amount, rate, saving.date, date, region);

  return (
    <FullPageForm title={t('bank.closeEarly')} onClose={onClose} footer={<button onClick={() => interest !== null && !badDate && onSave({ date, interest, noCredit: credit ? undefined : true })} className={primaryBtn}>{t('eat.save')}</button>}>
      <div className="space-y-3">
        <div className="text-center">
          <p className="text-2xl font-extrabold tabular-nums text-app-text">{formatMoney(saving.amount, region)}</p>
          <p className="text-xs font-bold text-textMuted">{t('bank.months', { n: saving.months })} · {t('bank.perYear', { rate: saving.rate })}</p>
        </div>
        <YesNo title={t('bank.credit')} value={credit} onChange={setCredit} />
        {!credit && (
          <p role="alert" className="text-xs font-bold text-red-500">
            {t('bank.notCredited', { amount: formatMoney(saving.amount, region) })}
          </p>
        )}
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} />
          {badDate && <p role="alert" className="mt-1 text-center text-xs font-bold text-red-500">{t('bank.badCloseDate')}</p>}
        </div>
        {credit && (
          <>
            <div>
              <span className={label}>{t('bank.received')}</span>
              <div role="group" aria-label={t('bank.received')} className="mb-2 grid grid-cols-2 gap-2">
                {[false, true].map(v => (
                  // the typed number means something else after a switch, so it starts again
                  <button key={String(v)} type="button" aria-pressed={byRate === v} onClick={() => { if (byRate !== v) { setByRate(v); setText('0'); } }} className={`min-h-10 px-2 rounded-full border text-xs font-extrabold active:scale-95 transition ${byRate === v ? 'border-peachDark bg-peachDark text-pageBottom' : 'border-peachLight bg-surface text-textMuted'}`}>
                    {t(v ? 'bank.byRate' : 'bank.amount')}
                  </button>
                ))}
              </div>
              <label className="block">
                <span className={label}>{byRate ? t('bank.rate') : `${t('bank.amount')} (${region === 'vn' ? 'VND' : 'SGD'})`}</span>
                <input inputMode={byRate || region === 'sg' ? 'decimal' : 'numeric'} value={text} onFocus={e => e.target.select()} onChange={e => setText(e.target.value)} className={`${smallInputCls} tabular-nums`} />
              </label>
              {byRate && interest !== null && <span className="block mt-1 text-sm font-bold text-peachDark">+{formatMoney(interest, region)}</span>}
            </div>
            {interest === null ? (
              <p role="alert" className="text-center text-xs font-bold text-red-500">{t(byRate ? 'bank.needRate' : 'bank.needAmount')}</p>
            ) : (
              <div className="flex justify-between text-sm font-bold">
                <span className="text-textMuted">{t('bank.payout')}</span>
                <span className="tabular-nums text-peachDark">{formatMoney(total([saving, { ...saving, amount: interest }]), region)}</span>
              </div>
            )}
          </>
        )}
      </div>
    </FullPageForm>
  );
}

function AccountActions({ onUpdate, onTransfer }: { onUpdate: () => void; onTransfer: () => void }) {
  const { t } = useLang();
  return (
    <div className="mt-3 flex gap-2">
      <button onClick={onUpdate} className={primaryBtn}>
        <RefreshCw size={16} strokeWidth={2.6} />
        {t('bank.update')}
      </button>
      <button onClick={onTransfer} className="w-full h-10 rounded-full border-2 border-peachDark bg-surface text-peachDark text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform">
        <ArrowLeftRight size={16} strokeWidth={2.6} />
        {t('bank.transfer')}
      </button>
    </div>
  );
}

type AccountProps = { account: BankAccount; onEdit: () => void; onUpdate: () => void; onTransfer: () => void; onMove: () => void; onTake: (s: Saving) => void; onReinvest: (s: Saving) => void };

function AccountName({ account }: { account: BankAccount }) {
  const bank = bankOf(account.bankId);
  return (
    <>
      <span className="block truncate text-sm font-extrabold text-app-text">{account.name || bank?.name}</span>
      <span className="block truncate text-xs text-textMuted">{[bank?.name, account.number].filter(Boolean).join(' · ')}</span>
    </>
  );
}

// one account on the list: a tap opens its detail page
function AccountCard({ account, onOpen, onTransfer, onUpdate, onMove }: AccountProps & { onOpen: () => void }) {
  const bank = bankOf(account.bankId);
  const region = bank?.region ?? 'sg';

  return (
    <div onClick={e => { if (!(e.target as Element).closest('button')) onOpen(); }} style={glowOf(account.bankId)} className={`cursor-pointer bg-surface border border-peachLight rounded-2xl px-4 py-3 ${cardShadow}`}>
      <div className="flex items-center gap-3">
        <Logo bank={bank} />
        {/* a real button, so the keyboard can open the page too */}
        <button onClick={onOpen} className="flex-1 min-w-0 text-left">
          <AccountName account={account} />
        </button>
      </div>
      <p className="mt-3 text-2xl font-extrabold tabular-nums text-app-text">{formatMoney(balance(account, tradesOf(loadHoldings(), account.id)), region)}</p>
      <Savings savings={openSavings(account)} region={region} onAdd={onMove} />
      <AccountActions onUpdate={onUpdate} onTransfer={onTransfer} />
    </div>
  );
}

// the detail page body: each section is edited on its own
function AccountDetail({ account, onTransfer, onEdit, onUpdate, onMove, onEditSaving, onCloseEarly, onTake, onReinvest }: AccountProps & { onEditSaving: (s: Saving) => void; onCloseEarly: (s: Saving) => void }) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const bank = bankOf(account.bankId);
  const region = bank?.region ?? 'sg';
  const trades = tradesOf(loadHoldings(), account.id);
  // newest first; same day: the last added first
  const history = [
    ...trades.map(x => ({ key: x.key, date: x.date, amount: Math.abs(x.amount), out: x.amount < 0, text: x.category ? t(`expense.cat_${x.category}`) : `${t(x.amount < 0 ? 'stock.buy' : 'stock.sell')} · ${x.symbol}`, note: x.note })),
    ...account.deposits.map(d => ({ key: d.id, date: d.date, amount: Math.abs(d.amount), out: d.amount < 0, text: d.kind ? t(`bank.kind_${d.kind}`) : '', note: d.note })),
    ...account.savings.filter(s => !s.noDeduct).map(s => ({ key: s.id, date: s.date, amount: s.amount, out: true, text: `${t('bank.move')} · ${t('bank.months', { n: s.months })} · ${t('bank.perYear', { rate: s.rate })}`, note: s.note })),
    // last, so that on the same day a close shows above its own move
    ...account.savings.flatMap(s => (s.closed && !s.closed.noCredit ? [{ key: `${s.id}-closed`, date: s.closed.date, amount: returnedOf(s), out: false, text: `${t('bank.closeEarly')} · ${t('bank.interestOnly', { amount: formatMoney(s.closed.interest, region) })}`, note: undefined }] : [])),
  ].reverse().sort((a, b) => b.date.localeCompare(a.date));

  const box = `bg-surface border border-peachLight rounded-2xl px-4 py-3 ${cardShadow}`;

  return (
    <>
      <section style={glowOf(account.bankId)} className={`${box} flex items-center gap-3`}>
        <Logo bank={bank} />
        <div className="flex-1 min-w-0">
          <AccountName account={account} />
        </div>
        <button onClick={onEdit} aria-label={t('eat.edit')} className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition">
          <Pencil size={16} strokeWidth={2} />
        </button>
      </section>
      <section className={box}>
        <p className={label}>{t('bank.balance')}</p>
        <p className="text-2xl font-extrabold tabular-nums text-app-text">{formatMoney(balance(account, trades), region)}</p>
        <BalanceChart title={t('bank.chart')} format={n => formatMoney(n, region)} points={balanceSeries(history.map(h => ({ date: h.date, amount: h.out ? -h.amount : h.amount })), dateValue(new Date().toISOString()))} />
        <AccountActions onUpdate={onUpdate} onTransfer={onTransfer} />
      </section>
      <section>
        <Savings detail savings={openSavings(account)} region={region} onAdd={onMove} onEdit={onEditSaving} onCloseEarly={onCloseEarly} onTake={onTake} onReinvest={onReinvest} />
      </section>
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
          {history.length === 0 && <EmptyState compact Icon={PiggyBank} title={t('bank.noDeposits')} />}
        </div>
      )}
    </>
  );
}

export function BankScreen() {
  const { t } = useLang();
  const [accounts, setAccounts] = useState(loadAccounts);
  // ids only: the form survives reopening the app, and reads the account as it is now
  const [form, setForm] = useSavedForm<{ type: 'account'; id?: string } | { type: 'update' | 'transfer'; id: string } | { type: 'move'; id: string; fromId?: string; editId?: string } | { type: 'close'; id: string; savingId: string }>('bank.form');

  const [openId, setOpenId] = useSaved<string | null>('bank.open', null); // the account shown on the detail page
  const [deleteId, setDeleteId] = useState<string | null>(null); // the account waiting for "are you sure"

  // a cloud sync may change the saved data while this page is open
  useEffect(() => {
    const reload = () => setAccounts(loadAccounts());
    window.addEventListener(APPLIED_EVENT, reload);
    return () => window.removeEventListener(APPLIED_EVENT, reload);
  }, []);

  // change the freshly loaded list, so a synced change is never overwritten by stale state
  function update(change: (list: BankAccount[]) => BankAccount[]) {
    const next = change(loadAccounts());
    store(next);
    setAccounts(next);
    setForm(null);
  }

  const opened = accounts.find(a => a.id === openId); // gone once deleted, so the page closes itself
  const handlers = (a: BankAccount) => ({
    account: a,
    onEdit: () => setForm({ type: 'account', id: a.id }),
    onUpdate: () => setForm({ type: 'update', id: a.id }),
    onTransfer: () => setForm({ type: 'transfer', id: a.id }),
    onMove: () => setForm({ type: 'move', id: a.id }),
    onTake: (s: Saving) => update(list => list.map(x => (x.id === a.id ? closeMatured(x, s.id, bankOf(x.bankId)?.region ?? 'sg') : x))),
    onReinvest: (s: Saving) => setForm({ type: 'move', id: a.id, fromId: s.id }),
  });

  // a restored form is dropped when its account or saving is gone (e.g. synced from another device)
  const target = form && accounts.find(a => a.id === form.id);
  // open ones only, so a restored form never closes a saving twice
  const savingOf = (id?: string) => (target ? openSavings(target).find(s => s.id === id) : undefined);
  const from = form?.type === 'move' ? savingOf(form.fromId) : undefined;
  const edited = form?.type === 'move' ? savingOf(form.editId) : undefined;
  const closing = form?.type === 'close' ? savingOf(form.savingId) : undefined;

  return (
    <>
      <div className="fade-in px-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-app-text">{t('nav.financeBank')}</h1>
            <p className="text-sm text-textMuted mt-1">{t('bank.subtitle')}</p>
          </div>
          <button onClick={() => setForm({ type: 'account' })} className={`${primaryBtn} !w-auto shrink-0 px-4`}>
            <Plus size={16} strokeWidth={2.6} />
            {t('finance.add')}
          </button>
        </div>
        <div className="mt-4 flex flex-col gap-4">
          {accounts.length === 0 && <EmptyState Icon={Landmark} title={t('bank.empty')} hint={t('bank.emptyHint')} />}
          {accounts.map(a => <AccountCard key={a.id} {...handlers(a)} onOpen={() => setOpenId(a.id)} />)}
        </div>
      </div>
      {/* before the forms: they are portals too, and the later one is on top */}
      {opened && (
        <FullPageForm
          title={t('bank.detail')}
          onClose={() => setOpenId(null)}
        >
          <AccountDetail
            {...handlers(opened)}
            onEditSaving={s => setForm({ type: 'move', id: opened.id, editId: s.id })}
            onCloseEarly={s => setForm({ type: 'close', id: opened.id, savingId: s.id })}
          />
          <button onClick={() => setDeleteId(opened.id)} className="w-full h-10 rounded-full bg-red-500 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 active:scale-95 transition-transform">
            <Trash2 size={16} strokeWidth={2.4} />
            {t('bank.delete')}
          </button>
        </FullPageForm>
      )}
      {deleteId && (
        <ConfirmDialog
          onConfirm={() => { update(list => list.filter(x => x.id !== deleteId)); setDeleteId(null); }}
          onCancel={() => setDeleteId(null)}
        />
      )}
      {form?.type === 'account' && (!form.id || target) && (
        <AccountForm
          account={target ?? undefined}
          onClose={() => setForm(null)}
          onSave={a => update(list => (form.id ? list.map(x => (x.id === a.id ? { ...x, name: a.name, number: a.number } : x)) : [...list, a]))}
        />
      )}
      {target && closing && (
        <CloseForm
          saving={closing}
          region={bankOf(target.bankId)?.region ?? 'sg'}
          onClose={() => setForm(null)}
          onSave={closed => update(list => list.map(x => (x.id !== target.id ? x : {
            ...x,
            savings: x.savings.map(s => (s.id === closing.id ? { ...s, closed } : s)),
          })))}
        />
      )}
      {form?.type === 'transfer' && target && (
        <TransferForm
          account={target}
          others={accounts.filter(a => a.id !== target.id)}
          onClose={() => setForm(null)}
          onSave={(toId, sent, received, date, note) => update(list => transfer(list, target.id, toId, sent, received, date, note))}
        />
      )}
      {form?.type === 'update' && target && (
        <UpdateForm
          account={target}
          onClose={() => setForm(null)}
          onSave={typed => update(list => list.map(x => (x.id === target.id ? updateBalance(x, typed, dateValue(new Date().toISOString()), tradesOf(loadHoldings(), x.id)) : x)))}
        />
      )}
      {form?.type === 'move' && target && (!form.fromId || from) && (!form.editId || edited) && (
        <SavingForm
          account={target}
          from={from}
          edit={edited}
          onClose={() => setForm(null)}
          onSave={entries => update(list => list.map(x => {
            if (x.id !== target.id) return x;
            const base = from ? closeMatured(x, from.id, bankOf(x.bankId)?.region ?? 'sg') : x;
            // an edit keeps its place in the list, and any field the form does not have
            if (edited) return { ...x, savings: x.savings.map(s => (s.id === edited.id ? { ...s, ...entries[0] } : s)) };
            return { ...base, savings: [...base.savings, ...entries] };
          }))}
        />
      )}
    </>
  );
}
