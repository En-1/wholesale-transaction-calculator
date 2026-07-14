export interface RowLike {
  id: string;
  metal: string;
  groupName: string;
  analyticalGroupName: string;
  calc: unknown;
}

/**
 * rawRows (сырые строки фикстуры) сознательно опущены — это входные данные, уже зафиксированные
 * самой фикстурой; снапшот фокусируется на ВЫЧИСЛЕННОМ calc (REQ-1.4).
 */
export function summarizeGrouped(groupedData: Map<string, RowLike[]>) {
  return Array.from(groupedData.entries()).map(([key, rows]) => [
    key,
    rows.map((r) => ({
      id: r.id,
      metal: r.metal,
      groupName: r.groupName,
      analyticalGroupName: r.analyticalGroupName,
      calc: r.calc,
    })),
  ]);
}
