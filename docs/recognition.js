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
async function run(image,report){
 const {runtime,session,labels}=await init(report);report('Analizando colores, formas y características…');
 await new Promise(r=>setTimeout(r,40));
 const tensor=await tensorFor(image,runtime);let output;
 try{output=await session.run({[session.inputNames[0]]:tensor});return ranked(output[session.outputNames[0]].data,labels);}
 finally{tensor.dispose();if(output)for(const t of Object.values(output))t.dispose();}
}
window.PokedexLocal={recognize(image,report=()=>{}){const task=queue.then(()=>run(image,report));queue=task.catch(()=>{});return task;}};
})();