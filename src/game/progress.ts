import type { GameState } from '../systems/save';
import type { EvidenceDef } from './types';

/**
 * What every investigable thing counts for in a chapter:
 * - required:    must be secured to move on (EvidenceDef.required)
 * - optional:    evidence that never blocks progress, but feeds the case board,
 *                relations, deductions and the ending judgement
 * - observation: looked at for a line of extra information, not evidence
 * - event:       a story beat that fires once its conditions are met
 */
export type ClueKind = 'required' | 'optional' | 'observation' | 'event';

export interface Count {
  have: number;
  total: number;
}

export interface ChapterProgress {
  required: Count;
  optional: Count;
  /** Observations looked at (not evidence). */
  observed: number;
  /** All required evidence secured. */
  requiredDone: boolean;
}

export function kindOf(def: EvidenceDef): ClueKind {
  return def.required ? 'required' : 'optional';
}

/**
 * Where the chapter stands, read only from the saved state (evidence ids and
 * examined ids), so it is the same after a reload and needs nothing re-examined.
 */
export function chapterProgress(st: Pick<GameState, 'evidence' | 'examined'>, defs: EvidenceDef[], observations: string[]): ChapterProgress {
  const have = new Set(st.evidence);
  const req = defs.filter((d) => d.required);
  const opt = defs.filter((d) => !d.required);
  const required = { have: req.filter((d) => have.has(d.id)).length, total: req.length };
  return {
    required,
    optional: { have: opt.filter((d) => have.has(d.id)).length, total: opt.length },
    observed: observations.filter((id) => st.examined.includes(id)).length,
    requiredDone: required.have >= required.total,
  };
}
