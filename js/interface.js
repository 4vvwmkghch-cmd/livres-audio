/* NORiA — interface : Accueil, Audio Book, Films & Série, Profil, recherche, ajout, lecteurs
   S'appuie sur le moteur (moteur.js) : books, book, tracks, cur, a, pos, bm, openBook, playEp… */
const imgOf=b=>b&&b.coverUrl?`<img alt="" src="${b.coverUrl}" data-cv="${esc(b.id)}" loading="lazy">`:'';
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const EQ='<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>';
const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const SORTS={auteur:'Auteur',titre:'Titre',tome:'Numéro de tome',recent:'Écoutés récemment',prog:'En cours d\'abord',ajout:'Date d\'ajout'};
const GENRES=['Action','Aventure','Animation','Comédie','Documentaire','Drame','Fantastique','Famille','Horreur','Policier','Romance','Science-fiction','Thriller'];
const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/’/g,"'").toLowerCase();
const plural=(n,w,ws)=>n+' '+(n>1?(ws||w+'s'):w);
const setH=(el,h)=>{if(el.__h!==h){el.innerHTML=h;el.__h=h}};
const cssUrl=u=>u?"url('"+u+"')":'none';
const splitYear=t=>{const m=String(t).match(/\s*\((\d{4})\)\s*$/);return m?[t.slice(0,m.index),m[1]]:[t,'']};

/* ---------- Données personnelles : favoris, watchlist, collections, genres, profil ---------- */
const favs=new Set(LS.get('favs',[])),watch=new Set(LS.get('watch',[]));
let cols=LS.get('cols',[]),gens=LS.get('gen',{}),prof=LS.get('prof',{});
if(!prof.since){const t=Object.values(meta).map(m=>m.added||0).filter(Boolean);prof.since=t.length?Math.min(...t):Date.now();LS.set('prof',prof)}
const saveSets=()=>{LS.set('favs',[...favs]);LS.set('watch',[...watch]);LS.set('cols',cols);LS.set('gen',gens);LS.set('prof',prof)};
function toggleIn(set,k,on,off){if(set.has(k)){set.delete(k);note(off)}else{set.add(k);note(on)}saveSets();render()}

/* Temps d'écoute et de visionnage : au total, et cette semaine (remis à zéro chaque lundi) */
const weekKey=()=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);return d.toDateString()};
let tim=LS.get('tim',null),timN=0;
if(!tim){tim={a:0,v:0};const vk=new Set();for(const b of books)if(isV(b))for(const t of b.tracks)vk.add(t.key);for(const [k,p] of Object.entries(pos))tim[vk.has(k)?'v':'a']+=Math.min(p.t||0,p.d||p.t||0);tim.seeded=1}
if(tim.wk!==weekKey()){tim.wk=weekKey();tim.wa=0;tim.wv=0}
setInterval(()=>{if(!book||!url||a.paused)return;const v=isV(book);if(tim.wk!==weekKey()){tim.wk=weekKey();tim.wa=0;tim.wv=0}tim[v?'v':'a']+=1;tim[v?'wv':'wa']=(tim[v?'wv':'wa']||0)+1;if(++timN%15===0)LS.set('tim',tim)},1000);
addEventListener('pagehide',()=>LS.set('tim',tim));

/* ---------- Éléments : livres, films, séries ---------- */
function items(){
 const out=[];
 for(const b of books){if(!isV(b))out.push({k:'b:'+b.id,type:'book',b});else if(isFilm(b))out.push({k:'b:'+b.id,type:'film',b})}
 for(const s of shows())out.push({k:s.k,type:'show',s,b:s.seasons.find(x=>x.coverUrl)||s.seasons[0]});
 return out;
}
const byK=k=>items().find(x=>x.k===k);
const iTitle=it=>it.type==='show'?it.s.title:titleOf(it.b);
const iBooks=it=>it.type==='show'?it.s.seasons:[it.b];
const iPlayed=it=>Math.max(0,...iBooks(it).map(b=>bm(b.id).played||0));
const iAdded=it=>Math.max(0,...iBooks(it).map(b=>bm(b.id).added||0));
const byPlayed=(x,y)=>iPlayed(y)-iPlayed(x)||iAdded(y)-iAdded(x);
const byAdded=(x,y)=>iAdded(y)-iAdded(x)||cmp(iTitle(x),iTitle(y));
const isOn=it=>!!book&&iBooks(it).includes(book);
const missing=it=>iBooks(it).some(b=>b.tracks.some(t=>!t.file));
function iPc(it){
 if(it.type==='book')return stats(it.b).pc;
 if(it.type==='film'){const t=it.b.tracks[0];if(!t)return 0;const e=epDone(t,book===it.b&&url?a.currentTime:null);return e.done?100:e.d?e.x/e.d*100:0}
 let n=0,d=0;for(const se of it.s.seasons)for(const t of se.tracks){n++;if(epDone(t).done)d++}return n?d/n*100:0;
}
function iStarted(it){
 if(it.type==='book')return stats(it.b).done>5;
 return iBooks(it).some(b=>b.tracks.some(t=>(pos[t.key]?.t||0)>5));
}
const iDone=it=>iPc(it)>=99;
const iProg=it=>iStarted(it)&&!iDone(it);
function showNext(s){const se=s.seasons.find(x=>x===book)||[...s.seasons].sort((x,y)=>(bm(y.id).played||0)-(bm(x.id).played||0))[0]||s.seasons[0];return{se,i:nextEp(se)}}
const lastIdx=b=>book===b&&cur>=0?cur:Math.max(0,b.tracks.findIndex(t=>t.key===bm(b.id).last));
/* temps restant d'un film ou du prochain épisode d'une série */
function vidLeft(it){
 if(it.type==='film'){const t=it.b.tracks[0],e=t?epDone(t,isOn(it)&&url?a.currentTime:null):{d:0,x:0};return e.d&&e.x>5?e.d-e.x:0}
 const {se,i}=showNext(it.s),t=se.tracks[i];if(!t)return 0;const e=epDone(t,se===book&&i===cur&&url?a.currentTime:null);return e.d&&e.x>5?e.d-e.x:0;
}
function iSub(it,ctx){
 if(it.type==='book'){
  if(ctx==='cont'&&it.b.tracks.length>1)return 'Chapitre '+(lastIdx(it.b)+1);
  if(ctx==='cont'){const s=stats(it.b);return s.total?hrs(Math.max(0,s.total-s.done))+' restantes':'Livre audio'}
  return it.b.artist?it.b.artist.split(',')[0]:'Livre audio';
 }
 if(it.type==='film'){const t=it.b.tracks[0],e=t?epDone(t):{d:0,x:0};if(ctx==='cont'&&e.d)return 'Reste '+hm(Math.max(60,e.d-e.x));const y=splitYear(iTitle(it))[1];return (y||'Film')+(e.d?' · '+hm(e.d):'')}
 if(ctx==='cont'){const {se,i}=showNext(it.s),t=se.tracks[i];return (seasonNo(se)?'S'+seasonNo(se)+' · ':'')+'É'+(t?epNum(t,i):1)}
 const ns=it.s.seasons.length,ne=it.s.seasons.reduce((n,x)=>n+x.tracks.length,0);
 return ns>1?plural(ns,'saison'):plural(ne,'épisode');
}

