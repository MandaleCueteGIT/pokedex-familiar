// Servidor privado de Pokédex Familiar para GitHub Pages.
// Configuración mediante propiedades del script, nunca en GitHub.
const PROFILE = 'pokedex-familiar-profile-v1';
const PHOTO = 'pokedex-familiar-photo-v1';
function answer_(x) { return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON); }
function equal_(a,b) { a=String(a||''); b=String(b||''); let n=a.length^b.length; for(let i=0;i<Math.max(a.length,b.length);i++) n|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0); return n===0; }
function fail_(message) { const e=new Error(message); e.publicMessage=message; throw e; }
function root_() { const id=PropertiesService.getScriptProperties().getProperty('ROOT_FOLDER_ID'); if(!id) fail_('Falta ROOT_FOLDER_ID'); return DriveApp.getFolderById(id); }
function info_(obj) { try { return JSON.parse(obj.getDescription()||'{}'); } catch(e) { return {}; } }
function inside_(obj,parent) { const it=obj.getParents(); while(it.hasNext()) if(it.next().getId()===parent.getId()) return true; return false; }
function profile_(id) { const f=DriveApp.getFolderById(String(id)); if(f.isTrashed()||!inside_(f,root_())||info_(f).kind!==PROFILE) fail_('Perfil no encontrado'); return f; }
function photo_(id,folder) { const f=DriveApp.getFileById(String(id)); if(f.isTrashed()||!inside_(f,folder)||info_(f).kind!==PHOTO) fail_('Foto no encontrada'); return f; }
function profileData_(f) { const d=info_(f); return {id:f.getId(),name:f.getName(),avatar:d.avatar,created:d.created}; }
function photoData_(f) { const d=info_(f); return {id:f.getId(),pokemon:d.pokemon,created:d.created}; }
function prop_(){return PropertiesService.getScriptProperties();}
function sign_(s,key){return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s,key)).replace(/=+$/,'');}
// A trusted device receives a revocable signed session, never the family password.
const DEVICE_TTL=365*86400000;
const DEVICE_PREFIX='DEVICE_SESSION_';
function sessionKey_(secret,password){return sign_('pokedex-familiar-device-v1:'+password,secret);}
function token_(key,id){id=id||Utilities.getUuid();const expiry=Date.now()+DEVICE_TTL;const val=String(expiry)+'.'+id;prop_().setProperty(DEVICE_PREFIX+id,String(expiry));return val+'.'+sign_(val,key);}
function validToken_(token,key){const parts=String(token||'').split('.');if(parts.length!==3||!/^\d+$/.test(parts[0])||!(/^[a-f0-9-]{36}$/i.test(parts[1]))||Number(parts[0])<=Date.now()||!equal_(parts[2],sign_(parts[0]+'.'+parts[1],key)))return false;return Number(prop_().getProperty(DEVICE_PREFIX+parts[1])||0)>=Number(parts[0]);}
function cleanDevices_(){const p=prop_(),all=p.getProperties(),now=Date.now();for(const k of Object.keys(all))if(k.startsWith(DEVICE_PREFIX)&&Number(all[k])<=now)p.deleteProperty(k);}
function renewDevice_(token,key){const parts=token.split('.');if(Number(parts[0])-Date.now()>30*86400000)return null;const lock=LockService.getScriptLock();lock.waitLock(5000);try{if(!validToken_(token,key))return null;return token_(key,parts[1]);}finally{lock.releaseLock();}}
function revokeDevice_(token){const lock=LockService.getScriptLock();lock.waitLock(5000);try{prop_().deleteProperty(DEVICE_PREFIX+token.split('.')[1]);}finally{lock.releaseLock();}}
function limited_(key,max,windowMs){const lock=LockService.getScriptLock();lock.waitLock(5000);try{const p=prop_(), now=Date.now();let v=JSON.parse(p.getProperty(key)||'null');if(!v||v.until<=now)v={n:0,until:now+windowMs};if(v.n>=max)return false;v.n++;p.setProperty(key,JSON.stringify(v));return true;}finally{lock.releaseLock();}}
function image_(value){if(typeof value!=='string'||value.length>1600000||!/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(value))fail_('Foto JPEG inválida o demasiado grande.');return value;}
function getJson_(url,options){
 const ai=url==='https://api.openai.com/v1/responses';
 let r;try{r=UrlFetchApp.fetch(url,Object.assign({muteHttpExceptions:true},options||{}));}catch(e){fail_(ai?'OpenAI: no se pudo conectar desde Apps Script. Revisá permisos de solicitudes externas y cuotas de Google.':'PokéAPI: no se pudo conectar.');}
 const status=r.getResponseCode();
 if(status<200||status>=300){
  if(ai){
   let code='',kind='';try{const j=JSON.parse(r.getContentText());code=String(j.error&&j.error.code||'');kind=String(j.error&&j.error.type||'');}catch(e){}
   if(status===401)fail_('OpenAI 401: clave inválida, vencida o revocada. Revisá OPENAI_API_KEY.');
   if(status===403)fail_('OpenAI 403: acceso denegado. Revisá Responses: Write y permisos del modelo en el proyecto.');
   if(status===429){if(code==='insufficient_quota'||kind==='insufficient_quota'||code==='billing_hard_limit_reached')fail_('OpenAI 429: saldo o cuota de facturación insuficiente. Revisá Billing y límites de gasto de la clave.');fail_('OpenAI 429: límite de solicitudes o cuota alcanzado. Revisá uso y límites.');}
   if(status===404)fail_('OpenAI 404: modelo no disponible para el proyecto. Revisá OPENAI_MODEL y los modelos permitidos.');
   if(status===400){const allowed=['invalid_image','invalid_image_format','image_too_large','invalid_base64_image','invalid_json_schema','model_not_found','unsupported_value','invalid_request_error','invalid_image_url','context_length_exceeded','unsupported_parameter'];const safe=allowed.includes(code)?' ('+code+')':'';fail_('OpenAI 400'+safe+': solicitud rechazada. Revisá imagen, modelo o formato de respuesta.');}
   fail_('OpenAI HTTP '+status+': el servicio no pudo completar el reconocimiento.');
  }
  if(status===404)fail_('PokéAPI 404: Pokémon no encontrado.');
  fail_('PokéAPI HTTP '+status+': servicio de fichas no disponible.');
 }
 try{return JSON.parse(r.getContentText());}catch(e){fail_((ai?'OpenAI':'PokéAPI')+': respuesta no válida.');}
}
function detail_(key){key=String(key||'').toLowerCase();if(!/^[a-z0-9-]{1,80}$/.test(key))fail_('Pokémon inválido.');const base='https://pokeapi.co/api/v2/';const p=getJson_(base+'pokemon/'+key),s=getJson_(base+'pokemon-species/'+p.species.name);const types={normal:'Normal',fire:'Fuego',water:'Agua',electric:'Eléctrico',grass:'Planta',ice:'Hielo',fighting:'Lucha',poison:'Veneno',ground:'Tierra',flying:'Volador',psychic:'Psíquico',bug:'Bicho',rock:'Roca',ghost:'Fantasma',dragon:'Dragón',dark:'Siniestro',steel:'Acero',fairy:'Hada',stellar:'Astral'};const n=s.names.find(x=>x.language.name==='es'),name=n?n.name:s.name;const es=s.flavor_text_entries.filter(x=>x.language.name==='es');return {id:p.id,number:s.id,key:p.name,name:p.name===s.name?name:name+' ('+p.name.slice(s.name.length+1).replace(/-/g,' ')+')',species:name,types:p.types.map(x=>types[x.type.name]||x.type.name),description:es.length?es[es.length-1].flavor_text.replace(/\s+/g,' ').trim():'Sin descripción en español.',art:(p.sprites.other&&p.sprites.other['official-artwork']&&p.sprites.other['official-artwork'].front_default)||p.sprites.front_default||'',wiki:'https://www.wikidex.net/wiki/'+encodeURIComponent(name.replace(/ /g,'_'))};}
// Fingerprints live on the corresponding confirmed Drive photo, not a public index.
// A deleted photo is excluded immediately, and its metadata follows it to trash.
function validFeature_(f){return !!f&&f.v===1&&typeof f.vector==='string'&&/^[A-Za-z0-9+/]{1367}=$/.test(f.vector)&&typeof f.hash==='string'&&/^[a-f0-9]{32}$/.test(f.hash)&&typeof f.colors==='string'&&/^[A-Za-z0-9+/]{64}$/.test(f.colors)&&typeof f.exact==='string'&&/^(?:[a-f0-9]{64})?$/.test(f.exact);}
function cleanFeature_(f){if(!validFeature_(f))return null;return {v:1,vector:f.vector,hash:f.hash,colors:f.colors,exact:f.exact};}
function memoryIndex_(){
 const refs=[],pending=[];let pendingCount=0;
 const folders=root_().getFolders();
 while(folders.hasNext()){
  const folder=folders.next();if(folder.isTrashed()||info_(folder).kind!==PROFILE)continue;
  const photos=folder.getFiles();
  while(photos.hasNext()){
   const file=photos.next();if(file.isTrashed())continue;
   const d=info_(file),p=d.pokemon;if(d.kind!==PHOTO||!p||!Number.isInteger(p.id)||p.id<1||!Number.isInteger(p.number)||p.number<1||p.number>1025||typeof p.name!=='string')continue;
   const feature=cleanFeature_(d.feature);
   if(feature)refs.push({id:p.id,number:p.number,name:p.name,feature});
   else{pendingCount++;if(pending.length<4)pending.push({profileId:folder.getId(),photoId:file.getId()});}
  }
 }
 return {refs,pending,pendingCount};
}
function learnExisting_(d){
 const feature=cleanFeature_(d.feature);if(!feature)fail_('Huella visual inválida.');
 const lock=LockService.getScriptLock();lock.waitLock(5000);
 try{const file=photo_(d.photoId,profile_(d.profileId)),data=info_(file);if(!validFeature_(data.feature)){data.feature=feature;file.setDescription(JSON.stringify(data));}return true;}
 finally{lock.releaseLock();}
}
function doGet(){return answer_({ok:true,message:'Pokédex Familiar API'});}
function doPost(e){try{if(!e.postData||e.postData.contents.length>1700000)fail_('Solicitud inválida.');const b=JSON.parse(e.postData.contents),d=b.data||{},p=prop_(),password=p.getProperty('FAMILY_PASSWORD'),secret=p.getProperty('SESSION_SECRET');if(!password||password.length<16||!secret||secret.length<32)fail_('Falta configurar el acceso familiar.');const deviceKey=sessionKey_(secret,password);if(b.action==='login'){if(!limited_('LOGIN_COUNT',20,600000))fail_('Demasiados intentos. Probá más tarde.');if(!equal_(d.password,password))return answer_({ok:false,code:'AUTH',error:'Contraseña incorrecta.'});cleanDevices_();return answer_({ok:true,data:{token:token_(deviceKey)}});}if(!validToken_(b.token,deviceKey))return answer_({ok:false,code:'AUTH',error:'Ingresá con el acceso familiar.'});let result;
if(b.action==='logout'){revokeDevice_(b.token);result=true;}
else if(b.action==='status')result={mode:'drive',recognition:'local',memory:1,token:renewDevice_(b.token,deviceKey)};
else if(b.action==='memoryIndex')result=memoryIndex_();
else if(b.action==='learnExisting')result=learnExisting_(d);
else if(b.action==='detail')result=detail_(d.key);
else if(b.action==='recognize')fail_('El reconocimiento se ejecuta en el navegador. Actualizá la Pokédex.');
else if(b.action==='profiles'){const it=root_().getFolders();result=[];while(it.hasNext()){const f=it.next();if(!f.isTrashed()&&info_(f).kind===PROFILE)result.push(profileData_(f));}}
else if(b.action==='createProfile'){const name=String(d.name||'').trim();if(!name||name.length>32)fail_('Nombre inválido.');if(!limited_('PROFILE_COUNT',20,86400000))fail_('Límite de perfiles diarios.');const f=root_().createFolder(name);f.setDescription(JSON.stringify({kind:PROFILE,avatar:['⚡','🔥','💧','🌿','🌙','⭐'].includes(d.avatar)?d.avatar:'⚡',created:new Date().toISOString()}));result=profileData_(f);}
else if(['collection','save','media','delete'].includes(b.action)){const folder=profile_(d.profileId);if(b.action==='collection'){const it=folder.getFiles();result=[];while(it.hasNext()){const f=it.next();if(!f.isTrashed()&&info_(f).kind===PHOTO)result.push(photoData_(f));}}else if(b.action==='save'){const bytes=Utilities.base64Decode(image_(d.image));const pokemon=detail_(d.key);const name=String(pokemon.name).replace(/[^a-zA-Z0-9 _-]/g,'_').slice(0,50);const f=folder.createFile(Utilities.newBlob(bytes,'image/jpeg',String(pokemon.number).padStart(4,'0')+'_'+name+'_'+Utilities.getUuid().slice(0,8)+'.jpg'));f.setDescription(JSON.stringify({kind:PHOTO,pokemon,created:new Date().toISOString(),feature:cleanFeature_(d.feature)}));result=photoData_(f);}else{const f=photo_(d.photoId,folder);if(b.action==='media')result=Utilities.base64Encode(f.getBlob().getBytes());else{f.setTrashed(true);result=true;}}}else fail_('Acción desconocida.');return answer_({ok:true,data:result});}catch(e){return answer_({ok:false,error:e.publicMessage||'Error interno de Apps Script. Revisá Ejecuciones en el editor.'});}}