/* NORiA — mode veille et sons pour s'endormir (pluie, feu de bois, forêt)
   Les sons sont fabriqués dans la page (bruits filtrés, crépitements, oiseaux) : rien n'est téléchargé.
   La veille s'appuie sur la minuterie du lecteur quand un livre est ouvert, sinon sur la sienne. */
const AMB=[{l:'Pluie',c:'#6fc39a'},{l:'Feu de bois',c:'#f7b23c'},{l:'Forêt',c:'#c9d64a'}];
const VD={'15':'15 min','30':'30 min','45':'45 min','ch':'Chapitre'};
let ambLv=LS.get('amb',[60,30,0]),vDur=null,vRun=null,vPrev=false,amb=null,ambOn=false,ambOffT=0;
if(!Array.isArray(ambLv)||ambLv.length!==3)ambLv=[60,30,0];

function ambBuild(){
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
 const c=new AC(),R=c.sampleRate,L=R*8|0;
 const out=c.createGain();out.gain.value=0;const comp=c.createDynamicsCompressor();comp.threshold.value=-18;out.connect(comp);comp.connect(c.destination);
 /* bruits de base, un par oreille pour un son large */
 const buf=(fill)=>{const b=c.createBuffer(2,L,R);for(let ch=0;ch<2;ch++)fill(b.getChannelData(ch));return b};
 const white=buf(x=>{for(let i=0;i<x.length;i++)x[i]=Math.random()*2-1});
 const pink=buf(x=>{let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;for(let i=0;i<x.length;i++){const w=Math.random()*2-1;b0=.99886*b0+w*.0555179;b1=.99332*b1+w*.0750759;b2=.969*b2+w*.153852;b3=.8665*b3+w*.3104856;b4=.55*b4+w*.5329522;b5=-.7616*b5-w*.016898;x[i]=(b0+b1+b2+b3+b4+b5+b6+w*.5362)*.11;b6=w*.115926}});
 const brown=buf(x=>{let l=0;for(let i=0;i<x.length;i++){l=(l+.02*(Math.random()*2-1))/1.02;x[i]=l*3.5}});
 /* gouttes : petits éclats de bruit qui s'éteignent vite */
 const drops=buf(x=>{for(let n=0;n<L/R*70;n++){const p=Math.random()*x.length|0,len=R*(.004+Math.random()*.02)|0,amp=Math.pow(Math.random(),2)*.9;for(let i=0;i<len&&p+i<x.length;i++)x[p+i]+=(Math.random()*2-1)*amp*Math.exp(-i/len*5)}});
 /* crépitements du bois : claquements secs, parfois en grappes */
 const crack=buf(x=>{for(let n=0;n<L/R*9;n++){let p=Math.random()*x.length|0;const k=1+(Math.random()<.35?Math.random()*5|0:0);for(let j=0;j<k;j++){const len=R*(.001+Math.random()*.006)|0,amp=.3+Math.random()*.7;for(let i=0;i<len&&p+i<x.length;i++)x[p+i]+=(Math.random()*2-1)*amp*Math.exp(-i/len*4);p+=R*(.01+Math.random()*.05)|0}}});
 const loop=(b,rate=1)=>{const s=c.createBufferSource();s.buffer=b;s.loop=true;s.playbackRate.value=rate;s.start(c.currentTime+Math.random()*.1,Math.random()*7);return s};
 const filt=(type,f,q=.7)=>{const x=c.createBiquadFilter();x.type=type;x.frequency.value=f;x.Q.value=q;return x};
 const gain=v=>{const g=c.createGain();g.gain.value=v;return g};
 const lfo=(f,depth,target)=>{const o=c.createOscillator(),g=gain(depth);o.frequency.value=f;o.connect(g);g.connect(target);o.start();return o};
 const chain=(...n)=>{for(let i=0;i<n.length-1;i++)n[i].connect(n[i+1]);return n[n.length-1]};
 const G=[gain(0),gain(0),gain(0)];G.forEach(g=>g.connect(out));
 /* Pluie */
 chain(loop(pink),filt('highpass',380),filt('lowpass',7000),gain(.55),G[0]);
 chain(loop(drops),filt('bandpass',2600,.8),gain(.32),G[0]);
 chain(loop(drops,.62),filt('bandpass',1300,.9),gain(.18),G[0]);
 chain(loop(brown),filt('lowpass',220),gain(.35),G[0]);
 /* Feu de bois */
 {const roar=gain(.5);chain(loop(brown,.9),filt('lowpass',520),roar,G[1]);lfo(.13,.18,roar.gain);lfo(.31,.08,roar.gain)}
 chain(loop(crack),filt('highpass',1100),gain(.55),G[1]);
 chain(loop(crack,.55),filt('bandpass',700,1.2),gain(.35),G[1]);
 chain(loop(white),filt('bandpass',3800,.6),gain(.025),G[1]);
 /* Forêt : vent dans les feuilles, puis des oiseaux de temps en temps */
 {const wind=gain(.42),wf=filt('bandpass',650,.55);chain(loop(pink,.8),wf,wind,G[2]);lfo(.07,.2,wind.gain);lfo(.05,260,wf.frequency)}
 {const lv=gain(.05);chain(loop(white),filt('highpass',3200),lv,G[2]);lfo(.23,.03,lv.gain)}
 const birdBus=gain(.16);birdBus.connect(G[2]);
 return{c,out,G,birdBus};
}
function bird(){
 if(!amb||!ambOn||ambLv[2]<=0)return;
 const {c,birdBus}=amb,t0=c.currentTime+.05,n=2+Math.random()*4|0,base=2200+Math.random()*1800,pan=c.createStereoPanner?c.createStereoPanner():null;
 if(pan){pan.pan.value=Math.random()*1.6-.8;pan.connect(birdBus)}
 for(let k=0;k<n;k++){const t=t0+k*(.11+Math.random()*.08),o=c.createOscillator(),g=c.createGain(),up=Math.random()<.6;
  o.type='sine';o.frequency.setValueAtTime(base*(up?.85:1.2),t);o.frequency.exponentialRampToValueAtTime(base*(up?1.25:.8),t+.08);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.5+Math.random()*.5,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+.1);
  o.connect(g);g.connect(pan||birdBus);o.start(t);o.stop(t+.12)}
}
let birdT=0;
function birdLoop(){clearTimeout(birdT);if(!ambOn)return;bird();birdT=setTimeout(birdLoop,2500+Math.random()*6500)}
function ambApply(fast){if(!amb)return;const t=amb.c.currentTime;amb.G.forEach((g,i)=>{g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(Math.pow(ambLv[i]/100,1.6),t,fast?.05:.25)})}
function ambStart(){
 if(!ambLv.some(v=>v>0))return;
 if(!amb){amb=ambBuild();if(!amb)return}
 clearTimeout(ambOffT);
 try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
 if(amb.c.state!=='running')amb.c.resume();
 const t=amb.c.currentTime;amb.out.gain.cancelScheduledValues(t);amb.out.gain.setTargetAtTime(.9,t,.4);
 ambApply();if(!ambOn){ambOn=true;birdT=setTimeout(birdLoop,1500)}
}
function ambStop(sec=1.5){
 if(!amb||!ambOn)return;ambOn=false;clearTimeout(birdT);
 const t=amb.c.currentTime;amb.out.gain.cancelScheduledValues(t);amb.out.gain.setValueAtTime(amb.out.gain.value,t);amb.out.gain.linearRampToValueAtTime(0,t+sec);
 clearTimeout(ambOffT);ambOffT=setTimeout(()=>{if(!ambOn)try{amb.c.suspend()}catch{}},sec*1000+400);
}