/* ---------- Tuiles ---------- */
function tile(it,o={}){
 const t=it.type==='film'?splitYear(iTitle(it))[0]:iTitle(it),b=it.b,shape=o.shape||(it.type==='book'?'sq':'p'),on=isOn(it),ms=missing(it),pc=o.noPc?0:iPc(it);
 const w=o.grid?'':` style="--tw:${o.w||(shape==='w'?236:shape==='p'?112:140)}px"`;
 const act=o.play?' data-play="1"':'';
 return `<li class="tile ${it.type}${on?' on':''}${ms?' missing':''}"${w}><button class="go" type="button" data-k="${esc(it.k)}"${act} aria-label="${esc((it.type==='book'?'Écouter ':'Regarder ')+t)}"><span class="cv${shape==='p'?' p':shape==='w'?' w':''}" style="background:${coverBg(t)}">${b&&b.coverUrl?imgOf(b):`<span class="ct">${esc(t)}</span>`}${on&&!a.paused?EQ:''}${pc>1&&pc<99?`<span class="pb"><i style="width:${pc.toFixed(1)}%"></i></span>`:''}</span><span class="tt">${esc(t)}</span><span class="ts">${esc(o.sub??iSub(it,o.ctx))}</span></button><button class="dots" type="button" data-m="${esc(it.k)}" aria-label="Options pour ${esc(t)}">${ic('ellipsis')}</button></li>`;
}
function rail(title,list,o={}){
 if(!list.length)return '';
 return `<section class="sec"><div class="sh"><h2>${esc(title)}</h2>${o.more?`<button class="more" type="button" ${o.more}>Tout voir ${ic('chevron-right')}</button>`:''}</div><ul class="rail">${list.map(it=>tile(it,o.wide?{...o,shape:it.type==='book'?'sq':'w',w:it.type==='book'?133:236}:o)).join('')}</ul></section>`;
}
const grid=(list,o={})=>`<ul class="grid"${o.gw?` style="--gw:${o.gw}px"`:''}>${list.map(it=>tile(it,{...o,grid:1})).join('')}</ul>`;
function colStack(c){const its=c.items.map(byK).filter(Boolean).slice(0,4);return its.map(it=>it.b&&it.b.coverUrl?`<img alt="" src="${it.b.coverUrl}">`:`<i style="background:${coverBg(iTitle(it))}"></i>`).join('')||`<i style="background:var(--field)"></i>`}

/* ---------- Accueil ---------- */
let photoUrl=null;
function searchHits(q,types){
 const nq=norm(q.trim());if(!nq)return[];
 return items().filter(it=>(!types||types.includes(it.type))&&norm(iTitle(it)+' '+(it.b?.artist||'')+' '+iBooks(it).flatMap(b=>b.tracks.map(t=>t.fname)).join(' ')+' '+(gens[it.k]||[]).join(' ')).includes(nq));
}
function renderHome(){
 const h=new Date().getHours();$('hello').textContent=h>=5&&h<12?'Ce matin':h>=12&&h<18?'Cet après-midi':'Ce soir';
 const all=items(),bk=all.filter(x=>x.type==='book'),vids=all.filter(x=>x.type!=='book');
 const lb=bk.find(isOn)||bk.filter(iProg).sort(byPlayed)[0]||[...bk].sort(byAdded)[0];
 const lv=vids.find(isOn)||vids.filter(iProg).sort(byPlayed)[0]||vids.filter(x=>x.b&&x.b.coverUrl).sort(byAdded)[0]||vids[0];
 $('spLi').style.backgroundImage=cssUrl(lb&&lb.b.coverUrl);
 $('spRi').style.backgroundImage=cssUrl(lv&&lv.b&&lv.b.coverUrl);
 $('spLs').textContent=lb?iTitle(lb)+(lb.b.tracks.length>1&&iStarted(lb)?' · Chapitre '+(lastIdx(lb.b)+1):''):'Vos livres audio';
 {const l=lv?vidLeft(lv):0;$('spRs').textContent=lv?splitYear(iTitle(lv))[0]+(l?' · reste '+hm(l):''):'Films et séries'}
 $('hEmpty').hidden=books.length>0;
 const cont=all.filter(iProg).sort(byPlayed);
 const fresh=[...all].sort(byAdded).slice(0,14);
 setH($('hRows'),rail('Reprendre',cont,{wide:1,ctx:'cont',play:1})+(all.length>1?rail('Ajoutés récemment',fresh,{}):''));
}

/* ---------- Audio Book : carrousel, livre choisi, sons pour dormir, bibliothèque ---------- */
let flowItems=[],flowSig='',flowSel=0,bDet=null;
function flowList(lb){
 const going=lb.filter(iProg).sort(byPlayed),on=lb.find(isOn);
 let l=on&&!going.includes(on)?[on,...going]:going;
 if(l.length<3)l=l.concat(lb.filter(x=>!l.includes(x)&&!iDone(x)).sort(byAdded));
 if(!l.length)l=[...lb].sort(byAdded);
 return l.slice(0,12);
}
function flowFx(){
 const ul=$('lFlow').querySelector('.fl');if(!ul||!ul.clientWidth)return;
 const c=ul.scrollLeft+ul.clientWidth/2;let best=0,bd=1e9;
 ul.querySelectorAll('li').forEach((li,i)=>{const d=(li.offsetLeft+li.offsetWidth/2-c)/li.offsetWidth,cd=Math.max(-1.5,Math.min(1.5,d));
  li.firstElementChild.style.setProperty('--tf',`translateZ(${(-Math.abs(cd)*150).toFixed(1)}px) rotateY(${(-cd*34).toFixed(1)}deg)`);li.style.zIndex=String(100-Math.round(Math.abs(d)*10));
  if(Math.abs(d)<bd){bd=Math.abs(d);best=i}});
 if(best!==flowSel){flowSel=best;renderNow()}
}
function flowGo(i,smooth){const ul=$('lFlow').querySelector('.fl'),li=ul&&ul.children[i];if(!li)return;ul.scrollTo({left:li.offsetLeft-(ul.clientWidth-li.offsetWidth)/2,behavior:smooth&&!reduce()?'smooth':'auto'});if(!smooth)flowFx()}
function renderNow(){
 const it=flowItems[flowSel],el=$('lNow');el.hidden=!it;
 const bg=$('lBg');
 if(!it){bg.innerHTML='';bg.__u='';return}
 const b=it.b,s=stats(b),pc=Math.round(s.pc),on=isOn(it)&&!a.paused,n=b.tracks.length,au=b.artist?b.artist.split(',')[0]:'';
 const sub=n>1&&iStarted(it)?'Chapitre '+(lastIdx(b)+1)+(s.total?' · '+hrs(Math.max(0,s.total-s.done))+' restantes':''):(au||(s.total?hrs(s.total):'Livre audio'));
 setH(el,`<button class="nt" type="button" data-bk="${esc(it.k)}"><b>${esc(iTitle(it))}</b><small>${esc(sub)}</small><span class="pg"><i style="width:${pc}%"></i></span></button><button class="yb" type="button" data-rplay="${esc(it.k)}" aria-label="${on?'Pause':'Écouter '+esc(iTitle(it))}">${ic(on?'pause-fill':'play-fill')}</button>`);
 const u=b.coverUrl||'';if(bg.__u!==u){bg.__u=u;bg.innerHTML=u?`<i style="background-image:${cssUrl(u)}"></i>`:'';const i=bg.firstChild;if(i)requestAnimationFrame(()=>i.classList.add('on'))}
}
function renderLib(){
 $('lList').hidden=!!bDet;$('lDetail').hidden=!bDet;$('lBg').hidden=!!bDet;
 if(bDet){renderBookDetail();return}
 const lb=items().filter(x=>x.type==='book');
 $('lEmpty').hidden=lb.length>0;$('lAll').hidden=!lb.length;$('lFlow').hidden=!lb.length;
 const fl=flowList(lb),sig=fl.map(x=>x.k+'|'+(x.b.coverUrl||'')).join('/');
 if(sig!==flowSig){
  const keep=flowItems[flowSel]?.k;flowSig=sig;flowItems=fl;
  let sel=fl.findIndex(x=>x.k===keep);if(sel<0)sel=Math.max(0,fl.findIndex(isOn));flowSel=sel;
  $('lFlow').innerHTML=fl.length?`<ul class="fl">${fl.map((it,i)=>`<li><button type="button" data-fl="${i}" aria-label="${esc(iTitle(it))}" style="background:${coverBg(iTitle(it))}">${it.b.coverUrl?imgOf(it.b):`<span class="ct">${esc(iTitle(it))}</span>`}</button></li>`).join('')}</ul>`:'';
  const ul=$('lFlow').querySelector('.fl');
  if(ul){let raf=0;ul.addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;flowFx()})},{passive:true});requestAnimationFrame(()=>flowGo(flowSel,false))}
 }else flowItems=fl;
 renderNow();
 $('sortBtn').innerHTML='Trier : '+esc(SORTS[sortBy]||'Auteur')+' '+ic('chevron-down');
 const list=sorted().filter(b=>!isV(b)).map(b=>lb.find(x=>x.b===b)).filter(Boolean);
 let h='',last=null;
 for(const it of list){if(sortBy==='auteur'&&list.length>3){const k=auth(it.b)||'Auteur inconnu';if(k!==last){h+=`<li class="gh">${esc(k)}</li>`;last=k}}h+=tile(it,{grid:1})}
 setH($('lib'),h);
}
function openBookDetail(k){bDet=k;showTab('L');renderLib();scrollTo(0,0)}
function renderBookDetail(){
 const it=byK(bDet);if(!it){bDet=null;renderLib();return}
 const b=it.b,t=iTitle(it),n=b.tracks.length,s=stats(b),pc=Math.round(s.pc),started=s.done>5,done=s.pc>=99,ci=lastIdx(b),playing=isOn(it)&&!a.paused;
 const meta=[b.artist?b.artist.split(',')[0]:'',n>1?plural(n,'chapitre'):'',s.total>=60?hrs(s.total):''].filter(Boolean).join(', ');
 const desc=done?'Terminé. Touchez « Réécouter » pour reprendre depuis le début.':started?pc+' % écouté · '+hrs(Math.max(0,s.total-s.done))+' restantes':'Pas encore commencé.'+(s.total>=60?' Durée totale : '+hrs(s.total)+'.':'');
 const rows=n>1?`<section class="chl"><h2>Chapitres</h2><ol>${b.tracks.map((tr,i)=>{const p=pos[tr.key],d=tr.dur||p?.d||0,x=isOn(it)&&i===cur&&url?a.currentTime:(p?.t||0),dn=d&&x>=d-2,on=i===ci&&(started||isOn(it));
  const st=!tr.file?'À rajouter':on&&!dn?(d?'Reste '+Math.max(1,Math.round((d-x)/60))+' min':'En cours'):dn?'Terminé':d?Math.max(1,Math.round(d/60))+' min':'';
  return `<li class="${on?'on':''}${dn&&!on?' done':''}${tr.file?'':' missing'}"><button type="button" data-ch="${i}"><span class="n">${i+1}</span><span class="t">${esc(tr.name)}</span><span class="d">${esc(st)}</span></button></li>`}).join('')}</ol></section>`:'';
 setH($('lDetail'),`<div class="fh"><div class="bgi" style="background:${b.coverUrl?'center/cover no-repeat '+cssUrl(b.coverUrl):coverBg(t)}"></div></div><button class="bk" type="button" id="bkBack" aria-label="Retour">${ic('chevron-left')}</button>
 <div class="fb"><div><h1>${esc(t)}</h1><div class="meta">${esc(meta||'Livre audio')}</div></div>
 <div class="frow"><button class="btn y" type="button" id="bfPlay">${ic('play-fill')}${playing?'En écoute':done?'Réécouter':started?'Reprendre':'Écouter'}</button><button class="rb" type="button" data-veille="1" aria-label="Mode veille">${ic('moon')}</button><button class="rb" type="button" data-m="${esc(it.k)}" aria-label="Plus d'options">${ic('ellipsis')}</button></div>
 <p class="desc">${esc(desc)}</p>${rows}</div>`);
 $('bkBack').onclick=()=>{bDet=null;renderLib();scrollTo(0,0)};
 $('bfPlay').onclick=()=>{if(done)setAll(b,false);if(isOn(it)&&url){if(a.paused)toggle();openSheet();return}openItem(it.k,true)};
 const ol=$('lDetail').querySelector('.chl ol');if(ol)ol.onclick=e=>{const x=e.target.closest('[data-ch]');if(x)playEp(b,+x.dataset.ch)};
}

