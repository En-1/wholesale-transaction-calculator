/**
 * @file documents.tsx
 * @version 3.1.0
 * 
 * --- CHANGELOG ---
 * v3.1.0: Feature Update. В прайс-листе Агентский "Группа Прайс" заменена на "Группа Рарус", добавлена колонка "Итого сумма".
 * v3.0.0: Feature Update. Добавлены функции экспорта для вкладки "Агентский" (AgencyTab).
 * v2.1.0: Feature Update. Добавлена функция downloadContractImportTemplateXLSX для генерации шаблона импорта во вкладке Подряд.
 * v2.0.0: Feature Update. Добавлены функции экспорта для вкладки "Подряд" (ContractTab).
 * v1.2.0: Feature Update. Добавлена функция downloadImportTemplateXLSX для генерации шаблона импорта.
 * -----------------
 */

import React from 'react';
import { Document, Page, Text, View, StyleSheet, Font, pdf } from '@react-pdf/renderer';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import {
  formatMoney, formatMoneyPlain, formatNumStr, formatScoringValue, formatPercent,
  type TotalMetrics, type ScoringPivot, type ScoringPivotColumn, type ScoringPivotRow,
  type PromoPriceRow, type DocClientInfo,
} from './shared';
import type { TableRowData, WholesalePriceListRow } from './WholesaleTab';
import type { ContractTableRowData, ContractPriceListRow } from './ContractTab';
import type { AgencyTableRowData, AgencyPriceListRow } from './AgencyTab';

// Полезная нагрузка «Внутреннее согласование» (Фаза 4, фича 010): rows типизированы per-tab, calc-поля
// приходят готовыми из *CalcResult. dominantTerm передаётся, но в документе не используется (unknown).
interface InternalApprovalPayloadBase {
  client: DocClientInfo;
  metrics: TotalMetrics;
  dominantTerm: unknown;
  delivery: number | string;
}
interface WholesaleInternalApprovalPayload extends InternalApprovalPayloadBase { rows: TableRowData[]; }
interface ContractInternalApprovalPayload extends InternalApprovalPayloadBase { rows: ContractTableRowData[]; }
interface AgencyInternalApprovalPayload extends InternalApprovalPayloadBase { rows: AgencyTableRowData[]; }

// ==========================================
// 1. PDF CONFIGURATION & STYLES
// ==========================================

Font.register({
  family: 'Roboto',
  fonts: [
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-regular-webfont.ttf', fontWeight: 400 },
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/ink/3.1.10/fonts/Roboto/roboto-bold-webfont.ttf', fontWeight: 700 }
  ]
});

const formatMoneyPDF = (val: unknown) => formatMoney(val).replace('₽', 'руб.');

// Фаза 4 (фича 010): единый источник цвета подсветки убыточной строки (loss-highlight-logic-diverges).
// Логика Опт(3 ветки)/Подряд-Агент(2) сохранена: у Подряда/Агента нет промо (isPromoApplied отсутствует),
// поэтому ветка PROMO для них мертва структурно — различие корректно.
const LOSS_TEXT_ARGB = 'FF991B1B';
const LOSS_BG_MANUAL = 'FFFECACA'; // ручная скидка глубже скоринговой
const LOSS_BG_PROMO = 'FFF1F5F9'; // акция (только Опт)
const LOSS_BG_SCORING = 'FFFEF3C7'; // скоринговая скидка

function resolveLossBg(calc: { finalDiscount: number; scoringDiscount: number; isPromoApplied?: boolean }): string {
  if (calc.finalDiscount > calc.scoringDiscount) return LOSS_BG_MANUAL;
  if (calc.isPromoApplied) return LOSS_BG_PROMO;
  return LOSS_BG_SCORING;
}

const styles = StyleSheet.create({
  page: { padding: 30, fontFamily: 'Roboto', fontSize: 10, color: '#334155' },
  header: { fontSize: 16, fontWeight: 'bold', marginBottom: 20, color: '#0f172a' },
  subHeader: { fontSize: 12, marginBottom: 10, color: '#475569' },
  table: { width: 'auto', display: 'flex', flexDirection: 'column', marginTop: 10 },
  tableRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', borderBottomStyle: 'solid', paddingVertical: 6 },
  tableHeaderRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#cbd5e1', borderBottomStyle: 'solid', paddingVertical: 8, backgroundColor: '#f8fafc' },
  colHeader: { fontSize: 8, fontWeight: 'bold', textTransform: 'uppercase', color: '#64748b' },
  colText: { fontSize: 9 },
  colRight: { textAlign: 'right' },
  colHighlight: { fontWeight: 'bold', color: '#0f172a' },
  infoRow: { flexDirection: 'row', marginBottom: 4, alignItems: 'baseline' },
  infoLabel: { fontSize: 8, color: '#64748b', textTransform: 'uppercase', width: 120 },
  infoValue: { fontSize: 10, fontWeight: 'bold', color: '#0f172a' },
  metalHeader: { fontSize: 12, fontWeight: 'bold', color: '#0f172a', marginTop: 15, marginBottom: 5, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  summaryBox: { marginTop: 20, padding: 15, backgroundColor: '#f8fafc', borderRadius: 4, border: '1 solid #e2e8f0' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  summaryLabel: { fontSize: 10, color: '#64748b' },
  summaryValue: { fontSize: 10, fontWeight: 'bold', color: '#0f172a' },
  signatureBox: { 
    marginTop: 40, 
    paddingTop: 20, 
    borderTopWidth: 1, 
    borderTopColor: '#cbd5e1', 
    flexDirection: 'row', 
    justifyContent: 'space-between' 
  },
  signatureText: { 
    fontSize: 10, 
    color: '#334155' 
  },
});

// ==========================================
// 2. PDF COMPONENTS (WHOLESALE)
// ==========================================

const SpecificationPDF = ({ groupedData, clientName, clientInn, totals }: { 
  groupedData: Map<string, TableRowData[]>, 
  clientName: string, 
  clientInn: string, 
  totals: TotalMetrics 
}) => (
  <Document>
    <Page size="A4" orientation="landscape" style={styles.page}>
      <Text style={styles.header}>Спецификация по заказу</Text>
      
      <View style={{ marginBottom: 20 }}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Клиент:</Text>
          <Text style={styles.infoValue}>{clientName || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>ИНН:</Text>
          <Text style={styles.infoValue}>{clientInn || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Дата формирования:</Text>
          <Text style={styles.infoValue}>{new Date().toLocaleDateString('ru-RU')}</Text>
        </View>
      </View>
      
      <View style={styles.table}>
        <View style={styles.tableHeaderRow}>
          <Text style={[styles.colHeader, { width: '25%' }]}>Группа</Text>
          <Text style={[styles.colHeader, { width: '20%' }]}>Условия оплаты</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Масса, г</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Баз. сумма, руб.</Text>
          <Text style={[styles.colHeader, { width: '10%', textAlign: 'right' }]}>Скидка, %</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Итого, руб.</Text>
        </View>

        {Array.from(groupedData.entries()).map(([metal, rows]) => (
          <React.Fragment key={metal}>
            <Text style={styles.metalHeader}>{metal}</Text>
            {rows.map((row, i) => {
              const calc = row.calc;

              return (
                <View key={i} style={styles.tableRow}>
                  <Text style={[styles.colText, { width: '25%' }]}>{row.groupName}</Text>
                  <Text style={[styles.colText, { width: '20%' }]}>{calc.input.paymentTerm}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '15%' }]}>{Number(calc.massDeal).toFixed(2)}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '15%' }]}>{formatMoneyPlain(calc.baseSum)}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '10%' }]}>{formatPercent(calc.finalDiscount)}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '15%', fontWeight: 'bold' }]}>{formatMoneyPlain(calc.sumDeal)}</Text>
                </View>
              );
            })}
          </React.Fragment>
        ))}
      </View>

      <View style={styles.summaryBox}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Общая масса:</Text>
          <Text style={styles.summaryValue}>{Number(totals.dealMass).toFixed(2)} г</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Итого к оплате:</Text>
          <Text style={styles.summaryValue}>{formatMoneyPDF(totals.dealSum)}</Text>
        </View>
      </View>

      <View style={styles.signatureBox}>
        <Text style={styles.signatureText}>С условиями согласен: ___________________ / ___________________</Text>
        <Text style={styles.signatureText}>М.П.</Text>
      </View>
    </Page>
  </Document>
);

