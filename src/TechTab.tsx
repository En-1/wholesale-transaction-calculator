/**
 * @file TechTab.tsx
 * @version 18.0.0
 * 
 * --- CHANGELOG ---
 * v18.0.0: Architecture Refactoring. Обновлены импорты для использования useAppStore вместо useDealStore.
 * v10.1.0: QA Fixes. Добавлено защитное программирование (Defensive Programming) в TechDataGrid для предотвращения крашей при переключении вкладок.
 * v10.0.0: Feature Update. Добавлена таблица Metal в интерфейс TechTab.
 * v9.2.5: QA Fixes. Ultimate Performance Hotfix для тех. вкладки (отложенный рендер, мемоизация строк TechRow, удаление слушателей Zustand из ячеек).
 * -----------------
 */
import { memo, useMemo, useState, useEffect, type FormEvent } from 'react';
import {
  TabGroup,
  TabList,
  Tab,
  TabPanels,
  TabPanel,
} from '@headlessui/react';
import { toast } from 'sonner';
import {
  Icons,
  TECH_PASSWORD,
  type TechTableId,
  useApiStore,
  useAppStore,
} from './shared';

// ==========================================
// TECH TAB — AUTH + RAW GRID EDITOR
// ==========================================

const TABLE_TABS: { id: TechTableId; label: string }[] = [
  { id: 'export', label: 'Export' },
  { id: 'terms', label: 'Terms' },
  { id: 'scoring', label: 'Scoring' },
  { id: 'const', label: 'Const' },
  { id: 'metal', label: 'Metal' },
];

function selectRawMatrix(
  table: TechTableId,
): (s: ReturnType<typeof useApiStore.getState>) => string[][] {
  return (s) =>
    table === 'export'
      ? s.export.raw
      : table === 'terms'
        ? s.terms.raw
        : table === 'scoring'
          ? s.scoring.raw
          : table === 'metal'
            ? s.metal.raw
            : s.const.raw;
}

// --- Editable Cell for Tech Grid (Performance Fix) ---
const EditableTechCell = memo(({ table, r, c, initialValue }: { table: TechTableId, r: number, c: number, initialValue: string }) => {
  const [val, setVal] = useState(initialValue);

  // Sync with external changes (if any)
  useEffect(() => { 
    setVal(initialValue); 
  }, [initialValue]);

  const commit = () => {
    if (val !== initialValue) {
      // ИСПОЛЬЗУЕМ getState() ВМЕСТО ХУКА, чтобы не плодить 5500 слушателей
      useApiStore.getState().updateTechCell(table, r, c, val);
    }
  };

  return (
    <input
      aria-label={`Ячейка ${table} строка ${r + 1} столбец ${c + 1}`}
      className="min-w-[120px] w-full h-full bg-transparent px-3 py-1.5 font-mono text-[11px] outline-none focus:bg-indigo-50 focus:ring-2 focus:ring-inset focus:ring-indigo-500 transition-colors"
      value={val}
      onChange={(e) => setVal(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur(); // Triggers onBlur
        }
      }}
    />
  );
});

// --- Memoized Row for Tech Grid (Performance Fix) ---
const TechRow = memo(({ table, r, rowData }: { table: TechTableId, r: number, rowData: string[] }) => {
  return (
    <tr className="hover:bg-slate-50 group">
      <td className="border-b border-r border-slate-100 px-2 py-1 text-center font-mono text-[10px] text-slate-400 bg-slate-50 group-hover:bg-slate-100">
        {r + 1}
      </td>
      {rowData.map((val, c) => (
        <td key={c} className="border-b border-r border-slate-100 p-0">
          <EditableTechCell table={table} r={r} c={c} initialValue={val} />
        </td>
      ))}
    </tr>
  );
}, (prev, next) => {
  // Глубокое сравнение значений, чтобы игнорировать новые ссылки на массивы
  if (prev.rowData.length !== next.rowData.length) return false;
  for (let i = 0; i < prev.rowData.length; i++) {
    if (prev.rowData[i] !== next.rowData[i]) return false;
  }
  return true;
});

interface TechDataGridProps {
  table: TechTableId;
}