/* ---------- Films & Série ---------- */
let dChip=LS.get('dchip','tout'),det=null;
if(!['tout','film','show'].includes(dChip))dChip='tout';
function heroBg(b,seed){return b&&b.coverUrl?`<img alt="" src="${b.coverUrl}">`:cinema(seed)}
const antonSize=t=>{const n=t.length;return n<=8?62:n<=13?52:n<=20?42:n<=30?34:28};
function vidMeta(it){
 if(it.type==='film'){const t=it.b.tracks[0],e=t?epDone(t):{d:0},y=splitYear(iTitle(it))[1];return [y,e.d?hm(e.d):'',t&&isMkv(t.fname)?'MKV':''].filter(Boolean).join(' · ')||'Film'}
 const ns=it.s.seasons.length,ne=it.s.seasons.reduce((n,x)=>n+x.tracks.length,0);return (ns>1?plural(ns,'saison')+' · ':'')+plural(ne,'épisode');
}
function renderDisc(){
 const vids=items().filter(x=>x.type!=='book');
 $('dList').hidden=!!det;$('dDetail').hidden=!det;
 if(det){renderDetail();return}
 $('dEmpty').hidden=vids.length>0;$('dSeg').hidden=!vids.length;
 const cont=vids.filter(iProg).sort(byPlayed);
 const feat=vids.find(isOn)||cont[0]||[...vids].sort(byAdded)[0];
 const top=`<header class="top"><h1>Films &amp; Série</h1><div class="acts"><button class="rb glass" type="button" data-open="search" aria-label="Rechercher">${ic('search')}</button><button class="rb glass" type="button" data-open="add" data-mode="v" aria-label="Ajouter des vidéos">${ic('plus')}</button></div></header>`;
 if(feat){
  const started=iStarted(feat)&&!iDone(feat),[tt]=splitYear(iTitle(feat));
  let meta=vidMeta(feat);if(feat.type==='show'&&started)meta=iSub(feat,'cont').replace('É','Épisode ')+' · '+meta;
  const l=vidLeft(feat);if(l)meta+=' · reste '+hm(l);
  setH($('dHero'),`<div class="bg">${heroBg(feat.b,feat.k)}</div>${top}<div class="dx"><h2 style="--fs:${antonSize(tt)}px">${esc(tt)}</h2><div class="meta">${esc(meta)}</div>${started&&feat.type==='film'?`<div class="pbar"><i style="width:${iPc(feat)}%"></i></div>`:''}<div class="row"><button class="btn light" type="button" data-k="${esc(feat.k)}" data-play="1">${ic('play-fill')}${isOn(feat)&&!a.paused?'En lecture':started?'Reprendre':'Regarder'}</button><button class="btn ghost" type="button" data-k="${esc(feat.k)}">${feat.type==='show'?ic('list-video')+'Épisodes':ic('info')+'Détails'}</button></div></div>`);
 }else setH($('dHero'),`<div class="bg">${cinema('decouvrir')}</div>${top}<div class="dx"><h2 style="--fs:46px">Vos films</h2><div class="meta">Vos histoires, sur grand écran.</div></div>`);
 setH($('dSeg'),[['tout','Tout'],['film','Films'],['show','Séries']].map(([k,l])=>`<button type="button" role="tab" data-dchip="${k}" aria-pressed="${k===dChip}">${l}</button>`).join(''));
 const films=vids.filter(x=>x.type==='film').sort((x,y)=>byPlayed(x,y)||cmp(iTitle(x),iTitle(y)));
 const series=vids.filter(x=>x.type==='show').sort((x,y)=>byPlayed(x,y)||cmp(iTitle(x),iTitle(y)));
 if(dChip!=='tout'){const list=(dChip==='film'?films:series).slice().sort((x,y)=>cmp(iTitle(x),iTitle(y)));
  setH($('dRows'),list.length?`<section class="sec">${grid(list,{gw:108})}</section>`:'<p class="none">Rien ici pour l\'instant.</p>');return}
 setH($('dRows'),rail('Reprendre',cont,{wide:1,ctx:'cont',play:1})+rail('Mes films',films,{w:128})+rail('Mes séries',series,{w:160}));
}
function openDetail(k,sea){const it=byK(k);if(!it)return;det={k,sea:sea||null};showTab('D');renderDisc();scrollTo(0,0)}
function renderDetail(){
 const it=byK(det.k);if(!it){det=null;renderDisc();return}
 const t=iTitle(it),[tt]=splitYear(t),wl=watch.has(it.k),g=gens[it.k]||[];
 const gen=g.length?`<div class="gen">${g.map(x=>`<span>${esc(x)}</span>`).join('')}</div>`:'';
 const back=`<button class="bk" type="button" id="detBack" aria-label="Retour">${ic('chevron-left')}</button>`;
 const el=$('dDetail');el.classList.toggle('show',it.type==='show');
 if(it.type==='film'){
  const tr=it.b.tracks[0],e=tr?epDone(tr,isOn(it)&&url?a.currentTime:null):{d:0,x:0,done:false},st=e.x>5&&!e.done;
  const others=items().filter(x=>x.type==='film'&&x.k!==it.k).sort(byAdded).slice(0,14);
  setH(el,`<div class="dth"><div class="bg">${heroBg(it.b,it.k)}</div></div>${back}<div class="dtb"><div class="dtt"><h1 style="font-size:${Math.min(42,antonSize(tt)*.8)|0}px">${esc(tt)}</h1><div class="meta">${esc(vidMeta(it)+(st?' · reste '+hm(e.d-e.x):''))}</div></div>
  <div class="row"><button class="btn light" type="button" id="detPlay">${ic('play-fill')}${st?'Reprendre':e.done?'Revoir':'Lecture'}</button><button class="rb" type="button" id="detSeen" aria-pressed="${e.done}" aria-label="${e.done?'Vu (toucher pour annuler)':'Marquer comme vu'}">${ic('check')}</button><button class="rb" type="button" data-m="${esc(it.k)}" aria-label="Plus d'options">${ic('ellipsis')}</button></div>${gen}${rail('À voir ensuite',others,{w:112})}</div>`);
  $('detPlay').onclick=()=>{if(e.done)setAll(it.b,false);playEp(it.b,0)};
  $('detSeen').onclick=()=>{setAll(it.b,!e.done);note(e.done?'Marqué comme non vu.':'Marqué comme vu.');render()};
 }else{
  const s=it.s,{se:se0,i:ni}=showNext(s),se=s.seasons.find(x=>x.id===det.sea)||se0;det.sea=se.id;
  const nt=se0.tracks[ni],np=nt?epDone(nt,se0===book&&ni===cur&&url?a.currentTime:null):null,now=se0===book&&ni===cur&&!a.paused;
  const lbl=!nt?'Regarder':now?'En lecture':(np.x>5?'Reprendre l’épisode ':'Regarder l’épisode ')+epNum(nt,ni)+(seasonNo(se0)&&s.seasons.length>1?' (S'+seasonNo(se0)+')':'');
  const cover=it.b&&it.b.coverUrl?`<img alt="" src="${it.b.coverUrl}" loading="lazy">`:'';
  setH(el,`<div class="dth" style="--hh:500px"><div class="bg">${heroBg(it.b,it.k)}</div></div>${back}<div class="dtb"><div class="dtt"><h1 class="an" style="--fs:${antonSize(tt)}px">${esc(tt)}</h1><div class="meta">${esc(vidMeta(it))}</div></div>
  <div class="row"><button class="btn light" type="button" id="detPlay">${ic('play-fill')}${esc(lbl)}</button><button class="rb" type="button" data-wl="${esc(it.k)}" aria-pressed="${wl}" aria-label="${wl?'Retirer de ma watchlist':'Ajouter à ma watchlist'}">${ic(wl?'check':'plus')}</button><button class="rb" type="button" data-m="${esc(it.k)}" aria-label="Plus d'options">${ic('ellipsis')}</button></div>${gen}
  ${s.seasons.length>1?`<div class="seas" role="tablist" aria-label="Saisons">${s.seasons.map(x=>`<button class="chip" type="button" role="tab" data-sea="${esc(x.id)}" aria-pressed="${x===se}">${seasonNo(x)?'Saison '+seasonNo(x):esc(titleOf(x))}</button>`).join('')}</div>`:''}
  <section class="eps"><h2>Épisodes</h2><ol>${se.tracks.map((tr,i)=>{const on=se===book&&i===cur,e=epDone(tr,on&&url?a.currentTime:null),pc=e.d?Math.min(100,e.x/e.d*100):0,going=e.x>5&&!e.done;
   const st=!tr.file?'À rajouter':e.done?'Vu':going?'Reste '+Math.max(1,Math.round((e.d-e.x)/60))+' min':e.d?hm(e.d):'';
   return `<li class="ep${on?' on':''}${going?' cur':''}${tr.file?'':' missing'}"><button type="button" data-ep="${i}"><span class="th" style="background:${coverBg(tt)}">${cover}${pc>1?`<span class="pb"><i style="width:${e.done?100:pc}%"></i></span>`:''}${on&&!a.paused?EQ:''}</span><span class="t">${epNum(tr,i)}. ${esc(epTitle(tr))}<small>${esc(st)}</small></span></button></li>`}).join('')}</ol></section></div>`);
  $('detPlay').onclick=()=>playEp(se0,ni);
  el.querySelector('.eps').onclick=e=>{const x=e.target.closest('[data-ep]');if(x)playEp(se,+x.dataset.ep)};
 }
 $('detBack').onclick=()=>{det=null;renderDisc();scrollTo(0,0)};
}

