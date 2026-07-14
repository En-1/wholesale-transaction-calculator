import { useApiStore, useWholesaleStore, useContractStore, useAgencyStore } from '../../src/shared';

// Снимок исходного состояния каждого стора сразу после импорта модуля (до любых мутаций тестом).
// Все четыре — persist-синглтоны на уровне модуля (research.md D4): без явного ресета между
// тестами rowInputs/massActionType/undo-история одного теста утекают в следующий.
const initialApiState = useApiStore.getState();
const initialWholesaleState = useWholesaleStore.getState();
const initialContractState = useContractStore.getState();
const initialAgencyState = useAgencyStore.getState();

export function resetStores(): void {
  useApiStore.setState(initialApiState, true);
  useWholesaleStore.setState(initialWholesaleState, true);
  useContractStore.setState(initialContractState, true);
  useAgencyStore.setState(initialAgencyState, true);
}