const ScoringPDF = ({ pivotTable, isPromoMode, promoPricesTable }: { pivotTable: ScoringPivot, isPromoMode?: boolean, promoPricesTable?: PromoPriceRow[] }) => (
  <Document>
    <Page size="A4" orientation="landscape" style={styles.page}>
      <Text style={styles.header}>МАТРИЦА СКОРИНГА</Text>
      <View style={styles.table}>
        <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#cbd5e1', backgroundColor: '#f8fafc' }}>
          <View style={{ width: '50%' }} />
          <View style={{ width: '50%', paddingVertical: 4 }}>
            <Text style={[styles.colHeader, { textAlign: 'center' }]}>УРОВНИ СКИДОК</Text>
          </View>
        </View>

        <View style={styles.tableHeaderRow}>
          <Text style={[styles.colHeader, { width: '20%' }]}>Аналитическая Группа</Text>
          <Text style={[styles.colHeader, { width: '20%' }]}>Условия</Text>
          <Text style={[styles.colHeader, { width: '10%', textAlign: 'right' }]}>Наценка</Text>
          {pivotTable.columns.map((col: ScoringPivotColumn, i: number) => (
            <Text key={i} style={[styles.colHeader, { width: `${50 / (pivotTable.columns.length || 1)}%`, textAlign: 'right' }]}>{col.label}</Text>
          ))}
        </View>

        {pivotTable.pivot.map((row: ScoringPivotRow, i: number) => (
          <View key={i} style={styles.tableRow}>
            <Text style={[styles.colText, { width: '20%' }]}>{row.group}</Text>
            <Text style={[styles.colText, { width: '20%' }]}>{row.termName}</Text>
            <Text style={[styles.colText, styles.colRight, { width: '10%', color: '#64748b' }]}>{formatScoringValue(row.markup)}</Text>
            {pivotTable.columns.map((col: ScoringPivotColumn, j: number) => (
              <Text key={j} style={[styles.colText, styles.colRight, styles.colHighlight, { width: `${50 / (pivotTable.columns.length || 1)}%` }]}>
                {row[col.label] !== null ? formatScoringValue(-(row[col.label] as number)) : '-'}
              </Text>
            ))}
          </View>
        ))}
      </View>

      {isPromoMode && promoPricesTable && promoPricesTable.length > 0 && (
        <View style={{ marginTop: 30 }}>
          <Text style={styles.header}>АКЦИОННЫЕ ЦЕНЫ РАРУСА</Text>
          <View style={styles.table}>
            <View style={styles.tableHeaderRow}>
              <Text style={[styles.colHeader, { width: '40%' }]}>Группа Прайс</Text>
              <Text style={[styles.colHeader, { width: '20%' }]}>Проба</Text>
              <Text style={[styles.colHeader, { width: '20%', textAlign: 'right' }]}>Цена до 1 млн</Text>
              <Text style={[styles.colHeader, { width: '20%', textAlign: 'right' }]}>Цена от 1 млн</Text>
            </View>
            {promoPricesTable.map((row, i) => (
              <View key={i} style={styles.tableRow}>
                <Text style={[styles.colText, { width: '40%' }]}>{row.priceGroup}</Text>
                <Text style={[styles.colText, { width: '20%' }]}>{row.purity}</Text>
                <Text style={[styles.colText, styles.colRight, { width: '20%' }]}>{row.price1 > 0 ? formatMoneyPlain(row.price1) : '-'}</Text>
                <Text style={[styles.colText, styles.colRight, { width: '20%' }]}>{row.price2 > 0 ? formatMoneyPlain(row.price2) : '-'}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </Page>
  </Document>
);

const PriceListPDF = ({ data, paymentTerm, evalSum, clientName, clientInn, markupPrice }: {
  data: WholesalePriceListRow[],
  paymentTerm: string,
  evalSum: number,
  clientName: string,
  clientInn: string,
  markupPrice: number
}) => (
  <Document>
    <Page size="A4" style={styles.page}>
      <Text style={styles.header}>ПРАЙС-ЛИСТ</Text>
      
      <View style={{ marginBottom: 20 }}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Дата формирования:</Text>
          <Text style={styles.infoValue}>{new Date().toLocaleDateString('ru-RU')}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Клиент:</Text>
          <Text style={styles.infoValue}>{clientName || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>ИНН:</Text>
          <Text style={styles.infoValue}>{clientInn || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Условия оплаты:</Text>
          <Text style={styles.infoValue}>{paymentTerm || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Наценка:</Text>
          <Text style={styles.infoValue}>{formatPercent(markupPrice)}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>База для расчета скидки:</Text>
          <Text style={styles.infoValue}>{formatMoneyPDF(evalSum)}</Text>
        </View>
      </View>

      <View style={styles.table}>
        <View style={styles.tableHeaderRow}>
          <Text style={[styles.colHeader, { width: '30%' }]}>Аналитическая Группа</Text>
          <Text style={[styles.colHeader, { width: '25%' }]}>Группа Прайс</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Прайс, руб</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Скидка, %</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Итоговая цена</Text>
        </View>
        
          {data.map((row, i) => {
          // Фаза 4 (фича 010): база прайса — сырой avgPrice БЕЗ наценки (== экран == XLSX; решение №2).
          // Наценка раскрыта в шапке прайса. Закрыт pricelist-base-price-pdf-vs-screen-xlsx.
          return (
            <View key={i} style={styles.tableRow}>
              <Text style={[styles.colText, { width: '30%' }]}>{row.analyticalGroup}</Text>
              <Text style={[styles.colText, { width: '25%' }]}>{row.priceGroup}</Text>
              <Text style={[styles.colText, styles.colRight, { width: '15%' }]}>{formatMoneyPlain(row.avgPrice)}</Text>
              <Text style={[styles.colText, styles.colRight, { width: '15%' }]}>{formatPercent(row.scoringDiscount)}</Text>
              <Text style={[styles.colText, styles.colRight, styles.colHighlight, { width: '15%' }]}>{formatMoneyPlain(row.finalPrice)}</Text>
            </View>
          );
        })}
      </View>
    </Page>
  </Document>
);

// ==========================================
// 2.5 PDF COMPONENTS (CONTRACT)
// ==========================================

const ContractSpecificationPDF = ({ groupedData, clientName, clientInn, totals }: { 
  groupedData: Map<string, ContractTableRowData[]>, 
  clientName: string, 
  clientInn: string, 
  totals: TotalMetrics 
}) => (
  <Document>
    <Page size="A4" orientation="landscape" style={styles.page}>
      <Text style={styles.header}>Спецификация по заказу (Подряд)</Text>
      
      <View style={{ marginBottom: 20 }}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Клиент:</Text>
          <Text style={styles.infoValue}>{clientName || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>ИНН:</Text>
          <Text style={styles.infoValue}>{clientInn || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Дата формирования:</Text>
          <Text style={styles.infoValue}>{new Date().toLocaleDateString('ru-RU')}</Text>
        </View>
      </View>
      
      <View style={styles.table}>
        <View style={styles.tableHeaderRow}>
          <Text style={[styles.colHeader, { width: '30%' }]}>Группа</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Масса, г</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Потери, %</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Баз. работа, руб.</Text>
          <Text style={[styles.colHeader, { width: '10%', textAlign: 'right' }]}>Скидка, %</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Итого работа, руб.</Text>
        </View>

        {Array.from(groupedData.entries()).map(([metal, rows]) => (
          <React.Fragment key={metal}>
            <Text style={styles.metalHeader}>{metal}</Text>
            {rows.map((row, i) => {
              const calc = row.calc;

              return (
                <View key={i} style={styles.tableRow}>
                  <Text style={[styles.colText, { width: '30%' }]}>{row.groupName}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '15%' }]}>{Number(calc.massDeal).toFixed(2)}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '15%' }]}>{formatPercent(calc.lossClient)}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '15%' }]}>{formatMoneyPlain(calc.baseSum)}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '10%' }]}>{formatPercent(calc.finalDiscount)}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '15%', fontWeight: 'bold' }]}>{formatMoneyPlain(calc.sumDeal)}</Text>
                </View>
              );
            })}
          </React.Fragment>
        ))}
      </View>

      <View style={styles.summaryBox}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Общая масса:</Text>
          <Text style={styles.summaryValue}>{Number(totals.dealMass).toFixed(2)} г</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Итого за работу:</Text>
          <Text style={styles.summaryValue}>{formatMoneyPDF(totals.dealSum)}</Text>
        </View>
      </View>

      <View style={styles.signatureBox}>
        <Text style={styles.signatureText}>С условиями согласен: ___________________ / ___________________</Text>
        <Text style={styles.signatureText}>М.П.</Text>
      </View>
    </Page>
  </Document>
);

