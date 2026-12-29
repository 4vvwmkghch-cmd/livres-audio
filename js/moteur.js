/* NORiA — moteur : fichiers, mémoire, lecture, MKV, vidéos */
const $=id=>document.getElementById(id);
let a=$('a');const seek=$('seek');
const LS={get(k,d){try{return JSON.parse(localStorage.getItem('lla:'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('lla:'+k,JSON.stringify(v))}catch{}}};
let books=[],book=null,tracks=[],cur=-1,curTrack=null,url=null,dragging=false,lastSave=0,sleepLeft=0,sleepMode='0';
let pos=LS.get('pos',{}),marks=LS.get('marks',[]),speed=+LS.get('speed',1),meta=LS.get('books',{});
const bm=id=>meta[id]||(meta[id]={});
const saveMeta=()=>{LS.set('books',meta);queueSync()};
const titleOf=b=>fixTxt(bm(b.id).title||b.mt||(isV(b)?(String(b.id).startsWith('v:g:')&&b.tracks.length===1?filmTitle(b.tracks[0].fname):b.auto):autoTitle(b))||'Livre audio');
const keyOf=f=>f.name+'|'+f.size;
const fmt=s=>{s=Math.max(0,Math.floor(s||0));const h=s/3600|0,m=(s%3600)/60|0,x=s%60;return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0')};
const hrs=s=>{const m=Math.max(0,Math.round(s/60)),h=m/60|0;return h?h+' h '+String(m%60).padStart(2,'0'):(m%60)+' min'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
/* Noms de fichiers mal décodés (apostrophes, guillemets Windows) */
const W1252={128:'€',130:'‚',131:'ƒ',132:'„',133:'…',134:'†',135:'‡',136:'ˆ',137:'‰',138:'Š',139:'‹',140:'Œ',142:'Ž',145:'‘',146:'’',147:'“',148:'”',149:'•',150:'–',151:'—',152:'˜',153:'™',154:'š',155:'›',156:'œ',158:'ž',159:'Ÿ'};
const fixTxt=s=>String(s).replace(/[\u0080-\u009f]/g,c=>W1252[c.charCodeAt(0)]||'');
const clean=n=>fixTxt(n).replace(/\.[^.]+$/,'').replace(/_+/g,' ').trim();
const cmp=(x,y)=>String(x).localeCompare(String(y),'fr',{numeric:true,sensitivity:'base'});
const isAudio=f=>f.type.startsWith('audio/')||/\.(mp3|mp4|m4a|m4b|aac|ogg|oga|opus|flac|wav|webm|mka|3gp|amr|wma)$/i.test(f.name);
const isZip=f=>/zip/i.test(f.type)||/\.zip$/i.test(f.name);
const isImg=f=>f.type.startsWith('image/')||/\.(jpe?g|png|webp|gif)$/i.test(f.name);
const mime={mp3:'audio/mpeg',m4a:'audio/mp4',m4b:'audio/mp4',mp4:'audio/mp4',aac:'audio/aac',ogg:'audio/ogg',oga:'audio/ogg',opus:'audio/ogg',flac:'audio/flac',wav:'audio/wav',webm:'audio/webm',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif'};
const dirOf=new WeakMap();
/* Safari a besoin du bon type pour lire un fichier : on le précise d'après l'extension (sans copier le fichier) */
const playable=(f,v)=>{const e=(f.name.split('.').pop()||'').toLowerCase(),m=v?vmime[e]:mime[e];return m&&/^(audio|video)\//.test(m)&&f.type!==m?new Blob([f],{type:m}):f};

/* Messages */
let noteT=0,stallT=0;
const STALL='Ça n\'avance plus ? Le téléphone manque sans doute de mémoire pour ce gros fichier. Le plus simple : dans l\'appli Fichiers, touchez le ZIP pour le décompresser, puis ajoutez ici directement les fichiers .m4b qui apparaissent à côté.';
const note=(t,busy)=>{const el=$('note');el.textContent=t;el.classList.toggle('busy',!!busy);el.hidden=!t;clearTimeout(noteT);clearTimeout(stallT);
 if(!busy&&t)noteT=setTimeout(()=>{el.hidden=true},9000);
 if(busy&&/ZIP|Ouverture|décompression/i.test(t))stallT=setTimeout(()=>{const b=document.createElement('span');b.style.display='block';b.style.marginTop='8px';b.textContent=STALL;el.appendChild(b)},20000)};

/* Lecture des ZIP sans tout charger en mémoire */
const rd=async(f,s,e)=>new DataView(await f.slice(s,e).arrayBuffer());
const u64=(v,o)=>Number(v.getBigUint64(o,true));
class ZipErr extends Error{}
async function unzip(z){
 note('Ouverture de « '+z.name+' »…',true);
 const tail=Math.min(z.size,65557),tv=await rd(z,z.size-tail,z.size);
 let e=-1;for(let k=tail-22;k>=0;k--)if(tv.getUint32(k,true)===0x06054b50){e=k;break}
 if(e<0)throw new ZipErr('Ce fichier ne semble pas être un ZIP valide (il est peut-être incomplet).');
 let n=tv.getUint16(e+10,true),cs=tv.getUint32(e+12,true),co=tv.getUint32(e+16,true);
 if(n===0xffff||cs===0xffffffff||co===0xffffffff){
  const eAbs=z.size-tail+e,loc=await rd(z,eAbs-20,eAbs);
  if(loc.getUint32(0,true)===0x07064b50){const r=await rd(z,u64(loc,8),u64(loc,8)+56);n=u64(r,32);cs=u64(r,40);co=u64(r,48)}
 }
 const cd=await rd(z,co,co+cs),dec=new TextDecoder(),ents=[];
 for(let o=0;o<cs&&cd.getUint32(o,true)===0x02014b50;){
  const fl=cd.getUint16(o+8,true),m=cd.getUint16(o+10,true);let csz=cd.getUint32(o+20,true),usz=cd.getUint32(o+24,true);
  const nl=cd.getUint16(o+28,true),xl=cd.getUint16(o+30,true),cl=cd.getUint16(o+32,true);let off=cd.getUint32(o+42,true);
  const name=dec.decode(new Uint8Array(cd.buffer,cd.byteOffset+o+46,nl));
  for(let x=o+46+nl;x<o+46+nl+xl;){const id=cd.getUint16(x,true),sz=cd.getUint16(x+2,true);if(id===1){let y=x+4;if(usz===0xffffffff){usz=u64(cd,y);y+=8}if(csz===0xffffffff){csz=u64(cd,y);y+=8}if(off===0xffffffff)off=u64(cd,y)}x+=4+sz}
  ents.push({name,fl,m,csz,usz,off});o+=46+nl+xl+cl;
 }
 const want=ents.filter(x=>!/\/$/.test(x.name)&&!/(^|\/)(__MACOSX|\.)/.test(x.name)&&(mime[(x.name.split('.').pop()||'').toLowerCase()]||vmime[(x.name.split('.').pop()||'').toLowerCase()]));
 if(!want.length)throw new ZipErr('Aucun fichier audio ou vidéo dans « '+z.name+' » ('+ents.length+' élément'+(ents.length>1?'s':'')+' trouvé'+(ents.length>1?'s':'')+').');
 const out=[];
 for(const [k,x] of want.entries()){
  const parts0=x.name.split('/'),base=parts0.pop(),type=mime[base.split('.').pop().toLowerCase()]||vmime[base.split('.').pop().toLowerCase()];
  if(x.fl&1)throw new ZipErr('« '+z.name+' » est protégé par un mot de passe : décompressez-le sur votre appareil.');
  const lh=await rd(z,x.off,x.off+30),start=x.off+30+lh.getUint16(26,true)+lh.getUint16(28,true),raw=z.slice(start,start+x.csz);
  const lbl='Fichier '+(k+1)+' / '+want.length+' : « '+base+' »';
  let f;
  if(x.m===0)f=new File([raw],base,{type});
  else{
   if(x.m!==8)throw new ZipErr('Méthode de compression non prise en charge dans « '+z.name+' » : décompressez-le sur votre appareil.');
   if(typeof DecompressionStream==='undefined')throw new ZipErr('Ce navigateur ne sait pas décompresser ce ZIP : mettez-le à jour, ou décompressez le fichier sur votre appareil.');
   const mo=b=>Math.round(b/1048576),rdr=raw.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),parts=[];
   let buf=[],bl=0,got=0,last=0;
   for(;;){const {done,value}=await rdr.read();if(done)break;buf.push(value);bl+=value.length;got+=value.length;
    if(bl>=4194304){parts.push(new Blob(buf));buf=[];bl=0}
    const now=Date.now();if(now-last>400){last=now;note(lbl+' · décompression '+mo(got)+' / '+mo(x.usz)+' Mo ('+Math.round(got/(x.usz||1)*100)+' %)',true)}}
   if(bl)parts.push(new Blob(buf));
   f=new File(parts,base,{type});
  }
  if(parts0.length)dirOf.set(f,parts0.join('/'));
  out.push(f);
 }
 return out;
}

/* Titre, auteur et pochette lus dans les fichiers M4B / M4A */
const s4=(v,o)=>String.fromCharCode(v.getUint8(o),v.getUint8(o+1),v.getUint8(o+2),v.getUint8(o+3));
async function mp4meta(f){
 try{
  let o=0,moov=null;
  for(let n=0;o+8<=f.size&&n<64;n++){
   const h=await rd(f,o,Math.min(f.size,o+16));let sz=h.getUint32(0),hl=8;const ty=s4(h,4);
   if(sz===1){sz=Number(h.getBigUint64(8));hl=16}else if(sz===0)sz=f.size-o;
   if(ty==='moov'){if(sz>80e6)return null;moov=await rd(f,o+hl,o+sz);break}
   if(sz<8)return null;o+=sz;
  }
  if(!moov)return null;
  const kids=(s,e)=>{const r=[];while(s+8<=e){const sz=moov.getUint32(s);if(sz<8||s+sz>e)break;r.push({ty:s4(moov,s+4),s:s+8,e:s+sz});s+=sz}return r};
  const metaKids=k=>moov.getUint32(k.s)===0?{s:k.s+4,e:k.e}:k;
  const findIlst=(n,d)=>{for(const k of kids(n.s,n.e)){if(k.ty==='ilst')return k;if(d<4&&['udta','meta','trak'].includes(k.ty)){const r=findIlst(k.ty==='meta'?metaKids(k):k,d+1);if(r)return r}}return null};
  const node=findIlst({s:0,e:moov.byteLength},0)||{s:0,e:0};
  const out={},td=new TextDecoder();
  for(const it of kids(node.s,node.e)){
   const d=kids(it.s,it.e).find(x=>x.ty==='data');if(!d)continue;
   const kind=moov.getUint32(d.s)&0xffffff,bytes=new Uint8Array(moov.buffer,moov.byteOffset+d.s+8,d.e-d.s-8);
   if(it.ty==='covr'&&!out.cover)out.cover=imgBlob(bytes);
   else if(it.ty==='\xa9alb')out.alb=td.decode(bytes).trim();
   else if(it.ty==='\xa9nam')out.nam=td.decode(bytes).trim();
   else if(it.ty==='\xa9ART'||(it.ty==='aART'&&!out.art))out.art=td.decode(bytes).trim();
  }
  {const u8=new Uint8Array(moov.buffer,moov.byteOffset,moov.byteLength);let vide=false;
   for(let i=0;i+16<u8.length;i++)if(u8[i]===0x68&&u8[i+1]===0x64&&u8[i+2]===0x6c&&u8[i+3]===0x72&&u8[i+12]===0x76&&u8[i+13]===0x69&&u8[i+14]===0x64&&u8[i+15]===0x65){vide=true;break}
   const mv=kids(0,moov.byteLength).find(x=>x.ty==='mvhd');let dur=0;
   if(mv){const v1=moov.getUint8(mv.s)===1,ts=moov.getUint32(mv.s+(v1?20:12)),du=v1?Number(moov.getBigUint64(mv.s+24)):moov.getUint32(mv.s+16);dur=ts?du/ts:0}
   out.vid=vide&&(dur>0?f.size*8/dur>350e3:true)}
  const ud=kids(0,moov.byteLength).find(x=>x.ty==='udta');
  if(ud)for(const k of kids(ud.s,ud.e)){if(k.e-k.s<4)continue;const l=moov.getUint16(k.s);if(l<=0||k.s+4+l>k.e)continue;const v=td.decode(new Uint8Array(moov.buffer,moov.byteOffset+k.s+4,l)).trim();if(k.ty==='\xa9alb'&&!out.alb)out.alb=v;else if(k.ty==='\xa9nam'&&!out.nam)out.nam=v;else if(k.ty==='\xa9ART'&&!out.art)out.art=v}
  if(!out.cover){const u=new Uint8Array(moov.buffer,moov.byteOffset,moov.byteLength);for(let i=4;i+16<u.length&&!out.cover;i++)if(u[i]===0x63&&u[i+1]===0x6f&&u[i+2]===0x76&&u[i+3]===0x72&&u[i+8]===0x64&&u[i+9]===0x61&&u[i+10]===0x74&&u[i+11]===0x61){const e=Math.min(u.length,i-4+moov.getUint32(i-4));if(e>i+20)out.cover=imgBlob(u.subarray(i+20,e))}}
  return out;
 }catch{return null}
}
/* Type d'image reconnu par ses premiers octets */
const sniff=c=>c[0]===0xff&&c[1]===0xd8?'image/jpeg':c[0]===0x89&&c[1]===0x50?'image/png':c[0]===0x47&&c[1]===0x49?'image/gif':c[0]===0x52&&c[1]===0x49&&c[8]===0x57&&c[9]===0x45?'image/webp':c[0]===0x42&&c[1]===0x4d?'image/bmp':'';
const imgBlob=c=>{let t=sniff(c);if(!t){for(let i=1;i<Math.min(64,c.length-2);i++)if(c[i]===0xff&&c[i+1]===0xd8&&c[i+2]===0xff){c=c.subarray(i);t='image/jpeg';break}}return t?new Blob([c.slice()],{type:t}):null};
/* Titre, auteur et pochette des MP3 (balises ID3) */
async function id3meta(f){
 try{
  let h=await rd(f,0,10);
  if(s4(h,0).slice(0,3)!=='ID3')return null;
  const ver=h.getUint8(3),fl=h.getUint8(5),ss=(v,o)=>(v.getUint8(o)&127)<<21|(v.getUint8(o+1)&127)<<14|(v.getUint8(o+2)&127)<<7|(v.getUint8(o+3)&127);
  const size=ss(h,6);if(size>60e6)return null;
  let u=new Uint8Array(await f.slice(10,10+size).arrayBuffer());
  if(fl&0x80&&ver<4){const o=[];for(let i=0;i<u.length;i++){o.push(u[i]);if(u[i]===255&&u[i+1]===0)i++}u=new Uint8Array(o)}
  const v=new DataView(u.buffer,u.byteOffset,u.byteLength);
  let p=0;if(fl&0x40)p=ver===4?ss(v,0):v.getUint32(0)+4;
  const dec=(e,b)=>{try{if(e===0)return Array.from(b,x=>String.fromCharCode(x)).join('');if(e===3)return new TextDecoder().decode(b);if(e===2)return new TextDecoder('utf-16be').decode(b);if(b[0]===0xfe&&b[1]===0xff)return new TextDecoder('utf-16be').decode(b.subarray(2));return new TextDecoder('utf-16le').decode(b[0]===0xff&&b[1]===0xfe?b.subarray(2):b)}catch{return ''}};
  const txt=b=>dec(b[0],b.subarray(1)).replace(/\0+$/,'').split('\0')[0].trim();
  const endStr=(b,i,e)=>{if(e===1||e===2){while(i+1<b.length&&!(b[i]===0&&b[i+1]===0))i+=2;return i+2}while(i<b.length&&b[i]!==0)i++;return i+1};
  const out={},n=ver===2?3:4,hl=ver===2?6:10,pics=[];
  while(p+hl<=u.length){
   const id=String.fromCharCode(...u.subarray(p,p+n));if(!/^[A-Z0-9]+$/.test(id))break;
   const sz=ver===2?u[p+3]<<16|u[p+4]<<8|u[p+5]:ver===4?ss(v,p+4):v.getUint32(p+4);
   if(sz<=0||p+hl+sz>u.length)break;
   let b=u.subarray(p+hl,p+hl+sz);
   if(ver===4&&(u[p+9]&1))b=b.subarray(4);
   if(id==='TALB'||id==='TAL')out.alb=txt(b);
   else if(id==='TIT2'||id==='TT2')out.nam=txt(b);
   else if(id==='TPE1'||id==='TP1')out.art=out.art||txt(b);
   else if((id==='TPE2'||id==='TP2')&&!out.art)out.art=txt(b);
   else if(id==='APIC'||id==='PIC'){const e=b[0];let i=1;if(id==='PIC')i=4;else{while(i<b.length&&b[i]!==0)i++;i++}const ty=b[i];i=endStr(b,i+1,e);const c=imgBlob(b.subarray(i));if(c)pics.push({ty,c})}
   p+=hl+sz;
  }
  if(pics.length)out.cover=(pics.find(x=>x.ty===3)||pics[0]).c;
  return out;
 }catch{return null}
}
/* Titre, auteur et pochette des FLAC */
async function flacmeta(f){
 try{
  let h=await rd(f,0,4);if(s4(h,0)!=='fLaC')return null;
  let o=4;const out={};
  for(let n=0;n<64&&o+4<=f.size;n++){
   h=await rd(f,o,o+4);const t=h.getUint8(0),len=h.getUint32(0)&0xffffff;
   if((t&127)===6&&!out.cover&&len<60e6){const b=await rd(f,o+4,o+4+len);let i=4;i+=4+b.getUint32(i);i+=4+b.getUint32(i);i+=16;const dl=b.getUint32(i);out.cover=imgBlob(new Uint8Array(b.buffer,i+4,dl))}
   if((t&127)===4&&len<4e6){const b=await rd(f,o+4,o+4+len),td=new TextDecoder();let i=4+b.getUint32(0,true);const c=b.getUint32(i,true);i+=4;for(let k=0;k<c&&i<len;k++){const l=b.getUint32(i,true),s=td.decode(new Uint8Array(b.buffer,i+4,l));i+=4+l;const [key,...r]=s.split('='),val=r.join('=').trim(),K=key.toUpperCase();if(K==='ALBUM')out.alb=val;else if(K==='TITLE')out.nam=val;else if(K==='ARTIST'&&!out.art)out.art=val;else if(K==='ALBUMARTIST')out.art=out.art||val}}
   if(t&128)break;o+=4+len;
  }
  return out;
 }catch{return null}
}

/* Stockage des fichiers (IndexedDB) */
let dbp=null;
const db=()=>dbp||(dbp=new Promise((res,rej)=>{try{const r=indexedDB.open('lecteur-livres-audio',2);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('files'))d.createObjectStore('files',{keyPath:'id'});if(!d.objectStoreNames.contains('mkv'))d.createObjectStore('mkv')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}catch(e){rej(e)}}));
async function idb(mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction('files',mode);const r=fn(t.objectStore('files'));t.oncomplete=()=>res(r&&r.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})}

/* Pochettes */
function hue(s){let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))%360;return h}
function setBookCover(b,f){if(b.coverUrl)URL.revokeObjectURL(b.coverUrl);b.cover=f;b.coverUrl=f?URL.createObjectURL(f):null}
const coverBg=t=>{const h=hue(t);return `linear-gradient(150deg,hsl(${h} 70% 56%),hsl(${(h+28)%360} 65% 38%))`};

/* Regroupement des fichiers en livres */
function guessTitle(files){
 const p=files.find(f=>f.webkitRelativePath)?.webkitRelativePath;
 if(p&&p.includes('/'))return p.split('/').slice(-2,-1)[0];
 const n=files.map(f=>clean(f.name));
 if(n.length===1)return n[0];
 let pre=n[0];for(const x of n)while(!x.startsWith(pre))pre=pre.slice(0,-1);
 pre=pre.replace(/[\s\-–—.,:#(]*(chapitre|chapter|partie|part|ch|cd|disc|piste|track)?[\s\-–—.,:#(]*\d*$/i,'').trim();
 return pre.length>2?pre:n[0];
}
function plan(audio,imgs,vidSet,albums){
 const groups=new Map(),loose=[],vloose=[],vnoep=new Map();
 const dir=f=>dirOf.get(f)||(f.webkitRelativePath&&f.webkitRelativePath.includes('/')?f.webkitRelativePath.split('/').slice(0,-1).join('/'):'');
 for(const f of audio){
  if(vidSet&&vidSet.has(f)&&!epInfo(f.name)){const d=dir(f);(vnoep.get(d)||vnoep.set(d,[]).get(d)).push(f);continue}
  if(vidSet&&vidSet.has(f)){const sg=seriesGroup(f,dir(f));if(sg){if(!groups.has(sg.id))groups.set(sg.id,{id:sg.id,auto:sg.auto,files:[],dir:dir(f)});groups.get(sg.id).files.push(f)}else vloose.push(f);continue}
  if(/\.m4b$/i.test(f.name)){const id='m:'+keyOf(f);groups.set(id,{id,auto:clean(f.name),files:[f],dir:dir(f)});continue}
  const d=dir(f);
  if(d){const id='d:'+d;if(!groups.has(id))groups.set(id,{id,auto:d.split('/').pop(),files:[],dir:d});groups.get(id).files.push(f)}
  else if(albums&&albums.get(f)){const al=albums.get(f),id='g:'+nrm(al);if(!groups.has(id))groups.set(id,{id,auto:al,files:[],dir:''});groups.get(id).files.push(f)}
  else loose.push(f);
 }
 if(loose.length){const t=guessTitle(loose),id='g:'+t.toLowerCase();groups.set(id,{id,auto:t,files:loose,dir:''})}
 if(vloose.length){const t=tidy(guessTitle(vloose)),id='v:g:'+t.toLowerCase();groups.set(id,{id,auto:t,files:vloose,dir:''})}
 for(const [d,fs] of vnoep){if(d&&fs.length>1){const id='v:d:'+d;groups.set(id,{id,auto:tidy(d.split('/').pop()),files:fs,dir:d})}else for(const f of fs){const t=filmTitle(f.name),id='v:f:'+t.toLowerCase();if(!groups.has(id))groups.set(id,{id,auto:t,files:[],dir:d});groups.get(id).files.push(f)}}
 const gs=[...groups.values()];
 for(const im of imgs){const g=gs.find(g=>!g.img&&g.dir&&g.dir===dir(im)&&!g.id.startsWith('m:'))||gs.find(g=>!g.img&&g.dir&&g.dir===dir(im))||(gs.length===1?gs[0]:null);if(g)g.img=im}
 return gs;
}
function ingest(gs){
 for(const g of gs){
  let b=books.find(x=>x.id===g.id);
  if(!b){b={id:g.id,auto:g.auto,tracks:[],cover:null,coverUrl:bm(g.id).cu||null,mt:bm(g.id).mt||'',artist:bm(g.id).ar||''};books.push(b)}
  for(const f of g.files){const k=keyOf(f),ex=b.tracks.find(t=>t.key===k);if(ex){if(!ex.file){ex.file=f;b.metaDone=false}}else b.tracks.push({key:k,name:trackName(b.id,f.name),fname:f.name,file:f,dur:pos[k]?.d||0})}
  b.tracks.sort((x,y)=>cmp(x.fname,y.fname));
  if(g.img)setBookCover(b,g.img);
  if(!bm(b.id).added)bm(b.id).added=Date.now()+books.indexOf(b);
  guessAuthorLocal(b);
 }
 saveMeta();persist();
}
async function addFiles(list,save=true){
 let files=[...list];
 for(const z of files.filter(isZip)){try{files=files.concat(await unzip(z))}catch(e){const go=Math.round(z.size/1048576);note(e instanceof ZipErr?e.message:(e&&e.name==='NotReadableError'||/I\/O|read/i.test(e&&e.message)?'Le téléphone n\'arrive pas à lire « '+z.name+' » ('+go+' Mo) depuis cette page. Décompressez-le dans l\'appli Fichiers (copiez-le dans « Sur mon iPhone », puis touchez-le), et ajoutez ici les fichiers .m4b obtenus.':'Impossible d\'ouvrir le ZIP « '+z.name+' » ('+(e&&e.message||e)+'). Décompressez-le sur votre appareil puis ajoutez les fichiers audio.'))}}
 files=files.filter(f=>!isZip(f));
 const kinds=await Promise.all(files.map(f=>isImg(f)?'':kindOf(f))),vidSet=new Set(files.filter((f,i)=>kinds[i]==='v'));
 const audio=files.filter((f,i)=>kinds[i]==='a'||kinds[i]==='v'),imgs=files.filter(isImg);
 const bad=[...vidSet].filter(f=>noIphone(f.name));
 if(bad.length&&/iPhone|iPad|iPod/.test(navigator.userAgent)){note('Le format '+[...new Set(bad.map(f=>'.'+extOf(f.name)))].join(', ')+' ne se lit pas sur iPhone ('+bad.length+' fichier'+(bad.length>1?'s':'')+' ignoré'+(bad.length>1?'s':'')+'). Il faut la version MP4 de ces vidéos.');for(const f of bad){vidSet.delete(f);audio.splice(audio.indexOf(f),1)}if(!audio.length)return}
 if(!audio.length&&!imgs.length){const bad=[...list].filter(f=>!isZip(f));if(bad.length)note('Fichier non reconnu comme audio : '+bad.slice(0,3).map(f=>'« '+f.name+' »'+(f.type?' ('+f.type+')':'')).join(', ')+'. Formats acceptés : MP3, M4B, M4A, MP4, AAC, OGG, OPUS, FLAC, WAV, ZIP.');return}
 if(!audio.length){if(book){setBookCover(book,imgs[0]);drawCover();render();if(save){try{await idb('readwrite',st=>st.put({id:'cover:'+book.id,file:imgs[0],book:book.id,auto:book.auto}))}catch{}}note('Pochette ajoutée à « '+titleOf(book)+' ».')}return}
 const rest=[],revived=[];
 for(const f of audio){const k=keyOf(f);let hit=false;for(const b of books){const t=b.tracks.find(t=>t.key===k);if(t){hit=true;if(!t.file){t.file=f;b.metaDone=false;revived.push({f,b})}break}}if(!hit)rest.push(f)}
 const albums=new Map();
 for(const f of rest){if(vidSet.has(f)||dirOf.get(f)||(f.webkitRelativePath||'').includes('/')||!/\.(mp3|flac|m4a|aac)$/i.test(f.name))continue;
  const m=/\.flac$/i.test(f.name)?await flacmeta(f):/\.(m4a|aac)$/i.test(f.name)?await mp4meta(f):await id3meta(f);if(m&&m.alb)albums.set(f,m.alb)}
 const gs=rest.length?plan(rest,imgs,vidSet,albums):[],nb=books.length;
 ingest(gs);
 const added=books.length-nb;
 if(curTrack&&curTrack.file&&!url)load(cur,false);
 if(!book&&books.length){openBook(gs.length?books.find(b=>b.id===gs[0].id):revived[0].b,false)}
 if(added>1)showTab('H');
 render();probe();readMeta();
 if(!save)return;
 const total=revived.length+gs.reduce((s,g)=>s+g.files.length+(g.img?1:0),0);let k=0;
 try{
  for(const {f,b} of revived){k++;note('Prêt à écouter. Enregistrement pour la prochaine fois : '+k+' / '+total+'…',true);await idb('readwrite',st=>st.put({id:keyOf(f),file:f,book:b.id,auto:b.auto}))}
  for(const g of gs){
   for(const f of g.files){k++;note('Prêt à écouter. Enregistrement pour la prochaine fois : '+k+' / '+total+'…',true);await idb('readwrite',st=>st.put({id:keyOf(f),file:f,book:g.id,auto:g.auto}))}
   if(g.img){k++;await idb('readwrite',st=>st.put({id:'cover:'+g.id,file:g.img,book:g.id,auto:g.auto}))}
  }
  note(revived.length&&!added?revived.length+' fichier'+(revived.length>1?'s':'')+' retrouvé'+(revived.length>1?'s':'')+' : vos positions sont reprises.':added>1?added+' livres ajoutés et gardés. Touchez une pochette pour l\'écouter.':added===1?'Livre ajouté et gardé pour la prochaine fois.':audio.length+' fichier'+(audio.length>1?'s':'')+' ajouté'+(audio.length>1?'s':'')+'.');
 }catch(e){note((k>1?(k-1)+' fichier'+(k>2?'s':'')+' gardé'+(k>2?'s':'')+', mais l':'L')+'e navigateur n\'a plus de place pour garder les autres : ils restent écoutables maintenant, mais il faudra les rajouter à la prochaine visite. Vos positions sont mémorisées.')}
}
let probing=false;
async function probe(){
 if(probing)return;probing=true;
 for(const b of books)for(const t of b.tracks){
  if(t.dur||!t.file)continue;
  t.dur=isMkv(t.fname)?await mkvInfoDur(t.file):await new Promise(r=>{const x=new Audio(),u=URL.createObjectURL(playable(t.file,isV(b)));const done=v=>{URL.revokeObjectURL(u);r(v)};x.preload='metadata';x.onloadedmetadata=()=>done(isFinite(x.duration)?x.duration:0);x.onerror=()=>done(0);x.src=u});
  pos[t.key]={t:pos[t.key]?.t||0,d:t.dur};
  render();
 }
 LS.set('pos',pos);probing=false;
}
let reading=false;
async function readMeta(){
 if(reading)return;reading=true;
 for(const b of books){
  const t=b.tracks[0];if(b.metaDone||!t||!t.file)continue;b.metaDone=true;
  if(isV(b)){if(!b.cover)await thumb(b);continue}
  const m=/\.(m4b|m4a|mp4|aac|3gp)$/i.test(t.fname)?await mp4meta(t.file):/\.flac$/i.test(t.fname)?await flacmeta(t.file):await id3meta(t.file);if(!m)continue;
  const mt=b.tracks.length===1?(m.alb||m.nam):(m.alb||'');
  if(mt){b.mt=mt;bm(b.id).mt=mt}
  if(m.art){b.artist=m.art;bm(b.id).ar=m.art}
  if(m.cover&&!b.cover&&!b.coverBad)setBookCover(b,m.cover);
  saveMeta();if(b===book){drawCover();media()}render();
 }
 reading=false;lookAll();
}

/* Sauvegarde en ligne (dans le compte Claude) de la bibliothèque, des positions, signets et réglages — pas des fichiers audio */
let dbDoc=null,syncT=0,syncing=false,dirty=false;
const libSnapshot=()=>books.filter(b=>b.id!=='demo').map(b=>({id:b.id,auto:b.auto,t:b.tracks.map(t=>[t.key,t.fname])}));
function persist(){LS.set('lib',libSnapshot());queueSync(true)}
function stateObj(){return {v:1,at:Date.now(),pos,marks,meta,lib:libSnapshot(),speed,vol:+$('vol').value,sort:sortBy,book:book&&book.id!=='demo'?book.id:LS.get('book','')}}
function queueSync(fast){LS.set('at',Date.now());if(!dbDoc)return;if(fast){clearTimeout(syncT);syncT=setTimeout(syncNow,800)}else if(!syncT)syncT=setTimeout(syncNow,10000)}
async function syncNow(){
 clearTimeout(syncT);syncT=0;if(!dbDoc)return;
 if(syncing){dirty=true;return}
 syncing=true;try{await dbDoc.set(JSON.parse(JSON.stringify(stateObj())))}catch(e){}syncing=false;
 if(dirty){dirty=false;queueSync(true)}
}
function addGhosts(list){
 for(const g of list||[]){
  if(!g||!g.id||g.id==='demo'||!Array.isArray(g.t))continue;
  let b=books.find(x=>x.id===g.id);
  if(!b){b={id:g.id,auto:g.auto||'',tracks:[],cover:null,coverUrl:bm(g.id).cu||null,mt:bm(g.id).mt||'',artist:bm(g.id).ar||''};books.push(b)}
  for(const [k,fn] of g.t){if(typeof k==='string'&&typeof fn==='string'&&!b.tracks.some(t=>t.key===k))b.tracks.push({key:k,name:trackName(b.id,fn),fname:fn,file:null,dur:pos[k]?.d||0})}
  b.tracks.sort((x,y)=>cmp(x.fname,y.fname));
 }
}
function applyRemote(r){
 if(!r||typeof r!=='object')return;
 const remoteNewer=(r.at||0)>LS.get('at',0);
 for(const [k,v] of Object.entries(r.pos||{})){const l=pos[k];if(!l||(v.u||0)>(l.u||0)||(remoteNewer&&!(v.u||l.u)))pos[k]=v}
 LS.set('pos',pos);
 if(remoteNewer){
  if(Array.isArray(r.marks)){marks=r.marks;LS.set('marks',marks)}
  if(r.meta&&typeof r.meta==='object'){meta=r.meta;LS.set('books',meta);for(const b of books){b.mt=bm(b.id).mt||b.mt;b.artist=bm(b.id).ar||b.artist}}
  if(r.speed){speed=+r.speed;sp.value=String(speed);if(!sp.value){sp.value='1';speed=1}a.playbackRate=speed;LS.set('speed',speed)}
  if(r.vol!=null){vol.value=r.vol;a.volume=+vol.value;vol.style.setProperty('--p',vol.value*100+'%');LS.set('vol',+vol.value)}
  if(r.sort&&sorters[r.sort]){sortBy=r.sort;LS.set('sort',r.sort)}
  if(r.book)LS.set('book',r.book);
  LS.set('at',r.at);
 }
 addGhosts(r.lib);LS.set('lib',libSnapshot());
 for(const b of books)for(const t of b.tracks)if(!t.dur&&pos[t.key]?.d)t.dur=pos[t.key].d;
 if(!book&&books.length)openBook(books.find(b=>b.id===LS.get('book',''))||sorted()[0],false);
 else if(curTrack&&url&&a.paused&&pos[curTrack.key]?.t!=null&&Math.abs(a.currentTime-pos[curTrack.key].t)>2&&a.readyState>0)a.currentTime=pos[curTrack.key].t;
 if(books.length>1&&!LS.get('tab',''))showTab('L');
 drawCover();render();
}
async function connectDb(){
 try{
  const c=window.claude;if(!c||!c.use)return;
  const [d,u]=await Promise.all([c.use('db'),c.use('user')]);if(!d||!u)return;
  const id=await u.id();if(!id)return;
  const ref=d.doc('data/users/'+id+'/state');
  const snap=await new Promise(res=>{let un=null,done=false;const fin=v=>{if(done)return;done=true;clearTimeout(to);if(un)un();else setTimeout(()=>un&&un(),0);res(v)};const to=setTimeout(()=>fin(null),10000);
   try{un=ref.onSnapshot(s=>{if(s.exists||!(s.metadata&&s.metadata.fromCache))fin(s)},()=>fin(null))}catch{fin(null)}});
  if(!snap)return;
  if(snap.exists)applyRemote(snap.data());
  dbDoc=ref;
  if(!snap.exists||LS.get('at',0)>(snap.data().at||0))queueSync(true);
 }catch(e){}
}

/* Pochette illisible : on revient à la pochette dessinée */
addEventListener('error',e=>{const im=e.target;if(im&&im.tagName==='IMG'&&im.dataset&&im.dataset.cv){const b=books.find(x=>x.id===im.dataset.cv);if(b&&b.coverUrl){b.coverBad=true;setBookCover(b,null);drawCover();render()}}},true);

/* Livres */
function openBook(b,play){
 if(!b)return;
 if(book===b){if(play&&a.paused)toggle();return}
 if(curTrack)savePos(true);
 a.pause();{const w=isV(b)?$('v'):$('a');if(w!==a){a.removeAttribute('src');a.load();a=w;a.volume=+$('vol').value}}
 book=b;tracks=b.tracks;cur=-1;curTrack=null;applyKind();if(b.id!=='demo')LS.set('book',b.id);
 const last=bm(b.id).last||LS.get('last',''),i=tracks.findIndex(t=>t.key===last);
 drawCover();load(i>=0?i:0,play);media();
}
function stats(b){
 let total=0,done=0;
 for(const t of b.tracks){const d=t.dur||pos[t.key]?.d||0,x=t===curTrack&&url?(a.currentTime||pos[t.key]?.t||0):(pos[t.key]?.t||0);total+=d;done+=Math.min(d,x)}
 return {total,done,pc:total?done/total*100:0};
}
const num=b=>{for(const s of[b.tracks[0]?.fname||'',titleOf(b)]){const m=s.match(/(?:^|[^a-zà-ÿ])(?:book|tome|livre|vol(?:ume)?|t|n°|no\.?|#)\s*\.?\s*(\d+(?:[.,]\d+)?)/i)||s.match(/[\[(][^\])]*?(\d+(?:[.,]\d+)?)\s*[\])]/)||s.match(/^\s*(\d+(?:[.,]\d+)?)(?!\d)/);if(m)return parseFloat(m[1].replace(',','.'))}return Infinity};
const byName=(x,y)=>cmp(x.tracks[0]?.fname||'',y.tracks[0]?.fname||'');
const stage=b=>{const p=stats(b).pc;return p>=99?2:p>0?0:1};
const sorters={
 tome:(x,y)=>(num(x)-num(y))||byName(x,y),
 titre:(x,y)=>cmp(titleOf(x),titleOf(y)),
 auteur:(x,y)=>(!auth(x)-!auth(y))||cmp(auth(x),auth(y))||(num(x)-num(y))||byName(x,y),
 recent:(x,y)=>(bm(y.id).played||0)-(bm(x.id).played||0)||sorters.tome(x,y),
 prog:(x,y)=>stage(x)-stage(y)||(bm(y.id).played||0)-(bm(x.id).played||0)||sorters.tome(x,y),
 ajout:(x,y)=>(bm(x.id).added||0)-(bm(y.id).added||0)
};
let sortBy=LS.get('sort','auteur');if(!LS.get('sortAuto',0)){sortBy='auteur';LS.set('sort',sortBy);LS.set('sortAuto',1)}if(!sorters[sortBy])sortBy='auteur';
const sorted=()=>[...books].sort((x,y)=>{const r=sorters[sortBy](x,y);return isNaN(r)?byName(x,y):r});

/* Lecture */
function savePos(force){
 if(!curTrack||!curTrack.file||!url)return;
 const now=Date.now();if(!force&&now-lastSave<4000)return;lastSave=now;
 pos[curTrack.key]={t:a.currentTime||0,d:curTrack.dur||a.duration||0,u:now};LS.set('pos',pos);queueSync(force);
}
function load(i,play,at){
 if(i<0||i>=tracks.length)return;
 if(curTrack)savePos(true);
 cur=i;curTrack=tracks[i];
 if(url){URL.revokeObjectURL(url);url=null}
 const t=curTrack;
 if(!t.file){
  a.pause();a.removeAttribute('src');a.load();seek.max=t.dur||1;
  if(at!=null)pos[t.key]={t:at,d:t.dur,u:Date.now()};
  bm(book.id).last=t.key;saveMeta();LS.set('last',t.key);render();media();
  if(play)askFile();
  return;
 }
 const go=src=>{url=URL.createObjectURL(src);a.src=url;if(isV(book)){const me=t,u0=url;setTimeout(()=>{if(curTrack===me&&url===u0&&!a.paused&&a.currentTime<0.2&&!a.error)note('La vidéo ne démarre pas (code '+a.readyState+'-'+a.networkState+(isMkv(t.fname)?'-mkv':'')+'). Fais une capture de ce message.')},20000)}
 a.addEventListener('loadedmetadata',()=>{
  if(isFinite(a.duration)){t.dur=a.duration}
  let s=at??pos[t.key]?.t??0;if(s>=(t.dur||Infinity)-2)s=0;
  a.currentTime=s;a.playbackRate=speed;
  seek.max=t.dur||1;tick();
  if(play)a.play().catch(()=>{});
 },{once:true})};
 if(isMkv(t.fname)){a.pause();a.removeAttribute('src');a.load();prepping=t;const b0=book;mkvBlob(t,true,b0).then(bl=>{if(curTrack===t&&!url){prepping=null;go(bl)}}).catch(e=>{if(curTrack===t){prepping=null;note(mkvMsg(e))}})}
 else go(playable(t.file,isV(book)));
 bm(book.id).last=t.key;saveMeta();LS.set('last',t.key);render();media();
}
function askFile(){if(!curTrack)return;note('Pour reprendre « '+titleOf(book)+' » à '+fmt(pos[curTrack.key]?.t||0)+', choisissez le fichier « '+curTrack.fname+' » (Fichiers › Sur mon iPhone). Vous pouvez sélectionner tous vos livres d\'un coup.');try{$('pick').click()}catch{}}
let prepping=null;
function toggle(){if(!book)return;if(prepping&&prepping===curTrack){note('Préparation de l\'épisode en cours, encore un instant…');return}if(cur<0){load(0,true);return}if(!curTrack.file){askFile();return}a.paused?a.play().catch(()=>note('Lecture impossible : format non pris en charge par ce navigateur ?')):a.pause()}
function skip(s){if(cur<0||!url)return;a.currentTime=Math.max(0,Math.min((a.duration||0)-0.5,a.currentTime+s));tick()}
function prev(){if(cur<0)return;if(a.currentTime>5||cur===0){a.currentTime=0;tick()}else load(cur-1,!a.paused,0)}
function next(){if(cur<tracks.length-1)load(cur+1,!a.paused,0)}


for(const el of[$('a'),$('v')])el.addEventListener('timeupdate',e=>{if(e.target!==a)return;tick();savePos(false)});
for(const el of[$('a'),$('v')])el.addEventListener('play',e=>{if(e.target!==a)return;setPlayIcon();render();if(book){bm(book.id).played=Date.now();saveMeta()}});
for(const el of[$('a'),$('v')])el.addEventListener('pause',e=>{if(e.target!==a)return;setPlayIcon();savePos(true);syncNow();render()});
for(const el of[$('a'),$('v')])el.addEventListener('ended',e=>{if(e.target!==a)return;
 pos[curTrack.key]={t:curTrack.dur,d:curTrack.dur};LS.set('pos',pos);
 if(sleepMode==='ch'){stopSleep();setPlayIcon();render();note('Minuterie : lecture arrêtée à la fin du chapitre.');return}
 if(cur<tracks.length-1)load(cur+1,true,0);else{render();note('Fin de « '+titleOf(book)+' ».')}
});
for(const el of[$('a'),$('v')])el.addEventListener('error',e=>{if(e.target!==a)return;if(a.src&&curTrack&&noIphone(curTrack.fname)){note('« '+curTrack.fname+' » est au format .'+extOf(curTrack.fname)+', que l\'iPhone ne sait pas lire. Il faut la version MP4 de cette vidéo.');return}if(a.src)note(a.error&&a.error.code===2?'Le téléphone n\'arrive pas à lire « '+(curTrack?.fname||'ce fichier')+' ». S\'il vient de Google Drive, copiez-le d\'abord dans « Sur mon iPhone » avec l\'appli Fichiers, puis rajoutez-le.':'« '+(curTrack?.fname||'Ce fichier')+' » ne peut pas être lu par ce navigateur (erreur '+(a.error?a.error.code:'?')+(curTrack?.file?.type?', type '+curTrack.file.type:'')+').')});

seek.addEventListener('input',()=>{dragging=true;const d=+seek.max||1;seek.style.setProperty('--p',(seek.value/d*100)+'%');tick()});
seek.addEventListener('change',()=>{dragging=false;if(cur>=0){if(url)a.currentTime=+seek.value;else{pos[curTrack.key]={t:+seek.value,d:curTrack.dur,u:Date.now()};queueSync(true)}}tick();savePos(true)});

$('play').onclick=toggle;$('back').onclick=()=>skip(-15);$('fwd').onclick=()=>skip(15);$('prev').onclick=prev;$('next').onclick=next;

const sp=$('speed');sp.value=String(speed);if(!sp.value){sp.value='1';speed=1}
sp.onchange=()=>{speed=+sp.value;a.playbackRate=speed;LS.set('speed',speed);queueSync(true);tick()};
const vol=$('vol');vol.value=LS.get('vol',1);a.volume=+vol.value;vol.style.setProperty('--p',vol.value*100+'%');
vol.oninput=()=>{a.volume=+vol.value;vol.style.setProperty('--p',vol.value*100+'%');LS.set('vol',+vol.value);queueSync()};

/* Minuterie de sommeil */
function stopSleep(){sleepMode='0';sleepLeft=0;$('sleep').value='0';$('sleepLeft').textContent='';a.volume=+vol.value}
$('sleep').onchange=e=>{sleepMode=e.target.value;a.volume=+vol.value;if(sleepMode==='ch'){sleepLeft=0;$('sleepLeft').textContent=''}else if(sleepMode==='0')stopSleep();else{sleepLeft=+sleepMode*60;$('sleepLeft').textContent=fmt(sleepLeft)}};
setInterval(()=>{
 if(sleepMode==='0'||sleepMode==='ch'||a.paused)return;
 sleepLeft--;$('sleepLeft').textContent=fmt(sleepLeft);
 if(sleepLeft<=10&&sleepLeft>0)a.volume=+vol.value*sleepLeft/10;
 if(sleepLeft<=0){a.pause();a.currentTime=Math.max(0,a.currentTime-10);stopSleep();note('Minuterie : lecture en pause (reculée de 10 s pour reprendre en douceur).')}
},1000);

/* Signets */
function addMark(){if(cur<0||!url)return;marks.push({id:Date.now().toString(36),key:curTrack.key,t:a.currentTime,note:'',at:Date.now()});LS.set('marks',marks);queueSync(true);render();note('Signet ajouté à '+fmt(a.currentTime)+'. Retrouvez-le dans Profil › Signets.')}
$('mark').onclick=addMark;

/* Auteur et titre propres, même sans étiquettes dans les fichiers */
const nrm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const JUNKB=/^(fr|fra|french|vf|vff|en|eng|mp3|m4b|m4a|aac|flac|ogg|opus|wav|\d*\s*k[bp]{0,2}s?|\d+kbits?|notag|tag|tags|audiobooks?|audiolivres?|vbr|cbr|mono|stereo|unabridged|abridged|integrale|intégrale|complet|web|rip|webrip|retail|\d{3,4}p|v\d)$/i;
function niceTitle(raw){
 let s=fixTxt(String(raw||'')).trim();if(!s)return s;
 if(!/\s/.test(s)&&/[._]/.test(s))s=s.replace(/[._]+/g,' ');else s=s.replace(/_+/g,' ');
 let w=s.split(/\s+/);
 const junk=t=>t.split(/[-+]/).filter(Boolean).every(p=>JUNKB.test(p.replace(/[()\[\]]/g,'')));
 while(w.length>1&&junk(w[w.length-1]))w.pop();
 return w.join(' ').replace(/[\s\-–—:,.]+$/,'').trim()||s;
}
const auth=b=>String(b&&b.artist||'').split(/\s*[,;&\/]\s*|\s+(?:et|and)\s+/)[0].trim();
function stripAuthor(t,a){
 if(!a)return t;const na=nrm(a),words=t.split(/\s+/);
 for(let k=words.length-1;k>0;k--){if(nrm(words.slice(0,k).join(' '))===na)return words.slice(k).join(' ').replace(/^[\s\-–—:,.]+/,'')||t;if(nrm(words.slice(-k).join(' '))===na)return words.slice(0,-k).join(' ').replace(/[\s\-–—:,(]+$/,'')||t}
 return t;
}
const autoTitle=b=>{const t=niceTitle(b.auto||'');return b.artist?stripAuthor(t,b.artist):t};
/* « Auteur - Titre » dans le nom du dossier ou du fichier */
function guessAuthorLocal(b){
 if(b.artist||isV(b)||b.id==='demo')return;
 const t=niceTitle(b.auto||''),m=t.match(/^([^-–—]+?)\s+[-–—]\s+(.+)$/);
 if(!m)return;
 const L=m[1].trim(),isName=x=>/^(\p{Lu}[\p{L}'’.]*\s+){1,3}\p{Lu}[\p{L}'’.-]*$/u.test(x)&&!/\d/.test(x);
 if(isName(L)){b.artist=L;bm(b.id).ar=L;bm(b.id).arg=1}
}
/* Recherche en ligne de l'auteur (et d'une pochette s'il en manque une) à partir du titre */
const STOP=new Set('le la les de des du un une et a l d en au aux the of and to in on for tome livre book volume vol partie part chapitre chapter piste track disc disque cd intro prologue epilogue audio mp3 fichier file'.split(' '));
const keyWords=x=>nrm(x).split(' ').filter(w=>w.length>1&&!STOP.has(w)&&!/^\d+$/.test(w));
async function getJSON(u){const c=new AbortController(),to=setTimeout(()=>c.abort(),9000);try{const r=await fetch(u,{signal:c.signal});if(!r.ok)throw new Error(r.status);return await r.json()}finally{clearTimeout(to)}}
async function lookup(b){
 const m=bm(b.id);
 if(m.lk||isV(b)||b.id==='demo'||(b.artist&&!m.arg&&b.cover))return;
 const title=stripAuthor(titleOf(b),b.artist),q=((b.artist||'')+' '+title).trim(),qw=new Set(keyWords(q)),tw=keyWords(title);
 if(!tw.length)return;
 const ok=(rt,ra)=>{const w=keyWords(rt);return w.length>0&&w.every(x=>qw.has(x))&&tw.filter(x=>new Set(w).has(x)).length>=Math.min(2,tw.length)&&!!ra};
 let hit=null,answered=false;
 try{const d=await getJSON('https://www.googleapis.com/books/v1/volumes?q='+encodeURIComponent(q)+'&maxResults=10&printType=books');answered=true;
  for(const it of d.items||[]){const v=it.volumeInfo||{};if(ok(v.title,v.authors&&v.authors[0])){hit={t:v.title,a:v.authors[0],c:v.imageLinks&&(v.imageLinks.thumbnail||v.imageLinks.smallThumbnail)};if(hit.c)hit.c=hit.c.replace(/^http:/,'https:').replace('&edge=curl','');break}}}catch{}
 if(!hit)try{const d=await getJSON('https://openlibrary.org/search.json?limit=10&fields=title,author_name,cover_i&q='+encodeURIComponent(q));answered=true;
  for(const v of d.docs||[]){if(ok(v.title,v.author_name&&v.author_name[0])){hit={t:v.title,a:v.author_name[0],c:v.cover_i?'https://covers.openlibrary.org/b/id/'+v.cover_i+'-L.jpg':''};break}}}catch{}
 if(!answered)return;
 m.lk=1;
 if(hit){
  if(!b.artist||m.arg){b.artist=hit.a;m.ar=hit.a;m.arg=0}
  if(!m.title&&!b.mt&&nrm(hit.t)===nrm(stripAuthor(title,hit.a))){b.mt=hit.t;m.mt=hit.t}
  if(!b.cover&&hit.c){
   try{const r=await fetch(hit.c);const bl=r.ok&&await r.blob();if(bl&&bl.size>1500&&/^image\//.test(bl.type)){setBookCover(b,bl);idb('readwrite',st=>st.put({id:'cover:'+b.id,file:bl,book:b.id,auto:b.auto})).catch(()=>{})}else throw 0}
   catch{if(!b.coverUrl){m.cu=hit.c;b.coverUrl=hit.c}}
  }
 }
 saveMeta();if(b===book){drawCover();media()}render();
}
let looking=false;
async function lookAll(){if(looking||!navigator.onLine)return;looking=true;try{for(const b of[...books])await lookup(b)}finally{looking=false}}
/* MKV : lu sur place et présenté au téléphone comme un MP4, sans recopier la vidéo */
const isMkv=n=>/\.mkv$/i.test(n);
const MKV_V=1;
class MkvErr extends Error{}
const MK={EBML:0x1A45DFA3,SEG:0x18538067,INFO:0x1549A966,TCS:0x2AD7B1,DUR:0x4489,TRACKS:0x1654AE6B,TE:0xAE,TN:0xD7,TT:0x83,CID:0x86,CP:0x63A2,LANG:0x22B59C,LANGI:0x22B59D,NAME:0x536E,FDEF:0x88,DEFDUR:0x23E383,VID:0xE0,PW:0xB0,PH:0xBA,AUD:0xE1,SF:0xB5,CH:0x9F,CENCS:0x6D80,CENC:0x6240,CCOMP:0x5034,CALGO:0x4254,CSET:0x4255,CETYPE:0x5033,CLUSTER:0x1F43B675,TC:0xE7,SB:0xA3,BG:0xA0,BLK:0xA1,REF:0xFB};
const MK_TOP=new Set([0x114D9B74,MK.INFO,MK.TRACKS,MK.CLUSTER,0x1C53BB6B,0x1941A469,0x1043A770,0x1254C367,MK.SEG,MK.EBML]);
class MkRd{
 constructor(f){this.f=f;this.b=new Uint8Array(0);this.s=0;this.S=f.size}
 async need(p,n){n=Math.min(n,this.S-p);if(n<=0)throw new MkvErr('fin');if(p>=this.s&&p+n<=this.s+this.b.length)return;
  this.b=new Uint8Array(await this.f.slice(p,Math.min(this.S,p+Math.max(n,8<<20))).arrayBuffer());this.s=p;if(this.b.length<n)throw new MkvErr('lecture')}
 u(p){const i=p-this.s;if(i<0||i>=this.b.length)throw new MkvErr('hors');return this.b[i]}
 bytes(p,n){return this.b.slice(p-this.s,p-this.s+n)}
}
function mkVint(r,p,id){const b0=r.u(p);if(!b0)throw new MkvErr('vint');let len=1,m=0x80;while(!(b0&m)){m>>=1;len++}
 let v=id?b0:(b0&(m-1)),ones=(b0&(m-1))===m-1;for(let i=1;i<len;i++){const x=r.u(p+i);v=v*256+x;if(x!==255)ones=false}return{v,len,unk:!id&&ones}}
async function mkEl(r,p){await r.need(p,16);const i=mkVint(r,p,true),s=mkVint(r,p+i.len,false),ds=p+i.len+s.len;return{id:i.v,ds,size:s.unk?Infinity:s.v,unk:s.unk,end:s.unk?Infinity:ds+s.v}}
async function mkKids(r,s,e,fn){let q=s;while(q<e&&q<r.S){const c=await mkEl(r,q);await fn(c);if(!isFinite(c.end))break;q=c.end}}
async function mkUint(r,c){await r.need(c.ds,c.size);let v=0;for(let i=0;i<c.size;i++)v=v*256+r.u(c.ds+i);return v}
async function mkFloat(r,c){await r.need(c.ds,c.size);const d=new DataView(r.bytes(c.ds,c.size).buffer);return c.size===4?d.getFloat32(0):c.size===8?d.getFloat64(0):0}
async function mkStr(r,c){await r.need(c.ds,c.size);return new TextDecoder().decode(r.bytes(c.ds,c.size)).replace(/\0+$/,'')}
async function mkBin(r,c){await r.need(c.ds,c.size);return r.bytes(c.ds,c.size)}
/* Durée seule, lue dans l'en-tête */
async function mkvInfoDur(f){
 try{const r=new MkRd(f);let h=await mkEl(r,0);if(h.id!==MK.EBML)return 0;let p=h.end;
  h=await mkEl(r,p);while(h.id!==MK.SEG){p=h.end;h=await mkEl(r,p)}
  let tcs=1e6,dur=0,done=false;
  await mkKids(r,h.ds,h.unk?r.S:h.end,async c=>{if(done)return;if(c.id===MK.INFO){await mkKids(r,c.ds,c.end,async k=>{if(k.id===MK.TCS)tcs=await mkUint(r,k);else if(k.id===MK.DUR)dur=await mkFloat(r,k)});done=true}else if(c.id===MK.CLUSTER)done=true});
  return dur*tcs/1e9||0}catch{return 0}
}
const AAC_SR=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350];
function bitsR(u){let p=0;return n=>{let v=0;for(let i=0;i<n;i++){v=v*2+((u[p>>3]>>(7-(p&7)))&1);p++}return v}}
function bitsW(list){let n=0;for(const [,b] of list)n+=b;const o=new Uint8Array(Math.ceil(n/8));let p=0;for(const [v,b] of list)for(let i=b-1;i>=0;i--){if(Math.floor(v/2**i)%2)o[p>>3]|=1<<(7-(p&7));p++}return o}
const B_U8=(...v)=>new Uint8Array(v),B_cat=l=>{let n=0;for(const x of l)n+=x.length;const o=new Uint8Array(n);let i=0;for(const x of l){o.set(x,i);i+=x.length}return o};
const B16=v=>B_U8(v>>8&255,v&255),B32=v=>B_U8(v>>>24&255,v>>>16&255,v>>>8&255,v&255),B64=v=>B_cat([B32(Math.floor(v/4294967296)),B32(v%4294967296)]);
const BS=s=>B_U8(...[...s].map(c=>c.charCodeAt(0)));
const BOX=(t,...p)=>{const b=B_cat(p.flat());return B_cat([B32(b.length+8),BS(t),b])};
const FBOX=(t,v,fl,...p)=>BOX(t,B_U8(v,fl>>16&255,fl>>8&255,fl&255),...p);
function mkAudioCfg(T,first){
 const c=T.codec;
 if(c.startsWith('A_AAC')){let asc=T.cp;
  if(!asc||!asc.length){const fi=Math.max(0,AAC_SR.indexOf(T.rate)),ot=/SBR/.test(c)?5:/LTP/.test(c)?4:/SSR/.test(c)?3:/MAIN/.test(c)?1:2;asc=B_U8((ot<<3)|(fi>>1),((fi&1)<<7)|(T.ch<<3))}
  return{fcc:'mp4a',box:mkEsds(0x40,asc),spf:()=>1024,rate:T.rate}}
 if(c==='A_MPEG/L3')return{fcc:'mp4a',box:mkEsds(0x6B,null),spf:()=>T.rate<32000?576:1152,rate:T.rate};
 if(c==='A_AC3'){const g=bitsR(first.subarray(4));const fscod=g(2),frm=g(6),bsid=g(5),bsmod=g(3),acmod=g(3);if((acmod&1)&&acmod!==1)g(2);if(acmod&4)g(2);if(acmod===2)g(2);const lfe=g(1);
  return{fcc:'ac-3',box:BOX('dac3',bitsW([[fscod,2],[bsid,5],[bsmod,3],[acmod,3],[lfe,1],[frm>>1,5],[0,5]])),spf:()=>1536,rate:[48000,44100,32000][fscod]||T.rate,ch:[2,1,2,3,3,4,4,5][acmod]+lfe}}
 if(c==='A_EAC3'){const g=bitsR(first.subarray(2));g(2);g(3);const fs=g(11);let fscod=g(2),nb=3;if(fscod===3){g(2);fscod=0}else nb=g(2);const acmod=g(3),lfe=g(1),bsid=g(5);
  const blocks=[1,2,3,6][nb],rate=[48000,44100,32000][fscod]||T.rate,kbps=Math.round((fs+1)*2*8*rate/(256*blocks)/1000);
  return{fcc:'ec-3',box:BOX('dec3',bitsW([[kbps,13],[0,3],[fscod,2],[bsid,5],[0,1],[0,1],[0,3],[acmod,3],[lfe,1],[0,3],[0,4],[0,1]])),spf:u=>{if(!u||u.length<5)return 256*blocks;const h=bitsR(u.subarray(2));h(2);h(3);h(11);const f=h(2);return 256*(f===3?6:[1,2,3,6][h(2)])},rate,ch:[2,1,2,3,3,4,4,5][acmod]+lfe}}
 if(c==='A_OPUS'){const h=T.cp;if(!h||h.length<19)throw new MkvErr('opus');const d=new DataView(h.buffer,h.byteOffset,h.byteLength);const fam=h[18];
  const box=BOX('dOps',B_U8(0,h[9]),B16(d.getUint16(10,true)),B32(d.getUint32(12,true)),B16(d.getUint16(16,true)),B_U8(fam),fam?h.subarray(19,21+h[9]):B_U8());
  return{fcc:'Opus',box,spf:u=>{if(!u||!u.length)return 960;const t=u[0],cfg=t>>3,fsz=cfg<12?[480,960,1920,2880][cfg&3]:cfg<16?[480,960][cfg&1]:[120,240,480,960][cfg&3],k=t&3;return fsz*(k===0?1:k<3?2:(u[1]&63)||1)},rate:48000,ch:h[9]}}
 return null;
}
function mkEsds(oti,dsi){const D=(tag,b)=>B_cat([B_U8(tag,0x80,0x80,0x80,b.length),b]);
 return FBOX('esds',0,0,D(3,B_cat([B16(1),B_U8(0),D(4,B_cat([B_U8(oti,0x15,0,0,0),B32(0),B32(0),dsi?D(5,dsi):B_U8()])),D(6,B_U8(2))])))}
const LANG_FR={fre:'Français',fra:'Français',fr:'Français',eng:'Anglais',en:'Anglais',ger:'Allemand',deu:'Allemand',de:'Allemand',spa:'Espagnol',es:'Espagnol',ita:'Italien',it:'Italien',jpn:'Japonais',ja:'Japonais',und:''};
const lang3=l=>{l=String(l||'und').toLowerCase().split('-')[0];return{fr:'fra',fre:'fra',en:'eng',de:'deu',ger:'deu',es:'spa',it:'ita',ja:'jpn',nl:'nld',dut:'nld',pt:'por'}[l]||(l.length===3?l:'und')};
/* Lecture complète de la structure (pas des images) : liste des morceaux de chaque piste */
async function mkvRecipe(f,prog){
 const r=new MkRd(f),S=f.size;
 let h=await mkEl(r,0);if(h.id!==MK.EBML)throw new MkvErr('Ce fichier n\'est pas un MKV valide.');
 let p=h.end;h=await mkEl(r,p);while(h.id!==MK.SEG){p=h.end;if(p>=S)throw new MkvErr('MKV sans contenu.');h=await mkEl(r,p)}
 const segEnd=h.unk?S:Math.min(S,h.end);p=h.ds;
 let tcs=1e6;const tracks=[],byNum=new Map();
 const ord=[],off=[],len=[];let last=0;
 const addFrame=(T,o,n,ts,key)=>{T.n++;T.pts.push(ts);if(T.type==='v')T.key.push(key?1:0);ord.push(T.ix);off.push(o);len.push(n);if(T.type==='a'&&T.first==null)T.firstAt=o};
 const block=async(ds,size,simple,refd)=>{
  await r.need(ds,Math.min(size,4096));
  const tn=mkVint(r,ds,false);let q=ds+tn.len;const T=byNum.get(tn.v);if(!T)return;
  let rel=(r.u(q)<<8)|r.u(q+1);if(rel&0x8000)rel-=0x10000;const fl=r.u(q+2);q+=3;
  const ts=T.cl+rel,key=simple?!!(fl&0x80):!refd,lac=(fl>>1)&3,end=ds+size,sizes=[];
  if(!lac)sizes.push(end-q);
  else{const n=r.u(q)+1;q++;
   if(lac===2){const e=(end-q)/n;for(let i=0;i<n;i++)sizes.push(e)}
   else if(lac===1){let t=0;for(let i=0;i<n-1;i++){let s=0,x;do{x=r.u(q++);s+=x}while(x===255);sizes.push(s);t+=s}sizes.push(end-q-t)}
   else{let v=mkVint(r,q,false);q+=v.len;let s=v.v,t=s;sizes.push(s);for(let i=1;i<n-1;i++){const d=mkVint(r,q,false);q+=d.len;s+=d.v-(2**(7*d.len-1)-1);sizes.push(s);t+=s}sizes.push(end-q-t)}}
  for(const s of sizes){if(s<0)throw new MkvErr('bloc');
   if(T.type==='a'&&T.want){if(!T.firstBytes){await r.need(q,Math.min(s,64));T.firstBytes=B_cat([T.pre||B_U8(),r.bytes(q,Math.min(s,64))])}
    if(T.perFrame){await r.need(q,Math.min(s,8));T.fb.push(B_cat([T.pre||B_U8(),r.bytes(q,Math.min(s,8))]))}}
   if(T.want)addFrame(T,q,s,ts,key);q+=s}
 };
 const seg0=p,tracksAt=new Set();
const readTracks=async e=>{if(tracksAt.has(e.ds))return;tracksAt.add(e.ds);await mkKids(r,e.ds,e.end,async k=>{if(k.id!==MK.TE)return;
   const T={num:0,tt:0,codec:'',cp:null,lang:'eng',name:'',def:1,dd:0,w:0,h:0,rate:8000,ch:1,pre:null,enc:false,n:0,pts:[],key:[],fb:[]};
   await mkKids(r,k.ds,k.end,async c=>{
    if(c.id===MK.TN)T.num=await mkUint(r,c);else if(c.id===MK.TT)T.tt=await mkUint(r,c);else if(c.id===MK.CID)T.codec=await mkStr(r,c);
    else if(c.id===MK.CP)T.cp=await mkBin(r,c);else if(c.id===MK.LANG)T.lang=await mkStr(r,c);else if(c.id===MK.LANGI)T.langI=await mkStr(r,c);
    else if(c.id===MK.NAME)T.name=await mkStr(r,c);else if(c.id===MK.FDEF)T.def=await mkUint(r,c);else if(c.id===MK.DEFDUR)T.dd=await mkUint(r,c);
    else if(c.id===MK.VID)await mkKids(r,c.ds,c.end,async v=>{if(v.id===MK.PW)T.w=await mkUint(r,v);else if(v.id===MK.PH)T.h=await mkUint(r,v)});
    else if(c.id===MK.AUD)await mkKids(r,c.ds,c.end,async v=>{if(v.id===MK.SF)T.rate=Math.round(await mkFloat(r,v));else if(v.id===MK.CH)T.ch=await mkUint(r,v)});
    else if(c.id===MK.CENCS)await mkKids(r,c.ds,c.end,async e1=>{if(e1.id!==MK.CENC)return;let type=0,algo=0,set=null;
     await mkKids(r,e1.ds,e1.end,async e2=>{if(e2.id===MK.CETYPE)type=await mkUint(r,e2);else if(e2.id===MK.CCOMP)await mkKids(r,e2.ds,e2.end,async e3=>{if(e3.id===MK.CALGO)algo=await mkUint(r,e3);else if(e3.id===MK.CSET)set=await mkBin(r,e3)})});
     if(type!==0||algo!==3)T.enc=true;else T.pre=set})});
   T.type=T.tt===1?'v':T.tt===2?'a':'';
   T.ok=!T.enc&&(T.type==='v'?/^V_MPEG4\/ISO\/AVC|^V_MPEGH\/ISO\/HEVC/.test(T.codec)&&!!T.cp:T.type==='a'?/^A_AAC|^A_AC3$|^A_EAC3$|^A_MPEG\/L3$|^A_OPUS$/.test(T.codec):false);
   T.perFrame=T.codec==='A_OPUS'||T.codec==='A_EAC3';
   T.ix=tracks.length;tracks.push(T);byNum.set(T.num,T)})};
 /* Sommaire (SeekHead) : où se trouvent les pistes si elles ne sont pas au début */
 const seekTo=[];
 const readSeek=async e=>{try{await mkKids(r,e.ds,e.end,async k=>{if(k.id!==0x4DBB)return;let id=0,pos=-1;await mkKids(r,k.ds,k.end,async x=>{if(x.id===0x53AB){await r.need(x.ds,x.size);id=0;for(let i=0;i<x.size;i++)id=id*256+r.u(x.ds+i)}else if(x.id===0x53AC)pos=await mkUint(r,x)});if(id===MK.TRACKS&&pos>=0)seekTo.push(seg0+pos)})}catch{}};
 /* Pistes introuvables à leur place : sommaire, puis recherche de leur signature dans le fichier */
 const findTracks=async()=>{
  for(const q of seekTo){try{const e=await mkEl(r,q);if(e.id===MK.TRACKS)await readTracks(e)}catch{}if(tracks.length)return}
  const sig=[0x16,0x54,0xAE,0x6B],CH=4<<20,zones=[[0,Math.min(S,64<<20)],[Math.max(0,S-(64<<20)),S]];
  for(const [a0,a1] of zones)for(let q=a0;q<a1&&!tracks.length;q+=CH-3){
   const buf=new Uint8Array(await f.slice(q,Math.min(a1,q+CH)).arrayBuffer());
   for(let i=0;i+4<=buf.length&&!tracks.length;i++){if(buf[i]!==0x16||buf[i+1]!==0x54||buf[i+2]!==0xAE||buf[i+3]!==0x6B)continue;
    try{const e=await mkEl(r,q+i);if(e.id===MK.TRACKS&&isFinite(e.end)&&e.end<=S&&e.size<(16<<20)){await readTracks(e);if(!tracks.some(t=>t.type))tracks.length=0}}catch{tracks.length=0}}}
 };
 while(p<segEnd){
  const e=await mkEl(r,p);
  if(e.id===MK.INFO)await mkKids(r,e.ds,e.end,async k=>{if(k.id===MK.TCS)tcs=await mkUint(r,k)});
  else if(e.id===MK.TRACKS)await readTracks(e);
  else if(e.id===0x114D9B74)await readSeek(e);
  else if(e.id===MK.CLUSTER){
   if(!tracks.length)await findTracks();
   if(!tracks.length)throw new MkvErr(MKV_BAD);
   if(!tracks.some(t=>t.wantSet)){const v=tracks.find(t=>t.type==='v'&&t.ok);if(!v){const x=tracks.find(t=>t.type==='v');throw new MkvErr(x?'La vidéo de ce fichier ('+x.codec.replace(/^V_/,'')+') ne se lit pas sur iPhone.':'Pas de vidéo dans ce fichier.')}
    for(const t of tracks){t.want=t===v||(t.type==='a'&&t.ok);t.wantSet=1}}
   const ce=e.unk?segEnd:Math.min(segEnd,e.end);let q=e.ds,cl=0;
   while(q<ce){
    const c=await mkEl(r,q);
    if(e.unk&&MK_TOP.has(c.id))break;
    if(c.end>S)break;
    if(c.id===MK.TC){cl=await mkUint(r,c);for(const t of tracks)t.cl=cl}
    else if(c.id===MK.SB)await block(c.ds,c.size,true,false);
    else if(c.id===MK.BG){let bs=0,bz=0,ref=false;await mkKids(r,c.ds,c.end,async k=>{if(k.id===MK.BLK){bs=k.ds;bz=k.size}else if(k.id===MK.REF)ref=true});if(bz)await block(bs,bz,false,ref)}
    if(!isFinite(c.end))break;q=c.end;
   }
   p=q;if(prog&&p-last>S/100){last=p;prog(Math.min(99,Math.round(p/S*100)))}continue;
  }
  if(!isFinite(e.end))break;p=e.end;
 }
 const V=tracks.find(t=>t.want&&t.type==='v');if(!V||!V.n)throw new MkvErr('Aucune image trouvée dans ce fichier.');
 const tsc=Math.round(1e9/tcs);
 /* Vidéo : temps de décodage reconstruits à partir des temps d'affichage */
 const P=V.pts,sp=P.slice().sort((x,y)=>x-y);let shift=0;for(let i=0;i<P.length;i++)shift=Math.max(shift,sp[i]-P[i]);
 const dts=sp.map(x=>x-shift),vd=new Uint32Array(P.length),vc=new Uint32Array(P.length);
 let dflt=V.dd?Math.max(1,Math.round(V.dd/tcs)):0;
 for(let i=0;i<P.length;i++){vc[i]=P[i]-dts[i];if(i<P.length-1)vd[i]=Math.max(0,dts[i+1]-dts[i])}
 if(!dflt){const ds=[...vd.subarray(0,Math.min(vd.length-1,200))].filter(Boolean).sort((x,y)=>x-y);dflt=ds[ds.length>>1]||Math.round(tsc/25)}
 vd[P.length-1]=dflt;
 const keys=[];V.key.forEach((k,i)=>{if(k)keys.push(i+1)});
 const T0=Math.min(sp[0],...tracks.filter(t=>t.want&&t.type==='a'&&t.n).map(t=>t.pts[0]));
 const out={v:MKV_V,tsc,dur:0,ord:Uint8Array.from(ord),off:Float64Array.from(off),len:Uint32Array.from(len),T:[]};
 const vdur=vd.reduce((s,x)=>s+x,0);
 out.T[V.ix]={type:'v',fcc:/HEVC/.test(V.codec)?'hvc1':'avc1',cfg:BOX(/HEVC/.test(V.codec)?'hvcC':'avcC',V.cp),w:V.w,h:V.h,ts:tsc,d:vd,c:vc.some(Boolean)?vc:null,k:keys.length<P.length?Uint32Array.from(keys):null,shift,start:(sp[0]-T0)*1000/tsc,dur:vdur*1000/tsc,pre:V.pre};
 out.dur=Math.max(out.dur,out.T[V.ix].start+out.T[V.ix].dur);
 out.aud=[];
 for(const T of tracks){if(!(T.want&&T.type==='a'&&T.n))continue;
  let cfg;try{cfg=mkAudioCfg(T,T.firstBytes||B_U8())}catch{cfg=null}if(!cfg)continue;
  const d=new Uint32Array(T.n);for(let i=0;i<T.n;i++)d[i]=cfg.spf(T.fb[i]);
  const ad=d.reduce((s,x)=>s+x,0);
  out.T[T.ix]={type:'a',fcc:cfg.fcc,cfg:cfg.box,ch:cfg.ch||T.ch,rate:cfg.rate,ts:cfg.rate,d,start:(T.pts[0]-T0)*1000/tsc,dur:ad*1000/cfg.rate,pre:T.pre,lang:lang3(T.langI||T.lang)};
  out.dur=Math.max(out.dur,out.T[T.ix].start+out.T[T.ix].dur);
  const l2=String(T.langI||T.lang||'').toLowerCase(),fr=/^(fr|fre|fra)/.test(l2)||/fran|vf|french/i.test(T.name);
  out.aud.push({ix:T.ix,fr,def:!!T.def,label:(LANG_FR[l2.split('-')[0]]||(l2&&l2!=='und'?l2.toUpperCase():'')||'Piste '+(out.aud.length+1))+(T.name&&!/^(fr|fre|fra|en|eng|french|english|français|anglais)$/i.test(T.name)?' · '+T.name:'')})}
 out.dur/=1000;
 const skipped=tracks.filter(t=>t.type==='a'&&!t.ok).map(t=>t.codec.replace(/^A_/,''));
 out.skipped=[...new Set(skipped)];
 if(prog)prog(100);
 return out;
}
/* Assemblage du MP4 : petit en-tête + morceaux du MKV d'origine */
function mkvMp4(R,f,aIx){
 const V=R.T.findIndex(t=>t&&t.type==='v'),sel=[V];if(aIx!=null&&R.T[aIx])sel.push(aIx);
 const n=R.ord.length,cnt=sel.map(()=>0),sizes=sel.map(i=>new Uint32Array(R.T[i].d.length)),offs=sel.map(i=>new Float64Array(R.T[i].d.length)),pos=new Int8Array(R.T.length).fill(-1);
 sel.forEach((i,k)=>pos[i]=k);
 let mdat=0,lo=Infinity,hi=0;
 const inPlace=!sel.some(i=>R.T[i].pre);
 if(inPlace)for(let i=0;i<n;i++){if(pos[R.ord[i]]<0)continue;lo=Math.min(lo,R.off[i]);hi=Math.max(hi,R.off[i]+R.len[i])}
 const build=base=>{
  cnt.fill(0);let run=0;
  for(let i=0;i<n;i++){const k=pos[R.ord[i]];if(k<0)continue;const T=R.T[sel[k]],sz=R.len[i]+(T.pre?T.pre.length:0),j=cnt[k]++;sizes[k][j]=sz;
   if(inPlace)offs[k][j]=base+R.off[i]-lo;else{offs[k][j]=base+run;run+=sz}}
  mdat=inPlace?hi-lo:run;
  const M=B_U8(0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0x40,0,0,0);
  const tdur=Math.ceil(R.dur*1000);
  const traks=sel.map((ix,k)=>{const T=R.T[ix],N=cnt[k],vid=T.type==='v';
   const runs=a=>{const o=[];let c=0,v=null;for(let i=0;i<N;i++){if(a[i]===v)c++;else{if(c)o.push(B_cat([B32(c),B32(v)]));v=a[i];c=1}}if(c)o.push(B_cat([B32(c),B32(v)]));return o};
   const st=runs(T.d),ct=T.c?runs(T.c):null;
   const szb=new Uint8Array(N*4),szv=new DataView(szb.buffer),cob=new Uint8Array(N*8),cov=new DataView(cob.buffer);
   for(let i=0;i<N;i++){szv.setUint32(i*4,sizes[k][i]);const o=offs[k][i];cov.setUint32(i*8,Math.floor(o/4294967296));cov.setUint32(i*8+4,o%4294967296)}
   const entry=vid?BOX(T.fcc,B_U8(0,0,0,0,0,0),B16(1),B16(0),B16(0),B32(0),B32(0),B32(0),B16(T.w),B16(T.h),B32(0x00480000),B32(0x00480000),B32(0),B16(1),new Uint8Array(32),B16(0x18),B16(0xFFFF),T.cfg)
    :BOX(T.fcc,B_U8(0,0,0,0,0,0),B16(1),B32(0),B32(0),B16(T.ch),B16(16),B16(0),B16(0),B32((T.rate>65535?0:T.rate)*65536),T.cfg);
   const stbl=BOX('stbl',FBOX('stsd',0,0,B32(1),entry),FBOX('stts',0,0,B32(st.length),st),...(ct?[FBOX('ctts',0,0,B32(ct.length),ct)]:[]),...(vid&&T.k?[FBOX('stss',0,0,B32(T.k.length),(()=>{const b=new Uint8Array(T.k.length*4),v=new DataView(b.buffer);T.k.forEach((x,i)=>v.setUint32(i*4,x));return b})())]:[]),
    FBOX('stsc',0,0,B32(1),B32(1),B32(1),B32(1)),FBOX('stsz',0,0,B32(0),B32(N),szb),FBOX('co64',0,0,B32(N),cob));
   const mdur=T.d.reduce((s,x)=>s+x,0),L=lang3(T.lang||'und'),lp=((L.charCodeAt(0)-96)<<10)|((L.charCodeAt(1)-96)<<5)|(L.charCodeAt(2)-96);
   const st0=Math.round(T.start),edits=[];if(st0>0)edits.push(B_cat([B32(st0),B32(0xFFFFFFFF),B16(1),B16(0)]));edits.push(B_cat([B32(Math.round(T.dur)),B32(vid?T.shift:0),B16(1),B16(0)]));
   return BOX('trak',FBOX('tkhd',0,7,B32(0),B32(0),B32(k+1),B32(0),B32(Math.round(T.start+T.dur)),B32(0),B32(0),B16(0),B16(vid?0:1),B16(vid?0:0x0100),B16(0),M,B32(vid?T.w*65536:0),B32(vid?T.h*65536:0)),
    BOX('edts',FBOX('elst',0,0,B32(edits.length),...edits)),
    BOX('mdia',FBOX('mdhd',0,0,B32(0),B32(0),B32(T.ts),B32(mdur),B16(lp&0x7fff),B16(0)),FBOX('hdlr',0,0,B32(0),BS(vid?'vide':'soun'),B32(0),B32(0),B32(0),BS(vid?'Video':'Audio'),B_U8(0)),
     BOX('minf',vid?FBOX('vmhd',0,1,B16(0),B16(0),B16(0),B16(0)):FBOX('smhd',0,0,B16(0),B16(0)),BOX('dinf',FBOX('dref',0,0,B32(1),FBOX('url ',0,1))),stbl)))});
  return BOX('moov',FBOX('mvhd',0,0,B32(0),B32(0),B32(1000),B32(tdur),B32(0x00010000),B16(0x0100),B16(0),B32(0),B32(0),M,new Uint8Array(24),B32(sel.length+1)),...traks);
 };
 const ftyp=BOX('ftyp',BS('isom'),B32(512),BS('isom'),BS('iso2'),BS('mp41'),BS(R.T[V].fcc));
 let moov=build(0);const big=()=>mdat+8>=4294967296,hl=()=>big()?16:8;
 moov=build(ftyp.length+moov.length+hl());
 const mh=big()?B_cat([B32(1),BS('mdat'),B64(mdat+16)]):B_cat([B32(mdat+8),BS('mdat')]);
 if(inPlace)return new Blob([ftyp,moov,mh,f.slice(lo,hi)],{type:'video/mp4'});
 const parts=[ftyp,moov,mh];let s=-1,e=-1;
 const flush=()=>{if(s>=0)parts.push(f.slice(s,e));s=e=-1};
 for(let i=0;i<n;i++){const k=pos[R.ord[i]];if(k<0)continue;const T=R.T[sel[k]],o=R.off[i],l=R.len[i];
  if(T.pre){flush();parts.push(T.pre,f.slice(o,o+l));continue}
  if(o===e)e+=l;else{flush();s=o;e=o+l}}
 flush();
 return new Blob(parts,{type:'video/mp4'});
}
const mkvMem=new Map(),mkvRun=new Map();
async function idbm(mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction('mkv',mode);const r=fn(t.objectStore('mkv'));t.oncomplete=()=>res(r&&r.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})}
async function mkvGet(t,show){
 let R=mkvMem.get(t.key);
 if(!R){try{R=await idbm('readonly',s=>s.get(t.key))}catch{}if(R&&R.v!==MKV_V)R=null}
 if(!R){
  if(!mkvRun.has(t.key))mkvRun.set(t.key,mkvRecipe(t.file,pc=>{if(show&&curTrack===t)note('Préparation de « '+t.name+' » : '+pc+' %. La première fois seulement.',true)}).finally(()=>mkvRun.delete(t.key)));
  R=await mkvRun.get(t.key);
  try{await idbm('readwrite',s=>s.put(R,t.key))}catch{}
  if(show&&curTrack===t)note(R.skipped&&R.skipped.length&&!R.aud.length?'Le son de cet épisode ('+R.skipped.join(', ')+') ne se lit pas sur iPhone : la vidéo sera muette.':'« '+t.name+' » est prêt.'+(R.skipped&&R.skipped.length?' Certaines pistes audio ('+R.skipped.join(', ')+') ne se lisent pas sur iPhone.':''));
 }
 mkvMem.set(t.key,R);
 if(R.dur&&!t.dur){t.dur=R.dur;pos[t.key]={t:pos[t.key]?.t||0,d:t.dur};LS.set('pos',pos)}
 return R;
}
function mkvPick(R,b){const A=R.aud||[];if(!A.length)return null;const want=b&&bm(b.id).alang;
 return (want&&A.find(x=>x.label===want)||A.find(x=>x.fr)||A.find(x=>x.def)||A[0]).ix}
async function mkvBlob(t,show,b){const R=await mkvGet(t,show);return mkvMp4(R,t.file,mkvPick(R,b||book))}
const MKV_BAD='Ce MKV est incomplet ou abîmé. S\'il vient d\'un téléchargement, vérifiez qu\'il est bien terminé à 100 %, puis rajoutez-le.';
const mkvMsg=e=>e instanceof MkvErr?(/^(fin|lecture|hors|vint|bloc|opus)$/.test(e.message)?MKV_BAD:e.message):'Impossible de lire ce MKV ('+(e&&e.message||e)+').';
/* Séries vidéo */
const isV=b=>!!b&&String(b.id).startsWith('v:');
const vmime={mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',mkv:'video/x-matroska',avi:'video/x-msvideo',webm:'video/webm',wmv:'video/x-ms-wmv',ts:'video/mp2t',m2ts:'video/mp2t',mpg:'video/mpeg',mpeg:'video/mpeg',flv:'video/x-flv','3gp':'video/3gpp'};
const extOf=n=>(String(n).split('.').pop()||'').toLowerCase();
const noIphone=n=>/^(avi|wmv|flv|mpg|mpeg|ts|m2ts)$/.test(extOf(n));
async function kindOf(f){
 const e=extOf(f.name);
 if(/^(m4v|mov|mkv|avi|wmv|flv|mpg|mpeg|ts|m2ts)$/.test(e))return 'v';
 if(e==='mp4'||e==='3gp'){const m=await mp4meta(f);if(m&&m.vid!=null)return m.vid?'v':'a';return f.type.startsWith('video/')&&e!=='3gp'?'v':isAudio(f)?'a':''}
 if(e==='webm')return f.type.startsWith('video/')?'v':'a';
 if(isAudio(f))return 'a';
 return f.type.startsWith('video/')?'v':'';
}
const JUNK=/^(\d{3,4}p|[xh]\.?26[45]|hevc|avc|web(-?dl|rip)?|hdtv|hdrip|bluray|blu-ray|bdrip|brrip|dvdrip|dvd|french|truefrench|vostfr|vost|vff|vfq|vf|vo|multi|subfrench|aac\d*|ac3|eac3|dd\d?|dts|proper|repack|internal|amzn|nf|dsnp|10bit|hdr|uhd|4k|fr|en|eng)$/i;
const tidy=s=>fixTxt(s).replace(/[._]+/g,' ').replace(/\s+/g,' ').trim();
function epInfo(fname){
 const base=fixTxt(fname).replace(/\.[^.]+$/,'');
 const m=base.match(/^(.*?)[\s._\-\[(]*(?:[Ss](?:aison|eason)?[\s._]*(\d{1,2})[\s._\-]*(?:[Ee](?:p(?:isode)?)?|[Xx])[\s._]*(\d{1,3}))(.*)$/)||base.match(/^(.*?)[\s._\-]+(\d{1,2})x(\d{2,3})(.*)$/);
 if(!m)return null;
 let show=tidy(m[1]).replace(/[\s\-–—:]+$/,'').replace(/\s*[\[(]?(19|20)\d{2}[\])]?$/,'').trim();
 const words=tidy(m[4].replace(/^[\s._\-\])]+/,'')).split(' '),t=[];
 for(const w of words){if(JUNK.test(w)||/^\[|^-[A-Za-z0-9]+$/.test(w))break;t.push(w)}
 let title=t.join(' ').replace(/^[\-–—:\s]+|[\-–—:\s]+$/g,'');
 return {show,season:+m[2],ep:+m[3],title};
}
function epName(fname){const i=epInfo(fname);return i?'Épisode '+i.ep+(i.title?' · '+i.title:''):tidy(fname.replace(/\.[^.]+$/,''))}
const trackName=(id,fn)=>String(id).startsWith('v:')?epName(fn):clean(fn);
function seriesGroup(f,dir){
 const i=epInfo(f.name);
 if(i&&i.show)return {id:'v:'+i.show.toLowerCase()+'|'+i.season,auto:i.show+' · Saison '+i.season};
 if(dir){const d=dir.split('/').pop();return {id:'v:d:'+dir,auto:tidy(d)}}
 return null;
}
/* Image d'un épisode, prise au milieu du début */
const thumbing=new Set();
async function thumb(b){
 const t=b.tracks.find(x=>x.file&&!noIphone(x.fname));if(!t||b.cover||thumbing.has(b.id))return;thumbing.add(b.id);
 let src;try{src=isMkv(t.fname)?await mkvBlob(t,false,b):playable(t.file,true)}catch{thumbing.delete(b.id);return}
 return new Promise(res=>{
 const v=document.createElement('video'),u=URL.createObjectURL(src);let done=false,tries=0;
 const fin=blob=>{if(done)return;done=true;clearTimeout(to);thumbing.delete(b.id);try{v.pause();v.removeAttribute('src');v.load()}catch{}URL.revokeObjectURL(u);
  if(blob&&!b.cover){setBookCover(b,blob);idb('readwrite',st=>st.put({id:'cover:'+b.id,file:blob,book:b.id,auto:b.auto})).catch(()=>{});if(b===book)drawCover();render()}res()};
 const to=setTimeout(()=>fin(null),20000);
 const at=()=>{const d=isFinite(v.duration)?v.duration:0;return d?Math.min(d*(.12+tries*.1),240+tries*90):30+tries*60};
 v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';
 v.onloadedmetadata=()=>{try{v.currentTime=at()}catch{fin(null)}};
 v.onseeked=()=>{try{
  const w=480,h=Math.round(w*(v.videoHeight||9)/(v.videoWidth||16)),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(v,0,0,w,h);
  const px=x.getImageData(0,0,w,h).data;let s=0;for(let i=0;i<px.length;i+=4*97)s+=px[i]+px[i+1]+px[i+2];
  if(s/(px.length/(4*97))/3<18&&tries<3){tries++;v.currentTime=at();return}
  c.toBlob(bl=>fin(bl),'image/jpeg',.82)}catch{fin(null)}};
 v.onerror=()=>fin(null);
 v.src=u;const p=v.play&&v.play();if(p&&p.then)p.then(()=>v.pause()).catch(()=>{});
})}
function applyKind(){
 const v=isV(book);document.body.classList.toggle('vid',v);
 $('chaps').querySelector('h3').textContent=v?'Épisodes':'Chapitres';
 $('chapBtn').setAttribute('aria-label',v?'Épisodes':'Chapitres');
 $('prev').setAttribute('aria-label',v?'Épisode précédent':'Chapitre précédent');
 $('next').setAttribute('aria-label',v?'Épisode suivant':'Chapitre suivant');
 const o=$('sleep').querySelector('option[value=ch]');if(o)o.textContent=v?'Fin épisode':'Fin chapitre';
}
/* Image dans l'image : la vidéo continue en petit quand on quitte l'application */
const vEl=$('v');
const pipOK=()=>!!(document.pictureInPictureEnabled&&vEl.requestPictureInPicture)||!!(vEl.webkitSupportsPresentationMode&&vEl.webkitSupportsPresentationMode('picture-in-picture'));
const inPip=()=>document.pictureInPictureElement===vEl||vEl.webkitPresentationMode==='picture-in-picture';
let pipErr='';
async function pip(on){
 try{
  if(!on){if(document.pictureInPictureElement)await document.exitPictureInPicture();else if(vEl.webkitSetPresentationMode)vEl.webkitSetPresentationMode('inline');return true}
  pipErr='';
  /* les deux façons sont lancées pendant l'appui : l'iPhone n'accepte qu'à ce moment-là */
  let std=null;
  if(vEl.webkitSetPresentationMode){try{vEl.webkitSetPresentationMode('picture-in-picture')}catch(e){pipErr+='w:'+(e.name||e)+' '}}
  if(vEl.requestPictureInPicture&&!inPip()){std=vEl.requestPictureInPicture().then(()=>true,e=>{pipErr+='s:'+(e.name||e)+' ';return false})}
  if(std&&await std)return true;
  for(let k=0;k<10&&!inPip();k++)await new Promise(r=>setTimeout(r,100));
  return inPip();
 }catch(e){pipErr+='x:'+(e.name||e)}return false}
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
$('pip').hidden=standalone&&!!vEl.webkitSupportsPresentationMode&&!vEl.webkitSupportsPresentationMode('picture-in-picture');
$('pip').onclick=async()=>{if(a!==vEl||!url)return;if(inPip()){pip(false);return}
 if(vEl.paused)vEl.play().catch(()=>{});
 if(!await pip(true))note('L\'iPhone refuse l\'image dans l\'image ici (code '+[document.pictureInPictureEnabled?'s1':'s0',vEl.webkitSupportsPresentationMode?(vEl.webkitSupportsPresentationMode('picture-in-picture')?'w1':'w0'):'w-',matchMedia('(display-mode: standalone)').matches||navigator.standalone?'app':'web',pipErr.trim()].join(' ')+'). Fais une capture de ce message.')};

$('fs').onclick=()=>{try{if(a.webkitEnterFullscreen)a.webkitEnterFullscreen();else if(a.requestFullscreen)a.requestFullscreen()}catch{}};
$('v').addEventListener('click',()=>{if(a===$('v'))toggle()});
/* Séries : une pochette par série, puis ses saisons et ses épisodes */
/* Films : une vidéo sans « S01E01 » dans son nom */
function filmTitle(fn){
 const base=fixTxt(fn).replace(/\.[^.]+$/,'').replace(/-[A-Za-z0-9]+$/,'');
 const w=tidy(base).replace(/[\[\]()]/g,' ').split(' ').filter(Boolean),t=[];let y='';
 for(const x of w){if(/^(19|20)\d{2}$/.test(x)&&t.length){y=x;break}if(JUNK.test(x)||JUNKB.test(x))break;t.push(x)}
 return(t.join(' ')||tidy(base))+(y?' ('+y+')':'')}
function isFilm(b){if(!isV(b))return false;const o=bm(b.id).film;if(o!=null)return!!o;const id=String(b.id);
 return id.startsWith('v:f:')||(!/\|\d+$/.test(id)&&b.tracks.length===1&&!epInfo(b.tracks[0].fname))}
const hm=d=>d>=3600?Math.floor(d/3600)+' h '+String(Math.round(d%3600/60)).padStart(2,'0'):Math.max(1,Math.round(d/60))+' min';
const showKey=b=>{const m=String(b.id).match(/^v:(.*)\|(\d+)$/);return m?'s:'+m[1]:'b:'+b.id};
const seasonNo=b=>{const m=String(b.id).match(/\|(\d+)$/);return m?+m[1]:0};
const showTitle=b=>titleOf(b).replace(/\s*·\s*Saison\s*\d+\s*$/i,'')||titleOf(b);
function shows(){const m=new Map();
 for(const b of books.filter(x=>isV(x)&&!isFilm(x))){const k=showKey(b);if(!m.has(k))m.set(k,{k,title:showTitle(b),seasons:[]});m.get(k).seasons.push(b)}
 for(const s of m.values())s.seasons.sort((x,y)=>seasonNo(x)-seasonNo(y)||cmp(titleOf(x),titleOf(y)));
 return[...m.values()].sort((x,y)=>cmp(x.title,y.title))}
const epDone=(t,live)=>{const p=pos[t.key],d=t.dur||p?.d||0,x=live??(p?.t||0);return{d,x,done:d>0&&x>=Math.max(d*.97,d-60)}};
function nextEp(se){
 if(se===book&&cur>=0&&!epDone(curTrack,url?a.currentTime:null).done)return cur;
 const last=se.tracks.findIndex(t=>t.key===bm(se.id).last);
 if(last>=0&&!epDone(se.tracks[last]).done)return last;
 const i=se.tracks.findIndex((t,k)=>k>last&&!epDone(t).done);return i>=0?i:se.tracks.findIndex(t=>!epDone(t).done)>=0?se.tracks.findIndex(t=>!epDone(t).done):0;
}
const epNum=(t,i)=>{const e=epInfo(t.fname);return e?e.ep:i+1};
const epTitle=t=>{const e=epInfo(t.fname);return e?(e.title||'Épisode '+e.ep):t.name};
function playEp(se,i){
 const t=se.tracks[i];if(!t)return;
 if(!t.file){if(book!==se){bm(se.id).last=t.key;openBook(se,false)}else load(i,false);askFile();return}
 if(book!==se){bm(se.id).last=t.key;openBook(se,true)}
 else if(i!==cur||!url)load(i,true,i!==cur?undefined:null);
 else if(a.paused)toggle();
 openSheet();
}
function drawCover(){
 const c=$('cover'),t=book?titleOf(book):'Votre livre';
 c.style.background=coverBg(t);
 c.innerHTML=book&&book.coverUrl?`<img alt="Pochette" src="${book.coverUrl}" data-cv="${esc(book.id)}">`:
 `<svg viewBox="0 0 60 40" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M4 20v0M12 14v12M20 6v28M28 12v16M36 2v36M44 10v20M52 16v8"/></svg><b>${esc(t)}</b><small>${book&&book.artist?esc(book.artist):'Livre audio'}</small>`;
 for(const id of['miniCover']){const e=$(id);e.style.background=coverBg(t);e.innerHTML=imgOf(book)}
 setTint();
}
function setTint(){
 const sh=$('sheet');sh.style.setProperty('--tint',`hsl(${hue(book?titleOf(book):'x')} 38% 26%)`);
 if(!book||!book.coverUrl)return;
 const src=book.coverUrl,im=new Image();
 im.onload=()=>{try{if(!book||book.coverUrl!==src)return;const cv=document.createElement('canvas');cv.width=cv.height=12;const x=cv.getContext('2d');x.drawImage(im,0,0,12,12);const d=x.getImageData(0,0,12,12).data;let r=0,g=0,bl=0;const n=d.length/4;for(let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];bl+=d[i+2]}r/=n;g/=n;bl/=n;let mx=0,best=[r,g,bl];for(let i=0;i<d.length;i+=4){const R=d[i],G=d[i+1],B=d[i+2],M=Math.max(R,G,B),m=Math.min(R,G,B),sat=M?(M-m)/M:0,w=sat*(M/255)*(1-Math.abs(M/255-.6));if(w>mx){mx=w;best=[R,G,B]}}
  const mix=mx>.12?.55:0,[R,G,B]=[r*(1-mix)+best[0]*mix,g*(1-mix)+best[1]*mix,bl*(1-mix)+best[2]*mix];
  const M=Math.max(R,G,B)/255,m=Math.min(R,G,B)/255,l=(M+m)/2,dl=M-m;let h=0,sa=dl?dl/(1-Math.abs(2*l-1)):0;
  if(dl){const rr=R/255,gg=G/255,bb=B/255;h=M===rr?((gg-bb)/dl)%6:M===gg?(bb-rr)/dl+2:(rr-gg)/dl+4;h=(h*60+360)%360}
  sa=dl?Math.min(.62,Math.max(sa*1.35,.3)):0;sh.style.setProperty('--tint',`hsl(${h|0} ${(sa*100)|0}% ${Math.round(Math.min(40,Math.max(24,l*100*.8)))}%)`)}catch{}};
 im.src=src;
}
function tick(){
 if(cur<0)return;
 const d=(url&&a.duration)||curTrack.dur||pos[curTrack.key]?.d||0,t=url?(a.currentTime||0):(pos[curTrack.key]?.t||0);
 if(!dragging){seek.value=t;seek.style.setProperty('--p',(d?t/d*100:0)+'%')}
 $('cur').textContent=fmt(dragging?+seek.value:t);
 $('left').textContent='-'+fmt((d-(dragging?+seek.value:t))/speed);
 const total=tracks.reduce((s,x)=>s+(x.dur||pos[x.key]?.d||0),0);
 const done=tracks.slice(0,cur).reduce((s,x)=>s+(x.dur||pos[x.key]?.d||0),0)+t;
 const pc=total?Math.min(100,done/total*100):0,rest=total?hrs((total-done)/speed)+' restantes':'';
 $('bookbar').style.width=pc+'%';
 $('meta').textContent=(tracks.length>1?(isV(book)?'Épisode '+epNum(curTrack,cur)+' · ':'Chapitre '+(cur+1)+' sur '+tracks.length+' · '):'')+Math.round(pc)+' %'+(rest?' · '+rest:'')+(speed!==1?' à '+String(speed).replace('.',',')+'×':'')+(curTrack.file?'':' · fichier à rajouter');
 $('miniBar').style.width=(d?t/d*100:0)+'%';
 const row=document.querySelector('.row.on .bar i');if(row&&d)row.style.width=(t/d*100)+'%';
}
function setPlayIcon(){
 const p=!a.paused,d=p?'M7 5h4v14H7zM13 5h4v14h-4z':'M8 5v14l11-7z',l=p?'Pause':'Lecture';
 for(const [ic,bt] of[['playIc','play'],['miniIc','miniPlay']]){$(ic).setAttribute('d',d);$(bt).setAttribute('aria-label',l)}
 $('sheet').classList.toggle('paused',!p);
 if('mediaSession' in navigator)navigator.mediaSession.playbackState=book&&isV(book)?'none':p?'playing':'paused';
}

/* Lecteur plein écran */
function openSheet(){if(!book)return;const s=$('sheet');s.hidden=false;document.body.classList.add('lock');s.scrollTop=0;requestAnimationFrame(()=>requestAnimationFrame(()=>s.classList.add('open')));setTimeout(()=>$('close').focus({preventScroll:true}),50)}
function closeSheet(){const s=$('sheet');if(s.hidden)return;s.classList.remove('open');document.body.classList.remove('lock');$('chaps').hidden=true;setTimeout(()=>{if(!s.classList.contains('open'))s.hidden=true},reduce()?0:380)}
$('close').onclick=closeSheet;$('miniOpen').onclick=openSheet;
$('miniPlay').onclick=toggle;$('miniFwd').onclick=()=>skip(15);
$('chapBtn').onclick=()=>{$('chaps').hidden=false;document.querySelector('.row.on')?.scrollIntoView({block:'center'})};
$('chapClose').onclick=()=>{$('chaps').hidden=true};
{let y0=null,dy=0;const s=$('sheet');
 s.addEventListener('touchstart',e=>{if(s.scrollTop<=0&&!e.target.closest('input,select,.chaps')){y0=e.touches[0].clientY;dy=0}else y0=null},{passive:true});
 s.addEventListener('touchmove',e=>{if(y0==null)return;dy=e.touches[0].clientY-y0;if(dy>0){s.style.transition='none';s.style.transform=`translateY(${dy}px)`}},{passive:true});
 s.addEventListener('touchend',()=>{if(y0==null)return;s.style.transition='';s.style.transform='';if(dy>110)closeSheet();y0=null});}

/* Menus d'actions */
function sheetMenu(title,items){
 const box=$('asItems');
 box.innerHTML=(title?`<div class="ast">${esc(title)}</div>`:'')+items.map((it,i)=>it.input?`<div class="asi"><input id="asIn" type="text" value="${esc(it.value||'')}" aria-label="Nouveau titre"></div><button type="button" data-i="${i}" class="b">${esc(it.label)}</button>`:`<button type="button" data-i="${i}" class="${it.danger?'d':''}${it.bold?' b':''}">${esc(it.label)}${it.check?' ✓':''}</button>`).join('');
 const as=$('as');as.hidden=false;
 box.onclick=e=>{const b=e.target.closest('[data-i]');if(!b)return;const it=items[+b.dataset.i],v=$('asIn')?.value;closeMenu();if(it.fn)it.fn(v)};
 setTimeout(()=>{const f=$('asIn')||box.querySelector('button');if(f)f.focus()},30);
}
function closeMenu(){$('as').hidden=true}
$('asCancel').onclick=closeMenu;$('as').onclick=e=>{if(e.target.id==='as')closeMenu()};
$('asItems').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='asIn'){e.preventDefault();$('asItems').querySelector('button.b')?.click()}});
function setAll(b,full){
 const apply=()=>{for(const t of b.tracks){const d=t.dur||pos[t.key]?.d||0;pos[t.key]={t:full?d:0,d,u:Date.now()}}LS.set('pos',pos);queueSync(true);
  if(b===book&&url){a.currentTime=full?Math.max(0,(a.duration||0)-1):0;if(!full&&cur!==0)load(0,false,0)}render()};
 if(b===book&&!a.paused){a.pause();setTimeout(apply,60)}else apply();
}
let coverFor=null;
$('pickCover').onchange=async()=>{const f=$('pickCover').files[0],list=[].concat(coverFor||[]);coverFor=null;if(!f||!list.length)return;
 for(const b of list){b.coverBad=false;setBookCover(b,f)}if(list.includes(book)){drawCover();media()}render();
 try{await idb('readwrite',st=>{for(const b of list)st.put({id:'cover:'+b.id,file:f,book:b.id,auto:b.auto})});note('Pochette enregistrée pour « '+(isV(list[0])?showTitle(list[0]):titleOf(list[0]))+' ».')}catch{note('Pochette affichée, mais le navigateur n\'a pas pu la garder.')}};
async function removeBook(b){
 try{await idb('readwrite',st=>{for(const t of b.tracks)st.delete(t.key);st.delete('cover:'+b.id);if(books.length===1)st.delete('cover')})}catch{}
 try{await idbm('readwrite',st=>{for(const t of b.tracks)st.delete(t.key)})}catch{}
 books=books.filter(x=>x!==b);setBookCover(b,null);
 if(b===book){a.pause();a.removeAttribute('src');a.load();if(url){URL.revokeObjectURL(url);url=null}book=null;tracks=[];cur=-1;curTrack=null;closeSheet();const nx=sorted()[0];if(nx)openBook(nx,false);else{drawCover();setPlayIcon()}}
 persist();render();note('« '+titleOf(b)+' » retiré de la bibliothèque.');
}
async function clearAll(){
 a.pause();a.removeAttribute('src');a.load();if(url){URL.revokeObjectURL(url);url=null}for(const x of books)setBookCover(x,null);books=[];book=null;tracks=[];cur=-1;curTrack=null;stopSleep();closeSheet();
 persist();
 try{await idb('readwrite',s=>s.clear())}catch{}try{await idbm('readwrite',s=>s.clear())}catch{}
 drawCover();render();setPlayIcon();note('Bibliothèque vidée. Vos positions et signets sont gardés si vous rajoutez les mêmes fichiers.');
}
$('tracks').onclick=async e=>{
 const rm=e.target.closest('[data-rm]');
 if(rm){const i=+rm.dataset.rm,t=tracks[i];
  if(tracks.length===1){removeBook(book);return}
  tracks.splice(i,1);persist();try{await idb('readwrite',s=>s.delete(t.key))}catch{}
  if(i===cur){a.pause();a.removeAttribute('src');a.load();if(url){URL.revokeObjectURL(url);url=null}curTrack=null;cur=-1;load(Math.min(i,tracks.length-1),false)}else if(i<cur)cur--;
  drawCover();render();return}
 const r=e.target.closest('.row');if(r){const i=+r.dataset.i;if(i===cur)toggle();else load(i,true);$('chaps').hidden=true}
};
addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('as').hidden)closeMenu();else if(!$('chaps').hidden)$('chaps').hidden=true;else closeSheet()}});

/* Fichiers : sélection et glisser-déposer */
$('pick').onchange=e=>{const f=[...e.target.files];e.target.value='';if(f.length){note('Lecture de '+f.length+' fichier'+(f.length>1?'s':'')+'…',true);addFiles(f)}};
let dc=0;const ov=$('drop');
addEventListener('dragenter',e=>{if([...e.dataTransfer.types].includes('Files')){dc++;ov.classList.add('show')}});
addEventListener('dragleave',()=>{if(--dc<=0){dc=0;ov.classList.remove('show')}});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();dc=0;ov.classList.remove('show');if(e.dataTransfer.files.length)addFiles(e.dataTransfer.files)});

/* Clavier */
addEventListener('keydown',e=>{
 const rl=e.target.closest&&e.target.closest('.rail');if(rl&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();const li=e.target.closest('li'),nx=e.key==='ArrowRight'?li.nextElementSibling:li.previousElementSibling;if(nx){nx.querySelector('.go').focus();nx.scrollIntoView({inline:'nearest',block:'nearest'})}return}
 if(e.target.matches('input[type=text],input:not([type]),textarea,select')||e.ctrlKey||e.metaKey||e.altKey||!$('as').hidden)return;
 const k=e.key;
 if(k===' '||k==='k'){if(e.target.matches('button')&&k===' ')return;e.preventDefault();toggle()}
 else if(k==='ArrowLeft'&&!e.target.matches('input[type=range]')){e.preventDefault();e.shiftKey?prev():skip(-15)}
 else if(k==='ArrowRight'&&!e.target.matches('input[type=range]')){e.preventDefault();e.shiftKey?next():skip(15)}
 else if(k==='j')skip(-15);else if(k==='l')skip(15);else if(k==='b'||k==='B')addMark();
});

/* Écran verrouillé / casque */
function media(){if(!('mediaSession' in navigator)||cur<0||!book)return;if(isV(book)){msHandlers(false);try{navigator.mediaSession.metadata=null;navigator.mediaSession.playbackState='none'}catch{}return}msHandlers(true);try{navigator.mediaSession.metadata=new MediaMetadata({title:tracks.length>1?curTrack.name:titleOf(book),album:titleOf(book),artist:book.artist||(tracks.length>1?'Chapitre '+(cur+1)+' / '+tracks.length:''),artwork:book.coverUrl?[{src:book.coverUrl,sizes:'512x512'}]:[]})}catch{}}
const MS_ACTS=['play','pause','seekbackward','seekforward','previoustrack','nexttrack','seekto'];let msOn=null;
function msHandlers(on){if(!('mediaSession' in navigator)||msOn===on)return;msOn=on;const ms=navigator.mediaSession,h={play:()=>a.play(),pause:()=>a.pause(),seekbackward:()=>skip(-15),seekforward:()=>skip(15),previoustrack:prev,nexttrack:next,seekto:d=>{a.currentTime=d.seekTime;tick()}};for(const k of MS_ACTS){try{ms.setActionHandler(k,on?h[k]:null)}catch{}}}
msHandlers(true);
addEventListener('pagehide',()=>{savePos(true);syncNow()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){savePos(true);syncNow()}});

/* Exemple : trois courts chapitres de carillon générés sur place */
function wav(name,sec,notes){
 const sr=22050,n=sr*sec,b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
 w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
 for(let i=0;i<n;i++){const t=i/sr,k=Math.floor(t/1.2),ph=t-k*1.2,f=notes[k%notes.length];const s=(Math.sin(2*Math.PI*f*t)+0.3*Math.sin(4*Math.PI*f*t))*Math.exp(-ph*3)*0.25;v.setInt16(44+i*2,Math.max(-1,Math.min(1,s))*32767,true)}
 return new File([b],name,{type:'audio/wav'});
}