/* ---------- Profil ---------- */
const introOn=()=>LS.get('intro',true)!==false;
const haloOn=()=>LS.get('halo',true)!==false;
const VDEF={'15':'15 min','30':'30 min','45':'45 min','ch':'Fin du chapitre'};
let pView=null;
const hhmm=s=>{const m=Math.round((s||0)/60);return Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')};
function li(icon,label,attr,extra=''){return `<button class="li" type="button" ${attr}>${ic(icon)}<span>${esc(label)}</span>${extra?`<small>${esc(extra)}</small>`:''}${ic('chevron-right','chev')}</button>`}
function tg(icon,label,act,on){return `<button class="li" type="button" data-act="${act}" aria-pressed="${on}">${ic(icon)}<span>${esc(label)}</span><i class="tg"></i></button>`}
function avatarHtml(){
 if(photoUrl)return `<img alt="" src="${photoUrl}">`;
 const all=items(),c1=all.find(x=>x.type==='book'&&x.b.coverUrl),c2=all.find(x=>x.type!=='book'&&x.b&&x.b.coverUrl);
 if(c1&&c2)return `<img class="s1" alt="" src="${c1.b.coverUrl}"><img class="s2" alt="" src="${c2.b.coverUrl}">`;
 if(c1||c2)return `<img alt="" src="${(c1||c2).b.coverUrl}">`;
 return prof.name?esc(prof.name.trim()[0].toUpperCase()):ic('user-round');
}
function renderProfile(){
 $('pSub').hidden=!pView;$('pMain').hidden=!!pView;
 if(pView){renderPSub();return}
 const all=items(),nb=all.filter(x=>x.type==='book').length,nf=all.filter(x=>x.type==='film').length,ns=all.filter(x=>x.type==='show').length;
 const counts=[nb?plural(nb,'audio book'):'',nf?plural(nf,'film'):'',ns?plural(ns,'série'):''].filter(Boolean).join(', ')||'Bibliothèque vide pour l’instant';
 setH($('pMain'),`<div class="pro"><h1>Profil</h1>
 <div class="pid"><button class="pav" type="button" id="pPhoto" aria-label="Changer la photo de profil">${avatarHtml()}<span class="ed">${ic('pencil')}</span></button><div><button class="pnm" type="button" id="pName" aria-label="Changer le prénom">${esc(prof.name||'Ton prénom')}</button><small>${esc(counts)}</small></div></div>
 <section><h2>Cette semaine</h2><div class="wk"><div class="wa">${ic('headphones')}<div><b>${hhmm(tim.wa)}</b><small>d’écoute</small></div></div><div class="wv">${ic('screen-play')}<div><b>${hhmm(tim.wv)}</b><small>devant l’écran</small></div></div></div></section>
 <section class="rgs"><h2>Réglages</h2><div class="rg">${tg('halo','Halo lumineux','halo',haloOn())}${tg('music','Musique d’ouverture','intro',introOn())}${li('moon','Veille par défaut','data-act="vdef"',VDEF[LS.get('vdef','30')]||'30 min')}${li('book-open','Trier les livres','data-act="sort"',SORTS[sortBy])}${li('image','Pochettes manquantes','data-act="covers"','Chercher')}</div></section>
 <section class="rgs"><h2>Ma collection</h2><div class="rg">${li('heart','Mes favoris','data-pv="favs"',favs.size?String([...favs].filter(byK).length):'')}${li('list-video','Ma watchlist','data-pv="watch"',watch.size?String([...watch].filter(byK).length):'')}${li('layers','Mes collections','data-pv="cols"',cols.length?String(cols.length):'')}</div></section>
 <section class="rgs"><h2>Plus</h2><div class="rg">${li('upload','Ajouter des fichiers','data-open="add"')}${li('circle-help','Aide et installation','data-pv="help"')}${li('info','À propos de NORiA','data-pv="about"')}<button class="li danger" type="button" data-act="clear">${ic('trash-2')}<span>Vider la bibliothèque…</span></button></div></section>
 <footer class="pfoot"><span class="logo">NOR<i>i</i>A</span><span>Version 28 · ${standalone?'app de l’écran d’accueil':'Safari'}</span></footer></div>`);
}
const PV_T={favs:'Mes favoris',watch:'Ma watchlist',cols:'Mes collections',help:'Aide',about:'À propos'};
function renderPSub(){
 let title=PV_T[pView]||'',body='';
 if(pView==='favs'||pView==='watch'){const set=pView==='favs'?favs:watch,list=[...set].map(byK).filter(Boolean);
  body=list.length?grid(list,{gw:110}):`<p class="txt">${pView==='favs'?'Touchez ••• puis « Ajouter aux favoris » sur un livre, un film ou une série.':'Ajoutez des films et des séries à regarder plus tard avec le bouton + de leur fiche.'}</p>`}
 else if(pView==='cols'){body=`<div>${cols.map(c=>`<button class="col" type="button" data-col="${esc(c.id)}"><span class="stack">${colStack(c)}</span><span><b>${esc(c.name)}</b><small>${plural(c.items.filter(byK).length,'élément')}</small></span></button>`).join('')}<button class="col" type="button" data-newcol="1"><span class="stack" style="display:grid;place-items:center">${ic('folder-plus')}</span><span><b>Nouvelle collection</b><small>Regroupez livres, films et séries</small></span></button></div>`}
 else if(pView.startsWith('col:')){const c=cols.find(c=>c.id===pView.slice(4));if(!c){pView='cols';return renderPSub()}title=c.name;const list=c.items.map(byK).filter(Boolean);
  body=`<div style="display:flex;gap:8px;margin:0 0 14px"><button class="btn ghost" type="button" id="colRen">${ic('pencil')}Renommer</button><button class="btn ghost" type="button" id="colDel">${ic('trash-2')}Supprimer</button></div>`+(list.length?grid(list,{gw:110}):'<p class="txt" style="margin:0">Collection vide : touchez ••• sur un titre puis « Ajouter à une collection ».</p>')}
 else if(pView==='help')body=`<div class="txt"><h3>Ajouter des fichiers</h3><p>Touchez + et choisissez vos fichiers dans Fichiers ou iCloud Drive. Vous pouvez en sélectionner plusieurs, ou un ZIP.</p><h3>Livres audio</h3><p>M4B, MP3, M4A, AAC, OGG, OPUS, FLAC, WAV. L'auteur et la pochette sont trouvés automatiquement quand c'est possible.</p><h3>Films et séries</h3><p>MP4, M4V, MOV et MKV. Un fichier nommé comme « Série S07E01 » va dans Séries, rangé par saison ; les autres vont dans Films. Vous pouvez corriger avec ••• › « Ranger dans… ».</p><h3>Mode veille</h3><p>Touchez la lune : choisissez une durée et des sons doux (pluie, feu de bois, forêt). Le livre et les sons s'effacent à la fin.</p><h3>Sous-titres</h3><p>Pendant une vidéo, touchez l'icône des sous-titres puis « Ajouter un fichier .srt ».</p><h3>Installer sur l'iPhone</h3><p>Dans Safari, touchez Partager puis « Sur l'écran d'accueil ». Attention : l'app de l'écran d'accueil et Safari ont chacun leur propre mémoire.</p><h3>Image dans l'image</h3><p>L'iPhone ne l'autorise que dans Safari, pas dans les apps de l'écran d'accueil.</p></div>`;
 else if(pView==='about')body=`<div class="txt" style="text-align:center"><p style="margin-top:20px"><span class="logo" style="font-size:40px">NOR<i>i</i>A</span></p><p style="color:var(--mut)">Lire. Regarder. Écouter.</p><p>Votre bibliothèque personnelle de livres audio, de films et de séries. Tout reste sur votre appareil : NORiA n'envoie jamais vos fichiers en ligne. Seuls les titres des livres sont cherchés dans des catalogues publics pour trouver l'auteur et la pochette.</p><p style="color:var(--mut);font-size:14px">Version 28 · Icônes Lucide (licence ISC) · Polices Newsreader et Anton (licence OFL)</p></div>`;
 setH($('pSub'),`<div class="subh"><button class="back" type="button" data-pv="${pView.startsWith('col:')?'cols':''}">${ic('chevron-left')}${pView.startsWith('col:')?'Collections':'Profil'}</button></div><h1 style="margin:6px 0 16px;font:700 28px/1.1 var(--font-d)">${esc(title)}</h1>${body}`);
 if(pView.startsWith('col:')){const c=cols.find(c=>c.id===pView.slice(4));
  $('colRen').onclick=()=>sheetMenu('Renommer la collection',[{input:true,value:c.name,label:'Enregistrer',fn:v=>{if((v||'').trim()){c.name=v.trim();saveSets();render()}}}]);
  $('colDel').onclick=()=>sheetMenu('Supprimer « '+c.name+' » ? Les titres restent dans votre bibliothèque.',[{label:'Supprimer',danger:true,fn:()=>{cols=cols.filter(x=>x!==c);saveSets();pView='cols';render()}}])}
}

/* ---------- Recherche ---------- */
function renderSearch(){
 const q=$('sq').value.trim(),K={book:['a','Audio'],film:['f','Film'],show:['s','Série']};
 const list=q?searchHits(q):items().sort((x,y)=>cmp(iTitle(x),iTitle(y)));
 setH($('sRes'),list.length?`<ul class="sr-l">${list.map(it=>{const [k,l]=K[it.type],sub=it.type==='book'?(it.b.artist?it.b.artist.split(',')[0]:'Livre audio'):vidMeta(it);
  return `<li><button type="button" data-sk="${esc(it.k)}"><span class="th"><span class="${it.type==='book'?'':'p'}" style="background:${coverBg(iTitle(it))}">${it.b&&it.b.coverUrl?`<img alt="" src="${it.b.coverUrl}" loading="lazy">`:''}</span></span><span class="tx">${esc(iTitle(it))}<small>${esc(sub)}</small></span><span class="k ${k}">${l}</span></button></li>`}).join('')}</ul>`
  :`<div class="sr-none">${q?'Rien à ce nom dans ta bibliothèque.':'Ta bibliothèque est vide.'}<button type="button" data-open="add">L’ajouter</button></div>`);
}

/* ---------- Ajouter ---------- */
let addMode='a';
function renderAdd(){
 const A=addMode==='a',all=items(),cb=all.find(x=>x.type==='book'&&x.b.coverUrl),cv=all.find(x=>x.type!=='book'&&x.b&&x.b.coverUrl);
 $('adA').setAttribute('aria-pressed',A);$('adV').setAttribute('aria-pressed',!A);
 $('adAi').style.backgroundImage=cssUrl(cb&&cb.b.coverUrl);$('adVi').style.backgroundImage=cssUrl(cv&&cv.b.coverUrl);
 $('adFmt').textContent=A?'M4B, MP3, M4A, FLAC, ZIP':'MP4, MOV, M4V, MKV';
 $('adPh').hidden=A;
 $('adNote').textContent=A?'La pochette, l’auteur et les chapitres sont récupérés tout seuls.':'Les épisodes nommés comme « Série S01E02 » sont rangés tout seuls par série et par saison.';
 $('adGo').className='btn big'+(A?' y':'');
}

/* ---------- Fenêtres ---------- */
function openOv(id,o={}){
 if(id==='search'){$('srch').hidden=false;$('sq').value='';renderSearch();setTimeout(()=>$('sq').focus(),60)}
 else if(id==='add'){addMode=o.mode||(tabNow==='D'?'v':'a');renderAdd();$('addv').hidden=false}
 document.body.classList.add('lock');
}
function closeOv(id){$(id).hidden=true;if(id==='veille'&&typeof veilleClosed==='function')veilleClosed();if(![...document.querySelectorAll('.ov')].some(x=>!x.hidden)&&$('sheet').hidden)document.body.classList.remove('lock')}

/* ---------- Menus ---------- */
function itemMenu(k){
 const it=byK(k);if(!it)return;const t=iTitle(it),b=it.b,fv=favs.has(k),wl=watch.has(k);
 const favI={label:fv?'Retirer des favoris':'Ajouter aux favoris',fn:()=>toggleIn(favs,k,'Ajouté aux favoris.','Retiré des favoris.')};
 const colI={label:'Ajouter à une collection…',fn:()=>colMenu(k)};
 const covI={label:'Choisir une pochette…',fn:()=>{coverFor=iBooks(it);$('pickCover').value='';$('pickCover').click()}};
 const renI={label:'Renommer…',fn:()=>sheetMenu('Renommer « '+t+' »',[{input:true,value:t,label:'Enregistrer',fn:v=>{bm(b.id).title=(v||'').trim();saveMeta();drawCover();render();media()}}])};
 const wlI={label:wl?'Retirer de ma watchlist':'Ajouter à ma watchlist',fn:()=>toggleIn(watch,k,'Ajouté à votre watchlist.','Retiré de votre watchlist.')};
 const genI={label:'Genres…',fn:()=>genMenu(k)};
 const rm=(what,go)=>({label:'Retirer '+what,danger:true,fn:()=>sheetMenu('Retirer « '+t+' » ? Vos positions sont gardées si vous le rajoutez.',[{label:'Retirer',danger:true,fn:go}])});
 if(it.type==='book')sheetMenu(t,[{label:book===b&&!a.paused?'Mettre en pause':'Écouter',bold:true,fn:()=>{if(book===b&&!a.paused){a.pause();return}openItem(k,true)}},...(bDet===k?[]:[{label:'Voir la fiche',fn:()=>openBookDetail(k)}]),favI,colI,covI,renI,stats(b).pc>=99?{label:'Recommencer depuis le début',fn:()=>setAll(b,false)}:{label:'Marquer comme terminé',fn:()=>setAll(b,true)},rm('de la bibliothèque',()=>{if(bDet===k)bDet=null;removeBook(b)})]);
 else if(it.type==='film')sheetMenu(t,[{label:'Regarder',bold:true,fn:()=>playEp(b,0)},{label:'Voir la fiche',fn:()=>openDetail(k)},wlI,favI,genI,colI,covI,renI,iDone(it)?{label:'Revoir depuis le début',fn:()=>setAll(b,false)}:{label:'Marquer comme vu',fn:()=>setAll(b,true)},{label:'Ranger dans Séries',fn:()=>{bm(b.id).film=false;saveMeta();det=null;render();note('« '+t+' » est maintenant dans Séries.')}},rm('le film',()=>{det=null;removeBook(b)})]);
 else sheetMenu(t,[{label:'Ouvrir',bold:true,fn:()=>openDetail(k)},wlI,favI,genI,colI,covI,{label:'Ranger dans Films',fn:()=>{for(const x of it.s.seasons)bm(x.id).film=true;saveMeta();det=null;render();note('« '+t+' » est maintenant dans Films.')}},rm('la série',async()=>{for(const x of it.s.seasons)await removeBook(x);det=null;render()})]);
}
function genMenu(k){const g=new Set(gens[k]||[]);
 sheetMenu('Genres de « '+iTitle(byK(k))+' »',[...GENRES.map(x=>({label:x,check:g.has(x),fn:()=>{g.has(x)?g.delete(x):g.add(x);gens[k]=[...g];if(!g.size)delete gens[k];saveSets();render();genMenu(k)}}))]);
}
function colMenu(k){
 sheetMenu('Ajouter « '+iTitle(byK(k))+' » à…',[...cols.map(c=>({label:c.name,check:c.items.includes(k),fn:()=>{if(c.items.includes(k)){c.items=c.items.filter(x=>x!==k);note('Retiré de « '+c.name+' ».')}else{c.items.push(k);note('Ajouté à « '+c.name+' ».')}saveSets();render()}})),{label:'Nouvelle collection…',bold:true,fn:()=>newCol(k)}]);
}
function newCol(k){sheetMenu('Nouvelle collection',[{input:true,value:'',label:'Créer',fn:v=>{v=(v||'').trim();if(!v)return;const c={id:Date.now().toString(36),name:v,items:k?[k]:[]};cols.push(c);saveSets();render();note('Collection « '+v+' » créée.')}}])}
function sortMenu(){sheetMenu('Trier les livres par',Object.entries(SORTS).map(([k,l])=>({label:l,check:k===sortBy,fn:()=>{sortBy=k;LS.set('sort',k);queueSync(true);render()}})))}
function vdefMenu(){sheetMenu('Veille par défaut',Object.entries(VDEF).map(([k,l])=>({label:l,check:LS.get('vdef','30')===k,fn:()=>{LS.set('vdef',k);render()}})))}

/* ---------- Ouvrir / lancer ---------- */
function openItem(k,play){
 const it=byK(k);if(!it)return;
 if(it.type==='book'){
  if(!play){openBookDetail(k);return}
  const b=it.b;if(book===b&&curTrack&&!curTrack.file){askFile();return}
  if(book===b&&url){if(a.paused)toggle()}else openBook(b,true);
  if(curTrack&&curTrack.file)openSheet();return}
 if(!play){openDetail(k);return}
 if(it.type==='film')playEp(it.b,0);else{const {se,i}=showNext(it.s);playEp(se,i)}
}

/* ---------- Clics ---------- */
document.addEventListener('click',e=>{
 const T=s=>e.target.closest(s);let x;
 if(T('#sheet')||T('#as'))return;
 if((x=T('[data-open]'))){e.preventDefault();if(!$('srch').hidden&&x.dataset.open==='add')closeOv('srch');openOv(x.dataset.open,{mode:x.dataset.mode});return}
 if((x=T('[data-close]'))){closeOv(x.dataset.close);return}
 if((x=T('[data-amode]'))){addMode=x.dataset.amode;renderAdd();return}
 if((x=T('[data-pickf]'))){closeOv('addv');$('pick').value='';$('pick').click();return}
 if((x=T('[data-pickv]'))){closeOv('addv');$('pickVid').value='';$('pickVid').click();return}
 if((x=T('[data-sk]'))){const k=x.dataset.sk;closeOv('srch');openItem(k,false);return}
 if(T('#veille'))return;
 if((x=T('[data-m]'))){e.preventDefault();itemMenu(x.dataset.m);return}
 if((x=T('[data-wl]'))){const k=x.dataset.wl;toggleIn(watch,k,'Ajouté à votre watchlist.','Retiré de votre watchlist.');return}
 if((x=T('[data-fav]'))){const k=x.dataset.fav;toggleIn(favs,k,'Ajouté aux favoris.','Retiré des favoris.');return}
 if((x=T('[data-sea]'))){det.sea=x.dataset.sea;renderDetail();return}
 if((x=T('[data-fl]'))){const i=+x.dataset.fl;if(i===flowSel)openBookDetail(flowItems[i].k);else flowGo(i,true);return}
 if((x=T('[data-bk]'))){openBookDetail(x.dataset.bk);return}
 if((x=T('[data-amb]'))){openVeille({sound:+x.dataset.amb});return}
 if((x=T('[data-veille]'))){openVeille({});return}
 if((x=T('[data-k]'))){openItem(x.dataset.k,!!x.dataset.play);return}
 if((x=T('[data-tab]'))){showTab(x.dataset.tab);scrollTo(0,0);return}
 if((x=T('[data-dchip]'))){dChip=x.dataset.dchip;LS.set('dchip',dChip);det=null;renderDisc();return}
 if((x=T('[data-col]'))){pView='col:'+x.dataset.col;showTab('P');renderProfile();scrollTo(0,0);return}
 if((x=T('[data-newcol]'))){newCol(null);return}
 if((x=T('[data-pv]'))){pView=x.dataset.pv||null;if($('vP').hidden)showTab('P');renderProfile();scrollTo(0,0);return}
 if((x=T('[data-act]'))){const k=x.dataset.act;
  if(k==='sort')sortMenu();
  else if(k==='vdef')vdefMenu();
  else if(k==='intro'){LS.set('intro',!introOn());render();note(introOn()?'Musique d\'ouverture activée.':'Musique d\'ouverture désactivée.')}
  else if(k==='halo'){LS.set('halo',!haloOn());document.body.classList.toggle('nohalo',!haloOn());render()}
  else if(k==='clear')sheetMenu('Retirer tous les livres et vidéos ? Vos positions et collections sont gardées si vous les rajoutez.',[{label:'Tout retirer',danger:true,fn:clearAll}]);
  else if(k==='covers'){if(typeof lookAll==='function'){for(const b of books)if(!isV(b)&&!b.coverUrl)bm(b.id).lk=0;lookAll();note('Recherche des pochettes manquantes…')}}
  return}
 if((x=T('[data-rplay]'))){const it=byK(x.dataset.rplay);if(!it)return;if(isOn(it)&&url)toggle();else openBook(it.b,true);render();return}
});
document.body.classList.toggle('nohalo',!haloOn());
$('sq').addEventListener('input',renderSearch);
$('pickVid').onchange=e=>$('pick').onchange(e);
$('sortBtn').onclick=sortMenu;
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;for(const id of['veille','srch','addv'])if(!$(id).hidden){closeOv(id);return}});
document.addEventListener('click',e=>{
 if(e.target.closest('#pPhoto')){$('pickPhoto').value='';$('pickPhoto').click()}
 if(e.target.closest('#pName'))sheetMenu('Ton prénom',[{input:true,value:prof.name||'',label:'Enregistrer',fn:v=>{prof.name=(v||'').trim().slice(0,30);saveSets();render()}}]);
});
$('pickPhoto').onchange=async()=>{const f=$('pickPhoto').files[0];if(!f)return;if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=URL.createObjectURL(f);render();try{await idb('readwrite',st=>st.put({id:'cover:__profile',file:f,book:'__profile'}));note('Photo de profil enregistrée.')}catch{note('Photo affichée, mais le navigateur n\'a pas pu la garder.')}};
(async()=>{try{const r=await idb('readonly',st=>st.get('cover:__profile'));if(r&&r.file){photoUrl=URL.createObjectURL(r.file);render()}}catch{}})();
$('demo').onclick=()=>{
 ingest([{id:'demo',auto:'Exemple : le carillon',files:[wav('Chapitre 01 - Le matin.wav',40,[523,659,784,659]),wav('Chapitre 02 - Le marché.wav',45,[440,554,659,880,659]),wav('Chapitre 03 - Le soir.wav',35,[392,494,587,494])]}]);
 openBook(books.find(b=>b.id==='demo'),false);render();probe();
 note('Exemple chargé : trois chapitres de carillon générés dans la page (non gardés). Ajoutez vos propres fichiers quand vous voulez.');
};

