import { useApiStore, useAppStore, useWholesaleStore, useContractStore, useAgencyStore } from '../../src/shared';

// Снимок исходного состояния каждого стора сразу после импорта модуля (до любых мутаций тестом).
// Пять persist-синглтонов на уровне модуля (research.md D4): без явного ресета между тестами
// rowInputs/massActionType/undo-история/isTechAuth одного теста утекают в следующий.
const initialApiState = useApiStore.getState();
const initialAppState = useAppStore.getState();
const initialWholesaleState = useWholesaleStore.getState();
const initialContractState = useContractStore.getState();
const initialAgencyState = useAgencyStore.getState();

export function resetStores(): void {
  useApiStore.setState(initialApiState, true);
  useAppStore.setState(initialAppState, true);
  useWholesaleStore.setState(initialWholesaleState, true);
  useContractStore.setState(initialContractState, true);
  useAgencyStore.setState(initialAgencyState, true);
}
