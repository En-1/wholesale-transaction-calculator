### FILE: project_passport.md
# PROJECT PASSPORT: Wholesale Deal ROI Calculator

## 1. GENERAL INFORMATION
**Project Name:** Wholesale Deal ROI Calculator (B2B)
**Core Purpose:** Calculate gross and net margins, profitability, and deal parameters for B2B wholesale, contract (toll manufacturing), and agency deals.
**Project Description:** Managers interact with a React application to construct deals. The app fetches pricing, terms, scoring, and historical metal prices from Google Sheets API v4 using a Stale-While-Revalidate (SWR) caching strategy. The architecture utilizes a Flat File Structure with modern open-source libraries. It features a High-Density UI, Global Confirm Dialogs, Native DOM Virtualization, and modular layouts for multi-tab scaling.
**Target Audience:** B2B Wholesale Managers, Analysts, and Administrators.
**Current Version:** 21.0 (Tranches & High-Density Header)

---
## 2. TECH STACK & DEPENDENCIES (STRICT CONSTRAINTS)
**Framework:** React 19+ (Strictly Functional Components & Hooks: `useState`, `useMemo`, `useEffect`, `startTransition`).
**Styling:** Tailwind CSS (Utility classes ONLY. NO external `.css` files).
**Icons & Charts:** Inline SVG ONLY. (CRITICAL: Using external libraries like Lucide, Recharts, or Chart.js is STRICTLY PROHIBITED).
**State Management:** `zustand` (Split strictly into `useApiStore`, `useAppStore`, `useWholesaleStore`, `useContractStore`, `useAgencyStore`, and `useConfirmStore`). Uses `persist` middleware for caching.
**External Libraries:** `@tanstack/react-table`, `@tanstack/react-virtual`, `@headlessui/react`, `@floating-ui/react`, `react-number-format`, `@react-pdf/renderer`, `exceljs`, `file-saver`, `sonner`.

---
## 3. PROJECT ARCHITECTURE
### 3.1 Directory & File Map
- `App.tsx` - Global layout, routing (`useAppStore`), SWR API fetching, Global Confirm Provider.
- `shared.tsx` - Zustand stores, TS interfaces, UI Components, Math helpers, `CalculatorLayout`, `VirtualizedTable`, `PaymentScheduleWidget`.
- `WholesaleTab.tsx` - Wholesale deal calculator.
- `ContractTab.tsx` - Contract (Toll Manufacturing) calculator.
- `AgencyTab.tsx` - Agency Contract calculator.
- `TechTab.tsx` - Raw data management and internal Auth screen.
- `documents.tsx` - PDF React components, `exceljs` generation utilities.

### 3.2 Data Flow
- **Input:** SWR Strategy for API. Local `exceljs` parsing for XLSX imports.
- **Processing:** Reactive recalculation inside `useMemo`. Tranche aggregation maps row-level terms to grouped payment schedules.
- **Output:** `VirtualizedTable` handles DOM rendering. `PaymentScheduleWidget` displays aggregated tranches.

---
## 4. GLOBAL STATE & DATA MODELS
### 4.1 Key Variables (React State)
- `const useApiStore = create(...)`: Stores raw and parsed data from Google Sheets.
- `const useAppStore = create(...)`: Stores global UI State and Shared Client Profile.
- `const useWholesaleStore = create(...)`: Stores Wholesale-specific Filters and Deal History.
- `const useContractStore = create(...)`: Stores Contract-specific Filters and Deal History.
- `const useAgencyStore = create(...)`: Stores Agency-specific Filters and Deal History.

### 4.2 Derived State (useMemo)
- `const dealCalculations = useMemo(() => { ... }, [dependencies])`: Core math logic strictly isolated per tab.
- `const paymentSchedule = useMemo(() => { ... }, [dependencies])`: Aggregates tranches (shares and days) from the `Terms` table based on active rows.

---
## 5. BUSINESS LOGIC & FORMULAS
### 5.1 Calculations (Must be executed inside useMemo)
1. **Tranche Aggregation (Wholesale):**
   - Groups `row.sumDeal * (Tranche_X_Share)` by `Tranche_X_Days`.
2. **Tranche Aggregation (Agency):**
   - **Sum Without Metal:** `row.sumDeal - (row.metalPrice / (1 - row.lossClient) * row.massDeal)`. (This intentionally leaves the term markup on the metal inside the sum).
   - **Metal Mass Tranches:** Groups `row.equivalentMetalMass * (Tranche_X_Share)` by `Tranche_X_Days`.
3. **Contract Schedule:**
   - Single line for Sum (Total Deal Sum). Single line for Equivalent Metal Mass.

### 5.2 Validation Rules & React Render Protections
- **Tranche Days:** If `Days === 0` or empty, display as "На дату отгрузки". Otherwise, "Через X дней".
- **Summary Board:** Standardized across all tabs to exactly 4 rows: Товарооборот, Валовая маржа, Чистая маржа, Маржинальность.

---
## 6. DEVELOPMENT CONSTRAINTS (STRICT)
### 6.1 Code Style
Strictly functional React components. All logic, layout, and styling in one single file (except for the approved flat architecture files).
### 6.2 React Strict Rules (CRITICAL)
- **NO DOM MUTATION:** `document.getElementById` or `querySelector` is strictly prohibited.
- **NO NATIVE LISTENERS:** Use JSX synthetic events (`onChange`, `onClick`).
### 6.3 UI Protection (Tailwind)
Flexbox/Grid, color coding, and proportions built with Tailwind CSS. Maintain screen height constraints (`h-[97vh]`).

---
## 7. PROJECT LOG / PROGRESS
### 7.1 Implemented
- Stage 19: Contract Tab implementation & Math updates.
- Stage 20: Agency Contract Tab implementation.
- Stage 21: High-Density Header, Cost Popover, and Payment Schedule (Tranches) widget.
### 7.2 In Progress
- Implementation of Tranche math and UI updates in `shared.tsx` and all Tabs.
### 7.3 Pending
- Future calculators and tabs.