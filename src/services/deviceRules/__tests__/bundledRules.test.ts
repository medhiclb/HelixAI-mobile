import {version as shippedVersion} from '../../../../package.json';
import androidBundledRules from '../../../store/bundledDeviceRules/rules.android.json';
import iosBundledRules from '../../../store/bundledDeviceRules/rules.ios.json';
import {parseDeviceRules} from '../parse';
import {Tier} from '../types';

const TIERS: Tier[] = ['low', 'mid', 'high', 'flagship'];

type RawCandidate = {
  model: string;
  draft?: unknown;
  mmproj?: unknown;
};

const rawCandidatesOf = (raw: unknown, tier: Tier): RawCandidate[] =>
  (raw as {tiers: Record<Tier, {candidates: RawCandidate[]}>}).tiers[tier]
    .candidates;

describe.each([
  ['android', androidBundledRules],
  ['ios', iosBundledRules],
] as const)('bundled %s rules', (_platform, raw) => {
  it('is a schema 2.0.0 document that keeps every candidate at the shipped app version', () => {
    const rules = parseDeviceRules(raw, shippedVersion);
    expect(rules.schemaVersion).toBe('2.0.0');
    for (const tier of TIERS) {
      const rawCandidates = rawCandidatesOf(raw, tier);
      const models = rules.tiers[tier].models;
      expect(models.map(m => m.model)).toEqual(rawCandidates.map(c => c.model));
      models.forEach((m, i) => {
        expect(m.draft !== undefined).toBe(
          rawCandidates[i].draft !== undefined,
        );
        expect(m.mmproj !== undefined).toBe(
          rawCandidates[i].mmproj !== undefined,
        );
      });
    }
  });

  // Les versions de Helix ne suivent pas celles de PocketPal : une condition
  // reprise telle quelle retirerait des modèles de la liste sans rien dire.
  it('carries no version condition and at least one model per tier', () => {
    expect(JSON.stringify(raw)).not.toContain('min_app_version');
    for (const tier of TIERS) {
      expect(rawCandidatesOf(raw, tier).length).toBeGreaterThan(0);
    }
  });
});