/* ---------- Onglets et barre du bas ---------- */
const TABS={H:['vH','t-home','#08080a'],L:['vL','t-books','#10150c'],D:['vD','t-disc','#07050d'],P:['vP','t-prof','#08080a']};
let tabNow='H';
function showTab(w){
 w={T:'D',M:'P',S:'H'}[w]||w;if(!TABS[w])w='H';
 const changed=w!==tabNow;tabNow=w;
 for(const [k,[v,cls]] of Object.entries(TABS)){$('tab'+k).setAttribute('aria-selected',k===w);$(v).hidden=k!==w;document.body.classList.toggle(cls,k===w)}
 $('dock').style.setProperty('--di',Object.keys(TABS).indexOf(w));
 document.querySelector('meta[name=theme-color]').setAttribute('content',TABS[w][2]);
 if(changed&&!reduce()){const v=$(TABS[w][0]);v.classList.remove('enter');void v.offsetWidth;v.classList.add('enter')}
 if(w==='L')requestAnimationFrame(()=>flowGo(flowSel,false));
 LS.set('tab',w);
}
for(const k of Object.keys(TABS))$('tab'+k).onclick=()=>{const was=tabNow===k;if(was){if(k==='D'&&det){det=null;renderDisc()}if(k==='L'&&bDet){bDet=null;renderLib()}if(k==='P'&&pView){pView=null;renderProfile()}}showTab(k);scrollTo({top:0,behavior:was&&!reduce()?'smooth':'auto'})};

