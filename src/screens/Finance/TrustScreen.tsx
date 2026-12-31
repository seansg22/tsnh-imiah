import { useEffect, useState } from 'react';
import { ChartLine, ChevronDown, Plus } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { cardShadow, smallInputCls } from '../../components/shared/cardStyle';
import { DateInput } from '../../components/shared/DateInput';
import { EmptyState } from '../../components/shared/EmptyState';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { SortableList } from '../../components/shared/SortableList';
import { moved } from '../../lib/sortDrag';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { FIELD, useSaved, useSavedForm } from '../../hooks/useSaved';
import { dateValue } from '../../lib/gymFood';
import { record } from '../../lib/history';
import { formatMoney, parseAmount } from '../../lib/financeBank';
import { fundsOf, inOrder, loadTrustOrder, loadTrusts, parseUnits, TRUST_KEY, TRUST_ORDER_KEY, type TrustEntry } from '../../lib/financeTrust';
import type { Region } from '../../data/banks';
import { AccountSelect } from './AccountSelect';
import { useAccount } from './useAccount';
import { BigInput, Chips, FormHero, label, Result } from './formParts';
import { heroCard, heroPill } from './heroStyle';

type Fund = ReturnType<typeof fundsOf>[number];

const primaryBtn = 'w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-pageBottom text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform';
const outlineBtn = 'w-full h-10 rounded-full border-2 border-peachDark text-peachDark text-xs font-extrabold active:scale-95 transition-transform disabled:opacity-40';
const today = () => dateValue(new Date().toISOString());
const unitCount = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });
const money = (n: number, region: Region) => formatMoney(region === 'vn' ? Math.round(n) : n, region);
const navMoney = (n: number, region: Region) =>
  region === 'vn' ? money(n, region) : `${n.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })} SGD`;
const signed = (n: number, text: string) => `${n < 0 ? '-' : '+'}${text}`;
const tone = (n: number) => (n < 0 ? 'text-red-500' : 'text-peachDark');
const plainNumber = (n: number) => String(Math.round(n * 100) / 100);

function Field({ title, value, onChange, decimal = true, text }: { title: string; value: string; onChange: (v: string) => void; decimal?: boolean; text?: boolean }) {
  return (
    <label className="block">
      <span className={label}>{title}</span>
      <input inputMode={text ? 'text' : decimal ? 'decimal' : 'numeric'} value={value} onChange={e => onChange(e.target.value)} className={`${smallInputCls} tabular-nums`} />
    </label>
  );
}

const errorLine = (text: string | false | undefined) => text && <p role="alert" className="text-center text-sm font-bold text-red-500">{text}</p>;

function AddForm({ onSave, onClose }: { onSave: (e: TrustEntry) => void; onClose: () => void }) {
  const { t } = useLang();
  const [name, setName] = useSaved(`${FIELD}name`, '');
  const [amountText, setAmount] = useSaved(`${FIELD}amount`, '');
  const [unitText, setUnits] = useSaved(`${FIELD}units`, '');
  const [date, setDate] = useSaved(`${FIELD}date`, today);
  const [deduct, setDeduct] = useSaved<'yes' | 'no'>(`${FIELD}deduct`, 'yes');
  const [tried, setTried] = useState(false);
  const bank = useAccount('any');
  const amount = parseAmount(amountText, bank.region);
  const units = parseUnits(unitText);
  const symbol = name.trim();
  const error = !tried ? undefined
    : !symbol ? 'trust.needName'
    : !amount ? 'bank.needAmount'
    : !units ? 'trust.needUnits'
    : date > today() ? 'stock.badDate'
    : !bank.account ? 'stock.needAccount'
    : undefined;

  function save() {
    setTried(true);
    if (!symbol || !amount || !units || date > today() || !bank.account) return;
    onSave({ id: crypto.randomUUID(), kind: 'buy', symbol, region: bank.region, date, units, amount, ...(deduct === 'yes' && { accountId: bank.account.id }) });
  }

  return (
    <FullPageForm title={t('trust.add')} onClose={onClose} footer={<button onClick={save} className={`${primaryBtn} !text-sm`}>{t('trust.add')}</button>}>
      <div className="space-y-3">
        <Field title={t('trust.name')} value={name} onChange={setName} text />
        <BigInput title={`${t('bank.amount')} (${bank.region === 'vn' ? 'VND' : 'SGD'})`} inputMode={bank.region === 'vn' ? 'numeric' : 'decimal'} value={amountText} onChange={e => setAmount(e.target.value)} />
        <Field title={t('trust.units')} value={unitText} onChange={setUnits} />
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} max={today()} />
        </div>
        <Chips title={t('trust.deduct')} cols="grid-cols-2" value={deduct} onChange={setDeduct} options={[['yes', t('bank.yes')], ['no', t('bank.no')]]} />
        <AccountSelect {...bank} />
        {amount && units && <Result title={t('trust.perUnit')} value={navMoney(amount / units, bank.region)} />}
        {errorLine(error && t(error))}
      </div>
    </FullPageForm>
  );
}

