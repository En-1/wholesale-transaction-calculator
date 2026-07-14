import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { useApiStore, type ApiDataSnapshot } from '../../src/shared';

interface FixtureSheet {
  raw: string[][];
  parsed: Record<string, string>[];
}

interface FixtureConstSheet {
  raw: string[][];
  parsed: Record<string, string>;
}

export interface ApiSnapshotFixture {
  state: {
    export: FixtureSheet;
    terms: FixtureSheet;
    scoring: FixtureSheet;
    const: FixtureConstSheet;
    metal: FixtureSheet;
    isError: boolean;
    isLoading: boolean;
  };
  version: number;
}

// process.cwd() — vitest всегда запускается из корня репозитория (npm test / npm run test:golden);
// import.meta.url здесь ненадёжен (под vite-node не всегда file:-схема, ловили TypeError на Windows).
const FIXTURE_PATH = join(process.cwd(), 'tests', 'fixtures', 'api-snapshot-2026-07-13.json');

/** Пиновый ApiDataSnapshot (docs/phase-1-task-spec.md REQ-1.3) — читается один раз на процесс. */
let cachedFixture: ApiSnapshotFixture | null = null;

export function loadApiSnapshotFixture(): ApiSnapshotFixture {
  if (!cachedFixture) {
    cachedFixture = JSON.parse(readFileSync(FIXTURE_PATH, 'utf-8')) as ApiSnapshotFixture;
  }
  return cachedFixture;
}

/** `.state` фикстуры уже имеет форму ApiDataSnapshot (см. research.md D2) — лишние поля (isError/isLoading) отбрасываются. */
export function fixtureToApiDataSnapshot(fixture: ApiSnapshotFixture): ApiDataSnapshot {
  const { export: exportSheet, terms, scoring, const: constSheet, metal } = fixture.state;
  return {
    export: exportSheet,
    terms,
    scoring,
    const: constSheet,
    metal,
  } as unknown as ApiDataSnapshot;
}

/** Засевает useApiStore тем же путём, что реальный fetch (`setApiData`) — без сети. */
export function seedApiStore(fixture: ApiSnapshotFixture = loadApiSnapshotFixture()): ApiDataSnapshot {
  const snapshot = fixtureToApiDataSnapshot(fixture);
  useApiStore.getState().setApiData(snapshot);
  return snapshot;
}
