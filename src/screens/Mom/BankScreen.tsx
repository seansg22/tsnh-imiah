import { useEffect, useState, type ReactNode } from 'react';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { ArrowDown, ArrowLeftRight, CalendarClock, Check, ChevronDown, Landmark, Pencil, Percent, PiggyBank, Plus, Search, Send, Trash2 } from 'lucide-react';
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
import { BANK_KEY, balance, convert, transfer, keepFrom, nextDue, postDue, formatMoney, interestOf, interestForDays, loadAccounts, maturityOf, MAX_PARTS, openSavings, parseAmount, parseInterest, parseRate, PERIODS, returnedOf, splitAmount, searchBanks, total, type BankAccount, type Deposit, type Income, type Interest, type Saving } from '../../lib/momBank';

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

// a soft glow behind the logo; a little white keeps navy visible on the dark card
function glowOf(bankId: string) {
  const color = BANK_COLORS[bankId];
  return color ? { backgroundImage: `radial-gradient(75% 140px at 0% 0%, color-mix(in srgb, color-mix(in srgb, ${color}, white 15%) 55%, transparent), transparent)` } : undefined;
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
    <div style={glowOf(account.bankId)} className={`flex items-center gap-3 rounded-2xl border border-peachLight bg-surface px-4 py-3 ${cardShadow}`}>
      <Logo bank={bank} />
      <span className="flex-1 min-w-0 truncate text-sm font-extrabold text-app-text">{account.name || bank?.name}</span>
      <span className="text-sm font-extrabold tabular-nums text-app-text">{formatMoney(value, region)}</span>
    </div>
  );
}

function BigAmount({ region, text, onChange, sign = '', autoFocus }: { region: Region; text: string; onChange: (v: string) => void; sign?: string; autoFocus?: boolean }) {
  const { t } = useLang();
  const amount = parseAmount(text, region);
  return (
    <div className="rounded-2xl border border-peachLight bg-peachLight/50 px-4 py-4 text-center">
      <label className="block">
        <span className="text-xs font-extrabold uppercase text-textMuted">{t('bank.amount')} ({region === 'vn' ? 'VND' : 'SGD'})</span>
        <input autoFocus={autoFocus} inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={text} onChange={e => onChange(e.target.value)} placeholder="0" className="w-full bg-transparent text-center text-4xl font-extrabold tabular-nums text-app-text placeholder:text-textMuted outline-none" />
      </label>
      {/* the parsed number, so a slip of a zero is easy to see */}
      {amount && <p className="text-sm font-bold text-peachDark">{sign}{formatMoney(amount, region)}</p>}
    </div>
  );
}

// the number the form leads to, set apart from the inputs
function Result({ title, value }: { title: string; value: string }) {
  return (
    <div className="fade-in rounded-2xl border border-dashed border-peachDark px-4 py-3 text-center">
      <p className="text-xs font-bold text-textMuted">{title}</p>
      <p className="text-2xl font-extrabold tabular-nums text-peachDark">{value}</p>
    </div>
  );
}

