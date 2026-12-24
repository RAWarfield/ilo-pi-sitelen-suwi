import {activeWarp,warpBounds} from './deformation.js';
import {orientArtwork} from './head-components.js';
import type {Asset,Content,Drawing,PenStyle,MeldSpec,OrientationSpec} from './contracts.js';
/** Adapters from resolved vector assets into paintable content. */
const empty:Drawing={kind:'group',children:[]};
export const assetContent=(asset:Asset,pen?:PenStyle,meld?:MeldSpec,orientation?:OrientationSpec):Content=>{
 const f=100/Math.max(asset.width,asset.height);
 return {natural:{w:asset.width*f,h:asset.height*f},deformable:!!asset.ink&&!!asset.faces,draw:(box,warp)=>{const drawing={kind:'asset' as const,asset,box,pen,...(meld?{meld}:{}),...(activeWarp(warp)?{warp}:{})};return orientArtwork(drawing,orientation)??{drawing,bounds:activeWarp(warp)?warpBounds(box,warp):box}}};
};
export const invisible:Content={natural:{w:100,h:100},draw:b=>({drawing:empty,bounds:b})};
export const placeholder=(label:string):Content=>({natural:{w:100,h:100},draw:box=>({drawing:{kind:'placeholder',box,label},bounds:box})});
