import type {Catalog,GlyphResolver} from './contracts.js';
import {createResolver} from './glyphs.js';
/** Shared I/O boundary. Both views use the same original vector catalog and engine. */
export async function loadCatalog():Promise<Catalog>{
 const r=await fetch(new URL('../assets/catalog.json',import.meta.url));if(!r.ok)throw Error('Glyph catalog: '+r.status);
 return await r.json() as Catalog;
}

export async function loadGlyphs():Promise<GlyphResolver>{return createResolver(await loadCatalog())}
