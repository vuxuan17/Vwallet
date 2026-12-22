import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileUp,
  KeyRound,
  Pencil,
  Plus,
  RotateCcw,
  Tags,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import {
  downloadFile,
  exportBackupJSON,
  importBackupJSON,
  parseRollyCSV,
  rowsToTransactions,
  transactionsToCSV,
  type CSVRow,
} from '../lib/csv';
import { loadApiKey, saveApiKey } from '../lib/storage';
import {
  CATEGORY_COLOR_OPTIONS,
  CATEGORY_EMOJI_OPTIONS,
  formatShortDate,
  formatVND,
  getFallbackCategory,
  stripDiacritics,
  todayISO,
  uid,
  type BudgetConfig,
  type CategoryItem,
  type Transaction,
  type TransactionType,
} from '../lib/types';

interface SettingsScreenProps {
  transactions: Transaction[];
  categories: CategoryItem[];
  budgetConfig: BudgetConfig;
  budgetSpent: number;
  onImport: (txns: Transaction[]) => void;
  onReplaceAll: (txns: Transaction[]) => void;
  onClearCSV: () => void;
  onAddCategory: (cat: CategoryItem) => void;
  onUpdateCategory: (oldCat: CategoryItem, updated: CategoryItem) => void;
  onDeleteCategory: (cat: CategoryItem) => void;
  onUpdateBudget: (amount: number) => void;
  onResetBudget: () => void;
  onApiKeyChange: (key: string) => void;
}

const BUDGET_PRESETS = [2_000_000, 3_000_000, 5_000_000, 10_000_000, 15_000_000];