// the profit or loss the bank shows, in % of cost. Saved as the price of one unit that gives it.
// One per day: typing again replaces it
function RateForm({ fund, onSave, onClose }: { fund: Fund; onSave: (e: TrustEntry) => void; onClose: () => void }) {
  const { t } = useLang();
  const [text, setText] = useSaved(`${FIELD}rate`, '');
  // a toggle, not a typed minus: the phone's number pad has none
  const [sign, setSign] = useSaved<1 | -1>(`${FIELD}sign`, fund.profit < 0 ? -1 : 1);
  const [date, setDate] = useSaved(`${FIELD}date`, today);
  const [tried, setTried] = useState(false);
  const typed = /^\d+([.,]\d+)?$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : undefined;
  const rate = typed === undefined || (sign < 0 && typed >= 100) ? undefined : sign * typed;
  // the cost of what was held on that day
  const held = fundsOf(fund.entries.filter(e => e.date <= date))[0];
  const nav = rate !== undefined && held?.average ? held.average * (1 + rate / 100) : undefined;
  const bad = date > today() || !held?.units;
  const error = !tried ? undefined : rate === undefined ? 'trust.needRate' : bad ? 'stock.badDate' : undefined;
  const profit = nav ? held.units * nav - held.cost : 0;

  function save() {
    setTried(true);
    if (!nav || bad) return;
    const id = fund.entries.find(e => e.kind === 'nav' && e.date === date)?.id ?? crypto.randomUUID();
    onSave({ id, kind: 'nav', symbol: fund.symbol, region: fund.region, date, units: 0, amount: nav });
  }

  return (
    <FullPageForm title={t('trust.updateRate')} onClose={onClose} footer={<button onClick={save} className={`${primaryBtn} !text-sm`}>{t('eat.save')}</button>}>
      <div className="space-y-3">
        {/* today's value until a rate is typed, then what that rate gives */}
        <FormHero title={fund.symbol} name={t('trust.value')} value={money(nav ? held.units * nav : fund.value, fund.region)} sub={nav ? signed(profit, money(Math.abs(profit), fund.region)) : undefined} />
        <Chips title={t('trust.profit')} hideTitle cols="grid-cols-2" value={sign} onChange={setSign} options={[[1, t('trust.gain')], [-1, t('trust.loss')]]} />
        <BigInput title={`${t('trust.rate')} (%)`} inputMode="decimal" value={text} onChange={e => setText(e.target.value)} />
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} min={fund.since} max={today()} />
        </div>
        {errorLine(error && t(error))}
      </div>
    </FullPageForm>
  );
}

