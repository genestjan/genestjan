// Shared by Cash Flow, Smart POs and the Dashboard so every screen sees the same forecast.
import { useCallback, useMemo, useState } from 'react';
import { db } from '@/data/db';
import { useLiveQuery, useSuppliers } from '@/data/hooks';
import type { Account, Bill, CashEntry, Centavos, PlannedExpense, Refund, Sale } from '@/domain/types';
import { DEFAULT_BUFFER, buildForecast } from './helpers';

const KEY = 'bm.cashBuffer';
const EMPTY: never[] = [];

function readBuffer(): Centavos {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw === null ? NaN : Number(raw);
    return Number.isFinite(v) && v >= 0 ? v : DEFAULT_BUFFER;
  } catch {
    return DEFAULT_BUFFER;
  }
}

/** Safety buffer in centavos, kept on this device. */
export function useBuffer(): [Centavos, (c: Centavos) => void] {
  const [buffer, set] = useState<Centavos>(readBuffer);
  const setBuffer = useCallback((c: Centavos) => {
    set(c);
    try {
      localStorage.setItem(KEY, String(c));
    } catch {
      /* private mode: keep it for this visit only */
    }
  }, []);
  return [buffer, setBuffer];
}

export function useCashData() {
  const accounts = useLiveQuery(() => db.accounts.toArray(), [], EMPTY as Account[]);
  const bills = useLiveQuery(() => db.bills.toArray(), [], EMPTY as Bill[]);
  const expenses = useLiveQuery(() => db.expenses.toArray(), [], EMPTY as PlannedExpense[]);
  const entries = useLiveQuery(() => db.cashEntries.toArray(), [], EMPTY as CashEntry[]);
  const sales = useLiveQuery(() => db.sales.toArray(), [], EMPTY as Sale[]);
  const refunds = useLiveQuery(() => db.refunds.toArray(), [], EMPTY as Refund[]);
  const suppliers = useSuppliers();
  return { accounts, bills, expenses, entries, sales, refunds, suppliers };
}

export function useForecast(days = 30) {
  const data = useCashData();
  const [buffer, setBuffer] = useBuffer();
  const { accounts, bills, expenses, entries, sales, refunds, suppliers } = data;
  const built = useMemo(() => {
    const names = new Map(suppliers.map((s) => [s.id, s.name]));
    return buildForecast({ accounts, sales, entries, refunds, bills, expenses, days, buffer, supplierName: (id) => names.get(id) ?? 'Supplier' });
  }, [accounts, sales, entries, refunds, bills, expenses, suppliers, days, buffer]);
  return { ...data, ...built, days, buffer, setBuffer, hasAccounts: accounts.length > 0, hasSales: built.dailyIn > 0 };
}