const ContractScoringPDF = ({ pivotTable }: { pivotTable: ScoringPivot }) => (
  <Document>
    <Page size="A4" orientation="landscape" style={styles.page}>
      <Text style={styles.header}>МАТРИЦА СКОРИНГА (ПОДРЯД)</Text>
      <View style={styles.table}>
        <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#cbd5e1', backgroundColor: '#f8fafc' }}>
          <View style={{ width: '30%' }} />
          <View style={{ width: '70%', paddingVertical: 4 }}>
            <Text style={[styles.colHeader, { textAlign: 'center' }]}>УРОВНИ СКИДОК (ПО МАССЕ)</Text>
          </View>
        </View>

        <View style={styles.tableHeaderRow}>
          <Text style={[styles.colHeader, { width: '30%' }]}>Аналитическая Группа</Text>
          {pivotTable.columns.map((col: ScoringPivotColumn, i: number) => (
            <Text key={i} style={[styles.colHeader, { width: `${70 / (pivotTable.columns.length || 1)}%`, textAlign: 'right' }]}>{col.label}</Text>
          ))}
        </View>

        {pivotTable.pivot.map((row: ScoringPivotRow, i: number) => (
          <View key={i} style={styles.tableRow}>
            <Text style={[styles.colText, { width: '30%' }]}>{row.group}</Text>
            {pivotTable.columns.map((col: ScoringPivotColumn, j: number) => (
              <Text key={j} style={[styles.colText, styles.colRight, styles.colHighlight, { width: `${70 / (pivotTable.columns.length || 1)}%` }]}>
                {row[col.label] !== null ? formatScoringValue(-(row[col.label] as number)) : '-'}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </Page>
  </Document>
);

const ContractPriceListPDF = ({ data, evalSum, clientName, clientInn }: {
  data: ContractPriceListRow[],
  evalSum: number,
  clientName: string,
  clientInn: string
}) => (
  <Document>
    <Page size="A4" style={styles.page}>
      <Text style={styles.header}>ПРАЙС-ЛИСТ (ПОДРЯД)</Text>
      
      <View style={{ marginBottom: 20 }}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Дата формирования:</Text>
          <Text style={styles.infoValue}>{new Date().toLocaleDateString('ru-RU')}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Клиент:</Text>
          <Text style={styles.infoValue}>{clientName || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>ИНН:</Text>
          <Text style={styles.infoValue}>{clientInn || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>База для расчета скидки:</Text>
          <Text style={styles.infoValue}>{formatNumStr(evalSum)} г</Text>
        </View>
      </View>

      <View style={styles.table}>
        <View style={styles.tableHeaderRow}>
          <Text style={[styles.colHeader, { width: '30%' }]}>Аналитическая Группа</Text>
          <Text style={[styles.colHeader, { width: '25%' }]}>Группа Прайс</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Потери, %</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Баз. работа</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Скидка, %</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Итог. работа</Text>
        </View>
        
          {data.map((row, i) => {
          return (
            <View key={i} style={styles.tableRow}>
              <Text style={[styles.colText, { width: '30%' }]}>{row.analyticalGroup}</Text>
              <Text style={[styles.colText, { width: '25%' }]}>{row.priceGroup}</Text>
              <Text style={[styles.colText, styles.colRight, { width: '15%' }]}>{formatPercent(row.defaultLoss)}</Text>
              <Text style={[styles.colText, styles.colRight, { width: '15%' }]}>{formatMoneyPlain(row.avgPrice)}</Text>
              <Text style={[styles.colText, styles.colRight, { width: '15%' }]}>{formatPercent(row.scoringDiscount)}</Text>
              <Text style={[styles.colText, styles.colRight, styles.colHighlight, { width: '15%' }]}>{formatMoneyPlain(row.finalPrice)}</Text>
            </View>
          );
        })}
      </View>
    </Page>
  </Document>
);

// ==========================================
// 2.6 PDF COMPONENTS (AGENCY)
// ==========================================

const AgencySpecificationPDF = ({ groupedData, clientName, clientInn, totals }: { 
  groupedData: Map<string, AgencyTableRowData[]>, 
  clientName: string, 
  clientInn: string, 
  totals: TotalMetrics 
}) => (
  <Document>
    <Page size="A4" orientation="landscape" style={styles.page}>
      <Text style={styles.header}>Спецификация по заказу (Агентский)</Text>
      
      <View style={{ marginBottom: 20 }}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Клиент:</Text>
          <Text style={styles.infoValue}>{clientName || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>ИНН:</Text>
          <Text style={styles.infoValue}>{clientInn || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Дата формирования:</Text>
          <Text style={styles.infoValue}>{new Date().toLocaleDateString('ru-RU')}</Text>
        </View>
      </View>
      
      <View style={styles.table}>
        <View style={styles.tableHeaderRow}>
          <Text style={[styles.colHeader, { width: '25%' }]}>Группа</Text>
          <Text style={[styles.colHeader, { width: '15%' }]}>Условия оплаты</Text>
          <Text style={[styles.colHeader, { width: '10%', textAlign: 'right' }]}>Масса, г</Text>
          <Text style={[styles.colHeader, { width: '10%', textAlign: 'right' }]}>Потери, %</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Баз. работа, руб.</Text>
          <Text style={[styles.colHeader, { width: '10%', textAlign: 'right' }]}>Скидка, %</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Итого сумма, руб.</Text>
        </View>

        {Array.from(groupedData.entries()).map(([metal, rows]) => (
          <React.Fragment key={metal}>
            <Text style={styles.metalHeader}>{metal}</Text>
            {rows.map((row, i) => {
              const calc = row.calc;

              return (
                <View key={i} style={styles.tableRow}>
                  <Text style={[styles.colText, { width: '25%' }]}>{row.groupName}</Text>
                  <Text style={[styles.colText, { width: '15%' }]}>{calc.input.paymentTerm}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '10%' }]}>{Number(calc.massDeal).toFixed(2)}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '10%' }]}>{formatPercent(calc.lossClient)}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '15%' }]}>{formatMoneyPlain(calc.baseSum)}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '10%' }]}>{formatPercent(calc.finalDiscount)}</Text>
                  <Text style={[styles.colText, styles.colRight, { width: '15%', fontWeight: 'bold' }]}>{formatMoneyPlain(calc.sumDeal)}</Text>
                </View>
              );
            })}
          </React.Fragment>
        ))}
      </View>

      <View style={styles.summaryBox}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Общая масса:</Text>
          <Text style={styles.summaryValue}>{Number(totals.dealMass).toFixed(2)} г</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Итого к оплате:</Text>
          <Text style={styles.summaryValue}>{formatMoneyPDF(totals.dealSum)}</Text>
        </View>
      </View>

      <View style={styles.signatureBox}>
        <Text style={styles.signatureText}>С условиями согласен: ___________________ / ___________________</Text>
        <Text style={styles.signatureText}>М.П.</Text>
      </View>
    </Page>
  </Document>
);

const AgencyPriceListPDF = ({ data, paymentTerm, evalSum, clientName, clientInn, markupPrice }: {
  data: AgencyPriceListRow[],
  paymentTerm: string,
  evalSum: number,
  clientName: string,
  clientInn: string,
  markupPrice: number
}) => (
  <Document>
    <Page size="A4" style={styles.page}>
      <Text style={styles.header}>ПРАЙС-ЛИСТ (АГЕНТСКИЙ)</Text>
      
      <View style={{ marginBottom: 20 }}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Дата формирования:</Text>
          <Text style={styles.infoValue}>{new Date().toLocaleDateString('ru-RU')}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Клиент:</Text>
          <Text style={styles.infoValue}>{clientName || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>ИНН:</Text>
          <Text style={styles.infoValue}>{clientInn || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Условия оплаты:</Text>
          <Text style={styles.infoValue}>{paymentTerm || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Наценка:</Text>
          <Text style={styles.infoValue}>{formatPercent(markupPrice)}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>База для расчета скидки:</Text>
          <Text style={styles.infoValue}>{formatMoneyPDF(evalSum)}</Text>
        </View>
      </View>

      <View style={styles.table}>
        <View style={styles.tableHeaderRow}>
          <Text style={[styles.colHeader, { width: '25%' }]}>Аналитическая Группа</Text>
          <Text style={[styles.colHeader, { width: '20%' }]}>Группа Рарус</Text>
          <Text style={[styles.colHeader, { width: '10%', textAlign: 'right' }]}>Потери, %</Text>
          <Text style={[styles.colHeader, { width: '15%', textAlign: 'right' }]}>Баз. работа</Text>
          <Text style={[styles.colHeader, { width: '10%', textAlign: 'right' }]}>Скидка, %</Text>
          <Text style={[styles.colHeader, { width: '10%', textAlign: 'right' }]}>Итог. работа</Text>
          <Text style={[styles.colHeader, { width: '10%', textAlign: 'right' }]}>Итого сумма</Text>
        </View>
        
          {data.map((row, i) => {
          return (
            <View key={i} style={styles.tableRow}>
              <Text style={[styles.colText, { width: '25%' }]}>{row.analyticalGroup}</Text>
              <Text style={[styles.colText, { width: '20%' }]}>{row.rarusGroup}</Text>
              <Text style={[styles.colText, styles.colRight, { width: '10%' }]}>{formatPercent(row.defaultLoss)}</Text>
              <Text style={[styles.colText, styles.colRight, { width: '15%' }]}>{formatMoneyPlain(row.avgPrice)}</Text>
              <Text style={[styles.colText, styles.colRight, { width: '10%' }]}>{formatPercent(row.scoringDiscount)}</Text>
              <Text style={[styles.colText, styles.colRight, styles.colHighlight, { width: '10%' }]}>{formatMoneyPlain(row.finalPrice)}</Text>
              <Text style={[styles.colText, styles.colRight, styles.colHighlight, { width: '10%' }]}>{formatMoneyPlain(row.finalSum)}</Text>
            </View>
          );
        })}
      </View>
    </Page>
  </Document>
);

// ==========================================
// 3. EXPORT FUNCTIONS (WHOLESALE)
// ==========================================
export const downloadSpecificationPDF = async (groupedData: Map<string, TableRowData[]>, clientName: string, clientInn: string, totals: TotalMetrics) => {
  const blob = await pdf(<SpecificationPDF groupedData={groupedData} clientName={clientName} clientInn={clientInn} totals={totals} />).toBlob();
  
  const dateStr = new Date().toLocaleDateString('ru-RU').replace(/\./g, '-');
  const safeName = clientName ? clientName.replace(/[^a-zа-я0-9\s]/gi, '').trim().replace(/\s+/g, '_') : 'Без_имени';
  
  saveAs(blob, `Спецификация_${safeName}_${dateStr}.pdf`);
};

export const downloadScoringPDF = async (pivotTable: ScoringPivot, isPromoMode?: boolean, promoPricesTable?: PromoPriceRow[]) => {
  const blob = await pdf(<ScoringPDF pivotTable={pivotTable} isPromoMode={isPromoMode} promoPricesTable={promoPricesTable} />).toBlob();
  saveAs(blob, 'Scoring.pdf');
};

export const downloadPriceListPDF = async (data: WholesalePriceListRow[], paymentTerm: string, evalSum: number, markupPrice: number) => {
  const blob = await pdf(<PriceListPDF data={data} paymentTerm={paymentTerm} evalSum={evalSum} clientName="" clientInn="" markupPrice={markupPrice} />).toBlob();
  saveAs(blob, 'PriceList.pdf');
};

// --- XLSX GENERATORS ---
const styleHeader = (cell: ExcelJS.Cell) => {
  cell.font = { bold: true, color: { argb: 'FF64748B' }, size: 10 };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  cell.border = { bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } } };
};

const styleDataCell = (cell: ExcelJS.Cell, isRight = false, isBold = false) => {
  cell.font = { size: 11, bold: isBold };
  cell.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
  if (isRight) cell.alignment = { horizontal: 'right' };
};

export const downloadSpecificationXLSX = async (groupedData: Map<string, TableRowData[]>, clientName: string, clientInn: string, totals: TotalMetrics) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Спецификация');

  ws.addRow(['Спецификация по заказу']).font = { bold: true, size: 14, color: { argb: 'FF0F172A' } };
  ws.addRow([`Клиент: ${clientName || '-'} / ИНН: ${clientInn || '-'}`]).font = { color: { argb: 'FF64748B' } };
  ws.addRow([]);

  const headerRow = ws.addRow(['Группа', 'Условия оплаты', 'Масса', 'Базовая сумма', 'Скидка', 'Итоговая сумма']);
  headerRow.eachCell(styleHeader);

  ws.views = [{ state: 'frozen', xSplit: 0, ySplit: 4 }];

  ws.columns = [
    { key: 'group', width: 35 },
    { key: 'term', width: 25 },
    { key: 'mass', width: 15 },
    { key: 'basePrice', width: 20 },
    { key: 'discount', width: 15 },
    { key: 'sum', width: 20 },
  ];

  Array.from(groupedData.entries()).forEach(([metal, rows]) => {
    const metalRow = ws.addRow([metal]);
    ws.mergeCells(`A${metalRow.number}:F${metalRow.number}`);
    metalRow.getCell(1).font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };

    rows.forEach(row => {
      const calc = row.calc;

      const r = ws.addRow([
        row.groupName,
        calc.input.paymentTerm,
        calc.massDeal,
        calc.baseSum,
        calc.finalDiscount,
        calc.sumDeal
      ]);
      
      styleDataCell(r.getCell(1));
      styleDataCell(r.getCell(2));
      styleDataCell(r.getCell(3), true);
      r.getCell(3).numFmt = '#,##0.00 "г"';
      styleDataCell(r.getCell(4), true);
      r.getCell(4).numFmt = '#,##0';
      styleDataCell(r.getCell(5), true);
      r.getCell(5).numFmt = '0.0%';
      styleDataCell(r.getCell(6), true, true);
      r.getCell(6).numFmt = '#,##0';
    });
  });

  ws.addRow([]);
  const sumRow = ws.addRow(['ИТОГО К ОПЛАТЕ:', '', '', '', '', totals.dealSum]);
  sumRow.getCell(1).font = { bold: true };
  
  const totalCell = sumRow.getCell(6);
  totalCell.font = { bold: true };
  totalCell.alignment = { horizontal: 'right' };
  totalCell.numFmt = '#,##0 "руб."';

  ws.addRow([]);
  ws.addRow([]);
  ws.addRow(['С условиями согласен: ___________________ / ___________________']);
  ws.addRow(['М.П.']);

  const dateStr = new Date().toLocaleDateString('ru-RU').replace(/\./g, '-');
  const safeName = clientName ? clientName.replace(/[^a-zа-я0-9\s]/gi, '').trim().replace(/\s+/g, '_') : 'Без_имени';

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), `Спецификация_${safeName}_${dateStr}.xlsx`);
};

