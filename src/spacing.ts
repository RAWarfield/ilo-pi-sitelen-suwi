import {BUILTIN_DEFAULTS} from './default-profile.js';
/** Default inter-block gap in 100-unit nominal glyph coordinates.
 * Keep the default overlap slight even for explicitly tiny allocations;
 * larger explicit gaps remain under the author's control. */
export const DEFAULT_GAP=BUILTIN_DEFAULTS.gap;
export function advance(extent:number,gap:number,automatic=false):number{
 return automatic||gap===DEFAULT_GAP?Math.max(extent/2,extent+gap):extent+gap;
}
