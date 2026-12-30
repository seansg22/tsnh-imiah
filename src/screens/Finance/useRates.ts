import { useEffect, useState } from 'react';
import { loadRates } from '../../lib/financeOverall';
import { fetchRates } from '../../lib/financeStock';

// renders again once the API's rates are in
export function useRates() {
  const [rates, setRates] = useState(loadRates);
  useEffect(() => { fetchRates().then(() => setRates(loadRates())); }, []);
  return rates;
}