// a short list of choices, all visible: one tap instead of a dropdown
function Chips<T extends string | number>({ title, options, value, onChange, cols }: { title: string; options: [T, string][]; value: T; onChange: (v: T) => void; cols: string }) {
  return (
    <div role="group" aria-label={title}>
      <span className={label}>{title}</span>
      <div className={`grid ${cols} gap-2`}>
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`min-h-9 px-1 rounded-full border text-xs font-extrabold active:scale-95 transition ${value === v ? 'border-peachDark bg-peachDark text-pageBottom' : 'border-peachLight bg-surface text-textMuted'}`}>
            {text}
          </button>
        ))}
      </div>
    </div>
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
  // what all the parts bring back when they end
  const payout = saving && parts && rate && months
    ? total(parts.flatMap(part => [part, interestOf({ id: '', date, amount: part, rate, months }, region)]).map(n => ({ id: '', date, amount: n })))
    : null;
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
    <FullPageForm title={t(saving ? 'bank.move' : 'bank.deposit')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t(saving ? 'bank.move' : 'bank.deposit')}</button>}>
      <div className="space-y-3">
        <AccountHero account={account} value={left} region={region} />
        <BigAmount autoFocus region={region} text={text} onChange={setText} sign={saving ? '' : '+'} />
        {!saving && amount && <Result title={t('bank.after')} value={formatMoney(total([{ id: '', date, amount: left }, { id: '', date, amount }]), region)} />}
        {saving && <YesNo title={t('bank.deduct')} value={deduct} onChange={setDeduct} />}
        {saving && (
          <>
            <Chips title={t('bank.period')} cols="grid-cols-3" value={months} onChange={setMonths} options={PERIODS.map(m => [m, t('bank.months', { n: m })])} />
            <label className="block">
              <span className={label}>{t('bank.rate')}</span>
              <input inputMode="decimal" value={rateText} onChange={e => setRateText(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
            </label>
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
  const [toId, setToId] = useState('');
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [rateText, setRateText] = useState('');
  const [date, setDate] = useState(() => dateValue(new Date().toISOString()));
  const [note, setNote] = useState('');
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
  const blank = () => ({ id: crypto.randomUUID(), day: 28, name: '', text: '' });
  // only new entries: the saved ones are shown and removed on the account card
  const [rows, setRows] = useState(() => [blank()]);
  const [rateText, setRateText] = useState('');
  const [every, setEvery] = useState<Interest['every']>('month');
  const [day, setDay] = useState(1);
  const [tried, setTried] = useState(false);
  const rate = parseRate(rateText);
  const badRate = rateText.trim() !== '' && !rate; // empty: interest stays as it is
  const filled = rows.filter(r => r.text.trim() || r.name.trim()); // an untouched row is skipped
  const badAmount = filled.some(r => !parseAmount(r.text, region)) || (!filled.length && !rateText.trim());
  const error = !tried ? null : badAmount ? 'bank.needAmount' : badRate ? 'bank.needRate' : null;
  const set = (id: string, change: Partial<(typeof rows)[number]>) => setRows(list => list.map(r => (r.id === id ? { ...r, ...change } : r)));

  function save() {
    setTried(true);
    if (badAmount || badRate) return;
    const incomes: Income[] = filled.map(r => ({ id: r.id, every: 'month', day: r.day, from: today, amount: parseAmount(r.text, region)!, name: r.name.trim() || undefined }));
    // one interest per account: a new rate replaces the old one
    const old = account.interest;
    const interest = rate ? keepFrom<Interest>({ id: old?.id ?? crypto.randomUUID(), every, day: every === 'day' ? 0 : day, from: today, rate }, old) : old;
    onSave([...(account.incomes ?? []), ...incomes], interest);
  }

  return (
    <FullPageForm title={t('bank.addAuto')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('bank.addAuto')}</button>}>
      <div className="space-y-3">
        <AccountHero account={account} value={balance(account, tradesOf(loadHoldings(), account.id))} region={region} />
        <div className="flex items-center gap-1.5 pt-2 text-sm font-extrabold text-app-text">
          <CalendarClock size={16} strokeWidth={2.4} className="text-peachDark" />
          {t('bank.income')}
        </div>
        {rows.map(r => (
          <div key={r.id} className={`space-y-2 rounded-2xl border border-peachLight bg-surface p-3 ${cardShadow}`}>
            <div className="flex gap-2">
              <input value={r.name} onChange={e => set(r.id, { name: e.target.value })} placeholder={t('bank.incomePh')} aria-label={t('bank.incomeName')} className={smallInputCls} />
              <button onClick={() => setRows(list => list.filter(x => x.id !== r.id))} aria-label={t('eat.delete')} className="px-1 text-textMuted active:scale-90 transition">
                <Trash2 size={16} />
              </button>
            </div>
            <BigAmount region={region} text={r.text} onChange={v => set(r.id, { text: v })} sign="+" />
            <DayOfMonth value={r.day} onChange={d => set(r.id, { day: d })} />
          </div>
        ))}
        <button onClick={() => setRows(list => [...list, blank()])} className="w-full h-10 rounded-2xl border-2 border-dashed border-peachDark text-peachDark text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform">
          <Plus size={16} strokeWidth={2.6} />
          {t('bank.addIncome')}
        </button>
      </div>
      <div className="mt-6 space-y-3">
        <div className="flex items-center gap-1.5 text-sm font-extrabold text-app-text">
          <Percent size={16} strokeWidth={2.4} className="text-peachDark" />
          {t('bank.kind_interest')}
        </div>
        <div className={`space-y-3 rounded-2xl border border-peachLight bg-surface p-3 ${cardShadow}`}>
          <label className="block">
            <span className={label}>{t('bank.accountRate')}</span>
            <input inputMode="decimal" value={rateText} onChange={e => setRateText(e.target.value)} placeholder={t('bank.optional')} className={`${smallInputCls} tabular-nums`} />
          </label>
          <Chips title={t('bank.every')} cols="grid-cols-3" value={every} onChange={next => { setEvery(next); setDay(1); }} options={(['day', 'week', 'month'] as const).map(v => [v, t(`bank.every_${v}`)])} />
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

// a detail row with its own open state: a tap anywhere on it, except on its buttons, opens or closes it.
// Without children there is nothing to open: the action always shows
function Section({ head, action, children }: { head: ReactNode; action: ReactNode; children?: (open: boolean) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const toggle = () => setOpen(o => !o);
  if (!children) {
    return (
      <div className="mt-2 min-h-10 flex items-center gap-2 rounded-lg bg-peachLight/50 px-2 text-xs font-bold text-app-text">
        {head}
        {action}
      </div>
    );
  }
  return (
    <div onClick={e => { if (!(e.target as Element).closest('button')) toggle(); }} className="mt-2 cursor-pointer rounded-lg bg-peachLight/50">
      <div className="min-h-10 flex items-center gap-2 px-2 text-xs font-bold text-app-text">
        <button onClick={toggle} aria-expanded={open} className="flex-1 min-w-0 flex items-center gap-1.5 text-left">
          {head}
        </button>
        {open && action}
        <ChevronDown size={14} strokeWidth={2.5} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </div>
      {children(open)}
    </div>
  );
}

// the "money in" row: tap to see each income and the interest, like the savings row
function AutoInfo({ account, region, onAdd, onRemove }: { onAdd: () => void; account: BankAccount; region: Region; onRemove: (id: string) => void }) {
  const { t, lang } = useLang();
  const today = dateValue(new Date().toISOString());
  const rules: (Income | Interest)[] = [...(account.incomes ?? []), ...(account.interest ? [account.interest] : [])];
  const head = (
    <>
      <CalendarClock size={14} strokeWidth={2.4} className="shrink-0 text-peachDark" />
      <span className="flex-1">{t('bank.auto')}{rules.length > 0 && ` (${rules.length})`}</span>
    </>
  );
  if (!rules.length) {
    return (
      <Section head={<>{head}<span className="text-textMuted">{t('bank.autoOff')}</span></>} action={<AddButton text={t('bank.addAuto')} onClick={onAdd} />} />
    );
  }
  const rows = rules.map(r => ({
    r,
    name: 'rate' in r ? t('bank.kind_interest') : r.name || t('bank.income'),
    value: 'rate' in r ? t('bank.perYear', { rate: r.rate }) : `+${formatMoney(r.amount, region)}`,
    when: `${t(`bank.every_${r.every}`)}${r.every === 'month' ? ` · ${t('bank.onDay', { n: r.day })}` : r.every === 'week' ? ` · ${weekday(r.day, lang)}` : ''}`,
    next: formatDay(nextDue(r, today), lang),
    got: total(account.deposits.filter(d => d.id.startsWith(`auto-${r.id}-`))),
  }));
  return (
    <Section head={head} action={<AddButton text={t('bank.addAuto')} onClick={onAdd} />}>
      {open => (
        <div className={`px-2 pb-2 space-y-1 ${open ? 'fade-in' : ''}`}>
          {rows.map(({ r, name, value, when, next, got }) => (
            <div key={r.id} className="rounded-lg bg-surface px-3 py-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <span className="tabular-nums text-app-text">{value}</span>
                <span className={`min-w-0 truncate text-peachDark ${open ? '' : 'ml-auto'}`}>{name}</span>
                {open && (
                  <button onClick={() => onRemove(r.id)} className="ml-auto h-6 px-2.5 shrink-0 rounded-full border border-peachDark text-[11px] font-extrabold text-peachDark active:scale-95 transition-transform">
                    {t('eat.delete')}
                  </button>
                )}
              </div>
              {open ? (
                <div className="mt-1 space-y-1">
                  {line(t('bank.schedule'), when)}
                  {line(t('bank.next'), next)}
                  {line(t('bank.gotSoFar'), formatMoney(got, region), true)}
                  </div>
              ) : (
                <div className="flex justify-between gap-2 text-[11px] text-textMuted">
                  <span>{when}</span>
                  <span>{next}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

// the "in savings" row: tap to see each saving
function Savings({ savings, region, onAdd, onCloseEarly }: { onAdd: () => void; savings: Saving[]; region: Region; onCloseEarly: (s: Saving) => void }) {
  const { t, lang } = useLang();
  const today = dateValue(new Date().toISOString());
  const day = (d: string) => formatDay(d, lang);
  const sum = total(savings);
  const interest = total(savings.map(s => ({ ...s, amount: interestOf(s, region) })));
  // the one that ends first is on top
  const rows = [...savings]
    .sort((a, b) => maturityOf(a).localeCompare(maturityOf(b)))
    .map(s => ({ s, end: maturityOf(s), daysLeft: differenceInCalendarDays(parseISO(maturityOf(s)), parseISO(today)) }));
  const status = (daysLeft: number) => (daysLeft > 0 ? t('bank.daysLeft', { n: daysLeft }) : t('bank.matured'));

  const icon = <PiggyBank size={14} strokeWidth={2.4} className="shrink-0 text-peachDark" />;
  if (!savings.length) {
    return (
      <Section head={<>{icon}<span className="flex-1">{t('bank.inSaving')}</span><span className="text-textMuted">{t('bank.autoOff')}</span></>} action={<AddButton text={t('bank.move')} onClick={onAdd} />} />
    );
  }

  return (
    <Section head={<>{icon}<span className="flex-1 truncate">{t('bank.inSaving')} ({savings.length})</span><span className="tabular-nums">{formatMoney(sum, region)}</span></>} action={<AddButton text={t('bank.move')} onClick={onAdd} />}>
      {open => (
        <>
          {/* closed: two short lines per saving */}
          {!open && (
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
          )}
          {open && (
            <div className="fade-in px-2 pb-2 space-y-1.5">
              {rows.map(({ s, end, daysLeft }) => {
                return (
                  <div key={s.id} className="rounded-lg bg-surface px-3 py-2 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold tabular-nums text-app-text">{formatMoney(s.amount, region)}</span>
                  <span className="text-[11px] font-bold text-peachDark">{status(daysLeft)}</span>
                  {daysLeft > 0 && (
                    <button onClick={() => onCloseEarly(s)} className="ml-auto h-6 px-2.5 shrink-0 rounded-full border border-peachDark text-[11px] font-extrabold text-peachDark active:scale-95 transition-transform">
                      {t('bank.closeEarly')}
                    </button>
                  )}
                </div>
                    {line(t('bank.period'), `${t('bank.months', { n: s.months })} · ${t('bank.perYear', { rate: s.rate })}`)}
                    {line(t('bank.start'), day(s.date))}
                    {line(t('bank.end'), day(end))}
                    {line(t('bank.interest'), `+${formatMoney(interestOf(s, region), region)}`)}
                    {line(t('bank.payout'), formatMoney(total([s, { ...s, amount: interestOf(s, region) }]), region), true)}
                    {s.note && <p className="text-xs text-textMuted break-words">{s.note}</p>}
                      </div>
                );
              })}
              {rows.length > 1 && <div className="px-3 pt-1">{line(t('bank.totalInterest'), `+${formatMoney(interest, region)}`, true)}</div>}
            </div>
          )}
        </>
      )}
    </Section>
  );
}

// end a saving before its date: the money goes back to the account with the interest the bank really paid
function CloseForm({ saving, region, onSave, onClose }: { saving: Saving; region: Region; onSave: (closed: NonNullable<Saving['closed']>) => void; onClose: () => void }) {
  const { t } = useLang();
  const [text, setText] = useState('0');
  const [byRate, setByRate] = useState(false); // type the interest as money, or as %/year for the days held
  const today = dateValue(new Date().toISOString());
  const [date, setDate] = useState(today);
  const badDate = date < saving.date || date > today; // it cannot end before it started, or in the future
  const [credit, setCredit] = useState(true);
  const rate = /^0*$/.test(text.trim()) ? 0 : parseRate(text);
  const interest = !byRate ? parseInterest(text, region)
    : rate === null ? null : interestForDays(saving.amount, rate, saving.date, date, region);

  return (
    <FullPageForm title={t('bank.closeEarly')} onClose={onClose} footer={<button onClick={() => interest !== null && !badDate && onSave({ date, interest, noCredit: credit ? undefined : true })} className={primaryBtn}>{t('eat.save')}</button>}>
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
        <YesNo title={t('bank.credit')} value={credit} onChange={setCredit} />
        {!credit && (
          <p role="alert" className="text-xs font-bold text-red-500">
            {t('bank.notCredited', { amount: formatMoney(total([saving, { ...saving, amount: interest ?? 0 }]), region) })}
          </p>
        )}
      </div>
    </FullPageForm>
  );
}

function AccountCard({ account, onTransfer, onRemoveAuto, onAuto, onEdit, onDeposit, onMove, onDelete, onCloseEarly }: { account: BankAccount; onTransfer: () => void; onCloseEarly: (s: Saving) => void; onRemoveAuto: (id: string) => void; onAuto: () => void; onDelete: () => void; onEdit: () => void; onDeposit: () => void; onMove: () => void }) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const bank = bankOf(account.bankId);
  const region = bank?.region ?? 'sg';
  // newest first; same day: the last added first
  const active = openSavings(account);
  const trades = tradesOf(loadHoldings(), account.id);
  const history = [
    ...trades.map(x => ({ key: x.key, date: x.date, amount: Math.abs(x.amount), out: x.amount < 0, text: `${t(x.amount < 0 ? 'stock.buy' : 'stock.sell')} · ${x.symbol}`, note: undefined })),
    ...account.deposits.map(d => ({ key: d.id, date: d.date, amount: Math.abs(d.amount), out: d.amount < 0, text: d.kind ? t(`bank.kind_${d.kind}`) : '', note: d.note })),
    ...account.savings.filter(s => !s.noDeduct).map(s => ({ key: s.id, date: s.date, amount: s.amount, out: true, text: `${t('bank.move')} · ${t('bank.months', { n: s.months })} · ${t('bank.perYear', { rate: s.rate })}`, note: s.note })),
    // last, so that on the same day a close shows above its own move
    ...account.savings.flatMap(s => (s.closed && !s.closed.noCredit ? [{ key: `${s.id}-closed`, date: s.closed.date, amount: returnedOf(s), out: false, text: `${t('bank.closeEarly')} · ${t('bank.interestOnly', { amount: formatMoney(s.closed.interest, region) })}`, note: undefined }] : [])),
  ].reverse().sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div style={glowOf(account.bankId)} className={`bg-surface border border-peachLight rounded-2xl px-4 py-3 ${cardShadow}`}>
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
      <AutoInfo account={account} region={region} onAdd={onAuto} onRemove={onRemoveAuto} />
      <Savings savings={active} region={region} onAdd={onMove} onCloseEarly={onCloseEarly} />
      <div className="mt-3 flex gap-2">
        <button onClick={onDeposit} className={primaryBtn}>
          <Plus size={16} strokeWidth={2.6} />
          {t('bank.deposit')}
        </button>
        <button onClick={onTransfer} className="w-full h-10 rounded-full border-2 border-peachDark text-peachDark text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform">
          <ArrowLeftRight size={16} strokeWidth={2.6} />
          {t('bank.transfer')}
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
  const [form, setForm] = useState<{ type: 'account'; account?: BankAccount } | { type: 'deposit' | 'move' | 'auto' | 'transfer'; account: BankAccount } | { type: 'close'; account: BankAccount; saving: Saving } | null>(null);

  const [deleteId, setDeleteId] = useState<string | null>(null); // the account waiting for "are you sure"
  const [removeRule, setRemoveRule] = useState<{ accountId: string; ruleId: string } | null>(null);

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
            <AccountCard key={a.id} account={a} onTransfer={() => setForm({ type: 'transfer', account: a })} onCloseEarly={s => setForm({ type: 'close', account: a, saving: s })} onRemoveAuto={ruleId => setRemoveRule({ accountId: a.id, ruleId })} onAuto={() => setForm({ type: 'auto', account: a })} onDelete={() => setDeleteId(a.id)} onEdit={() => setForm({ type: 'account', account: a })} onDeposit={() => setForm({ type: 'deposit', account: a })} onMove={() => setForm({ type: 'move', account: a })} />
          ))}
        </div>
      </div>
      {deleteId && (
        <ConfirmDialog
          onConfirm={() => { update(list => list.filter(x => x.id !== deleteId)); setDeleteId(null); }}
          onCancel={() => setDeleteId(null)}
        />
      )}
      {removeRule && (
        <ConfirmDialog
          onConfirm={() => {
            // money already added stays in the account, only the rule goes
            update(list => list.map(x => (x.id !== removeRule.accountId ? x : {
              ...x,
              incomes: x.incomes?.filter(i => i.id !== removeRule.ruleId),
              interest: x.interest?.id === removeRule.ruleId ? undefined : x.interest,
            })));
            setRemoveRule(null);
          }}
          onCancel={() => setRemoveRule(null)}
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
      {form?.type === 'transfer' && (
        <TransferForm
          account={form.account}
          others={accounts.filter(a => a.id !== form.account.id)}
          onClose={() => setForm(null)}
          onSave={(toId, sent, received, date, note) => update(list => transfer(list, form.account.id, toId, sent, received, date, note))}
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
