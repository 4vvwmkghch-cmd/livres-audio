/* NORiA — démarrage : recharger la bibliothèque gardée sur l'appareil */
/* Écran de lancement NORiA (une fois par ouverture) */
/* Petite musique d'ouverture originale, jouée au toucher (l'iPhone n'autorise pas le son avant) :
   deux frappes graves « ta-doum », puis un accord qui s'ouvre, le tout fabriqué dans la page. */
function playIntro(){
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
 try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
 const c=new AC();if(c.resume)c.resume();const t0=c.currentTime+.04,R=c.sampleRate;
 const out=c.createGain();out.gain.value=.85;const comp=c.createDynamicsCompressor();out.connect(comp);comp.connect(c.destination);
 const rev=c.createConvolver(),ir=c.createBuffer(2,R*2.4|0,R);for(let ch=0;ch<2;ch++){const x=ir.getChannelData(ch);for(let i=0;i<x.length;i++)x[i]=(Math.random()*2-1)*Math.pow(1-i/x.length,3.2)}rev.buffer=ir;
 const wet=c.createGain();wet.gain.value=.32;out.connect(rev);rev.connect(wet);wet.connect(comp);
 const hit=(t,f,v,len)=>{
  for(const [ty,m,gv] of [['sine',1,1],['triangle',2,.45],['sine',3,.18]]){const o=c.createOscillator(),g=c.createGain();o.type=ty;o.frequency.setValueAtTime(f*m*2,t);o.frequency.exponentialRampToValueAtTime(f*m,t+.08);
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v*gv,t+.006);g.gain.exponentialRampToValueAtTime(.0008,t+len);o.connect(g);g.connect(out);o.start(t);o.stop(t+len+.05)}
  const nb=c.createBuffer(1,R*.06|0,R),nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=(Math.random()*2-1)*Math.pow(1-i/nd.length,2);
  const n=c.createBufferSource(),lp=c.createBiquadFilter(),ng=c.createGain();n.buffer=nb;lp.type='lowpass';lp.frequency.value=2200;ng.gain.value=.5*v;n.connect(lp);lp.connect(ng);ng.connect(out);n.start(t)};
 hit(t0,98,.55,.32);hit(t0+.27,82.4,.95,1.1);
 const lp=c.createBiquadFilter(),sg=c.createGain(),T=t0+.3;lp.type='lowpass';lp.Q.value=5;
 lp.frequency.setValueAtTime(220,T);lp.frequency.exponentialRampToValueAtTime(3600,T+1.5);lp.frequency.exponentialRampToValueAtTime(700,T+3.2);
 sg.gain.setValueAtTime(0,T);sg.gain.linearRampToValueAtTime(.11,T+1.3);sg.gain.exponentialRampToValueAtTime(.0008,T+3.4);lp.connect(sg);sg.connect(out);
 for(const f of [82.4,123.5,164.8,207.7,246.9,329.6])for(const dt of [-9,9]){const o=c.createOscillator();o.type='sawtooth';o.frequency.value=f;o.detune.value=dt;o.connect(lp);o.start(T);o.stop(T+3.5)}
 for(const [f,dt] of [[659.3,.9],[987.8,1.05],[1318.5,1.2]]){const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,T+dt);g.gain.linearRampToValueAtTime(.035,T+dt+.25);g.gain.exponentialRampToValueAtTime(.0004,T+3.2);o.connect(g);g.connect(out);o.start(T+dt);o.stop(T+3.3)}
 setTimeout(()=>{try{c.close()}catch{}try{if(navigator.audioSession)navigator.audioSession.type='auto'}catch{}},4300);
}
/* Écran de lancement : « Toucher pour entrer » avec la musique, ou fondu simple si la musique est coupée */
{const sp=$('splash'),intro=LS.get('intro',true)!==false;
 if(sessionStorage.getItem('noria-sp'))sp.remove();
 else{sessionStorage.setItem('noria-sp','1');
  const go=()=>{sp.classList.add('out');setTimeout(()=>sp.remove(),700)};
  if(!intro){sp.classList.add('auto');setTimeout(go,reduce()?200:1000)}
  else{let done=false;const enter=()=>{if(done)return;done=true;try{playIntro()}catch{}sp.classList.add('play');setTimeout(go,reduce()?500:2200)};
   sp.addEventListener('click',enter);sp.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();enter()}});sp.focus()}}}
/* Démarrage : recharger la bibliothèque gardée */
if(!(matchMedia('(display-mode: standalone)').matches||navigator.standalone))$('installTip').hidden=false;
showTab(LS.get('tab','H'));drawCover();render();setPlayIcon();
(async()=>{
 try{
  addGhosts(LS.get('lib',[]));
  const rows=await idb('readonly',s=>s.getAll())||[];
  if(!rows.length){if(books.length){openBook(books.find(b=>b.id===LS.get('book',''))||sorted()[0],false);render()}return}
  const byBook=new Map(),legacy=[],covers=[];
  for(const r of rows){
   if(String(r.id).startsWith('cover')){if(!/^cover:(__profile|sub:)/.test(r.id))covers.push(r);continue}
   if(r.book){if(!byBook.has(r.book))byBook.set(r.book,{id:r.book,auto:r.auto,files:[]});byBook.get(r.book).files.push(r.file)}
   else legacy.push(r.file);
  }
  let gs=[...byBook.values()].flatMap(g=>String(g.id).startsWith('v:g:')&&g.files.length>1&&g.files.every(f=>!epInfo(f.name))?g.files.map(f=>{const t=filmTitle(f.name);return{id:'v:f:'+t.toLowerCase(),auto:t,files:[f]}}):[g]);
  if(legacy.length){const lt=LS.get('title',''),lg=plan(legacy,[]);for(const g of lg)if(g.id.startsWith('g:')&&lt)g.auto=lt;gs=gs.concat(lg)}
  for(const c of covers){const g=c.book?gs.find(g=>g.id===c.book):(gs.find(g=>g.id.startsWith('g:'))||(gs.length===1?gs[0]:null));if(g)g.img=c.file}
  ingest(gs);
  openBook(books.find(b=>b.id===LS.get('book',''))||sorted()[0],false);
  
  render();probe();readMeta();
  
 }catch(e){if(books.length&&!book){openBook(books.find(b=>b.id===LS.get('book',''))||sorted()[0],false);render()}}
 finally{connectDb();if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}
})();