/* ---------- Lecteur ---------- */
const castOK=!!$('a').webkitShowPlaybackTargetPicker;
$('fwd').onclick=()=>skip(30);$('miniFwd').onclick=()=>skip(30);
/* Vidéo : un toucher montre ou cache les commandes, deux touchers = plein écran de l'iPhone */
let uiT=0;
function uiShow(){const s=$('sheet');s.classList.remove('uioff');clearTimeout(uiT);if(book&&isV(book)&&!a.paused)uiT=setTimeout(()=>{if(book&&isV(book)&&!a.paused&&$('chaps').hidden)s.classList.add('uioff')},3500)}
{let tapT=0;$('vbox').addEventListener('click',e=>{e.stopPropagation();if(tapT){clearTimeout(tapT);tapT=0;goFull();return}tapT=setTimeout(()=>{tapT=0;const s=$('sheet');if(s.classList.contains('uioff'))uiShow();else{clearTimeout(uiT);s.classList.add('uioff')}},260)},true)}
$('sheet').addEventListener('pointerdown',e=>{if(!e.target.closest('#vbox'))uiShow()});
for(const ev of['play','pause'])$('v').addEventListener(ev,uiShow);
function goFull(){try{if(vEl.webkitEnterFullscreen)vEl.webkitEnterFullscreen();else if(vEl.requestFullscreen)vEl.requestFullscreen()}catch{}}
/* Les vidéos sont des fichiers gardés dans le téléphone : l'Apple TV ne peut pas les ouvrir elle-même,
   et l'envoi AirPlay fait planter Safari (essayé sur iPhone). On le bloque : la recopie de l'écran,
   elle, fonctionne, et sans ce blocage l'iPhone basculerait quand même sur l'envoi en plein écran. */