function TechDataGrid({ table }: TechDataGridProps) {
  const raw = useApiStore(selectRawMatrix(table));
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    setIsReady(false);
    const timer = setTimeout(() => setIsReady(true), 10);
    return () => clearTimeout(timer);
  }, [table]);

  // ЗАЩИТА ОТ КРАША: Строгая проверка типов, чтобы избежать TypeError
  const maxCols = useMemo(() => {
    if (!raw || !Array.isArray(raw)) return 1;
    let m = 0;
    for (const row of raw) {
      if (Array.isArray(row)) {
        m = Math.max(m, row.length);
      }
    }
    return Math.max(m, 1);
  }, [raw]);

  if (!isReady) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white rounded-xl border border-slate-200 shadow-sm">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
          <span className="text-xs font-medium text-slate-400">Отрисовка таблицы...</span>
        </div>
      </div>
    );
  }

  // ЗАЩИТА ОТ КРАША: Гарантируем, что raw - это массив
  const safeRaw = Array.isArray(raw) ? raw : [];

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm flex-1 flex flex-col min-h-0">
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-xs whitespace-nowrap">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 shadow-sm">
            <tr>
              <th className="w-10 min-w-[2.5rem] border-b border-r border-slate-200 px-2 py-2 font-semibold text-slate-500 text-center">
                #
              </th>
              {Array.from({ length: maxCols }, (_, c) => (
                <th
                  key={c}
                  className="border-b border-r border-slate-200 px-3 py-2 font-semibold text-slate-600"
                >
                  {c + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-slate-800">
            {safeRaw.map((row, r) => {
              // ЗАЩИТА ОТ КРАША: Гарантируем, что строка - это массив
              const safeRow = Array.isArray(row) ? row : [];
              const paddedRow = Array.from({ length: maxCols }, (_, c) => safeRow[c] ?? '');
              return <TechRow key={r} table={table} r={r} rowData={paddedRow} />;
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export const TechTab = memo(function TechTab() {
  const isTechAuth = useAppStore((s) => s.isTechAuth);
  const setIsTechAuth = useAppStore((s) => s.setIsTechAuth);

  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (password !== TECH_PASSWORD) {
      setLocalError('Неверный пароль');
      toast.error('Неверный пароль');
      return;
    }
    setLocalError(null);
    useAppStore.setState({ isTechAuth: true });
    toast.success('Доступ к словарям открыт');
  };

  if (!isTechAuth) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm mt-10">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Icons.Lock className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-800">
              Техническая вкладка
            </h2>
            <p className="text-sm text-slate-500">Введите пароль</p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="tech-password"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              Пароль
            </label>
            <input
              id="tech-password"
              type="password"
              name="tech-password"
              autoComplete="off"
              autoFocus
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setLocalError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none ring-indigo-500 focus:border-indigo-500 focus:ring-1"
            />
            {localError ? (
              <p className="mt-2 text-sm font-medium text-rose-600">
                {localError}
              </p>
            ) : null}
          </div>
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            Войти
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-slate-50 overflow-hidden">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 flex flex-col h-full overflow-hidden">
        <TabGroup className="flex flex-col h-full">
          <div className="flex items-center justify-between p-3 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 px-3 text-slate-500 font-semibold text-sm">
                <Icons.Database className="w-5 h-5" /> База данных
              </div>
              <TabList className="flex gap-1">
                {TABLE_TABS.map((t) => (
                  <Tab
                    key={t.id}
                    className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 outline-none transition data-selected:bg-white data-selected:text-indigo-700 data-selected:shadow-sm data-selected:border data-selected:border-slate-200 border border-transparent hover:bg-slate-200/50"
                  >
                    {t.label}
                  </Tab>
                ))}
              </TabList>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsTechAuth(false);
                setPassword('');
                toast.message('Сессия тех-вкладки сброшена');
              }}
              className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-800 transition hover:bg-rose-100"
            >
              Выйти
            </button>
          </div>
          <TabPanels className="flex-1 overflow-hidden flex flex-col">
            {TABLE_TABS.map((t) => (
              <TabPanel key={t.id} className="flex-1 flex flex-col min-h-0">
                <TechDataGrid table={t.id} />
              </TabPanel>
            ))}
          </TabPanels>
        </TabGroup>
      </div>
    </div>
  );
});