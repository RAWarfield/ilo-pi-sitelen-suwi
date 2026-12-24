import type {FrameStyle,Warp} from './contracts.js';
import {activeWarp,warpPoint,unwarpPoint} from './deformation.js';
import {stylePoint,unstylePoint} from './frame-style.js';
/** Composition adapter: independent style and docking maps, ordered once
 * for both visible vectors and optical sampling. */
export function mapShape(x:number,y:number,warp?:Warp,frameStyle?:FrameStyle):[number,number]{
 const [u,v]=stylePoint(frameStyle,x,y);
 return activeWarp(warp)?warpPoint(warp,u,v):[u,v];
}
export function unmapShape(x:number,y:number,warp?:Warp,frameStyle?:FrameStyle):[number,number]{
 const [u,v]=activeWarp(warp)?unwarpPoint(warp,x,y):[x,y];
 return unstylePoint(frameStyle,u,v);
}