export const downloadScoringXLSX = async (pivotTable: ScoringPivot, isPromoMode?: boolean, promoPricesTable?: PromoPriceRow[]) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Скоринг');

  ws.addRow(['МАТРИЦА СКОРИНГА']).font = { bold: true, size: 14, color: { argb: 'FF0F172A' } };
  ws.addRow([]);

  const superHeaderRow = ws.addRow(['', '', '', 'УРОВНИ СКИДОК']);
  const endColLetter = ws.getColumn(3 + pivotTable.columns.length).letter;
  ws.mergeCells(`D${superHeaderRow.number}:${endColLetter}${superHeaderRow.number}`);
  
  const shCell = superHeaderRow.getCell(4);
  shCell.alignment = { horizontal: 'center' };
  shCell.font = { bold: true, size: 10, color: { argb: 'FF64748B' } };
  shCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  shCell.border = { bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } } };

  ws.columns = [
    { key: 'group', width: 30 },
    { key: 'term', width: 25 },
    { key: 'markup', width: 15 },
    ...pivotTable.columns.map((c: ScoringPivotColumn) => ({ key: c.label, width: 18 }))
  ];

  const headerLabels = ['Аналитическая Группа', 'Условия', 'Наценка', ...pivotTable.columns.map((c: ScoringPivotColumn) => c.label)];
  const headerRow = ws.addRow(headerLabels);
  headerRow.eachCell(styleHeader);

  pivotTable.pivot.forEach((row: ScoringPivotRow) => {
    const rowData = [
      row.group,
      row.termName,
      formatScoringValue(row.markup),
      ...pivotTable.columns.map((c: ScoringPivotColumn) => row[c.label] !== null ? formatScoringValue(-(row[c.label] as number)) : '-')
    ];
    const r = ws.addRow(rowData);
    
    styleDataCell(r.getCell(1));
    styleDataCell(r.getCell(2));
    styleDataCell(r.getCell(3), true, false); 
    
    pivotTable.columns.forEach((_: ScoringPivotColumn, i: number) => {
      styleDataCell(r.getCell(4 + i), true, true);
    });
  });

  if (isPromoMode && promoPricesTable && promoPricesTable.length > 0) {
    ws.addRow([]);
    ws.addRow([]);
    ws.addRow(['АКЦИОННЫЕ ЦЕНЫ РАРУСА']).font = { bold: true, size: 14, color: { argb: 'FF0F172A' } };
    ws.addRow([]);

    const promoHeader = ws.addRow(['Группа Прайс', 'Проба', 'Цена до 1 млн', 'Цена от 1 млн']);
    promoHeader.eachCell(styleHeader);

    promoPricesTable.forEach(row => {
      const r = ws.addRow([
        row.priceGroup,
        row.purity,
        row.price1 > 0 ? row.price1 : '-',
        row.price2 > 0 ? row.price2 : '-'
      ]);
      styleDataCell(r.getCell(1));
      styleDataCell(r.getCell(2));
      styleDataCell(r.getCell(3), true);
      if (row.price1 > 0) r.getCell(3).numFmt = '# ##0';
      styleDataCell(r.getCell(4), true);
      if (row.price2 > 0) r.getCell(4).numFmt = '# ##0';
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), 'Scoring.xlsx');
};

export const downloadPriceListXLSX = async (data: WholesalePriceListRow[], paymentTerm: string, evalSum: number, markupPrice: number) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Прайс-лист');

  ws.addRow([]);
  const headerRow = ws.addRow(['', 'ПРАЙС-ЛИСТ']);
  headerRow.getCell(2).font = { bold: true, size: 20, color: { argb: 'FF0F172A' } };

  ws.addRow([]);

  const dateRow = ws.addRow(['Дата формирования:', new Date().toLocaleDateString('ru-RU')]);
  dateRow.getCell(1).font = { color: { argb: 'FF64748B' }, size: 10 };
  dateRow.getCell(2).font = { bold: true, color: { argb: 'FF0F172A' }, size: 11 };

  const termRow = ws.addRow(['Условия оплаты:', paymentTerm || '-']);
  termRow.getCell(1).font = { color: { argb: 'FF64748B' }, size: 10 };
  termRow.getCell(2).font = { bold: true, color: { argb: 'FF0F172A' }, size: 11 };

  const markupRow = ws.addRow(['Наценка:', markupPrice]);
  markupRow.getCell(1).font = { color: { argb: 'FF64748B' }, size: 10 };
  const markupCell = markupRow.getCell(2);
  markupCell.font = { bold: true, color: { argb: 'FF0F172A' }, size: 11 };
  markupCell.numFmt = '0.0%';

  const sumRow = ws.addRow(['База для расчета скидки:', evalSum]);
  sumRow.getCell(1).font = { color: { argb: 'FF64748B' }, size: 10 };
  const sumCell = sumRow.getCell(2);
  sumCell.font = { bold: true, color: { argb: 'FF0F172A' }, size: 11 };
  sumCell.numFmt = '# ##0 ₽';

  ws.addRow([]);

  const tableHeader = ws.addRow(['Аналитическая Группа', 'Группа Прайс', 'Базовая цена, ₽', 'Скидка, %', 'Итоговая цена, ₽']);
  tableHeader.eachCell(styleHeader);

  ws.columns = [
    { key: 'ag', width: 30 },
    { key: 'pg', width: 30 },
    { key: 'bp', width: 20 },
    { key: 'disc', width: 15 },
    { key: 'fp', width: 20 },
  ];

  data.forEach(row => {
    const r = ws.addRow([
      row.analyticalGroup,
      row.priceGroup,
      row.avgPrice,
      row.scoringDiscount,
      row.finalPrice
    ]);

    styleDataCell(r.getCell(1));
    styleDataCell(r.getCell(2));
    styleDataCell(r.getCell(3), true);
    r.getCell(3).numFmt = '# ##0';
    styleDataCell(r.getCell(4), true);
    r.getCell(4).numFmt = '0.0%'; // Фаза 4: доля + '0.0%' (убран выпадающий вариант ×100 + '0.0'), как в остальных XLSX
    styleDataCell(r.getCell(5), true, true);
    r.getCell(5).numFmt = '# ##0';
  });

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), 'PriceList.xlsx');
};