/* ---------- Écran « Mode veille » ---------- */
const chLeft=()=>{if(!book||cur<0)return 0;const d=(url&&a.duration)||curTrack.dur||pos[curTrack.key]?.d||0,t=url?a.currentTime:(pos[curTrack.key]?.t||0);return d?Math.max(0,(d-t)/speed):0};
function vLeft(){
 if(!vRun)return null;
 if(vRun.mode==='ch')return chLeft();
 if(vRun.eng)return sleepLeft;
 return Math.max(0,(vRun.end-Date.now())/1000);
}
function openVeille(o={}){
 if(vDur==null)vDur=LS.get('vdef','30');
 if(!book&&vDur==='ch')vDur='30';
 if(o.sound!=null&&ambLv[o.sound]===0){ambLv[o.sound]=60;LS.set('amb',ambLv)}
 $('veille').hidden=false;document.body.classList.add('lock');
 if(o.sound!=null&&!ambOn){vPrev=true;ambStart()}
 renderVeille();
}
function veilleClosed(){if(vPrev&&!vRun){ambStop(.8)}vPrev=false}
function renderVeille(){
 const L=vLeft(),v=book&&isV(book);
 let big,sub;
 if(vRun){big=Math.max(0,Math.ceil(L/60));sub=vRun.mode==='ch'?(big>1?'minutes, ':'minute, ')+(v?'jusqu’à la fin de l’épisode':'jusqu’à la fin du chapitre'):(big>1?'minutes restantes, puis le son s’efface':'minute restante, puis le son s’efface')}
 else if(vDur==='ch'){big=Math.max(1,Math.ceil(chLeft()/60));sub=(big>1?'minutes, ':'minute, ')+(v?'jusqu’à la fin de l’épisode':'jusqu’à la fin du chapitre')}
 else{big=vDur;sub='minutes, puis le son s’efface'}
 $('vMin').textContent=big;$('vSub').textContent=sub;
 setH($('vDur'),Object.entries(VD).map(([k,l])=>`<button type="button" data-vd="${k}" aria-pressed="${(vRun?vRun.mode:vDur)===k}"${k==='ch'&&!book?' disabled':''}${vRun?' disabled':''}>${k==='ch'&&v?'Épisode':l}</button>`).join(''));
 setH($('vSons'),AMB.map((s,i)=>`<button class="vs" type="button" data-sv="${i}" aria-pressed="${ambLv[i]>0}"><span class="l">${s.l}</span><span class="bar"><i style="width:${ambLv[i]}%;background:${s.c}"></i></span><span class="v">${ambLv[i]?ambLv[i]+' %':'Non'}</span></button>`).join(''));
 $('vGo').textContent=vRun?'Arrêter la veille':'Lancer la veille';
}
function veilleEnd(sec){vRun=null;ambStop(sec);if(!$('veille').hidden)renderVeille();render()}
$('veille').addEventListener('click',e=>{
 const d=e.target.closest('[data-vd]');if(d&&!vRun){vDur=d.dataset.vd;renderVeille();return}
 const s=e.target.closest('[data-sv]');
 if(s){const i=+s.dataset.sv,v=ambLv[i];ambLv[i]=v>=90?0:v+30;LS.set('amb',ambLv);
  if(ambLv.some(x=>x>0)){if(!ambOn){if(!vRun)vPrev=true;ambStart()}else ambApply()}else if(ambOn&&!vRun)ambStop(.6);
  renderVeille();return}
 if(e.target.closest('#vGo')){
  if(vRun){if(vRun.eng||vRun.mode==='ch')fire('sleep','0');veilleEnd(1);note('Veille arrêtée.');return}
  let m=vDur;if(m==='ch'&&!book)m='30';
  if(book){fire('sleep',m);if(a.paused&&curTrack&&curTrack.file)toggle()}
  vRun={mode:m,eng:!!book&&m!=='ch',end:Date.now()+(m==='ch'?0:+m*60000)};
  vPrev=false;if(ambLv.some(x=>x>0))ambStart();
  $('veille').hidden=true;if($('sheet').hidden&&![...document.querySelectorAll('.ov')].some(x=>!x.hidden))document.body.classList.remove('lock');
  render();
  note(m==='ch'?(book&&isV(book)?'Veille : tout s’arrête à la fin de l’épisode.':'Veille : tout s’arrête à la fin du chapitre.'):'Veille lancée : '+m+' minutes.'+(ambLv.some(x=>x>0)?' Les sons s’effaceront à la fin.':''));
 }
});
/* Surveille la fin de la veille : minuterie du lecteur, fin du chapitre, ou minuterie propre */
setInterval(()=>{
 if(!vRun)return;
 if(vRun.eng||vRun.mode==='ch'){
  if(sleepMode==='0'){veilleEnd(vRun.mode==='ch'?4:2);return}
  if(vRun.eng&&ambOn&&amb&&sleepLeft<=10&&sleepLeft>0)amb.out.gain.setTargetAtTime(.9*sleepLeft/10,amb.c.currentTime,.3);
 }else{
  const l=vLeft();
  if(ambOn&&amb&&l<=10)amb.out.gain.setTargetAtTime(.9*Math.max(0,l)/10,amb.c.currentTime,.3);
  if(l<=0){veilleEnd(.5);return}
 }
 if(!$('veille').hidden)renderVeille();
},1000);