function WithdrawForm({ fund, onSave, onClose }: { fund: Fund; onSave: (e: TrustEntry) => void; onClose: () => void }) {
  const { t } = useLang();
  const [unitText, setUnits] = useSaved(`${FIELD}units`, String(Math.round(fund.units * 10_000) / 10_000));
  const [typed, setTyped] = useSaved<string | null>(`${FIELD}amount`, null); // null: units x latest price
  const [date, setDate] = useSaved(`${FIELD}date`, today);
  const [toBank, setToBank] = useSaved<'yes' | 'no'>(`${FIELD}deduct`, 'yes');
  const [tried, setTried] = useState(false);
  const bank = useAccount(fund.region === 'vn' ? 'hose' : 'nyse'); // only accounts in the fund's currency
  const units = parseUnits(unitText);
  const amountText = typed ?? (units ? plainNumber(fund.region === 'vn' ? Math.round(units * fund.nav) : units * fund.nav) : '');
  const amount = parseAmount(amountText, fund.region);
  const entry: TrustEntry | undefined = units && amount
    ? { id: 'new', kind: 'sell', symbol: fund.symbol, region: fund.region, date, units, amount, ...(toBank === 'yes' && bank.account && { accountId: bank.account.id }) }
    : undefined;
  const tooMany = !!entry && fundsOf([...fund.entries, entry])[0].short;
  const error = tooMany ? 'trust.tooMany'
    : !tried ? undefined
    : !units ? 'trust.needUnits'
    : !amount ? 'bank.needAmount'
    : date > today() ? 'stock.badDate'
    : toBank === 'yes' && !bank.account ? 'stock.needAccount'
    : undefined;

  function save() {
    setTried(true);
    if (!entry || tooMany || date > today() || (toBank === 'yes' && !bank.account)) return;
    onSave({ ...entry, id: crypto.randomUUID() });
  }

  return (
    <FullPageForm title={t('trust.withdraw')} onClose={onClose} footer={<button onClick={save} className={`${primaryBtn} !text-sm`}>{t('trust.withdraw')}</button>}>
      <div className="space-y-3">
        <FormHero title={fund.symbol} hint={`${t('trust.units')}: ${unitCount(fund.units)}`} name={t('trust.value')} value={money(fund.value, fund.region)} />
        <BigInput title={t('trust.units')} inputMode="decimal" value={unitText} onFocus={e => e.target.select()} onChange={e => setUnits(e.target.value)} />
        <Field title={`${t('trust.received')} (${fund.region === 'vn' ? 'VND' : 'SGD'})`} value={amountText} onChange={setTyped} decimal={fund.region !== 'vn'} />
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} min={fund.since} max={today()} />
        </div>
        <Chips title={t('trust.toBank')} cols="grid-cols-2" value={toBank} onChange={setToBank} options={[['yes', t('bank.yes')], ['no', t('bank.no')]]} />
        {toBank === 'yes' && <AccountSelect {...bank} />}
        {errorLine(error && t(error))}
      </div>
    </FullPageForm>
  );
}

const Stat = ({ name, value, className = 'text-app-text' }: { name: string; value: string; className?: string }) => (
  <span className="block py-1.5">
    <span className="block text-xs text-textMuted">{name}</span>
    <span className={`block text-sm font-extrabold tabular-nums ${className}`}>{value}</span>
  </span>
);

function FundCard({ fund, open, onToggle, onNav, onWithdraw }: { fund: Fund; open: boolean; onToggle: () => void; onNav: () => void; onWithdraw: () => void }) {
  const { t } = useLang();
  const { region, units, value, profit } = fund;
  return (
    <div className={`bg-surface border border-peachLight rounded-2xl px-4 py-3 ${cardShadow}`}>
      {/* tap the card for its actions */}
      <button aria-expanded={open} onClick={onToggle} className="block w-full text-left">
      <span className="mb-1 flex items-start justify-between gap-2">
        <span className="min-w-0 break-words text-sm font-extrabold text-app-text">{fund.symbol}</span>
        <ChevronDown size={18} aria-hidden className={`shrink-0 text-textMuted transition-transform ${open ? 'rotate-180' : ''}`} />
      </span>
      <span className="grid grid-cols-2 gap-x-4">
        <Stat name={t('trust.value')} value={money(value, region)} />
        <Stat name={t('trust.profit')} value={signed(profit, money(Math.abs(profit), region))} className={tone(profit)} />
        <Stat name={t('trust.units')} value={unitCount(units)} />
        <Stat name={`${t('trust.profit')} %`} value={`${signed(profit, Math.abs(fund.percent).toFixed(2))}%`} className={tone(profit)} />
        <Stat name={t('trust.nav')} value={navMoney(fund.nav, region)} />
        <Stat name={t('trust.average')} value={navMoney(fund.average, region)} />
      </span>
      </button>
      {open && <div className="fade-in mt-2 flex gap-2">
        <button disabled={!units} onClick={onNav} className={outlineBtn}>{t('trust.updateRate')}</button>
        <button disabled={!units} onClick={onWithdraw} className={outlineBtn}>{t('trust.withdraw')}</button>
      </div>}
    </div>
  );
}

