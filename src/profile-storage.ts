import {PROFILE_KEY,BUILTIN_DEFAULTS,validateProfile,type DefaultProfile} from './default-profile.js';
export function readProfile():DefaultProfile{
 try{const value=localStorage.getItem(PROFILE_KEY);return value?validateProfile(JSON.parse(value)):BUILTIN_DEFAULTS}catch{return BUILTIN_DEFAULTS}
}
export function saveProfile(profile:DefaultProfile):boolean{
 try{localStorage.setItem(PROFILE_KEY,JSON.stringify(profile));return true}catch{return false}
}