try{vEl.disableRemotePlayback=true}catch{}
$('cast').onclick=()=>{if(book&&isV(book))return tvHelp();try{$('a').webkitShowPlaybackTargetPicker()}catch{}};
function tvHelp(){sheetMenu('1. Glissez depuis le coin en haut à droite de l\'écran (Centre de contrôle). 2. Touchez « Recopie de l\'écran » (deux rectangles) et choisissez l\'Apple TV. 3. Revenez ici et mettez la vidéo en plein écran. Bouton absent ? Dans le Centre de contrôle, appuyez longuement sur un espace vide › Ajouter une commande › Recopie de l\'écran.',[{label:'Mettre en plein écran',bold:true,fn:goFull}])}
if(IOS)document.querySelector('.volr').hidden=true;
const fire=(id,v)=>{const s=$(id);s.value=v;s.dispatchEvent(new Event('change'))};
const spLbl=v=>String(+v).replace('.',',')+'×';
function speedMenu(){sheetMenu('Vitesse de lecture',[...$('speed').options].map(o=>({label:o.textContent,check:+o.value===speed,fn:()=>{fire('speed',o.value);render()}})))}
function sleepMenu(){sheetMenu('Minuterie de sommeil',[...$('sleep').options].map(o=>({label:o.value==='ch'?(isV(book)?'Fin de l\'épisode':'Fin du chapitre'):o.textContent,check:$('sleep').value===o.value,fn:()=>{fire('sleep',o.value);if(o.value==='ch')$('sleepLeft').textContent='fin';render()}})))}
$('spBtn').onclick=speedMenu;
$('slBtn').onclick=()=>openVeille({});
$('nextCard').onclick=()=>next();
function langItem(){const R=curTrack&&isMkv(curTrack.fname)&&mkvMem.get(curTrack.key);if(!R||R.aud.length<2)return null;const b=book,now=mkvPick(R,b);
 return{label:'Langue audio…',fn:()=>sheetMenu('Langue audio',R.aud.map(x=>({label:x.label,check:x.ix===now,fn:()=>{bm(b.id).alang=x.label;saveMeta();if(x.ix!==now)load(cur,!a.paused,a.currentTime)}})))}}
