/* Local species classifier. Model by Sutadasuto; see README for provenance.
   Images are processed entirely in this browser; no inference API. */
(() => {
'use strict';
const MODEL='https://raw.githubusercontent.com/Sutadasuto/pokedex_android/2d7aefcc6465dbf2dde9794fdd8702bc33b81571/app/src/main/assets/pokemon_classifier_1025.onnx';
const MODEL_BYTES=32412951;
const CDN='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
const CACHE='pokedex-local-model-1025-v1';
let ready=null,queue=Promise.resolve();
function loadRuntime(){
 if(window.ort)return Promise.resolve(window.ort);
 return new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=CDN+'ort.min.js';script.async=true;script.crossOrigin='anonymous';
  const timer=setTimeout(()=>{script.remove();reject(Error('No se pudo descargar el motor de reconocimiento. Revisá Internet y reintentá.'));},60000);
  script.onload=()=>{clearTimeout(timer);window.ort?resolve(window.ort):reject(Error('El motor local no se inició.'));};
  script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('No se pudo cargar ONNX Runtime. Revisá Internet.'));};
  document.head.append(script);
 });
}
async function modelBytes(report){
 let cache=null;try{if('caches'in window)cache=await caches.open(CACHE);}catch{}
 try{if(cache){const hit=await cache.match(MODEL);if(hit){const buf=await hit.arrayBuffer();if(buf.byteLength===MODEL_BYTES){report('Modelo guardado en este dispositivo.');return buf;}await cache.delete(MODEL);}}}catch{}
 report('Descargando modelo de 32 MB por primera vez…');
 let response;try{response=await fetch(MODEL,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer'});}catch{throw Error('No se pudo descargar el modelo. Revisá la conexión a Internet.');}
 if(!response.ok)throw Error('Descarga del modelo: HTTP '+response.status+'. Reintentá más tarde.');
 let buf;
 if(response.body&&response.body.getReader){
  const reader=response.body.getReader(),bytes=new Uint8Array(MODEL_BYTES);let received=0;
  for(;;){const {done,value}=await reader.read();if(done)break;if(received+value.length>MODEL_BYTES){await reader.cancel();throw Error('El tamaño del modelo no coincide.');}bytes.set(value,received);received+=value.length;report('Descargando modelo… '+Math.floor(received/MODEL_BYTES*100)+'%');}
  if(received!==MODEL_BYTES)throw Error('Descarga incompleta. Volvé a intentar.');buf=bytes.buffer;
 }else{buf=await response.arrayBuffer();}
 if(buf.byteLength!==MODEL_BYTES)throw Error('Descarga incompleta del modelo.');
 if(cache)try{await cache.put(MODEL,new Response(buf,{headers:{'Content-Type':'application/octet-stream'}}));}catch{}
 return buf;
}
async function init(report){
 if(!('WebAssembly'in window))throw Error('Este navegador no admite el reconocimiento local. Probá Chrome o Safari actualizado.');
 if(!ready)ready=(async()=>{
  report('Preparando inteligencia artificial local…');
  const runtime=await loadRuntime();runtime.env.wasm.numThreads=1;runtime.env.wasm.wasmPaths=CDN;
  const response=await fetch('./pokemon-labels.json',{cache:'force-cache'});
  if(!response.ok)throw Error('No se pudo cargar la lista de Pokémon.');
  const labels=await response.json();
  if(labels.length!==1025||new Set(labels.map(x=>x.id)).size!==1025||labels.some((x,i)=>x.index!==i||x.id<1||x.id>1025||typeof x.name!=='string'))throw Error('Las etiquetas del modelo no son válidas.');
  const bytes=await modelBytes(report);report('Iniciando el modelo en este dispositivo…');
  let session;try{session=await runtime.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'});}catch{throw Error('No se pudo iniciar el modelo local. Probá otro navegador o un dispositivo con más memoria.');}
  if(session.inputNames.length!==1||session.outputNames.length!==1){await session.release();throw Error('El formato del modelo no coincide.');}
  return {runtime,session,labels};
 })().catch(e=>{ready=null;throw e;});
 return ready;
}
async function tensorFor(dataURL,runtime){
 const image=new Image();image.src=dataURL;await image.decode();
 const canvas=document.createElement('canvas');canvas.width=224;canvas.height=224;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='white';ctx.fillRect(0,0,224,224);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,224,224);
 const rgba=ctx.getImageData(0,0,224,224).data,N=224*224,arr=new Float32Array(3*N),mean=[.485,.456,.406],std=[.229,.224,.225];
 for(let c=0;c<3;c++)for(let i=0;i<N;i++)arr[c*N+i]=(rgba[4*i+c]/255-mean[c])/std[c];
 return new runtime.Tensor('float32',arr,[1,3,224,224]);
}
function ranked(logits,labels){
 if(logits.length!==labels.length||Array.from(logits).some(x=>!Number.isFinite(x)))throw Error('El modelo devolvió un resultado inesperado.');
 const max=Math.max(...logits);const weights=Array.from(logits,x=>Math.exp(x-max)),sum=weights.reduce((a,b)=>a+b,0);
 const top=weights.map((w,i)=>({i,score:w/sum})).sort((a,b)=>b.score-a.score).slice(0,4);
 const certainty=top[0].score>=.8&&top[0].score-top[1].score>=.45?'high':'uncertain';
 return {certainty,candidates:top.map(({i,score})=>{const l=labels[i];return {number:l.id,key:String(l.id),name:l.name.split('-').map(s=>s.charAt(0).toUpperCase()+s.slice(1)).join(' '),art:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/'+l.id+'.png',score};})};
}
// Compact versioned visual memory: classifier activation pattern + perceptual
// hashes + coarse color layout. Matching happens locally, not in Drive.
function encodeBytes(arr){return btoa(String.fromCharCode(...arr));}
function decodeBytes(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
function visualVector(logits){const avg=logits.reduce((s,x)=>s+x,0)/logits.length;const norm=Math.sqrt(logits.reduce((s,x)=>s+(x-avg)**2,0))||1;const a=Uint8Array.from(logits,x=>Math.max(0,Math.min(254,Math.round(127+600*(x-avg)/norm))));return encodeBytes(a);}
async function fingerprint(dataURL,logits){
 const im=new Image();im.src=dataURL;await im.decode();
 const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});
 function pixels(w,h){c.width=w;c.height=h;ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(im,0,0,w,h);return ctx.getImageData(0,0,w,h).data;}
 function lum(a,i){return .299*a[i*4]+.587*a[i*4+1]+.114*a[i*4+2];}
 const horizontal=pixels(9,8),vertical=pixels(8,9),bits=[];
 for(let y=0;y<8;y++)for(let x=0;x<8;x++)bits.push(lum(horizontal,y*9+x)>lum(horizontal,y*9+x+1)?1:0);
 for(let y=0;y<8;y++)for(let x=0;x<8;x++)bits.push(lum(vertical,y*8+x)>lum(vertical,(y+1)*8+x)?1:0);
 let hash='';for(let i=0;i<bits.length;i+=4)hash+=parseInt(bits.slice(i,i+4).join(''),2).toString(16);
 const rgb=pixels(4,4),colors=[];for(let i=0;i<16;i++)colors.push(rgb[i*4],rgb[i*4+1],rgb[i*4+2]);
 let exact='';try{const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(dataURL));exact=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');}catch{}
 return {v:1,vector:visualVector(logits),hash,colors:encodeBytes(colors),exact};
}
function validFeature(f){return !!f&&f.v===1&&typeof f.vector==='string'&&/^[A-Za-z0-9+/]{1367}=$/.test(f.vector)&&typeof f.hash==='string'&&/^[a-f0-9]{32}$/.test(f.hash)&&typeof f.colors==='string'&&/^[A-Za-z0-9+/]{64}$/.test(f.colors)&&typeof f.exact==='string'&&/^(?:[a-f0-9]{64})?$/.test(f.exact);}
function similarity(a,b){
 if(!validFeature(a)||!validFeature(b))return null;
 if(a.exact&&a.exact===b.exact)return {score:1,exact:true,near:true};
 const av=decodeBytes(a.vector),bv=decodeBytes(b.vector);let dot=0,aa=0,bb=0;for(let i=0;i<av.length;i++){const x=av[i]-127,y=bv[i]-127;dot+=x*y;aa+=x*x;bb+=y*y;}
 const cosine=aa&&bb?dot/Math.sqrt(aa*bb):0;
 const ac=decodeBytes(a.colors),bc=decodeBytes(b.colors);let cd=0;for(let i=0;i<ac.length;i++)cd+=Math.abs(ac[i]-bc[i]);cd/=ac.length*255;
 const pop=[0,1,1,2,1,2,2,3,1,2,2,3,2,3,3,4];let hd=0;for(let i=0;i<32;i++)hd+=pop[parseInt(a.hash[i],16)^parseInt(b.hash[i],16)];
 const near=hd<=10&&cd<=.11&&cosine>=.80;
 // Activation patterns alone can confuse related species. Require strong
 // visual agreement or unusually high activation similarity for suggestions.
 if(!near&&cosine<.94)return null;
 return {score:near?Math.min(.995,.94+.04*(1-hd/128)+.015*(1-cd)):Math.min(.94,cosine*.96),exact:false,near};
}
function mergeMemory(data,refs){
 if(!validFeature(data.feature)||!Array.isArray(refs))return data;
 const best=new Map();
 for(const ref of refs){if(!ref||!Number.isInteger(ref.id)||ref.id<1||!Number.isInteger(ref.number)||ref.number<1||ref.number>1025||typeof ref.name!=='string')continue;const m=similarity(data.feature,ref.feature);if(!m)continue;const prev=best.get(ref.id);if(!prev||m.score>prev.score)best.set(ref.id,{...m,id:ref.id,number:ref.number,key:String(ref.id),name:ref.name,art:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/'+ref.id+'.png',learned:true});}
 const matches=[...best.values()].sort((a,b)=>b.score-a.score);
 if(!matches.length)return data;
 const first=matches[0],second=matches[1],conflict=second&&first.score-second.score<.035;
 // Conflicting examples are shown side by side, never auto-confirmed.
 const chosen=matches.slice(0,conflict?2:1);
 const used=new Set(chosen.map(x=>x.key));
 const candidates=[...chosen,...data.candidates.filter(x=>!used.has(x.key))].slice(0,4);
 return {...data,candidates,certainty:first.exact&&!conflict?'high':'uncertain',memory:true,memoryConflict:!!conflict};
}
async function run(image,report){
 const {runtime,session,labels}=await init(report);report('Analizando colores, formas y características…');
 await new Promise(r=>setTimeout(r,40));
 const tensor=await tensorFor(image,runtime);let output;
 try{output=await session.run({[session.inputNames[0]]:tensor});const logits=Array.from(output[session.outputNames[0]].data);const result=ranked(logits,labels);try{result.feature=await fingerprint(image,logits);}catch{result.feature=null;}return result;}
 finally{tensor.dispose();if(output)for(const t of Object.values(output))t.dispose();}
}
window.PokedexLocal={recognize(image,report=()=>{}){const task=queue.then(()=>run(image,report));queue=task.catch(()=>{});return task;},mergeMemory,validFeature};
})();