export const downloadInternalApprovalXLSX = async ({ rows, client, metrics, dominantTerm, delivery }: WholesaleInternalApprovalPayload) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Согласование сделки');

  ws.columns = [
    { key: 'metal', width: 12 },
    { key: 'group', width: 22 },
    { key: 'term', width: 18 },
    { key: 'scoring', width: 12 },
    { key: 'disc', width: 10 },
    { key: 'mass', width: 12 },
    { key: 'pricePerGr', width: 15 },
    { key: 'sum', width: 15 },
    { key: 'margin', width: 15 },
    { key: 'rent', width: 18 },
  ];

  ws.mergeCells('A1:B1');
  const leftHeader = ws.getCell('A1');
  leftHeader.value = 'ДАННЫЕ КЛИЕНТА';
  leftHeader.font = { bold: true, size: 12, color: { argb: 'FF475569' } };

  ws.getCell('A2').value = 'Наименование:'; ws.getCell('B2').value = client.name || '-';
  ws.getCell('A3').value = 'ИНН:'; ws.getCell('B3').value = client.inn || '-';
  ws.getCell('A4').value = 'История отгрузок (45д):'; 
  ws.getCell('B4').value = Number(client.shipment);
  ws.getCell('B4').numFmt = '#,##0 "₽"';

  ws.mergeCells('I1:J1');
  const rightHeader = ws.getCell('I1');
  rightHeader.value = 'ФИНАНСОВЫЙ РЕЗУЛЬТАТ';
  rightHeader.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  rightHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }; 
  rightHeader.alignment = { horizontal: 'center' };

  const styleFinLabel = (cell: ExcelJS.Cell) => {
    cell.font = { bold: true, size: 10, color: { argb: 'FF334155' } };
    cell.alignment = { horizontal: 'right' };
  };

  ws.getCell('I2').value = 'Товарооборот (с НДС):'; ws.getCell('J2').value = metrics.dealSum;
  ws.getCell('I3').value = 'Валовая маржа:'; ws.getCell('J3').value = metrics.grossMargin;
  ws.getCell('I4').value = 'Чистая маржа:'; ws.getCell('J4').value = metrics.netMargin;
  ws.getCell('I5').value = 'Маржинальность:'; ws.getCell('J5').value = metrics.netProfitability;

  ['I2', 'I3', 'I4', 'I5'].forEach(ref => styleFinLabel(ws.getCell(ref)));
  ['J2', 'J3', 'J4', 'J5'].forEach(ref => {
    const cell = ws.getCell(ref);
    cell.font = { bold: true };
    if (ref === 'J5') cell.numFmt = '0.0%';
    else cell.numFmt = '#,##0 "₽"';
  });

  ws.addRow([]); ws.addRow([]);

  const headers = ['Металл', 'Группа', 'Условия', 'Скоринг', 'Скидка', 'Масса, г', 'Цена за гр.', 'Сумма, ₽', 'Маржа, ₽', 'Маржинальность, %'];
  const headerRow = ws.addRow(headers);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FF64748B' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } } };
  });

  rows.forEach((row) => {
    const c = row.calc;
    const isDiamond = row.groupName === 'Бриллианты';
    const pricePerGram = !isDiamond && c.massDeal > 0 ? c.pricePerGram : null; // бриллиант → скрыть (представление)

    const r = ws.addRow([
      row.metal, row.groupName, c.input.paymentTerm, c.scoringDiscount, 
      c.finalDiscount, c.massDeal, pricePerGram, c.sumDeal, c.margin, c.profitability
    ]);

    r.getCell(4).numFmt = '0.0%';
    r.getCell(5).numFmt = '0.0%';
    r.getCell(6).numFmt = '#,##0.00';
    r.getCell(7).numFmt = pricePerGram ? '#,##0' : '@';
    r.getCell(8).numFmt = '#,##0';
    r.getCell(9).numFmt = '#,##0';
    r.getCell(10).numFmt = '0.0%';

    r.eachCell((cell) => {
      cell.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
    });

    if (c.profitability < c.localLimitMargin) {
      const bgColor = resolveLossBg(c);
      [r.getCell(9), r.getCell(10)].forEach(cell => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
        cell.font = { color: { argb: LOSS_TEXT_ARGB }, bold: true };
      });
    }
  });

  ws.addRow([]);
  const costHeader = ws.addRow(['ДОПОЛНИТЕЛЬНЫЕ ЗАТРАТЫ (без НДС)']);
  costHeader.getCell(1).font = { bold: true, size: 11, color: { argb: 'FF475569' } };
  
  const deliveryRow = ws.addRow(['Доставка за счёт компании:', null, null, null, null, null, null, null, null, Number(delivery)]);
  deliveryRow.getCell(10).numFmt = '#,##0 "₽"';
  deliveryRow.getCell(10).font = { bold: true };

  ws.addRow([]);
  ws.addRow([]);
  const commentRow = ws.addRow(['КОММЕНТАРИЙ:', null, '____________________________________________________________________________________________________']);
  commentRow.font = { bold: true, size: 10 };
  commentRow.getCell(3).protection = { locked: false };

  await ws.protect('1234', {
    selectLockedCells: true,
    selectUnlockedCells: true,
    formatCells: false,
    insertRows: false
  });

  const dateStr = new Date().toLocaleDateString('ru-RU').replace(/\./g, '-');
  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), `INTERNAL_${client.name || 'Deal'}_${dateStr}.xlsx`);
};

export const downloadImportTemplateXLSX = async (rows: TableRowData[]) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Шаблон');

  const headerRow = ws.addRow(['Группа', 'Металл', 'Проба', 'Масса', 'Сумма']);
  headerRow.eachCell(styleHeader);

  ws.columns = [
    { key: 'group', width: 35 },
    { key: 'metal', width: 15 },
    { key: 'purity', width: 10 },
    { key: 'mass', width: 15 },
    { key: 'sum', width: 15 },
  ];

  rows.forEach(row => {
    const parts = row.metal.split(' ');
    const m = parts[0] || 'Золото';
    const p = parts[1] || '585';
    
    const r = ws.addRow([row.groupName, m, p, '', '']);
    
    styleDataCell(r.getCell(1));
    styleDataCell(r.getCell(2));
    styleDataCell(r.getCell(3));
    styleDataCell(r.getCell(4), true);
    styleDataCell(r.getCell(5), true);
  });

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), 'Шаблон_Импорта.xlsx');
};

// ==========================================
// 4. EXPORT FUNCTIONS (CONTRACT)
// ==========================================

export const downloadContractSpecificationPDF = async (groupedData: Map<string, ContractTableRowData[]>, clientName: string, clientInn: string, totals: TotalMetrics) => {
  const blob = await pdf(<ContractSpecificationPDF groupedData={groupedData} clientName={clientName} clientInn={clientInn} totals={totals} />).toBlob();
  
  const dateStr = new Date().toLocaleDateString('ru-RU').replace(/\./g, '-');
  const safeName = clientName ? clientName.replace(/[^a-zа-я0-9\s]/gi, '').trim().replace(/\s+/g, '_') : 'Без_имени';
  
  saveAs(blob, `Спецификация_Подряд_${safeName}_${dateStr}.pdf`);
};

export const downloadContractScoringPDF = async (pivotTable: ScoringPivot) => {
  const blob = await pdf(<ContractScoringPDF pivotTable={pivotTable} />).toBlob();
  saveAs(blob, 'Scoring_Contract.pdf');
};

export const downloadContractPriceListPDF = async (data: ContractPriceListRow[], evalSum: number, clientName: string, clientInn: string) => {
  const blob = await pdf(<ContractPriceListPDF data={data} evalSum={evalSum} clientName={clientName} clientInn={clientInn} />).toBlob();
  saveAs(blob, 'PriceList_Contract.pdf');
};

