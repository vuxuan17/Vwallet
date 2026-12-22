import { useRef, useState } from 'react';
import { Check, Download, FileUp, KeyRound, Loader2, Trash2, TriangleAlert } from 'lucide-react';
import { parseRollyCSV, rowsToTransactions, transactionsToCSV, exportBackupJSON, importBackupJSON, downloadFile, type CSVRow } from '../lib/csv';
import { loadApiKey, saveApiKey } from '../lib/storage';
import { todayISO, type Transaction } from '../lib/types';

interface SettingsScreenProps {
  transactions: Transaction[];
  onImport: (txns: Transaction[]) => void;
  onReplaceAll: (txns: Transaction[]) => void;
  onApiKeyChange: (key: string) => void;
}

export default function SettingsScreen({ transactions, onImport, onReplaceAll, onApiKeyChange }: SettingsScreenProps) {
  const [apiKey, setApiKey] = useState<string>(loadApiKey());
  const [keySaved, setKeySaved] = useState(false);
  const [preview, setPreview] = useState<CSVRow[] | null>(null);
  const [previewInfo, setPreviewInfo] = useState<string>('');
  const [notice, setNotice] = useState<string>('');
  const csvInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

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

  const handleCSVFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result);
        const { rows, detectedColumns } = parseRollyCSV(text);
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
            (missing.length ? ` Cảnh báo: không tìm thấy cột ${missing.join(', ')} — hãy kiểm tra kỹ bản xem trước.` : '')
        );
        setPreview(rows.slice(0, 50));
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

  return (
    <div className="h-full overflow-y-auto px-4 py-5 pb-24">
      <h1 className="text-xl font-bold text-slate-50">Cài đặt</h1>

      <section className="mt-5 rounded-2xl border border-slate-700/60 bg-slate-800/60 p-4">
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
          {notice}
        </div>
      )}

      <p className="mt-6 text-center text-[11px] text-slate-600">
        Vi Ví · Dữ liệu được lưu ngay trên máy của bạn
      </p>
    </div>
  );
}
