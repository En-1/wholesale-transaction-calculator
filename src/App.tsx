/**
 * @file App.tsx
 * @version 20.0.0
 * 
 * --- CHANGELOG ---
 * v20.0.0: Feature Update. Добавлена вкладка "Агентский" (AgencyTab) в AppHeader и TabPanel.
 * v19.0.0: Feature Update. Добавлена вкладка "Подряд" (ContractTab) в AppHeader и TabPanel.
 * v18.0.0: Architecture Refactoring. Обновлены импорты для использования useAppStore и useWholesaleStore вместо useDealStore.
 * -----------------
 */
import { useEffect } from 'react';
import { Toaster } from 'sonner';
import {
  Icons,
  useApiStore,
  useAppStore,
  GlobalConfirmProvider,
  TECH_PASSWORD,
  fetchAllSheets,
} from './shared';
import { WholesaleTab } from './WholesaleTab';
import { ContractTab } from './ContractTab';
import { AgencyTab } from './AgencyTab';
import { TechTab } from './TechTab';

// ==========================================
// 1. LAYOUT SUBCOMPONENTS (SELECTORS)
// ==========================================

function AppHeader() {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const isTechAuth = useAppStore((s) => s.isTechAuth);

return (
    <div className="sticky top-0 z-50 w-full flex-shrink-0 bg-slate-200/70 backdrop-blur-md border-b border-slate-200 shadow-sm">
      <nav className="px-4 lg:px-6 py-1.5 flex items-center justify-between overflow-x-auto">
        
        <div className="flex items-center bg-slate-200/50 p-0.5 rounded-lg border border-slate-300/30">
          <button 
            onClick={() => setActiveTab('wholesale')} 
            className={`px-5 py-1.5 text-[14px] font-bold rounded-md transition-all duration-200 ${
              activeTab === 'wholesale' 
                ? 'bg-white text-slate-900 shadow-sm border border-slate-200/60' 
                : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'
            }`}
          >
             Калькулятор ДКП
          </button>

          <button 
            onClick={() => setActiveTab('contract')} 
            className={`ml-1 px-5 py-1.5 text-[14px] font-bold rounded-md transition-all duration-200 ${
              activeTab === 'contract' 
                ? 'bg-white text-slate-900 shadow-sm border border-slate-200/60' 
                : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'
            }`}
          >
             Подряд
          </button>

          <button 
            onClick={() => setActiveTab('agency')} 
            className={`ml-1 px-5 py-1.5 text-[14px] font-bold rounded-md transition-all duration-200 ${
              activeTab === 'agency' 
                ? 'bg-white text-slate-900 shadow-sm border border-slate-200/60' 
                : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'
            }`}
          >
             Агентский
          </button>
          
          {isTechAuth && (
            <button 
              onClick={() => setActiveTab('tech')} 
              className={`ml-1 px-5 py-1.5 text-[14px] font-bold rounded-md transition-all duration-200 flex items-center gap-1.5 ${
                  activeTab === 'tech' 
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/60' 
                  : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'
              }`}
            >
              Справочники <Icons.Database className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center border-l border-slate-200 ml-3 pl-3">
          <button 
            onClick={() => {
              if (isTechAuth) {
                setActiveTab('tech');
              } else {
                const password = window.prompt("Введите пароль для доступа к технической вкладке:");
                if (password === TECH_PASSWORD) {
                  useAppStore.setState({ isTechAuth: true, activeTab: 'tech' });
                } else if (password !== null) {
                  // eslint-disable-next-line no-restricted-globals -- Фаза 5: tech-auth-persisted-two-paths (заменить на GlobalConfirm/форму)
                  alert("Неверный пароль");
                }
              }
            }} 
            className="p-1.5 text-slate-400 hover:text-slate-800 transition-colors rounded-md hover:bg-slate-100" 
            title="Доступ к технической вкладке"
          >
            <Icons.Lock className="w-4 h-4" />
          </button>
        </div>
      </nav>
    </div>
  );
}

function TabPanel() {
  const activeTab = useAppStore((s) => s.activeTab);
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col px-4 pt-2 pb-4 lg:px-6 lg:pt-3 lg:pb-6">
      {activeTab === 'wholesale' ? <WholesaleTab /> : activeTab === 'contract' ? <ContractTab /> : activeTab === 'agency' ? <AgencyTab /> : <TechTab />}
    </div>
  );
}

function HardErrorScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-rose-50 px-4">
      <Icons.Alert className="h-14 w-14 text-rose-500" />
      <h2 className="mt-4 text-center text-xl font-bold text-rose-900">
        Не удалось загрузить данные
      </h2>
      <p className="mt-2 max-w-md text-center text-sm text-rose-800/90">
        Проверьте сеть и доступ к Google Sheets. Кэш пуст, для работы приложения необходимо хотя бы одно успешное подключение.
      </p>
    </div>
  );
}

// ==========================================
// 2. ROOT APP
// ==========================================

export default function App() {
  const isError = useApiStore((s) => s.isError);
  const isCacheEmpty = useApiStore((s) => s.export.parsed.length === 0);

  useEffect(() => {
    // Единый загрузчик живёт в shared.tsx (Фаза 5, REQ-5.3: dup-fetchallsheets-divergent).
    // Он всегда `throw`; на mount проглатываем ошибку локально (работа на кэше, тост — внутри фетчера).
    // SWR-устойчивость (REQ-5.5): AbortController отменяет mount-запрос при размонтировании; ревалидация
    // по фокусу окна — через жизненный цикл useEffect (window-focus, НЕ document.addEventListener).
    const controller = new AbortController();
    void fetchAllSheets(controller.signal).catch(() => {});

    const revalidate = () => {
      void fetchAllSheets().catch(() => {});
    };
    window.addEventListener('focus', revalidate);

    return () => {
      controller.abort();
      window.removeEventListener('focus', revalidate);
    };
  }, []);

  if (isError && isCacheEmpty) {
    return (
      <>
        <Toaster richColors position="top-right" />
        <HardErrorScreen />
      </>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-slate-50 text-slate-900 overflow-hidden">
      <Toaster richColors position="top-right" />
      <GlobalConfirmProvider />
      <AppHeader />
      <main className="flex min-h-0 flex-1 flex-col overflow-auto lg:overflow-hidden">
        <TabPanel />
      </main>
    </div>
  );
}