export const downloadContractSpecificationXLSX = async (groupedData: Map<string, ContractTableRowData[]>, clientName: string, clientInn: string, totals: TotalMetrics) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Спецификация Подряд');

  ws.addRow(['Спецификация по заказу (Подряд)']).font = { bold: true, size: 14, color: { argb: 'FF0F172A' } };
  ws.addRow([`Клиент: ${clientName || '-'} / ИНН: ${clientInn || '-'}`]).font = { color: { argb: 'FF64748B' } };
  ws.addRow([]);

  const headerRow = ws.addRow(['Группа', 'Масса, г', 'Потери, %', 'Базовая работа, руб.', 'Скидка, %', 'Итого работа, руб.']);
  headerRow.eachCell(styleHeader);

  ws.views = [{ state: 'frozen', xSplit: 0, ySplit: 4 }];

  ws.columns = [
    { key: 'group', width: 35 },
    { key: 'mass', width: 15 },
    { key: 'loss', width: 15 },
    { key: 'baseWork', width: 20 },
    { key: 'discount', width: 15 },
    { key: 'sum', width: 20 },
  ];

  Array.from(groupedData.entries()).forEach(([metal, rows]) => {
    const metalRow = ws.addRow([metal]);
    ws.mergeCells(`A${metalRow.number}:F${metalRow.number}`);
    metalRow.getCell(1).font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };

    rows.forEach(row => {
      const calc = row.calc;

      const r = ws.addRow([
        row.groupName,
        calc.massDeal,
        calc.lossClient,
        calc.baseSum,
        calc.finalDiscount,
        calc.sumDeal
      ]);
      
      styleDataCell(r.getCell(1));
      styleDataCell(r.getCell(2), true);
      r.getCell(2).numFmt = '#,##0.00 "г"';
      styleDataCell(r.getCell(3), true);
      r.getCell(3).numFmt = '0.0%';
      styleDataCell(r.getCell(4), true);
      r.getCell(4).numFmt = '#,##0';
      styleDataCell(r.getCell(5), true);
      r.getCell(5).numFmt = '0.0%';
      styleDataCell(r.getCell(6), true, true);
      r.getCell(6).numFmt = '#,##0';
    });
  });

  ws.addRow([]);
  const sumRow = ws.addRow(['ИТОГО ЗА РАБОТУ:', '', '', '', '', totals.dealSum]);
  sumRow.getCell(1).font = { bold: true };
  
  const totalCell = sumRow.getCell(6);
  totalCell.font = { bold: true };
  totalCell.alignment = { horizontal: 'right' };
  totalCell.numFmt = '#,##0 "руб."';

  ws.addRow([]);
  ws.addRow([]);
  ws.addRow(['С условиями согласен: ___________________ / ___________________']);
  ws.addRow(['М.П.']);

  const dateStr = new Date().toLocaleDateString('ru-RU').replace(/\./g, '-');
  const safeName = clientName ? clientName.replace(/[^a-zа-я0-9\s]/gi, '').trim().replace(/\s+/g, '_') : 'Без_имени';

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), `Спецификация_Подряд_${safeName}_${dateStr}.xlsx`);
};

export const downloadContractScoringXLSX = async (pivotTable: ScoringPivot) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Скоринг Подряд');

  ws.addRow(['МАТРИЦА СКОРИНГА (ПОДРЯД)']).font = { bold: true, size: 14, color: { argb: 'FF0F172A' } };
  ws.addRow([]);

  const superHeaderRow = ws.addRow(['', 'УРОВНИ СКИДОК (ПО МАССЕ)']);
  const endColLetter = ws.getColumn(1 + pivotTable.columns.length).letter;
  ws.mergeCells(`B${superHeaderRow.number}:${endColLetter}${superHeaderRow.number}`);
  
  const shCell = superHeaderRow.getCell(2);
  shCell.alignment = { horizontal: 'center' };
  shCell.font = { bold: true, size: 10, color: { argb: 'FF64748B' } };
  shCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  shCell.border = { bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } } };

  ws.columns = [
    { key: 'group', width: 35 },
    ...pivotTable.columns.map((c: ScoringPivotColumn) => ({ key: c.label, width: 18 }))
  ];

  const headerLabels = ['Аналитическая Группа', ...pivotTable.columns.map((c: ScoringPivotColumn) => c.label)];
  const headerRow = ws.addRow(headerLabels);
  headerRow.eachCell(styleHeader);

  pivotTable.pivot.forEach((row: ScoringPivotRow) => {
    const rowData = [
      row.group,
      ...pivotTable.columns.map((c: ScoringPivotColumn) => row[c.label] !== null ? formatScoringValue(-(row[c.label] as number)) : '-')
    ];
    const r = ws.addRow(rowData);
    
    styleDataCell(r.getCell(1));
    
    pivotTable.columns.forEach((_: ScoringPivotColumn, i: number) => {
      styleDataCell(r.getCell(2 + i), true, true);
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), 'Scoring_Contract.xlsx');
};

export const downloadContractPriceListXLSX = async (data: ContractPriceListRow[], evalSum: number, clientName: string, clientInn: string) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Прайс-лист Подряд');

  ws.addRow([]);
  const headerRow = ws.addRow(['', 'ПРАЙС-ЛИСТ (ПОДРЯД)']);
  headerRow.getCell(2).font = { bold: true, size: 20, color: { argb: 'FF0F172A' } };

  ws.addRow([]);

  const dateRow = ws.addRow(['Дата формирования:', new Date().toLocaleDateString('ru-RU')]);
  dateRow.getCell(1).font = { color: { argb: 'FF64748B' }, size: 10 };
  dateRow.getCell(2).font = { bold: true, color: { argb: 'FF0F172A' }, size: 11 };

  const clientRow = ws.addRow(['Клиент:', clientName || '-']);
  clientRow.getCell(1).font = { color: { argb: 'FF64748B' }, size: 10 };
  clientRow.getCell(2).font = { bold: true, color: { argb: 'FF0F172A' }, size: 11 };

  const sumRow = ws.addRow(['База для расчета скидки:', evalSum]);
  sumRow.getCell(1).font = { color: { argb: 'FF64748B' }, size: 10 };
  const sumCell = sumRow.getCell(2);
  sumCell.font = { bold: true, color: { argb: 'FF0F172A' }, size: 11 };
  sumCell.numFmt = '# ##0 "г"';

  ws.addRow([]);

  const tableHeader = ws.addRow(['Аналитическая Группа', 'Группа Прайс', 'Потери, %', 'Базовая работа, ₽', 'Скидка, %', 'Итоговая работа, ₽']);
  tableHeader.eachCell(styleHeader);

  ws.columns = [
    { key: 'ag', width: 30 },
    { key: 'pg', width: 30 },
    { key: 'loss', width: 15 },
    { key: 'bp', width: 20 },
    { key: 'disc', width: 15 },
    { key: 'fp', width: 20 },
  ];

  data.forEach(row => {
    const r = ws.addRow([
      row.analyticalGroup,
      row.priceGroup,
      row.defaultLoss,
      row.avgPrice,
      row.scoringDiscount,
      row.finalPrice
    ]);

    styleDataCell(r.getCell(1));
    styleDataCell(r.getCell(2));
    styleDataCell(r.getCell(3), true);
    r.getCell(3).numFmt = '0.0%';
    styleDataCell(r.getCell(4), true);
    r.getCell(4).numFmt = '# ##0';
    styleDataCell(r.getCell(5), true);
    r.getCell(5).numFmt = '0.0%';
    styleDataCell(r.getCell(6), true, true);
    r.getCell(6).numFmt = '# ##0';
  });

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), 'PriceList_Contract.xlsx');
};