export function TrustScreen() {
  const { t } = useLang();
  const [entries, setEntries] = useState(loadTrusts);
  const [form, setForm] = useSavedForm<{ type: 'add' | 'nav' | 'withdraw'; key?: string }>('trust.form');

  const [order, setOrder] = useState(loadTrustOrder);
  const [openKeys, setOpenKeys] = useState<string[]>([]); // cards showing their buttons

  // a cloud sync may change the saved data while this page is open
  useEffect(() => {
    const reload = () => { setEntries(loadTrusts()); setOrder(loadTrustOrder()); };
    window.addEventListener(APPLIED_EVENT, reload);
    return () => window.removeEventListener(APPLIED_EVENT, reload);
  }, []);

  // change the freshly loaded list, so a synced change is never overwritten by stale state
  function update(change: (list: TrustEntry[]) => TrustEntry[]) {
    const before = loadTrusts();
    const next = change(before);
    try { localStorage.setItem(TRUST_KEY, JSON.stringify(next)); record('trust', before, next); } catch { /* private mode: it just won't persist */ }
    setEntries(next);
    setForm(null);
  }
  const save = (entry: TrustEntry) => update(list => [...list.filter(x => x.id !== entry.id), entry]);

  const funds = inOrder(fundsOf(entries), order);
  function reorder(from: number, to: number) {
    const next = moved(funds.map(f => f.key), from, to);
    try { localStorage.setItem(TRUST_ORDER_KEY, JSON.stringify(next)); } catch { /* private mode: it just won't persist */ }
    setOrder(next);
  }
  const fund = funds.find(f => f.key === form?.key);
  // one total per currency
  const totals = (['sg', 'vn'] as const).flatMap(region => {
    const list = funds.filter(f => f.region === region);
    const sum = (key: 'value' | 'cost') => list.reduce((n, f) => n + f[key], 0);
    return list.length ? [{ region, value: sum('value'), cost: sum('cost') }] : [];
  });

  return (
    <>
      <div className="fade-in px-4 pt-6 pb-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-app-text">{t('nav.financeTrust')}</h1>
            <p className="text-sm text-textMuted mt-1">{t('trust.subtitle')}</p>
          </div>
          <button onClick={() => setForm({ type: 'add' })} className={`${primaryBtn} !w-auto shrink-0 px-4`}>
            <Plus size={16} strokeWidth={2.6} />
            {t('finance.add')}
          </button>
        </div>
        <div className="mt-5 flex flex-col gap-3">
          {funds.length === 0 && <EmptyState Icon={ChartLine} title={t('trust.empty')} hint={t('trust.emptyHint')} />}
          {totals.map(({ region, value, cost }) => (
            <div key={region} className={heroCard}>
              <p className="text-xs font-extrabold uppercase text-textMuted">{t('trust.total')}</p>
              <p className="mt-1 text-4xl font-extrabold tabular-nums text-app-text">{money(value, region)}</p>
              {cost > 0 && (
                <p className={heroPill(value < cost)}>
                  {signed(value - cost, money(Math.abs(value - cost), region))} ({signed(value - cost, Math.abs(((value - cost) / cost) * 100).toFixed(2))}%)
                </p>
              )}
            </div>
          ))}
          {funds.length > 0 && <h2 className="mt-2 text-sm font-extrabold text-app-text">{t('trust.holding')}</h2>}
          <SortableList
            className="flex flex-col gap-3"
            items={funds.map(f => ({ ...f, id: f.key }))}
            onMove={reorder}
            render={f => <FundCard fund={f} open={openKeys.includes(f.key)} onToggle={() => setOpenKeys(ks => (ks.includes(f.key) ? ks.filter(k => k !== f.key) : [...ks, f.key]))} onNav={() => setForm({ type: 'nav', key: f.key })} onWithdraw={() => setForm({ type: 'withdraw', key: f.key })} />}
          />
        </div>
      </div>
      {form?.type === 'add' && <AddForm onClose={() => setForm(null)} onSave={save} />}
      {form?.type === 'nav' && fund && <RateForm fund={fund} onClose={() => setForm(null)} onSave={save} />}
      {form?.type === 'withdraw' && fund && <WithdrawForm fund={fund} onClose={() => setForm(null)} onSave={save} />}
    </>
  );
}
