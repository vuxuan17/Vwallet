import { useEffect, useMemo, useRef, useState } from 'react';
import BottomNav, { type Tab } from './components/BottomNav';
import VoiceChatWidget from './components/VoiceChatWidget';
import HomeScreen from './screens/HomeScreen';
import HistoryScreen from './screens/HistoryScreen';
import StatsScreen from './screens/StatsScreen';
import SettingsScreen from './screens/SettingsScreen';
import {
  loadBudgetConfig,
  loadCategories,
  loadTransactions,
  pullTransactionsFromSheets,
  saveBudgetConfig,
  saveCategories,
  saveTransactions,
} from './lib/storage';
import {
  getFallbackCategory,
  todayISO,
  type BudgetConfig,
  type CategoryItem,
  type Transaction,
} from './lib/types';

function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [autoFocusChat, setAutoFocusChat] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('action') === 'chat';
  });
  const [autoStartVoice, setAutoStartVoice] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('action') === 'voice' || params.get('voice') === '1';
  });
  const [transactions, setTransactions] = useState<Transaction[]>(() => loadTransactions());
  const [categories, setCategories] = useState<CategoryItem[]>(() => loadCategories());
  const [budgetConfig, setBudgetConfig] = useState<BudgetConfig>(() => loadBudgetConfig());

  // Cờ tránh việc vừa mở app (chưa kịp tải từ Sheet về) đã vội đẩy dữ liệu trống lên đè Sheet
  const hasPulledRef = useRef(false);

  // Tự động kéo dữ liệu mới nhất từ Google Sheets về ngay khi mở app
  useEffect(() => {
    let active = true;
    pullTransactionsFromSheets().then((remote) => {
      if (!active) return;
      if (remote && remote.length > 0) {
        // Nếu trên Sheet đã có dữ liệu → cập nhật về máy
        setTransactions(remote);
      } else {
        // Nếu trên Sheet đang trống nhưng máy hiện tại có sẵn dữ liệu (gồm cả CSV cũ) → đẩy lên Sheet
        const local = loadTransactions();
        if (local.length > 0) {
          saveTransactions(local);
        }
      }
      hasPulledRef.current = true;
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hasPulledRef.current) return;
    saveTransactions(transactions);
  }, [transactions]);

  useEffect(() => {
    saveCategories(categories);
  }, [categories]);

  useEffect(() => {
    saveBudgetConfig(budgetConfig);
  }, [budgetConfig]);

  useEffect(() => {
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  const { balance, monthIncome, monthExpense, budgetSpent } = useMemo(() => {
    const today = todayISO();
    const month = today.slice(0, 7);
    const { budgetStartDate, budgetResetAt } = budgetConfig;

    let monthIncome = 0;
    let monthExpense = 0;
    let budgetSpent = 0;

    for (const t of transactions) {
      if (t.date.slice(0, 7) === month) {
        if (t.type === 'income') monthIncome += t.amount;
        else monthExpense += t.amount;
      }

      if (t.type === 'expense') {
        if (budgetStartDate) {
          const isAfterResetDate = t.date > budgetStartDate;
          const isSameDayAfterReset =
            t.date === budgetStartDate && (!budgetResetAt || t.createdAt > budgetResetAt);
          if (isAfterResetDate || isSameDayAfterReset) {
            budgetSpent += t.amount;
          }
        } else if (t.date.slice(0, 7) === month) {
          budgetSpent += t.amount;
        }
      }
    }

    const balance = monthIncome - monthExpense;
    return { balance, monthIncome, monthExpense, budgetSpent };
  }, [transactions, budgetConfig]);

  const handleAddCategory = (cat: CategoryItem) => {
    setCategories((prev) => [...prev, cat]);
  };

  const handleUpdateCategory = (oldCat: CategoryItem, updated: CategoryItem) => {
    setCategories((prev) => prev.map((c) => (c.id === oldCat.id ? updated : c)));
    if (oldCat.name !== updated.name) {
      setTransactions((prev) =>
        prev.map((t) =>
          t.type === oldCat.type && t.category === oldCat.name
            ? { ...t, category: updated.name }
            : t
        )
      );
    }
  };

  const handleDeleteCategory = (cat: CategoryItem) => {
    const fallback = getFallbackCategory(cat.type);
    setCategories((prev) => prev.filter((c) => c.id !== cat.id));
    setTransactions((prev) =>
      prev.map((t) =>
        t.type === cat.type && t.category === cat.name ? { ...t, category: fallback } : t
      )
    );
  };

  const handleUpdateBudget = (amount: number) => {
    setBudgetConfig((prev) => ({ ...prev, monthlyBudget: Math.max(0, Math.round(amount || 0)) }));
  };

  const handleResetBudget = () => {
    // Chỉ đặt lại mốc tính ngân sách từ hôm nay — KHÔNG xóa lịch sử giao dịch cũ
    setBudgetConfig((prev) => ({
      ...prev,
      budgetStartDate: todayISO(),
      budgetResetAt: Date.now(),
    }));
  };

  return (
    <div className="mx-auto flex h-[100dvh] max-w-lg flex-col bg-slate-900 text-slate-100">
      <main className="min-h-0 flex-1 pb-[60px]">
        {tab === 'home' && (
          <HomeScreen
            balance={balance}
            monthIncome={monthIncome}
            monthExpense={monthExpense}
            budgetSpent={budgetSpent}
            budgetConfig={budgetConfig}
            categories={categories}
            transactions={transactions}
            onAdd={(txn) => setTransactions((prev) => [txn, ...prev])}
            onUpdate={(updated) =>
              setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
            }
            onDelete={(id) => setTransactions((prev) => prev.filter((t) => t.id !== id))}
            onUpdateBudget={handleUpdateBudget}
            onResetBudget={handleResetBudget}
            onGoSettings={() => setTab('settings')}
            autoFocusChat={autoFocusChat}
            onChatAutoFocused={() => {
              setAutoFocusChat(false);
              if (typeof window !== 'undefined' && window.location.search.includes('action=chat')) {
                const url = new URL(window.location.href);
                url.searchParams.delete('action');
                window.history.replaceState({}, '', url.pathname + url.search + url.hash);
              }
            }}
            autoStartVoice={autoStartVoice}
            onVoiceAutoStarted={() => {
              setAutoStartVoice(false);
              if (
                typeof window !== 'undefined' &&
                (window.location.search.includes('voice=1') ||
                  window.location.search.includes('action=voice'))
              ) {
                const url = new URL(window.location.href);
                url.searchParams.delete('voice');
                url.searchParams.delete('action');
                window.history.replaceState({}, '', url.pathname + url.search + url.hash);
              }
            }}
          />
        )}
        {tab === 'history' && (
          <HistoryScreen
            transactions={transactions}
            categories={categories}
            onUpdate={(updated) =>
              setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
            }
            onDelete={(id) => setTransactions((prev) => prev.filter((t) => t.id !== id))}
          />
        )}
        {tab === 'stats' && (
          <StatsScreen
            transactions={transactions}
            categories={categories}
            onUpdate={(updated) =>
              setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
            }
            onDelete={(id) => setTransactions((prev) => prev.filter((t) => t.id !== id))}
          />
        )}
        {tab === 'settings' && (
          <SettingsScreen
            transactions={transactions}
            categories={categories}
            budgetConfig={budgetConfig}
            budgetSpent={budgetSpent}
            onImport={(newTxns) => setTransactions((prev) => [...newTxns, ...prev])}
            onReplaceAll={(imported) => setTransactions(imported)}
            onClearCSV={() => setTransactions((prev) => prev.filter((t) => t.source !== 'csv'))}
            onAddCategory={handleAddCategory}
            onUpdateCategory={handleUpdateCategory}
            onDeleteCategory={handleDeleteCategory}
            onUpdateBudget={handleUpdateBudget}
            onResetBudget={handleResetBudget}
            onApiKeyChange={() => {}}
          />
        )}
      </main>
      {tab !== 'home' && (
        <VoiceChatWidget
          categories={categories}
          transactions={transactions}
          onAdd={(txn) => setTransactions((prev) => [txn, ...prev])}
          onUpdate={(updated) =>
            setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
          }
          onDelete={(id) => setTransactions((prev) => prev.filter((t) => t.id !== id))}
        />
      )}
      <BottomNav active={tab} onChange={setTab} />
    </div>
  );
}

export default App;
