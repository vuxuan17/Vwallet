import { useEffect, useMemo, useState } from 'react';
import BottomNav, { type Tab } from './components/BottomNav';
import HomeScreen from './screens/HomeScreen';
import HistoryScreen from './screens/HistoryScreen';
import StatsScreen from './screens/StatsScreen';
import SettingsScreen from './screens/SettingsScreen';
import { loadTransactions, saveTransactions } from './lib/storage';
import { todayISO, type Transaction } from './lib/types';

function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [transactions, setTransactions] = useState<Transaction[]>(() => loadTransactions());

  useEffect(() => {
    saveTransactions(transactions);
  }, [transactions]);

  useEffect(() => {
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  const { balance, monthIncome, monthExpense } = useMemo(() => {
    const month = todayISO().slice(0, 7);
    let balance = 0;
    let monthIncome = 0;
    let monthExpense = 0;
    for (const t of transactions) {
      const delta = t.type === 'income' ? t.amount : -t.amount;
      balance += delta;
      if (t.date.slice(0, 7) === month) {
        if (t.type === 'income') monthIncome += t.amount;
        else monthExpense += t.amount;
      }
    }
    return { balance, monthIncome, monthExpense };
  }, [transactions]);

  return (
    <div className="mx-auto flex h-[100dvh] max-w-lg flex-col bg-slate-900 text-slate-100">
      <main className="min-h-0 flex-1 pb-[60px]">
        {tab === 'home' && (
          <HomeScreen
            balance={balance}
            monthIncome={monthIncome}
            monthExpense={monthExpense}
            transactions={transactions}
            onAdd={(txn) => setTransactions((prev) => [txn, ...prev])}
            onUpdate={(updated) =>
              setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
            }
            onDelete={(id) => setTransactions((prev) => prev.filter((t) => t.id !== id))}
            onGoSettings={() => setTab('settings')}
          />
        )}
        {tab === 'history' && (
          <HistoryScreen
            transactions={transactions}
            onUpdate={(updated) =>
              setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
            }
            onDelete={(id) => setTransactions((prev) => prev.filter((t) => t.id !== id))}
          />
        )}
        {tab === 'stats' && <StatsScreen transactions={transactions} />}
        {tab === 'settings' && (
          <SettingsScreen
            transactions={transactions}
            onImport={(newTxns) => setTransactions((prev) => [...newTxns, ...prev])}
            onReplaceAll={(imported) => setTransactions(imported)}
            onApiKeyChange={() => {}}
          />
        )}
      </main>
      <BottomNav active={tab} onChange={setTab} />
    </div>
  );
}

export default App;