export const downloadContractInternalApprovalXLSX = async ({ rows, client, metrics, dominantTerm, delivery }: ContractInternalApprovalPayload) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Согласование Подряд');

  ws.columns = [
    { key: 'metal', width: 12 },
    { key: 'group', width: 22 },
    { key: 'loss', width: 12 },
    { key: 'scoring', width: 12 },
    { key: 'disc', width: 10 },
    { key: 'mass', width: 12 },
    { key: 'pricePerGr', width: 15 },
    { key: 'sum', width: 15 },
    { key: 'margin', width: 15 },
    { key: 'rent', width: 18 },
  ];

  ws.mergeCells('A1:B1');
  const leftHeader = ws.getCell('A1');
  leftHeader.value = 'ДАННЫЕ КЛИЕНТА';
  leftHeader.font = { bold: true, size: 12, color: { argb: 'FF475569' } };

  ws.getCell('A2').value = 'Наименование:'; ws.getCell('B2').value = client.name || '-';
  ws.getCell('A3').value = 'ИНН:'; ws.getCell('B3').value = client.inn || '-';
  ws.getCell('A4').value = 'История отгрузок (45д):'; 
  ws.getCell('B4').value = Number(client.shipment);
  ws.getCell('B4').numFmt = '#,##0.00 "г"';

  ws.mergeCells('I1:J1');
  const rightHeader = ws.getCell('I1');
  rightHeader.value = 'ФИНАНСОВЫЙ РЕЗУЛЬТАТ';
  rightHeader.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  rightHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }; 
  rightHeader.alignment = { horizontal: 'center' };

  const styleFinLabel = (cell: ExcelJS.Cell) => {
    cell.font = { bold: true, size: 10, color: { argb: 'FF334155' } };
    cell.alignment = { horizontal: 'right' };
  };

  ws.getCell('I2').value = 'Товарооборот (с НДС):'; ws.getCell('J2').value = metrics.dealSum;
  ws.getCell('I3').value = 'Валовая маржа:'; ws.getCell('J3').value = metrics.grossMargin;
  ws.getCell('I4').value = 'Чистая маржа:'; ws.getCell('J4').value = metrics.netMargin;
  ws.getCell('I5').value = 'Маржинальность:'; ws.getCell('J5').value = metrics.netProfitability;

  ['I2', 'I3', 'I4', 'I5'].forEach(ref => styleFinLabel(ws.getCell(ref)));
  ['J2', 'J3', 'J4', 'J5'].forEach(ref => {
    const cell = ws.getCell(ref);
    cell.font = { bold: true };
    if (ref === 'J5') cell.numFmt = '0.0%';
    else cell.numFmt = '#,##0 "₽"';
  });

  ws.addRow([]); ws.addRow([]);

  const headers = ['Металл', 'Группа', 'Потери', 'Скоринг', 'Скидка', 'Масса, г', 'Работа за гр.', 'Сумма, ₽', 'Маржа, ₽', 'Маржинальность, %'];
  const headerRow = ws.addRow(headers);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FF64748B' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } } };
  });

  rows.forEach((row) => {
    const c = row.calc;
    const pricePerGram = c.massDeal > 0 ? c.pricePerGram : null;

    const r = ws.addRow([
      row.metal, row.groupName, c.lossClient, c.scoringDiscount, 
      c.finalDiscount, c.massDeal, pricePerGram, c.sumDeal, c.margin, c.profitability
    ]);

    r.getCell(3).numFmt = '0.0%';
    r.getCell(4).numFmt = '0.0%';
    r.getCell(5).numFmt = '0.0%';
    r.getCell(6).numFmt = '#,##0.00';
    r.getCell(7).numFmt = pricePerGram ? '#,##0' : '@';
    r.getCell(8).numFmt = '#,##0';
    r.getCell(9).numFmt = '#,##0';
    r.getCell(10).numFmt = '0.0%';

    r.eachCell((cell) => {
      cell.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
    });

    if (c.profitability < c.localLimitMargin) {
      const bgColor = resolveLossBg(c);
      [r.getCell(9), r.getCell(10)].forEach(cell => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
        cell.font = { color: { argb: LOSS_TEXT_ARGB }, bold: true };
      });
    }
  });

  ws.addRow([]);
  const costHeader = ws.addRow(['ДОПОЛНИТЕЛЬНЫЕ ЗАТРАТЫ (без НДС)']);
  costHeader.getCell(1).font = { bold: true, size: 11, color: { argb: 'FF475569' } };
  
  const deliveryRow = ws.addRow(['Доставка за счёт компании:', null, null, null, null, null, null, null, null, Number(delivery)]);
  deliveryRow.getCell(10).numFmt = '#,##0 "₽"';
  deliveryRow.getCell(10).font = { bold: true };

  ws.addRow([]);
  ws.addRow([]);
  const commentRow = ws.addRow(['КОММЕНТАРИЙ:', null, '____________________________________________________________________________________________________']);
  commentRow.font = { bold: true, size: 10 };
  commentRow.getCell(3).protection = { locked: false };

  await ws.protect('1234', {
    selectLockedCells: true,
    selectUnlockedCells: true,
    formatCells: false,
    insertRows: false
  });

  const dateStr = new Date().toLocaleDateString('ru-RU').replace(/\./g, '-');
  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), `INTERNAL_Contract_${client.name || 'Deal'}_${dateStr}.xlsx`);
};

export const downloadContractImportTemplateXLSX = async (rows: ContractTableRowData[]) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Шаблон Подряд');

  const headerRow = ws.addRow(['Группа', 'Металл', 'Проба', 'Масса', 'Сумма', 'Потери, %']);
  headerRow.eachCell(styleHeader);

  ws.columns = [
    { key: 'group', width: 35 },
    { key: 'metal', width: 15 },
    { key: 'purity', width: 10 },
    { key: 'mass', width: 15 },
    { key: 'sum', width: 15 },
    { key: 'loss', width: 15 },
  ];

  rows.forEach(row => {
    const parts = row.metal.split(' ');
    const m = parts[0] || 'Золото';
    const p = parts[1] || '585';
    
    const r = ws.addRow([row.groupName, m, p, '', '', '']);
    
    styleDataCell(r.getCell(1));
    styleDataCell(r.getCell(2));
    styleDataCell(r.getCell(3));
    styleDataCell(r.getCell(4), true);
    styleDataCell(r.getCell(5), true);
    styleDataCell(r.getCell(6), true);
  });

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), 'Шаблон_Импорта_Подряд.xlsx');
};

// ==========================================
// 5. EXPORT FUNCTIONS (AGENCY)
// ==========================================

export const downloadAgencySpecificationPDF = async (groupedData: Map<string, AgencyTableRowData[]>, clientName: string, clientInn: string, totals: TotalMetrics) => {
  const blob = await pdf(<AgencySpecificationPDF groupedData={groupedData} clientName={clientName} clientInn={clientInn} totals={totals} />).toBlob();
  
  const dateStr = new Date().toLocaleDateString('ru-RU').replace(/\./g, '-');
  const safeName = clientName ? clientName.replace(/[^a-zа-я0-9\s]/gi, '').trim().replace(/\s+/g, '_') : 'Без_имени';
  
  saveAs(blob, `Спецификация_Агентский_${safeName}_${dateStr}.pdf`);
};

export const downloadAgencyPriceListPDF = async (data: AgencyPriceListRow[], paymentTerm: string, evalSum: number, clientName: string, clientInn: string, markupPrice: number) => {
  const blob = await pdf(<AgencyPriceListPDF data={data} paymentTerm={paymentTerm} evalSum={evalSum} clientName={clientName} clientInn={clientInn} markupPrice={markupPrice} />).toBlob();
  saveAs(blob, 'PriceList_Agency.pdf');
};

export const downloadAgencySpecificationXLSX = async (groupedData: Map<string, AgencyTableRowData[]>, clientName: string, clientInn: string, totals: TotalMetrics) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Спецификация Агентский');

  ws.addRow(['Спецификация по заказу (Агентский)']).font = { bold: true, size: 14, color: { argb: 'FF0F172A' } };
  ws.addRow([`Клиент: ${clientName || '-'} / ИНН: ${clientInn || '-'}`]).font = { color: { argb: 'FF64748B' } };
  ws.addRow([]);

  const headerRow = ws.addRow(['Группа', 'Условия оплаты', 'Масса, г', 'Потери, %', 'Базовая работа, руб.', 'Скидка, %', 'Итого сумма, руб.']);
  headerRow.eachCell(styleHeader);

  ws.views = [{ state: 'frozen', xSplit: 0, ySplit: 4 }];

  ws.columns = [
    { key: 'group', width: 35 },
    { key: 'term', width: 20 },
    { key: 'mass', width: 15 },
    { key: 'loss', width: 15 },
    { key: 'baseWork', width: 20 },
    { key: 'discount', width: 15 },
    { key: 'sum', width: 20 },
  ];

  Array.from(groupedData.entries()).forEach(([metal, rows]) => {
    const metalRow = ws.addRow([metal]);
    ws.mergeCells(`A${metalRow.number}:G${metalRow.number}`);
    metalRow.getCell(1).font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };

    rows.forEach(row => {
      const calc = row.calc;

      const r = ws.addRow([
        row.groupName,
        calc.input.paymentTerm,
        calc.massDeal,
        calc.lossClient,
        calc.baseSum,
        calc.finalDiscount,
        calc.sumDeal
      ]);
      
      styleDataCell(r.getCell(1));
      styleDataCell(r.getCell(2));
      styleDataCell(r.getCell(3), true);
      r.getCell(3).numFmt = '#,##0.00 "г"';
      styleDataCell(r.getCell(4), true);
      r.getCell(4).numFmt = '0.0%';
      styleDataCell(r.getCell(5), true);
      r.getCell(5).numFmt = '#,##0';
      styleDataCell(r.getCell(6), true);
      r.getCell(6).numFmt = '0.0%';
      styleDataCell(r.getCell(7), true, true);
      r.getCell(7).numFmt = '#,##0';
    });
  });

  ws.addRow([]);
  const sumRow = ws.addRow(['ИТОГО К ОПЛАТЕ:', '', '', '', '', '', totals.dealSum]);
  sumRow.getCell(1).font = { bold: true };
  
  const totalCell = sumRow.getCell(7);
  totalCell.font = { bold: true };
  totalCell.alignment = { horizontal: 'right' };
  totalCell.numFmt = '#,##0 "руб."';

  ws.addRow([]);
  ws.addRow([]);
  ws.addRow(['С условиями согласен: ___________________ / ___________________']);
  ws.addRow(['М.П.']);

  const dateStr = new Date().toLocaleDateString('ru-RU').replace(/\./g, '-');
  const safeName = clientName ? clientName.replace(/[^a-zа-я0-9\s]/gi, '').trim().replace(/\s+/g, '_') : 'Без_имени';

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), `Спецификация_Агентский_${safeName}_${dateStr}.xlsx`);
};

