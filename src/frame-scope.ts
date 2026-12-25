import type {Command} from './contracts.js';
/** Affine modifiers before '[' act on the frame, not the infix. */
export const FRAME_TRANSFORMS:ReadonlySet<Command>=new Set(['*','r','~','@','%']);
