import { describe, it, expect } from 'vitest';
import { buildApiSnapshotFromRawMatrices } from '../../src/shared';
import { loadApiSnapshotFixture, fixtureToApiDataSnapshot } from '../helpers/seedApiStore';

// REQ-1.3: .parsed фикстуры и результат buildApiSnapshotFromRawMatrices(.raw) должны совпадать —
// иначе golden-снапшоты, засеянные напрямую из .parsed, не эквивалентны реальному пути fetch->parse.
describe('ApiDataSnapshot: .parsed фикстуры === buildApiSnapshotFromRawMatrices(.raw)', () => {
  const fixture = loadApiSnapshotFixture();
  const expected = fixtureToApiDataSnapshot(fixture);
  const actual = buildApiSnapshotFromRawMatrices(
    fixture.state.export.raw,
    fixture.state.terms.raw,
    fixture.state.scoring.raw,
    fixture.state.const.raw,
    fixture.state.metal.raw,
  );

  it('export совпадает построчно', () => {
    expect(actual.export).toEqual(expected.export);
  });

  it('terms совпадает (включая фильтр USE==="TRUE")', () => {
    expect(actual.terms).toEqual(expected.terms);
  });

  it('scoring совпадает построчно', () => {
    expect(actual.scoring).toEqual(expected.scoring);
  });

  it('const совпадает (Dict, не массив)', () => {
    expect(actual.const).toEqual(expected.const);
  });

  it('metal совпадает построчно', () => {
    expect(actual.metal).toEqual(expected.metal);
  });

  it('фикстура внутренне консистентна: 435 строк export, 54 scoring, 5 terms (после USE-фильтра), 18 metal', () => {
    expect(fixture.state.export.parsed.length).toBe(435);
    expect(fixture.state.scoring.parsed.length).toBe(54);
    expect(fixture.state.terms.parsed.length).toBe(5);
    expect(fixture.state.metal.parsed.length).toBe(18);
  });
});