export const downloadAgencyPriceListXLSX = async (data: AgencyPriceListRow[], paymentTerm: string, evalSum: number, clientName: string, clientInn: string, markupPrice: number) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Прайс-лист Агентский');

  ws.addRow([]);
  const headerRow = ws.addRow(['', 'ПРАЙС-ЛИСТ (АГЕНТСКИЙ)']);
  headerRow.getCell(2).font = { bold: true, size: 20, color: { argb: 'FF0F172A' } };

  ws.addRow([]);

  const dateRow = ws.addRow(['Дата формирования:', new Date().toLocaleDateString('ru-RU')]);
  dateRow.getCell(1).font = { color: { argb: 'FF64748B' }, size: 10 };
  dateRow.getCell(2).font = { bold: true, color: { argb: 'FF0F172A' }, size: 11 };

  const clientRow = ws.addRow(['Клиент:', clientName || '-']);
  clientRow.getCell(1).font = { color: { argb: 'FF64748B' }, size: 10 };
  clientRow.getCell(2).font = { bold: true, color: { argb: 'FF0F172A' }, size: 11 };

  const termRow = ws.addRow(['Условия оплаты:', paymentTerm || '-']);
  termRow.getCell(1).font = { color: { argb: 'FF64748B' }, size: 10 };
  termRow.getCell(2).font = { bold: true, color: { argb: 'FF0F172A' }, size: 11 };

  const markupRow = ws.addRow(['Наценка:', markupPrice]);
  markupRow.getCell(1).font = { color: { argb: 'FF64748B' }, size: 10 };
  const markupCell = markupRow.getCell(2);
  markupCell.font = { bold: true, color: { argb: 'FF0F172A' }, size: 11 };
  markupCell.numFmt = '0.0%';

  const sumRow = ws.addRow(['База для расчета скидки:', evalSum]);
  sumRow.getCell(1).font = { color: { argb: 'FF64748B' }, size: 10 };
  const sumCell = sumRow.getCell(2);
  sumCell.font = { bold: true, color: { argb: 'FF0F172A' }, size: 11 };
  sumCell.numFmt = '# ##0 ₽';

  ws.addRow([]);

  const tableHeader = ws.addRow(['Аналитическая Группа', 'Группа Рарус', 'Потери, %', 'Базовая работа, ₽', 'Скидка, %', 'Итоговая работа, ₽', 'Итого сумма, ₽']);
  tableHeader.eachCell(styleHeader);

  ws.columns = [
    { key: 'ag', width: 30 },
    { key: 'rg', width: 30 },
    { key: 'loss', width: 15 },
    { key: 'bp', width: 20 },
    { key: 'disc', width: 15 },
    { key: 'fp', width: 20 },
    { key: 'fs', width: 20 },
  ];

  data.forEach(row => {
    const r = ws.addRow([
      row.analyticalGroup,
      row.rarusGroup,
      row.defaultLoss,
      row.avgPrice,
      row.scoringDiscount,
      row.finalPrice,
      row.finalSum
    ]);

    styleDataCell(r.getCell(1));
    styleDataCell(r.getCell(2));
    styleDataCell(r.getCell(3), true);
    r.getCell(3).numFmt = '0.0%';
    styleDataCell(r.getCell(4), true);
    r.getCell(4).numFmt = '# ##0';
    styleDataCell(r.getCell(5), true);
    r.getCell(5).numFmt = '0.0%';
    styleDataCell(r.getCell(6), true, true);
    r.getCell(6).numFmt = '# ##0';
    styleDataCell(r.getCell(7), true, true);
    r.getCell(7).numFmt = '# ##0';
  });

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), 'PriceList_Agency.xlsx');
};

export const downloadAgencyInternalApprovalXLSX = async ({ rows, client, metrics, dominantTerm, delivery }: AgencyInternalApprovalPayload) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Согласование Агентский');

  ws.columns = [
    { key: 'metal', width: 12 },
    { key: 'group', width: 22 },
    { key: 'term', width: 18 },
    { key: 'loss', width: 12 },
    { key: 'scoring', width: 12 },
    { key: 'disc', width: 10 },
    { key: 'mass', width: 12 },
    { key: 'pricePerGr', width: 15 },
    { key: 'workSum', width: 15 },
    { key: 'sum', width: 15 },
    { key: 'margin', width: 15 },
    { key: 'rent', width: 18 },
  ];

  ws.mergeCells('A1:B1');
  const leftHeader = ws.getCell('A1');
  leftHeader.value = 'ДАННЫЕ КЛИЕНТА';
  leftHeader.font = { bold: true, size: 12, color: { argb: 'FF475569' } };

  ws.getCell('A2').value = 'Наименование:'; ws.getCell('B2').value = client.name || '-';
  ws.getCell('A3').value = 'ИНН:'; ws.getCell('B3').value = client.inn || '-';

  ws.mergeCells('K1:L1');
  const rightHeader = ws.getCell('K1');
  rightHeader.value = 'ФИНАНСОВЫЙ РЕЗУЛЬТАТ';
  rightHeader.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  rightHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }; 
  rightHeader.alignment = { horizontal: 'center' };

  const styleFinLabel = (cell: ExcelJS.Cell) => {
    cell.font = { bold: true, size: 10, color: { argb: 'FF334155' } };
    cell.alignment = { horizontal: 'right' };
  };

  ws.getCell('K2').value = 'Товарооборот (с НДС):'; ws.getCell('L2').value = metrics.dealSum;
  ws.getCell('K3').value = 'Валовая маржа:'; ws.getCell('L3').value = metrics.grossMargin;
  ws.getCell('K4').value = 'Чистая маржа:'; ws.getCell('L4').value = metrics.netMargin;
  ws.getCell('K5').value = 'Маржинальность:'; ws.getCell('L5').value = metrics.netProfitability;

  ['K2', 'K3', 'K4', 'K5'].forEach(ref => styleFinLabel(ws.getCell(ref)));
  ['L2', 'L3', 'L4', 'L5'].forEach(ref => {
    const cell = ws.getCell(ref);
    cell.font = { bold: true };
    if (ref === 'L5') cell.numFmt = '0.0%';
    else cell.numFmt = '#,##0 "₽"';
  });

  ws.addRow([]); ws.addRow([]);

  const headers = ['Металл', 'Группа', 'Условия', 'Потери клиента, %', 'Скоринг, %', 'Скидка, %', 'Масса, г', 'Работа (за грамм), ₽', 'Работа (итого), ₽', 'Сумма (с учетом металла), ₽', 'Маржа, ₽', 'Маржинальность, %'];
  const headerRow = ws.addRow(headers);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FF64748B' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } } };
  });

  rows.forEach((row) => {
    const c = row.calc;
    const workPerGram = c.massDeal > 0 ? c.pricePerGram : null; // Агент: pricePerGram = работа/грамм

    const r = ws.addRow([
      row.metal, row.groupName, c.input.paymentTerm, c.lossClient, c.scoringDiscount, 
      c.finalDiscount, c.massDeal, workPerGram, c.workSum, c.sumDeal, c.margin, c.profitability
    ]);

    r.getCell(4).numFmt = '0.0%';
    r.getCell(5).numFmt = '0.0%';
    r.getCell(6).numFmt = '0.0%';
    r.getCell(7).numFmt = '#,##0.00';
    r.getCell(8).numFmt = workPerGram ? '#,##0' : '@';
    r.getCell(9).numFmt = '#,##0';
    r.getCell(10).numFmt = '#,##0';
    r.getCell(11).numFmt = '#,##0';
    r.getCell(12).numFmt = '0.0%';

    r.eachCell((cell) => {
      cell.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
    });

    if (c.profitability < c.localLimitMargin) {
      const bgColor = resolveLossBg(c);
      [r.getCell(11), r.getCell(12)].forEach(cell => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
        cell.font = { color: { argb: LOSS_TEXT_ARGB }, bold: true };
      });
    }
  });

  ws.addRow([]);
  const costHeader = ws.addRow(['ДОПОЛНИТЕЛЬНЫЕ ЗАТРАТЫ (без НДС)']);
  costHeader.getCell(1).font = { bold: true, size: 11, color: { argb: 'FF475569' } };
  
  const deliveryRow = ws.addRow(['Доставка за счёт компании:', null, null, null, null, null, null, null, null, null, null, Number(delivery)]);
  deliveryRow.getCell(12).numFmt = '#,##0 "₽"';
  deliveryRow.getCell(12).font = { bold: true };

  ws.addRow([]);
  ws.addRow([]);
  const commentRow = ws.addRow(['КОММЕНТАРИЙ:', null, '____________________________________________________________________________________________________']);
  commentRow.font = { bold: true, size: 10 };
  commentRow.getCell(3).protection = { locked: false };

  await ws.protect('1234', {
    selectLockedCells: true,
    selectUnlockedCells: true,
    formatCells: false,
    insertRows: false
  });

  const dateStr = new Date().toLocaleDateString('ru-RU').replace(/\./g, '-');
  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), `INTERNAL_Agency_${client.name || 'Deal'}_${dateStr}.xlsx`);
};

export const downloadAgencyImportTemplateXLSX = async (rows: AgencyTableRowData[]) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Шаблон Агентский');

  const headerRow = ws.addRow(['Группа', 'Металл', 'Проба', 'Масса', 'Сумма', 'Потери, %']);
  headerRow.eachCell(styleHeader);

  ws.columns = [
    { key: 'group', width: 35 },
    { key: 'metal', width: 15 },
    { key: 'purity', width: 10 },
    { key: 'mass', width: 15 },
    { key: 'sum', width: 15 },
    { key: 'loss', width: 15 },
  ];

  rows.forEach(row => {
    const parts = row.metal.split(' ');
    const m = parts[0] || 'Золото';
    const p = parts[1] || '585';
    
    const r = ws.addRow([row.groupName, m, p, '', '', '']);
    
    styleDataCell(r.getCell(1));
    styleDataCell(r.getCell(2));
    styleDataCell(r.getCell(3));
    styleDataCell(r.getCell(4), true);
    styleDataCell(r.getCell(5), true);
    styleDataCell(r.getCell(6), true);
  });

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), 'Шаблон_Импорта_Агентский.xlsx');
};