$('pMore').onclick=()=>{if(!book)return;const k=isV(book)?(isFilm(book)?'b:'+book.id:showKey(book)):'b:'+book.id,it=byK(k);
 sheetMenu(it?iTitle(it):titleOf(book),[
  ...(isV(book)?[{label:'Plein écran',bold:true,fn:goFull},...($('pip').hidden?[]:[{label:'Image dans l\'image',fn:()=>$('pip').click()}]),{label:'Regarder sur la TV…',fn:tvHelp},{label:'Vitesse : '+spLbl(speed),fn:speedMenu},{label:'Minuterie de sommeil…',fn:sleepMenu},...(tracks.length>1?[{label:'Tous les épisodes',fn:()=>$('chapBtn').click()}]:[])]:[]),
  ...(it?[{label:favs.has(k)?'Retirer des favoris':'Ajouter aux favoris',fn:()=>toggleIn(favs,k,'Ajouté aux favoris.','Retiré des favoris.')},{label:'Ajouter à une collection…',fn:()=>colMenu(k)}]:[]),
  ...(isV(book)&&it?[{label:watch.has(k)?'Retirer de ma watchlist':'Ajouter à ma watchlist',fn:()=>toggleIn(watch,k,'Ajouté à votre watchlist.','Retiré de votre watchlist.')},{label:'Voir la fiche',fn:()=>{closeSheet();openDetail(k,book.id)}}]:[]),
  ...(!isV(book)&&it?[{label:'Voir la fiche du livre',fn:()=>{closeSheet();openBookDetail(k)}}]:[]),
  ...(langItem()?[langItem()]:[]),
  {label:'Choisir une pochette…',fn:()=>{coverFor=it?iBooks(it):[book];$('pickCover').value='';$('pickCover').click()}}
 ]);
};

/* Sous-titres : fichier .srt ou .vtt ajouté par l'utilisateur, gardé avec la vidéo */
let subUrl=null;
function srtToVtt(t){t=t.replace(/^\uFEFF/,'').replace(/\r/g,'');if(/^WEBVTT/.test(t))return t;return 'WEBVTT\n\n'+t.replace(/(\d\d:\d\d:\d\d),(\d{3})/g,'$1.$2').replace(/^\d+\n(?=\d\d:)/gm,'')}
async function readText(f){const buf=await f.arrayBuffer();try{return new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{return new TextDecoder('windows-1252').decode(buf)}}
function clearSubs(){for(const t of [...vEl.querySelectorAll('track')])t.remove();if(subUrl){URL.revokeObjectURL(subUrl);subUrl=null}}
async function attachSubs(){
 clearSubs();if(!book||!isV(book)||!curTrack)return;
 let r=null;try{r=await idb('readonly',st=>st.get('cover:sub:'+curTrack.key))}catch{}
 if(!r||!r.file)return;
 subUrl=URL.createObjectURL(r.file);const tr=document.createElement('track');tr.kind='subtitles';tr.label=r.label||'Sous-titres';tr.srclang='fr';tr.src=subUrl;
 if(LS.get('subOn',true))tr.default=true;vEl.appendChild(tr);
 setTimeout(()=>{const tt=vEl.textTracks[0];if(tt)tt.mode=LS.get('subOn',true)?'showing':'hidden'},50);
}
vEl.addEventListener('loadedmetadata',attachSubs);
$('subBtn').onclick=()=>{
 const tt=vEl.textTracks[0],on=!!tt&&tt.mode==='showing',L=langItem();
 sheetMenu('Sous-titres',[
  ...(tt?[{label:'Désactivés',check:!on,fn:()=>{tt.mode='hidden';LS.set('subOn',false);render()}},{label:tt.label||'Sous-titres',check:on,fn:()=>{tt.mode='showing';LS.set('subOn',true);render()}}]:[]),
  {label:tt?'Remplacer le fichier de sous-titres…':'Ajouter un fichier .srt…',bold:!tt,fn:()=>{$('pickSub').value='';$('pickSub').click()}},
  ...(tt?[{label:'Supprimer les sous-titres',danger:true,fn:async()=>{try{await idb('readwrite',st=>st.delete('cover:sub:'+curTrack.key))}catch{}clearSubs();render();note('Sous-titres supprimés pour cet épisode.')}}]:[]),
  ...(L?[L]:[])
 ]);
};
$('pickSub').onchange=async()=>{const f=$('pickSub').files[0];if(!f||!curTrack)return;
 try{const vtt=srtToVtt(await readText(f)),bl=new Blob([vtt],{type:'text/vtt'});await idb('readwrite',st=>st.put({id:'cover:sub:'+curTrack.key,file:bl,book:'__sub',label:f.name.replace(/\.[^.]+$/,'').slice(0,40)}));LS.set('subOn',true);await attachSubs();render();note('Sous-titres ajoutés à cet épisode.')}
 catch{note('Impossible de lire ce fichier de sous-titres.')}};

/* ---------- Rendu général ---------- */
function render(){
 const has=!!book,v=has&&isV(book),show=v&&!isFilm(book);
 $('mini').hidden=!has;document.body.classList.toggle('hasmini',has);
 for(const id of['prev','back','play','fwd','next','miniPlay','miniFwd'])$(id).disabled=!has;
 const tt=has?titleOf(book):'',au=has&&book.artist?book.artist.split(',')[0]:'';
 let title=tt,sub='',lbl='',mini='';
 if(has&&cur>=0){
  if(show){title=epTitle(curTrack);sub=showTitle(book)+(seasonNo(book)?' · Saison '+seasonNo(book):'')+' · Épisode '+epNum(curTrack,cur);mini=(seasonNo(book)?'Saison '+seasonNo(book)+' · ':'')+'Épisode '+epNum(curTrack,cur)+' · '+epTitle(curTrack)}
  else if(v){const [t0,y]=splitYear(tt),d=curTrack.dur||pos[curTrack.key]?.d||0;title=t0;sub=[y,d?hm(d):'Film'].filter(Boolean).join(' · ');mini=sub}
  else if(tracks.length>1){title=curTrack.name;sub=tt;lbl='Chapitre '+(cur+1)+' sur '+tracks.length;mini=curTrack.name+(au?' · '+au:'')}
  else{sub=au||'Livre audio';lbl=au||'Livre audio';mini=sub}
 }
 $('pTitle').textContent=title;$('chap').textContent=sub;$('pLbl').textContent=lbl;
 $('miniTitle').textContent=show?showTitle(book):v?splitYear(tt)[0]:tt;$('miniSub').textContent=mini;
 $('chapBtn').hidden=!(has&&tracks.length>1);$('subBtn').hidden=!v;$('cast').hidden=!(v||castOK);
 $('spTxt').textContent=spLbl(speed);
 $('pbg').style.backgroundImage=has&&!v&&book.coverUrl?cssUrl(book.coverUrl):'none';
 $('slBtn').setAttribute('aria-pressed',$('sleep').value!=='0');
 const nx=has&&cur>=0&&cur<tracks.length-1?tracks[cur+1]:null;$('nextCard').hidden=!nx||!v;
 if(nx){$('nextLbl').textContent=v?'Épisode suivant':'Prochaine lecture';const d=nx.dur||pos[nx.key]?.d||0;$('nextSub').textContent=nx.name+(d?' · '+Math.max(1,Math.round(d/60))+' min':'');$('nextCover').innerHTML=imgOf(book);$('nextCover').style.background=coverBg(tt)}
 $('tracks').innerHTML=tracks.map((t,i)=>{
  const p=pos[t.key],d=t.dur||p?.d||0,t2=i===cur?((url&&a.currentTime)||p?.t||0):(p?.t||0),done=d&&t2>=d-2;
  return `<li class="row${i===cur?' on':''}${done&&i!==cur?' done':''}" data-i="${i}"><span class="n">${v?epNum(t,i):i+1}</span><span class="t" title="${esc(t.fname)}">${esc(t.name)}</span><span class="d">${done&&i!==cur?(v?'Vu':'Écouté'):d?fmt(d):'…'}</span><button class="x" type="button" data-rm="${i}" aria-label="Retirer ${esc(t.name)}">×</button><div class="bar"><i style="width:${d?Math.min(100,t2/d*100):0}%"></i></div></li>`}).join('');
 renderHome();renderLib();renderDisc();renderProfile();
 if(!$('srch').hidden)renderSearch();
 if(typeof renderVeille==='function'&&!$('veille').hidden)renderVeille();
 $('sheet').classList.toggle('paused',a.paused);
 tick();
}
