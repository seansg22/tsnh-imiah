import { useState } from 'react';
import { BANKS } from '../../data/banks';
import { dateValue } from '../../lib/gymFood';
import { balance, loadAccounts, postDue } from '../../lib/financeBank';
import { loadHoldings, tradesOf, type Market } from '../../lib/financeStock';

// the accounts money can move through: VN banks for HOSE, Singapore banks for the US markets
export const OTHER = 'other'; // sale money kept outside the app: no account gets it
const today = () => dateValue(new Date().toISOString());

// 'any' (expenses): every account, each in its own currency. initial: the account saved before
export function useAccount(market: Market | 'any' | undefined, pickOnly = true, initial?: string) {
  const [chosen, setChosen] = useState(initial);
  const [lots] = useState(loadHoldings);
  const wanted = market === 'any' ? undefined : market === 'hose' ? 'vn' : 'sg';
  const accounts = market ? loadAccounts().flatMap(a => {
    const bank = BANKS.find(b => b.id === a.bankId);
    if (!bank || (wanted && bank.region !== wanted)) return [];
    const { region } = bank;
    const trades = tradesOf(lots, a.id);
    // with the income and interest that came due, also when the Bank page was not opened yet
    return [{ id: a.id, bankId: bank.id, bank, region, name: a.name || bank.name, left: balance(postDue(a, today(), region, trades), trades) }];
  }) : [];
  // the only one is picked already, when pickOnly
  const account = accounts.find(a => a.id === chosen) ?? (pickOnly && accounts.length === 1 ? accounts[0] : undefined);
  const region = wanted ?? account?.region ?? 'sg';
  return { any: market === 'any', region, accounts, account, setChosen, outside: chosen === OTHER } as const;
}