export default function SettingsScreen({
  transactions,
  categories,
  budgetConfig,
  budgetSpent,
  onImport,
  onReplaceAll,
  onClearCSV,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onUpdateBudget,
  onResetBudget,
  onApiKeyChange,
}: SettingsScreenProps) {
  const [apiKey, setApiKey] = useState<string>(loadApiKey());
  const [keySaved, setKeySaved] = useState(false);

  // Ngân sách tháng
  const [budgetInput, setBudgetInput] = useState<string>(
    budgetConfig.monthlyBudget > 0 ? String(budgetConfig.monthlyBudget) : ''
  );
  const [budgetSaved, setBudgetSaved] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  useEffect(() => {
    setBudgetInput(budgetConfig.monthlyBudget > 0 ? String(budgetConfig.monthlyBudget) : '');
  }, [budgetConfig.monthlyBudget]);

  // Quản lý danh mục
  const [catTab, setCatTab] = useState<TransactionType>('expense');
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryItem | null>(null);
  const [catFormName, setCatFormName] = useState('');
  const [catFormType, setCatFormType] = useState<TransactionType>('expense');
  const [catFormIcon, setCatFormIcon] = useState('📌');
  const [catFormColor, setCatFormColor] = useState('#34d399');
  const [catFormDesc, setCatFormDesc] = useState('');
  const [catFormError, setCatFormError] = useState('');
  const [deletingCat, setDeletingCat] = useState<CategoryItem | null>(null);

  // CSV & JSON
  const [preview, setPreview] = useState<CSVRow[] | null>(null);
  const [previewInfo, setPreviewInfo] = useState<string>('');
  const [notice, setNotice] = useState<string>('');
  const [showClearCSVConfirm, setShowClearCSVConfirm] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const csvCount = useMemo(
    () => transactions.filter((t) => t.source === 'csv').length,
    [transactions]
  );

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );
  const incomeCategories = useMemo(
    () => categories.filter((c) => c.type === 'income'),
    [categories]
  );
  const activeCategories = catTab === 'expense' ? expenseCategories : incomeCategories;

  const usageCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of transactions) {
      const key = `${t.type}::${t.category}`;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [transactions]);

  const handleSaveKey = () => {
    const trimmed = apiKey.trim();
    saveApiKey(trimmed);
    onApiKeyChange(trimmed);
    setApiKey(trimmed);
    setKeySaved(true);
    setTimeout(() => setKeySaved(false), 2000);
  };

  const handleClearKey = () => {
    saveApiKey('');
    onApiKeyChange('');
    setApiKey('');
  };

  const handleSaveBudget = () => {
    const amount = Math.max(0, Math.round(Number(budgetInput) || 0));
    onUpdateBudget(amount);
    setBudgetSaved(true);
    setTimeout(() => setBudgetSaved(false), 2000);
  };

  const openAddCategory = () => {
    setEditingCat(null);
    setCatFormType(catTab);
    setCatFormName('');
    setCatFormIcon(catTab === 'income' ? '💵' : '📌');
    setCatFormColor(catTab === 'income' ? '#10b981' : '#38bdf8');
    setCatFormDesc('');
    setCatFormError('');
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: CategoryItem) => {
    setEditingCat(cat);
    setCatFormType(cat.type);
    setCatFormName(cat.name);
    setCatFormIcon(cat.icon);
    setCatFormColor(cat.color);
    setCatFormDesc(cat.description ?? '');
    setCatFormError('');
    setCatModalOpen(true);
  };

  const handleSaveCategory = () => {
    const trimmedName = catFormName.trim();
    if (!trimmedName) {
      setCatFormError('Vui lòng nhập tên danh mục.');
      return;
    }

    const norm = stripDiacritics(trimmedName);
    const duplicate = categories.find(
      (c) =>
        c.type === catFormType &&
        c.id !== editingCat?.id &&
        stripDiacritics(c.name) === norm
    );
    if (duplicate) {
      setCatFormError(`Danh mục "${duplicate.name}" đã tồn tại trong nhóm này.`);
      return;
    }

    const icon = catFormIcon.trim() || (catFormType === 'income' ? '💵' : '📦');

    if (editingCat) {
      onUpdateCategory(editingCat, {
        ...editingCat,
        name: editingCat.isFallback ? editingCat.name : trimmedName,
        icon,
        color: catFormColor,
        description: catFormDesc.trim(),
      });
      setNotice(`Đã cập nhật danh mục "${editingCat.isFallback ? editingCat.name : trimmedName}".`);
    } else {
      const created: CategoryItem = {
        id: `cat-${uid()}`,
        name: trimmedName,
        type: catFormType,
        icon,
        color: catFormColor,
        description: catFormDesc.trim(),
        isDefault: false,
      };
      onAddCategory(created);
      setCatTab(catFormType);
      setNotice(`Đã thêm danh mục "${trimmedName}".`);
    }
    setCatModalOpen(false);
  };

  const handleConfirmDeleteCategory = () => {
    if (!deletingCat) return;
    const count = usageCountMap.get(`${deletingCat.type}::${deletingCat.name}`) ?? 0;
    const fallbackName = getFallbackCategory(deletingCat.type);
    onDeleteCategory(deletingCat);
    setNotice(
      count > 0
        ? `Đã xóa "${deletingCat.name}" và chuyển ${count} giao dịch về "${fallbackName}".`
        : `Đã xóa danh mục "${deletingCat.name}".`
    );
    setDeletingCat(null);
  };

  const handleCSVFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result);
        const { rows, detectedColumns } = parseRollyCSV(text, categories);
        console.log('PREVIEW CSV:', rows.slice(0, 3));
        if (rows.length === 0) {
          setPreviewInfo('Không đọc được dòng dữ liệu hợp lệ nào (cần cột Ngày và Số tiền).');
          setPreview([]);
          return;
        }
        const missing: string[] = [];
        if (!detectedColumns.date) missing.push('Ngày');
        if (!detectedColumns.amount) missing.push('Số tiền');
        setPreviewInfo(
          `Đọc được ${rows.length} giao dịch.` +
            (missing.length
              ? ` Cảnh báo: không tìm thấy cột ${missing.join(', ')} — hãy kiểm tra kỹ bản xem trước.`
              : '')
        );
        setPreview(rows);
      } catch {
        setPreviewInfo('Không đọc được file CSV. Hãy chắc chắn file mã hóa UTF-8.');
        setPreview([]);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const confirmImport = () => {
    if (!preview) return;
    const newTxns = rowsToTransactions(preview, transactions);
    onImport(newTxns);
    setNotice(`Đã nhập ${newTxns.length} giao dịch mới (bỏ qua ${preview.length - newTxns.length} giao dịch trùng).`);
    setPreview(null);
    setPreviewInfo('');
  };

  const handleJSONFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = importBackupJSON(String(reader.result));
        if (imported.length === 0) {
          setNotice('File sao lưu không chứa giao dịch hợp lệ nào.');
          return;
        }
        onReplaceAll(imported);
        setNotice(`Đã khôi phục ${imported.length} giao dịch từ file sao lưu.`);
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'File sao lưu không hợp lệ.');
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const dateStamp = todayISO();
  const deletingCount = deletingCat
    ? usageCountMap.get(`${deletingCat.type}::${deletingCat.name}`) ?? 0
    : 0;

  return (
    <div className="h-full overflow-y-auto px-4 py-5 pb-24">
      <h1 className="text-xl font-bold text-slate-50">Cài đặt</h1>

      {/* Mục Ngân sách chi tiêu tháng */}
      <section className="mt-5 rounded-2xl border border-slate-700/60 bg-slate-800/60 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet size={17} className="text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">Ngân sách chi tiêu tháng</h2>
          </div>
          {budgetConfig.budgetStartDate && (
            <span className="rounded bg-slate-700 px-2 py-0.5 text-[10px] font-medium text-slate-300">
              Từ {formatShortDate(budgetConfig.budgetStartDate)}
            </span>
          )}
        </div>
        <p className="mb-3 text-xs leading-relaxed text-slate-400">
          Đã chi trong chu kỳ hiện tại:{' '}
          <span className="font-semibold text-slate-200">{formatVND(budgetSpent)}</span>
          {budgetConfig.monthlyBudget > 0 && (
            <>
              {' / '}
              <span className="font-semibold text-emerald-300">{formatVND(budgetConfig.monthlyBudget)}</span>
            </>
          )}
        </p>
        <input
          type="number"
          inputMode="numeric"
          value={budgetInput}
          onChange={(e) => setBudgetInput(e.target.value)}
          placeholder="Nhập hạn mức (VD: 3000000)"
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-semibold text-slate-100 placeholder:text-slate-500 outline-none focus:border-emerald-500"
        />
        <p className="mt-1 text-[11px] text-slate-500">
          {Number(budgetInput) > 0 ? formatVND(Number(budgetInput)) : 'Nhập 0 hoặc để trống để tắt hạn mức'}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {BUDGET_PRESETS.map((preset) => (
            <button
              key={preset}
              onClick={() => setBudgetInput(String(preset))}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                Number(budgetInput) === preset
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500'
                  : 'bg-slate-700/70 text-slate-300 hover:bg-slate-600'
              }`}
            >
              {preset / 1_000_000}tr
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <button
            onClick={handleSaveBudget}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition active:scale-[0.98] ${
              budgetSaved ? 'bg-emerald-600 text-white' : 'bg-emerald-500 text-white hover:bg-emerald-400'
            }`}
          >
            {budgetSaved ? <Check size={16} /> : null}
            {budgetSaved ? 'Đã lưu' : 'Lưu ngân sách'}
          </button>
          <button
            onClick={() => setShowResetConfirm(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-3.5 py-2.5 text-sm font-semibold text-amber-300 transition hover:bg-amber-500/25"
          >
            <RotateCcw size={15} /> Reset
          </button>
        </div>
      </section>

      {/* Mục Quản lý danh mục */}
      <section className="mt-4 rounded-2xl border border-slate-700/60 bg-slate-800/60 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Tags size={17} className="text-violet-400" />
            <h2 className="text-sm font-semibold text-slate-100">Quản lý danh mục</h2>
          </div>
          <button
            onClick={openAddCategory}
            className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white transition active:scale-95 hover:bg-emerald-400"
          >
            <Plus size={14} /> Thêm mới
          </button>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900 p-1">
          <button
            onClick={() => setCatTab('expense')}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              catTab === 'expense' ? 'bg-rose-500 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Chi tiêu ({expenseCategories.length})
          </button>
          <button
            onClick={() => setCatTab('income')}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              catTab === 'income' ? 'bg-emerald-500 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Thu nhập ({incomeCategories.length})
          </button>
        </div>

        <div className="max-h-80 space-y-1.5 overflow-y-auto pr-0.5">
          {activeCategories.map((cat) => {
            const count = usageCountMap.get(`${cat.type}::${cat.name}`) ?? 0;
            return (
              <div
                key={cat.id}
                className="flex items-center gap-2.5 rounded-xl bg-slate-900/80 px-3 py-2"
              >
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-base"
                  style={{ backgroundColor: `${cat.color}28` }}
                >
                  {cat.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <p className="truncate text-xs font-semibold text-slate-100">{cat.name}</p>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    {count > 0 ? `${count} giao dịch` : 'Chưa có giao dịch'}
                    {cat.isFallback ? ' · Mặc định' : ''}
                  </p>
                </div>
                <button
                  onClick={() => openEditCategory(cat)}
                  className="rounded-lg bg-slate-800 p-1.5 text-slate-300 transition hover:bg-slate-700 hover:text-white"
                  title="Sửa danh mục"
                >
                  <Pencil size={13} />
                </button>
                {!cat.isFallback && (
                  <button
                    onClick={() => setDeletingCat(cat)}
                    className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400 transition hover:bg-rose-500/25"
                    title="Xóa danh mục"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500">
          Thay đổi sẽ tự động đồng bộ với Gemini AI, Smart Parser, modal Sửa nhanh, Lịch sử và Thống kê.
        </p>
      </section>

      {/* Giữ nguyên mục Gemini API Key */}
      <section className="mt-4 rounded-2xl border border-slate-700/60 bg-slate-800/60 p-4">
        <div className="mb-3 flex items-center gap-2">
          <KeyRound size={17} className="text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-100">Gemini API Key</h2>
        </div>
        <p className="mb-3 text-xs leading-relaxed text-slate-400">
          Có API Key thì giao dịch được phân tích bằng AI Gemini. Không có thì dùng bộ Smart Parser (phân tích ngay trên máy).
        </p>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="Dán API Key của bạn vào đây"
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-emerald-500"
        />
        <div className="mt-3 flex gap-2">
          <button
            onClick={handleSaveKey}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition active:scale-[0.98] ${
              keySaved ? 'bg-emerald-600 text-white' : 'bg-emerald-500 text-white hover:bg-emerald-400'
            }`}
          >
            {keySaved ? <Check size={16} /> : null}
            {keySaved ? 'Đã lưu' : 'Lưu API Key'}
          </button>
          {apiKey && (
            <button
              onClick={handleClearKey}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-600"
            >
              <Trash2 size={15} /> Xóa
            </button>
          )}
        </div>
      </section>

      {/* Giữ nguyên mục Nhập dữ liệu từ Rolly */}
      <section className="mt-4 rounded-2xl border border-slate-700/60 bg-slate-800/60 p-4">
        <div className="mb-3 flex items-center gap-2">
          <FileUp size={17} className="text-sky-400" />
          <h2 className="text-sm font-semibold text-slate-100">Nhập dữ liệu từ Rolly</h2>
        </div>
        <p className="mb-3 text-xs leading-relaxed text-slate-400">
          Chọn file CSV xuất từ ứng dụng Rolly. App sẽ tự nhận diện cột Ngày, Số tiền, Danh mục, Ghi chú, Loại và chặn các dòng trùng lặp.
        </p>
        <input ref={csvInputRef} type="file" accept=".csv,text/csv" onChange={handleCSVFile} className="hidden" />
        <button
          onClick={() => csvInputRef.current?.click()}
          className="w-full rounded-xl bg-sky-500 py-2.5 text-sm font-semibold text-white transition active:scale-[0.98] hover:bg-sky-400"
        >
          Chọn file CSV (Rolly)
        </button>
        {csvCount > 0 && (
          <button
            onClick={() => setShowClearCSVConfirm(true)}
            className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 py-2.5 text-sm font-semibold text-rose-400 transition active:scale-[0.98] hover:bg-rose-500/25"
          >
            <Trash2 size={15} /> Xóa {csvCount} giao dịch đã nhập từ CSV
          </button>
        )}

        {preview && (
          <div className="mt-4 rounded-xl border border-slate-700 bg-slate-900 p-3">
            <p className="text-xs font-medium text-slate-300">{previewInfo || 'Bản xem trước:'}</p>
            {preview.length > 0 && (
              <div className="mt-2 space-y-1.5">
                {preview.slice(0, 5).map((row, i) => (
                  <div key={i} className="rounded-lg bg-slate-800/80 px-2.5 py-2 text-[11px] leading-relaxed text-slate-300">
                    <span className={row.type === 'income' ? 'text-emerald-400' : 'text-rose-400'}>
                      {row.type === 'income' ? 'Thu' : 'Chi'} · {row.category}
                    </span>
                    {' — '}
                    <span className="font-semibold text-slate-100">{row.amount.toLocaleString('vi-VN')}đ</span>
                    {' · '}
                    {row.date}
                    <p className="truncate text-slate-400">{row.note}</p>
                  </div>
                ))}
              </div>
            )}
            {preview.length > 5 && (
              <p className="mt-2 text-[11px] text-slate-500">...và {preview.length - 5} dòng khác.</p>
            )}
            {preview.length > 0 && (
              <div className="mt-3 flex gap-2">
                <button
                  onClick={confirmImport}
                  className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-white transition active:scale-[0.98] hover:bg-emerald-400"
                >
                  Xác nhận nhập vào ví
                </button>
                <button
                  onClick={() => setPreview(null)}
                  className="rounded-xl bg-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-600"
                >
                  Hủy
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Giữ nguyên mục Sao lưu & Khôi phục */}
      <section className="mt-4 rounded-2xl border border-slate-700/60 bg-slate-800/60 p-4">
        <div className="mb-3 flex items-center gap-2">
          <Download size={17} className="text-amber-400" />
          <h2 className="text-sm font-semibold text-slate-100">Sao lưu &amp; Khôi phục</h2>
        </div>
        <p className="mb-3 text-xs leading-relaxed text-slate-400">
          Xuất toàn bộ {transactions.length} giao dịch ra file để lưu trữ hoặc chuyển máy.
        </p>
        <div className="space-y-2">
          <button
            onClick={() => downloadFile(`vi-vi-sao-luu-${dateStamp}.json`, exportBackupJSON(transactions), 'application/json')}
            disabled={transactions.length === 0}
            className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-white transition active:scale-[0.98] disabled:opacity-40 enabled:hover:bg-amber-400"
          >
            Xuất sao lưu (JSON)
          </button>
          <button
            onClick={() => downloadFile(`vi-vi-giao-dich-${dateStamp}.csv`, transactionsToCSV(transactions), 'text/csv;charset=utf-8')}
            disabled={transactions.length === 0}
            className="w-full rounded-xl border border-slate-600 py-2.5 text-sm font-semibold text-slate-200 transition active:scale-[0.98] disabled:opacity-40 enabled:hover:bg-slate-700"
          >
            Xuất dữ liệu (CSV)
          </button>
          <input ref={jsonInputRef} type="file" accept=".json,application/json" onChange={handleJSONFile} className="hidden" />
          <button
            onClick={() => jsonInputRef.current?.click()}
            className="w-full rounded-xl border border-slate-600 py-2.5 text-sm font-semibold text-slate-200 transition active:scale-[0.98] enabled:hover:bg-slate-700"
          >
            Khôi phục từ file JSON
          </button>
        </div>
      </section>

      {notice && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-xs text-emerald-300">
          <Check size={14} className="mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <p className="mt-6 text-center text-[11px] text-slate-600">
        Vi Ví · Dữ liệu được lưu ngay trên máy của bạn
      </p>

      {/* Modal thêm / sửa danh mục */}
      {catModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
          onClick={() => setCatModalOpen(false)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border-t border-slate-700 bg-slate-900 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-100">
                {editingCat ? 'Sửa danh mục' : 'Thêm danh mục mới'}
              </h3>
              <button
                onClick={() => setCatModalOpen(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              {!editingCat && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">Loại danh mục</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setCatFormType('expense')}
                      className={`rounded-xl py-2 text-sm font-semibold transition ${
                        catFormType === 'expense' ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Chi tiêu
                    </button>
                    <button
                      onClick={() => setCatFormType('income')}
                      className={`rounded-xl py-2 text-sm font-semibold transition ${
                        catFormType === 'income' ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Thu nhập
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">Tên danh mục</label>
                <input
                  type="text"
                  value={catFormName}
                  onChange={(e) => {
                    setCatFormName(e.target.value);
                    setCatFormError('');
                  }}
                  disabled={Boolean(editingCat?.isFallback)}
                  placeholder="Ví dụ: Cà phê, Thể thao..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm text-slate-100 outline-none focus:border-emerald-500 disabled:opacity-60"
                />
                {catFormError && (
                  <p className="mt-1 text-xs text-rose-400">{catFormError}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-400">
                  <span>Icon / Emoji</span>
                  <input
                    type="text"
                    value={catFormIcon}
                    onChange={(e) => setCatFormIcon(e.target.value.slice(0, 4))}
                    className="w-16 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-center text-sm outline-none focus:border-emerald-500"
                    placeholder="📌"
                  />
                </label>
                <div className="grid max-h-28 grid-cols-8 gap-1.5 overflow-y-auto rounded-xl bg-slate-800/70 p-2">
                  {CATEGORY_EMOJI_OPTIONS.map((emoji, idx) => (
                    <button
                      key={`${emoji}-${idx}`}
                      onClick={() => setCatFormIcon(emoji)}
                      className={`flex h-8 w-full items-center justify-center rounded-lg text-base transition ${
                        catFormIcon === emoji
                          ? 'bg-emerald-500/25 ring-1 ring-emerald-400'
                          : 'hover:bg-slate-700'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-400">
                  <span>Màu sắc</span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
                    <span className="h-4 w-4 rounded-full border border-slate-600" style={{ backgroundColor: catFormColor }} />
                    Tùy chọn
                    <input
                      type="color"
                      value={catFormColor}
                      onChange={(e) => setCatFormColor(e.target.value)}
                      className="sr-only"
                    />
                  </label>
                </label>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_COLOR_OPTIONS.map((color) => (
                    <button
                      key={color}
                      onClick={() => setCatFormColor(color)}
                      className={`h-7 w-7 rounded-full transition ${
                        catFormColor === color ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">
                  Từ khóa gợi ý cho AI (không bắt buộc)
                </label>
                <input
                  type="text"
                  value={catFormDesc}
                  onChange={(e) => setCatFormDesc(e.target.value)}
                  placeholder="VD: hạt mèo, cát vệ sinh, tắm tỉa..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center gap-2 rounded-xl bg-slate-800/80 px-3 py-2.5">
                <span
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-base"
                  style={{ backgroundColor: `${catFormColor}28` }}
                >
                  {catFormIcon || '📌'}
                </span>
                <span className="text-sm font-semibold" style={{ color: catFormColor }}>
                  {catFormName.trim() || 'Xem trước danh mục'}
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setCatModalOpen(false)}
                  className="flex-1 rounded-xl bg-slate-800 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-700"
                >
                  Hủy
                </button>
                <button
                  onClick={handleSaveCategory}
                  className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-white transition active:scale-[0.98] hover:bg-emerald-400"
                >
                  {editingCat ? 'Lưu thay đổi' : 'Thêm danh mục'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Xác nhận xóa danh mục */}
      {deletingCat && (
        <ConfirmModal
          title={`Xóa danh mục "${deletingCat.name}"?`}
          description={
            deletingCount > 0
              ? `Hiện có ${deletingCount} giao dịch thuộc danh mục này. Khi xóa, các giao dịch đó sẽ tự động chuyển về "${getFallbackCategory(deletingCat.type)}" để không mất dữ liệu.`
              : 'Danh mục này chưa có giao dịch nào và sẽ bị xóa khỏi danh sách.'
          }
          confirmLabel="Xóa danh mục"
          cancelLabel="Hủy"
          tone="danger"
          onCancel={() => setDeletingCat(null)}
          onConfirm={handleConfirmDeleteCategory}
        />
      )}

      {/* Xác nhận Reset tháng mới */}
      {showResetConfirm && (
        <ConfirmModal
          title="Reset tháng mới?"
          description="Bộ đếm 'Đã chi trong chu kỳ ngân sách' sẽ được đặt lại về 0đ kể từ hôm nay. Toàn bộ giao dịch cũ trong tab Lịch sử và Thống kê vẫn được giữ nguyên, không bị xóa."
          confirmLabel="Reset ngay"
          cancelLabel="Hủy"
          tone="warning"
          onCancel={() => setShowResetConfirm(false)}
          onConfirm={() => {
            onResetBudget();
            setNotice('Đã reset chu kỳ ngân sách về 0đ kể từ hôm nay (giữ nguyên toàn bộ lịch sử cũ).');
            setShowResetConfirm(false);
          }}
        />
      )}

      {/* Xác nhận xóa giao dịch từ CSV */}
      {showClearCSVConfirm && (
        <ConfirmModal
          title={`Xóa ${csvCount} giao dịch từ CSV?`}
          description="Toàn bộ giao dịch có nguồn từ file CSV sẽ bị xóa. Các giao dịch nhập bằng AI Gemini, Smart Parser hoặc khôi phục từ JSON vẫn được giữ nguyên."
          confirmLabel="Xóa tất cả CSV"
          cancelLabel="Hủy"
          tone="danger"
          onCancel={() => setShowClearCSVConfirm(false)}
          onConfirm={() => {
            const removed = csvCount;
            onClearCSV();
            setNotice(`Đã xóa ${removed} giao dịch nhập từ file CSV.`);
            setShowClearCSVConfirm(false);
          }}
        />
      )}
    </div>
  );
}
