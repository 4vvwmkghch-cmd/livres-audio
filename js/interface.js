/* NORiA — interface : Accueil, Bibliothèque, Découvrir, Profil, lecteurs
   S'appuie sur le moteur (moteur.js) : books, book, tracks, cur, a, pos, bm, openBook, playEp… */
const imgOf=b=>b&&b.coverUrl?`<img alt="" src="${b.coverUrl}" data-cv="${esc(b.id)}" loading="lazy">`:'';
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const EQ='<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>';
const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const SORTS={auteur:'Auteur',titre:'Titre',tome:'Numéro de tome',recent:'Écoutés récemment',prog:'En cours d\'abord',ajout:'Date d\'ajout'};
const GENRES=['Action','Aventure','Animation','Comédie','Documentaire','Drame','Fantastique','Famille','Horreur','Policier','Romance','Science-fiction','Thriller'];
const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const plural=(n,w,ws)=>n+' '+(n>1?(ws||w+'s'):w);

/* ---------- Données personnelles : favoris, watchlist, collections, genres, profil ---------- */
const favs=new Set(LS.get('favs',[])),watch=new Set(LS.get('watch',[]));
let cols=LS.get('cols',[]),gens=LS.get('gen',{}),prof=LS.get('prof',{});
if(!prof.since){const t=Object.values(meta).map(m=>m.added||0).filter(Boolean);prof.since=t.length?Math.min(...t):Date.now();LS.set('prof',prof)}
const saveSets=()=>{LS.set('favs',[...favs]);LS.set('watch',[...watch]);LS.set('cols',cols);LS.set('gen',gens);LS.set('prof',prof)};
function toggleIn(set,k,on,off){if(set.has(k)){set.delete(k);note(off)}else{set.add(k);note(on)}saveSets();render()}

/* Temps d'écoute et de visionnage (commencé à partir des positions déjà enregistrées) */
let tim=LS.get('tim',null),timN=0;
if(!tim){tim={a:0,v:0};const vk=new Set();for(const b of books)if(isV(b))for(const t of b.tracks)vk.add(t.key);for(const [k,p] of Object.entries(pos))tim[vk.has(k)?'v':'a']+=Math.min(p.t||0,p.d||p.t||0);tim.seeded=1}
setInterval(()=>{if(!book||!url||a.paused)return;tim[isV(book)?'v':'a']+=1;if(++timN%15===0)LS.set('tim',tim)},1000);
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
function iSub(it,ctx){
 if(it.type==='book'){
  if(ctx==='cont'&&it.b.tracks.length>1){const i=Math.max(0,it.b.tracks.findIndex(t=>t.key===bm(it.b.id).last));return 'Chapitre '+(i+1)}
  if(ctx==='cont'){const s=stats(it.b);return s.total?hrs(Math.max(0,s.total-s.done))+' restantes':'Livre audio'}
  return it.b.artist?it.b.artist.split(',')[0]:'Livre audio';
 }
 if(it.type==='film'){const t=it.b.tracks[0],e=t?epDone(t):{d:0,x:0};if(ctx==='cont'&&e.d)return Math.max(1,Math.round((e.d-e.x)/60))+' min restantes';return 'Film'+(e.d?' · '+hm(e.d):'')}
 if(ctx==='cont'){const {se,i}=showNext(it.s),t=se.tracks[i];return (seasonNo(se)?'S'+seasonNo(se)+' · ':'')+'É'+(t?epNum(t,i):1)}
 const ns=it.s.seasons.length,ne=it.s.seasons.reduce((n,x)=>n+x.tracks.length,0);
 return 'Série · '+(ns>1?plural(ns,'saison'):plural(ne,'épisode'));
}

/* ---------- Tuiles ---------- */
function tile(it,o={}){
 const t=iTitle(it),b=it.b,poster=it.type!=='book',on=isOn(it),ms=missing(it),pc=o.noPc?0:iPc(it);
 const w=o.grid?'':` style="--tw:${o.w||(poster?(o.mix?94:118):(o.mix?140:140))}px"`;
 const act=o.play?' data-play="1"':'';
 return `<li class="tile ${it.type}${on?' on':''}${ms?' missing':''}"${w}><button class="go" type="button" data-k="${esc(it.k)}"${act} aria-label="${esc((poster?'Regarder ':'Écouter ')+t)}"><span class="cv${poster?' p':''}" style="background:${coverBg(t)}">${b&&b.coverUrl?imgOf(b):`<span class="ct">${esc(t)}</span>`}${o.badge?`<span class="badge">${esc(o.badge)}</span>`:''}${on&&!a.paused?EQ:''}${pc>1&&pc<99?`<span class="pb"><i style="width:${pc.toFixed(1)}%"></i></span>`:''}</span><span class="tt">${esc(t)}</span><span class="ts">${esc(o.sub??iSub(it,o.ctx))}</span></button><button class="dots" type="button" data-m="${esc(it.k)}" aria-label="Options pour ${esc(t)}">${ic('ellipsis')}</button></li>`;
}
function rail(title,list,o={}){
 if(!list.length)return '';
 return `<section class="sec"><div class="sh"><h2>${esc(title)}</h2>${o.more?`<button class="more" type="button" ${o.more}>Tout voir ${ic('chevron-right')}</button>`:''}</div>${o.p?`<p class="sp">${esc(o.p)}</p>`:''}<ul class="rail">${list.map(it=>tile(it,o)).join('')}</ul></section>`;
}
const grid=(list,o={})=>`<ul class="grid"${o.gw?` style="--gw:${o.gw}px"`:''}>${list.map(it=>tile(it,{...o,grid:1})).join('')}</ul>`;
function colStack(c){const its=c.items.map(byK).filter(Boolean).slice(0,4);return its.map(it=>it.b&&it.b.coverUrl?`<img alt="" src="${it.b.coverUrl}">`:`<i style="background:${coverBg(iTitle(it))}"></i>`).join('')||`<i style="background:var(--field)"></i>`}
function colTiles(list,withNew){
 return `<ul class="rail">${list.map(c=>{const n=c.items.filter(byK).length;return `<li class="tile" style="--tw:140px"><button class="go" type="button" data-col="${esc(c.id)}"><span class="cv" style="display:grid;grid-template-columns:1fr 1fr;gap:2px">${colStack(c)}</span><span class="tt">${esc(c.name)}</span><span class="ts">${plural(n,'élément')}</span></button></li>`}).join('')}${withNew?`<li class="tile" style="--tw:140px"><button class="go" type="button" data-newcol="1"><span class="cv" style="display:grid;place-items:center;background:var(--field);color:var(--acc)">${ic('folder-plus')}</span><span class="tt">Nouvelle collection</span><span class="ts">Rangez vos titres</span></button></li>`:''}</ul>`;
}

/* ---------- Accueil ---------- */
function greet(){const h=new Date().getHours();return(h>=5&&h<18?'Bonjour':'Bonsoir')+(prof.name?' '+prof.name:'')+' 👋'}
let photoUrl=null;
function avatarHtml(){return photoUrl?`<img alt="" src="${photoUrl}">`:prof.name?esc(prof.name.trim()[0].toUpperCase()):ic('user-round')}
function searchHits(q,types){
 const nq=norm(q.trim());if(!nq)return[];
 return items().filter(it=>(!types||types.includes(it.type))&&norm(iTitle(it)+' '+(it.b?.artist||'')+' '+iBooks(it).flatMap(b=>b.tracks.map(t=>t.fname)).join(' ')+' '+(gens[it.k]||[]).join(' ')).includes(nq));
}
function renderHome(){
 $('hello').textContent=greet();$('avatar').innerHTML=avatarHtml();
 const q=$('q').value.trim();$('hRes').hidden=!q;$('hMain').hidden=!!q;
 if(q){
  const h=searchHits(q),g=t=>h.filter(x=>x.type===t);
  $('hRes').innerHTML=h.length?rail('Livres audio',g('book'))+rail('Films',g('film'))+rail('Séries',g('show')):`<p class="none">Aucun résultat pour « ${esc(q)} ».</p>`;
  return;
 }
 const all=items(),vids=all.filter(x=>x.type!=='book');
 const feat=vids.find(x=>x.b&&x.b.coverUrl&&isOn(x))||[...vids].filter(x=>x.b&&x.b.coverUrl).sort((x,y)=>iPlayed(y)-iPlayed(x)||iAdded(y)-iAdded(x))[0];
 $('ucCine').querySelector('.bgimg,svg.cine')?.remove();
 $('ucCine').insertAdjacentHTML('afterbegin',feat?`<img class="bgimg" alt="" src="${feat.b.coverUrl}">`:cinema('accueil').replace('<svg','<svg class="cine"'));
 if(!$('ucBooks').querySelector('svg.land'))$('ucBooks').insertAdjacentHTML('afterbegin',landscape('accueil-livres','dusk'));
 $('hEmpty').hidden=books.length>0;
 const cont=all.filter(iProg).sort((x,y)=>iPlayed(y)-iPlayed(x));
 const reco=all.filter(x=>!iStarted(x)).sort((x,y)=>recoScore(y)-recoScore(x)||iAdded(y)-iAdded(x)).slice(0,14);
 const hist=all.filter(x=>iPlayed(x)).sort((x,y)=>iPlayed(y)-iPlayed(x)).slice(0,14);
 $('hRows').innerHTML=rail('Continuer',cont,{mix:1,ctx:'cont',play:1})+rail('Recommandés pour vous',reco,{mix:1,p:'Des titres de votre bibliothèque que vous n\'avez pas encore commencés.'})+rail('Consultés récemment',hist,{mix:1,more:'data-pv="hist"'});
}
/* Recommandation simple et honnête : la suite de ce que vous écoutez ou regardez, puis les nouveautés */
function recoScore(it){
 let s=0;
 if(it.type==='book'&&it.b.artist){const au=auth(it.b);if(books.some(b=>!isV(b)&&b!==it.b&&auth(b)===au&&stats(b).pc>0))s+=10}
 const g=gens[it.k]||[];if(g.length){for(const x of items())if(x!==it&&iStarted(x)&&(gens[x.k]||[]).some(y=>g.includes(y))){s+=4;break}}
 if(watch.has(it.k))s+=6;if(favs.has(it.k))s+=2;
 return s;
}

/* ---------- Bibliothèque (livres audio) ---------- */
let lChip=LS.get('lchip','tous');
function renderLib(){
 const lb=items().filter(x=>x.type==='book'),q=$('lq').value.trim();
 $('lEmpty').hidden=lb.length>0;$('lAll').hidden=!lb.length;
 if(!$('lHero').querySelector('svg.land'))$('lHero').insertAdjacentHTML('afterbegin',landscape('bibliotheque'));
 const going=lb.filter(iProg).sort((x,y)=>iPlayed(y)-iPlayed(x));
 const g0=going[0];
 $('lHeroSub').hidden=!g0;if(g0)$('lHeroSub').textContent='Reprendre « '+iTitle(g0)+' »';
 $('lHeroBtn').innerHTML=(g0?ic('play')+'Reprendre':'Explorer '+ic('arrow-right'));
 const colsB=cols.filter(c=>c.items.some(k=>byK(k)?.type==='book'));
 const chips=[['tous','Tous'],['cours','En cours'],['neuf','À écouter'],['fini','Terminés'],['fav','Favoris'],...colsB.map(c=>['c:'+c.id,c.name])];
 if(!chips.some(c=>c[0]===lChip))lChip='tous';
 $('lChips').innerHTML=lb.length?chips.map(([k,l])=>`<button class="chip" type="button" data-lchip="${esc(k)}" aria-pressed="${k===lChip}">${esc(l)}</button>`).join(''):'';
 const filt={cours:iProg,neuf:x=>!iStarted(x),fini:iDone,fav:x=>favs.has(x.k)};
 let list=sorted().filter(b=>!isV(b)).map(b=>lb.find(x=>x.b===b)).filter(Boolean),title='Tous les livres';
 if(q){const h=new Set(searchHits(q,['book']).map(x=>x.k));list=list.filter(x=>h.has(x.k));title=list.length?'Résultats':'Aucun livre ne correspond à « '+q+' »'}
 else if(lChip.startsWith('c:')){const c=cols.find(c=>'c:'+c.id===lChip);list=list.filter(x=>c&&c.items.includes(x.k));title=c?c.name:title}
 else if(filt[lChip]){list=list.filter(filt[lChip]);title=chips.find(c=>c[0]===lChip)[1];if(!list.length)title+=' : aucun livre pour l\'instant'}
 const rows=!q&&lChip==='tous';
 $('lRows').hidden=!rows;$('lHero').hidden=!!q;
 if(rows){
  const reco=lb.filter(x=>!iStarted(x)).sort((x,y)=>recoScore(y)-recoScore(x)||iAdded(y)-iAdded(x)).slice(0,14);
  const fresh=[...lb].sort((x,y)=>iAdded(y)-iAdded(x)).slice(0,14);
  const fv=lb.filter(x=>favs.has(x.k));
  $('lRows').innerHTML=rail('Continuer la lecture',going,{ctx:'cont'})+rail('Recommandés pour vous',reco)+(lb.length>3?rail('Ajoutés récemment',fresh):'')+rail('Mes favoris',fv)
   +(lb.length?`<section class="sec"><div class="sh"><h2>Collections</h2><button class="more" type="button" data-pv="cols">Tout voir ${ic('chevron-right')}</button></div>${colTiles(colsB,true)}</section>`:'');
 }
 $('lAllTitle').textContent=title;
 $('sortBtn').innerHTML='Trier : '+esc(SORTS[sortBy]||'Auteur')+' '+ic('chevron-down');$('sortBtn').hidden=!!q;
 let h='',last=null;
 for(const it of list){if(sortBy==='auteur'&&rows){const k=auth(it.b)||'Auteur inconnu';if(k!==last){h+=`<li class="gh">${esc(k)}</li>`;last=k}}h+=tile(it,{grid:1})}
 $('lib').innerHTML=h;
}

/* ---------- Découvrir (films et séries) ---------- */
let dChip=LS.get('dchip','tout'),det=null;
function heroBg(b,seed){return b&&b.coverUrl?`<img alt="" src="${b.coverUrl}">`:cinema(seed)}
function renderDisc(){
 const vids=items().filter(x=>x.type!=='book'),q=$('dq').value.trim();
 $('dList').hidden=!!det;$('dDetail').hidden=!det;
 if(det){renderDetail();return}
 $('dEmpty').hidden=vids.length>0;
 const cont=vids.filter(iProg).sort((x,y)=>iPlayed(y)-iPlayed(x));
 const feat=vids.find(isOn)||cont[0]||[...vids].sort((x,y)=>iAdded(y)-iAdded(x))[0];
 const top=`<div class="dtop"><span class="lbl">Découvrir</span><span class="acts" style="display:flex;gap:8px"><button class="rb" type="button" id="dSearchBtn" aria-label="Rechercher" aria-expanded="${!$('dSearch').hidden}">${ic('search')}</button><label class="rb" for="pick" aria-label="Ajouter des vidéos">${ic('plus')}</label></span></div>`;
 if(feat){
  const pc=iPc(feat),started=iStarted(feat)&&!iDone(feat),kick=isOn(feat)?'En cours':started?'Reprendre':iAdded(feat)>Date.now()-7*864e5?'Nouveauté':'À la une';
  let sub=feat.type==='show'?iSub(feat):'Film';if(feat.type==='show'&&started)sub+=' · '+iSub(feat,'cont').replace('É','Épisode ');
  const g=(gens[feat.k]||[]).slice(0,3).join(' · ');
  $('dHero').innerHTML=`<div class="bg">${heroBg(feat.b,feat.k)}</div>${top}<div class="kick">${kick}</div><h1>${esc(iTitle(feat))}</h1><p>${esc(sub)}${g?' · '+esc(g):''}</p>${started?`<div class="pbar"><i style="width:${pc}%"></i></div>`:''}<div class="row"><button class="btn light" type="button" data-k="${esc(feat.k)}" data-play="1">${ic('play')}${started?'Reprendre':'Regarder'}</button><button class="rb glass" type="button" data-wl="${esc(feat.k)}" aria-pressed="${watch.has(feat.k)}" aria-label="${watch.has(feat.k)?'Retirer de ma watchlist':'Ajouter à ma watchlist'}">${ic(watch.has(feat.k)?'check':'plus')}</button><button class="rb glass" type="button" data-k="${esc(feat.k)}" aria-label="Voir la fiche">${ic('info')}</button></div>`;
 }else $('dHero').innerHTML=`<div class="bg">${cinema('decouvrir')}</div>${top}<h1>Films &amp; Séries</h1><p>Vos histoires, sur grand écran.</p><div class="row"><label class="btn light" for="pick">${ic('plus')}Ajouter des vidéos</label></div>`;
 const used=GENRES.filter(g=>vids.some(x=>(gens[x.k]||[]).includes(g)));
 const chips=[['tout','Tout'],['film','Films'],['show','Séries'],...(watch.size?[['wl','Watchlist']]:[]),...used.map(g=>['g:'+g,g])];
 if(!chips.some(c=>c[0]===dChip))dChip='tout';
 $('dChips').innerHTML=vids.length?chips.map(([k,l])=>`<button class="chip" type="button" data-dchip="${esc(k)}" aria-pressed="${k===dChip}">${esc(l)}</button>`).join(''):'';
 if(q){const h=searchHits(q,['film','show']);$('dRows').innerHTML=h.length?`<section class="sec">${grid(h,{gw:110})}</section>`:`<p class="none">Aucun film ni série ne correspond à « ${esc(q)} ».</p>`;return}
 if(dChip!=='tout'){
  const f=dChip==='film'||dChip==='show'?x=>x.type===dChip:dChip==='wl'?x=>watch.has(x.k):x=>(gens[x.k]||[]).includes(dChip.slice(2));
  const list=vids.filter(f).sort((x,y)=>cmp(iTitle(x),iTitle(y)));
  $('dRows').innerHTML=list.length?`<section class="sec">${grid(list,{gw:110})}</section>`:'<p class="none">Rien ici pour l\'instant.</p>';return;
 }
 const fresh=[...vids].sort((x,y)=>iAdded(y)-iAdded(x)).slice(0,14);
 const films=vids.filter(x=>x.type==='film').sort((x,y)=>iPlayed(y)-iPlayed(x)||cmp(iTitle(x),iTitle(y)));
 const series=vids.filter(x=>x.type==='show').sort((x,y)=>iPlayed(y)-iPlayed(x)||cmp(iTitle(x),iTitle(y)));
 const reco=vids.filter(x=>!iStarted(x)).sort((x,y)=>recoScore(y)-recoScore(x)||iAdded(y)-iAdded(x)).slice(0,14);
 const wl=vids.filter(x=>watch.has(x.k));
 $('dRows').innerHTML=rail('Continuer',cont,{ctx:'cont',play:1})+(vids.length>2?rail('Nouveautés',fresh,{p:'Les derniers titres ajoutés.'}):'')+rail('Films',films,{more:'data-dchip="film"'})+rail('Séries',series,{more:'data-dchip="show"'})+rail('Ma watchlist',wl)
  +(vids.length?`<section class="sec"><div class="sh"><h2>Genres</h2></div><div class="chips" style="margin:0;flex-wrap:wrap">${used.length?used.map(g=>`<button class="chip" type="button" data-dchip="g:${esc(g)}">${esc(g)}</button>`).join(''):'<p class="sp" style="padding:0;margin:0">Ajoutez des genres à vos films et séries avec « ••• › Genres ».</p>'}</div></section>`:'')
  +rail('À découvrir',reco,{p:'Pas encore commencés.'});
}
function openDetail(k,sea){const it=byK(k);if(!it)return;det={k,sea:sea||null};showTab('D');renderDisc();scrollTo(0,0)}
function renderDetail(){
 const it=byK(det.k);if(!it){det=null;renderDisc();return}
 const t=iTitle(it),wl=watch.has(it.k),fv=favs.has(it.k),g=gens[it.k]||[];
 const actions=(lbl)=>`<div class="row"><button class="btn light" type="button" id="detPlay">${ic('play')}${esc(lbl)}</button><button class="rb glass" type="button" data-wl="${esc(it.k)}" aria-pressed="${wl}" aria-label="${wl?'Retirer de ma watchlist':'Ajouter à ma watchlist'}">${ic(wl?'check':'plus')}</button><button class="rb glass" type="button" data-fav="${esc(it.k)}" aria-pressed="${fv}" aria-label="${fv?'Retirer des favoris':'Ajouter aux favoris'}">${ic('heart')}</button><button class="rb glass" type="button" data-m="${esc(it.k)}" aria-label="Plus d'options">${ic('ellipsis')}</button></div>`;
 const back=`<div class="dtop"><button class="back" type="button" id="detBack">${ic('chevron-left')}Découvrir</button></div>`;
 const gen=g.length?`<div class="gen">${g.map(x=>`<span>${esc(x)}</span>`).join('')}</div>`:'';
 if(it.type==='film'){
  const tr=it.b.tracks[0],e=tr?epDone(tr,isOn(it)&&url?a.currentTime:null):{d:0,x:0,done:false},st=e.x>5&&!e.done;
  const others=items().filter(x=>x.type==='film'&&x.k!==it.k).slice(0,14);
  $('dDetail').innerHTML=`<div class="dhero"><div class="bg">${heroBg(it.b,it.k)}</div>${back}<div class="kick">Film</div><h1>${esc(t)}</h1><div class="meta">${e.d?`<span>${hm(e.d)}</span>`:''}${st?`<span>${Math.max(1,Math.round((e.d-e.x)/60))} min restantes</span>`:''}${e.done?'<span>Vu ✓</span>':''}${tr&&isMkv(tr.fname)?'<span>MKV</span>':''}</div>${st?`<div class="pbar"><i style="width:${e.x/e.d*100}%"></i></div>`:''}${actions(st?'Reprendre':e.done?'Revoir':'Regarder')}</div>${gen}${rail('Autres films',others)}`;
  $('detPlay').onclick=()=>{if(e.done)setAll(it.b,false);playEp(it.b,0)};
 }else{
  const s=it.s,{se:se0,i:ni}=showNext(s),se=s.seasons.find(x=>x.id===det.sea)||se0;det.sea=se.id;
  const nt=se0.tracks[ni],np=nt?epDone(nt,se0===book&&ni===cur&&url?a.currentTime:null):null,eps=s.seasons.reduce((n,x)=>n+x.tracks.length,0);
  const lbl=nt?((se0===book&&ni===cur&&!a.paused)?'En lecture':np.x>5?'Reprendre':'Regarder')+' · '+(seasonNo(se0)&&s.seasons.length>1?'S'+seasonNo(se0)+' · É'+epNum(nt,ni):'Épisode '+epNum(nt,ni)):'Regarder';
  $('dDetail').innerHTML=`<div class="dhero"><div class="bg">${heroBg(it.b,it.k)}</div>${back}<div class="kick">Série</div><h1>${esc(t)}</h1><div class="meta"><span>${s.seasons.length>1?plural(s.seasons.length,'saison'):'1 saison'}</span><span>${plural(eps,'épisode')}</span>${iDone(it)?'<span>Vue en entier ✓</span>':''}</div>${actions(lbl)}</div>${gen}
  ${s.seasons.length>1?`<div class="seas" role="tablist" aria-label="Saisons">${s.seasons.map(x=>`<button class="chip" type="button" role="tab" data-sea="${esc(x.id)}" aria-pressed="${x===se}">${seasonNo(x)?'Saison '+seasonNo(x):esc(titleOf(x))}</button>`).join('')}</div>`:'<div style="height:16px"></div>'}
  <ol class="eps">${se.tracks.map((tr,i)=>{const on=se===book&&i===cur,e=epDone(tr,on&&url?a.currentTime:null),pc=e.d?Math.min(100,e.x/e.d*100):0;
   return `<li class="ep${on?' on':''}${e.done?' done':''}${tr.file?'':' missing'}"><button type="button" data-ep="${i}"><span class="n">${on&&!a.paused?EQ:epNum(tr,i)}</span><span class="t">${esc(epTitle(tr))}</span><span class="d">${!tr.file?'À rajouter':e.done?'Vu ✓':e.d?(e.x>5?Math.max(1,Math.round((e.d-e.x)/60))+' min restantes':hm(e.d)):''}</span>${pc>1&&!e.done?`<span class="bb"><i style="width:${pc}%"></i></span>`:''}</button></li>`}).join('')}</ol>`;
  $('detPlay').onclick=()=>playEp(se0,ni);
  $('dDetail').querySelector('.eps').onclick=e=>{const x=e.target.closest('[data-ep]');if(x)playEp(se,+x.dataset.ep)};
 }
 $('detBack').onclick=()=>{det=null;renderDisc();scrollTo(0,0)};
}

/* ---------- Profil ---------- */
let pView=null;
function statsNums(){
 const all=items();
 return{films:all.filter(x=>x.type==='film'&&iDone(x)).length,eps:books.filter(isV).reduce((n,b)=>n+(isFilm(b)?0:b.tracks.filter(t=>epDone(t).done).length),0),
  livres:all.filter(x=>x.type==='book'&&iDone(x)).length,ha:tim.a/3600,hv:tim.v/3600};
}
const fmtH=h=>h>=10?Math.round(h)+' h':h>=1?(Math.round(h*10)/10).toString().replace('.',',')+' h':Math.round(h*60)+' min';
function li(icon,label,attr,extra=''){return `<button class="li" type="button" ${attr}>${ic(icon)}<span>${esc(label)}</span>${extra?`<small>${esc(extra)}</small>`:''}${ic('chevron-right','chev')}</button>`}
function renderProfile(){
 $('pSub').hidden=!pView;$('pMain').hidden=!!pView;
 if(pView){renderPSub();return}
 const n=statsNums(),since=new Date(prof.since).toLocaleDateString('fr-FR',{month:'long',year:'numeric'});
 $('pMain').innerHTML=`<div class="pf"><button class="avb" type="button" id="pPhoto" aria-label="Changer la photo de profil">${avatarHtml()}<span class="ed">${ic('pencil')}</span></button><br><button class="nm" type="button" id="pName" aria-label="Changer le nom">${esc(prof.name||'Votre nom')}</button><p class="since">Membre depuis ${esc(since)}</p></div>
 <div class="stats"><div class="stat v">${ic('film')}<b>${n.films}</b><small>${n.films>1?'Films vus':'Film vu'}</small></div><div class="stat h">${ic('headphones')}<b>${fmtH(n.ha)}</b><small>Écoutées</small></div><div class="stat l">${ic('book-open')}<b>${n.livres}</b><small>${n.livres>1?'Livres terminés':'Livre terminé'}</small></div></div>
 <p class="sp" style="text-align:center;margin:10px 0 0">${plural(n.eps,'épisode vu','épisodes vus')} · ${fmtH(n.hv)} de vidéo</p>
 <div class="grp">${li('heart','Mes favoris','data-pv="favs"',favs.size?String([...favs].filter(byK).length):'')}${li('list-video','Ma watchlist','data-pv="watch"',watch.size?String([...watch].filter(byK).length):'')}${li('layers','Mes collections','data-pv="cols"',cols.length?String(cols.length):'')}${li('history','Historique','data-pv="hist"')}${li('bookmark','Signets','data-pv="marks"',marks.length?String(marks.length):'')}</div>
 <div class="grp"><label class="li" for="pick">${ic('upload')}<span>Ajouter des fichiers</span>${ic('chevron-right','chev')}</label>${li('settings','Paramètres','data-pv="set"')}${li('circle-help','Aide et installation','data-pv="help"')}${li('info','À propos de NORiA','data-pv="about"')}</div>
 <p class="ver">NORiA · version 25 · ${standalone?'app de l’écran d’accueil':'Safari'}</p>`;
}
const PV_T={favs:'Mes favoris',watch:'Ma watchlist',cols:'Mes collections',hist:'Historique',marks:'Signets',set:'Paramètres',help:'Aide',about:'À propos'};
function renderPSub(){
 let title=PV_T[pView]||'',body='';
 if(pView==='favs'||pView==='watch'){const set=pView==='favs'?favs:watch,list=[...set].map(byK).filter(Boolean);
  body=list.length?grid(list,{gw:110}):`<p class="txt">${pView==='favs'?'Touchez ••• puis « Ajouter aux favoris » sur un livre, un film ou une série.':'Ajoutez des films et des séries à regarder plus tard avec le bouton + de leur fiche.'}</p>`}
 else if(pView==='cols'){body=`<div class="pad" style="padding:0">${cols.map(c=>`<button class="col" type="button" data-col="${esc(c.id)}"><span class="stack">${colStack(c)}</span><span><b>${esc(c.name)}</b><small>${plural(c.items.filter(byK).length,'élément')}</small></span></button>`).join('')}<button class="col" type="button" data-newcol="1"><span class="stack" style="display:grid;place-items:center">${ic('folder-plus')}</span><span><b>Nouvelle collection</b><small>Regroupez livres, films et séries</small></span></button></div>`}
 else if(pView.startsWith('col:')){const c=cols.find(c=>c.id===pView.slice(4));if(!c){pView='cols';return renderPSub()}title=c.name;const list=c.items.map(byK).filter(Boolean);
  body=`<div style="display:flex;gap:8px;margin:0 0 14px"><button class="btn ghost" type="button" id="colRen">${ic('pencil')}Renommer</button><button class="btn ghost" type="button" id="colDel">${ic('trash-2')}Supprimer</button></div>`+(list.length?grid(list,{gw:110}):'<p class="txt" style="margin:0">Collection vide : touchez ••• sur un titre puis « Ajouter à une collection ».</p>')}
 else if(pView==='hist'){const list=items().filter(x=>iPlayed(x)).sort((x,y)=>iPlayed(y)-iPlayed(x));let last='';
  body=list.length?`<ul class="hist">${list.map(it=>{const d=dayLbl(iPlayed(it));const h=d!==last?`<li class="dh">${esc(d)}</li>`:'';last=d;return h+`<li><button class="go" type="button" data-k="${esc(it.k)}"><span class="cv${it.type==='book'?'':' p'}" style="background:${coverBg(iTitle(it))}">${imgOf(it.b)}</span><span><b>${esc(iTitle(it))}</b><small>${esc(it.type==='book'?(iDone(it)?'Terminé':Math.round(iPc(it))+' % · '+iSub(it)):iSub(it,'cont'))} · ${new Date(iPlayed(it)).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</small></span></button></li>`}).join('')}</ul>`:'<p class="txt">Rien pour l\'instant : ce que vous écoutez et regardez apparaîtra ici.</p>'}
 else if(pView==='marks')body=marksHtml();
 else if(pView==='set')body=`<div class="grp" style="margin-inline:0">${li('book-open','Trier les livres par','data-act="sort"',SORTS[sortBy])}${li('image','Pochettes manquantes','data-act="covers"','Rechercher')}</div><div class="grp" style="margin-inline:0"><button class="li danger" type="button" data-act="clear">${ic('trash-2')}<span>Vider la bibliothèque…</span></button></div><p class="txt" style="margin-inline:0;font-size:14px;color:var(--mut)">Vos fichiers restent dans la mémoire de NORiA sur ce téléphone. Vos positions, signets, favoris et collections sont gardés même si vous retirez un titre puis le rajoutez.</p>`;
 else if(pView==='help')body=`<div class="txt" style="margin-inline:0"><h3>Ajouter des fichiers</h3><p>Touchez + (dans Bibliothèque ou Découvrir) et choisissez vos fichiers dans Fichiers ou iCloud Drive. Vous pouvez en sélectionner plusieurs, ou un ZIP.</p><h3>Livres audio</h3><p>M4B, MP3, M4A, AAC, OGG, OPUS, FLAC, WAV. L'auteur et la pochette sont trouvés automatiquement quand c'est possible.</p><h3>Films et séries</h3><p>MP4, M4V, MOV et MKV. Un fichier nommé comme « Série S07E01 » va dans Séries, rangé par saison ; les autres vont dans Films. Vous pouvez corriger avec ••• › « Ranger dans… ».</p><h3>Sous-titres</h3><p>Pendant une vidéo, touchez l'icône des sous-titres puis « Ajouter un fichier .srt ».</p><h3>Installer sur l'iPhone</h3><p>Dans Safari, touchez Partager puis « Sur l'écran d'accueil ». Attention : l'app de l'écran d'accueil et Safari ont chacun leur propre mémoire.</p><h3>Image dans l'image</h3><p>L'iPhone ne l'autorise que dans Safari, pas dans les apps de l'écran d'accueil.</p></div>`;
 else if(pView==='about')body=`<div class="txt" style="margin-inline:0;text-align:center"><p style="margin-top:20px"><span class="logo" style="font-size:40px">NOR<i>i</i>A</span></p><p style="color:var(--mut)">Lire. Regarder. Écouter.</p><p>Votre bibliothèque personnelle de livres audio, de films et de séries. Tout reste sur votre appareil : NORiA n'envoie jamais vos fichiers en ligne. Seuls les titres des livres sont cherchés dans des catalogues publics pour trouver l'auteur et la pochette.</p><p style="color:var(--mut);font-size:14px">Version 22 · Icônes Lucide (licence ISC)</p></div>`;
 $('pSub').innerHTML=`<div class="subh"><button class="back" type="button" data-pv="${pView.startsWith('col:')?'cols':''}">${ic('chevron-left')}${pView.startsWith('col:')?'Collections':'Profil'}</button></div><h1 style="margin:6px 0 16px;font:700 28px/1.1 var(--font-d)">${esc(title)}</h1>${body}`;
 if(pView.startsWith('col:')){const c=cols.find(c=>c.id===pView.slice(4));
  $('colRen').onclick=()=>sheetMenu('Renommer la collection',[{input:true,value:c.name,label:'Enregistrer',fn:v=>{if((v||'').trim()){c.name=v.trim();saveSets();render()}}}]);
  $('colDel').onclick=()=>sheetMenu('Supprimer « '+c.name+' » ? Les titres restent dans votre bibliothèque.',[{label:'Supprimer',danger:true,fn:()=>{cols=cols.filter(x=>x!==c);saveSets();pView='cols';render()}}])}
}
function dayLbl(t){const d=new Date(t),n=new Date(),k=x=>x.toDateString();if(k(d)===k(n))return'Aujourd\'hui';const y=new Date(n);y.setDate(n.getDate()-1);if(k(d)===k(y))return'Hier';return d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'})}
function marksHtml(){
 const all=[];for(const m of marks)for(const b of books){const t=b.tracks.find(x=>x.key===m.key);if(t){all.push({m,b,t});break}}
 all.sort((x,y)=>cmp(titleOf(x.b),titleOf(y.b))||x.b.tracks.indexOf(x.t)-y.b.tracks.indexOf(y.t)||x.m.t-y.m.t);
 return all.length?`<div id="marks">${all.map(({m,b,t})=>`<div class="mk"><button class="tm" type="button" data-go="${esc(m.id)}"><span class="cv" style="background:${coverBg(titleOf(b))}">${imgOf(b)}</span><span><b>${fmt(m.t)}</b><small>${esc(titleOf(b))}${b.tracks.length>1?' · '+esc(t.name):''}</small></span></button><button class="x" type="button" data-del="${esc(m.id)}" aria-label="Supprimer le signet">×</button><input data-note="${esc(m.id)}" value="${esc(m.note)}" placeholder="Ajouter une note…" aria-label="Note du signet"></div>`).join('')}</div>`:'<p class="txt" style="margin-inline:0">Aucun signet pour l\'instant. Pendant l\'écoute, touchez ••• puis « Ajouter un signet ».</p>';
}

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
 if(it.type==='book')sheetMenu(t,[{label:book===b&&!a.paused?'Mettre en pause':'Écouter',bold:true,fn:()=>{if(book===b&&!a.paused){a.pause();return}openItem(k,true)}},favI,colI,covI,renI,stats(b).pc>=99?{label:'Recommencer depuis le début',fn:()=>setAll(b,false)}:{label:'Marquer comme terminé',fn:()=>setAll(b,true)},rm('de la bibliothèque',()=>removeBook(b))]);
 else if(it.type==='film')sheetMenu(t,[{label:'Regarder',bold:true,fn:()=>playEp(b,0)},{label:'Voir la fiche',fn:()=>openDetail(k)},wlI,favI,genI,colI,covI,renI,iDone(it)?{label:'Revoir depuis le début',fn:()=>setAll(b,false)}:{label:'Marquer comme vu',fn:()=>setAll(b,true)},{label:'Ranger dans Séries',fn:()=>{bm(b.id).film=false;saveMeta();det=null;render();note('« '+t+' » est maintenant dans Séries.')}},rm('le film',()=>removeBook(b))]);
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

/* ---------- Ouvrir / lancer ---------- */
function openItem(k,play){
 const it=byK(k);if(!it)return;
 if(it.type==='book'){const b=it.b;if(book===b&&curTrack&&!curTrack.file){askFile();return}openBook(b,true);if(curTrack&&curTrack.file)openSheet();return}
 if(!play){openDetail(k);return}
 if(it.type==='film')playEp(it.b,0);else{const {se,i}=showNext(it.s);playEp(se,i)}
}

/* ---------- Clics ---------- */
document.addEventListener('click',e=>{
 const T=s=>e.target.closest(s);let x;
 if(T('#sheet')||T('#as'))return;
 if((x=T('[data-m]'))){e.preventDefault();itemMenu(x.dataset.m);return}
 if((x=T('[data-wl]'))){const k=x.dataset.wl;toggleIn(watch,k,'Ajouté à votre watchlist.','Retiré de votre watchlist.');return}
 if((x=T('[data-fav]'))){const k=x.dataset.fav;toggleIn(favs,k,'Ajouté aux favoris.','Retiré des favoris.');return}
 if((x=T('[data-sea]'))){det.sea=x.dataset.sea;renderDetail();return}
 if((x=T('[data-k]'))){openItem(x.dataset.k,!!x.dataset.play);return}
 if((x=T('[data-tab]'))){showTab(x.dataset.tab);scrollTo(0,0);return}
 if((x=T('[data-lchip]'))){lChip=x.dataset.lchip;LS.set('lchip',lChip);renderLib();return}
 if((x=T('[data-dchip]'))){dChip=x.dataset.dchip;LS.set('dchip',dChip);det=null;if($('vD').hidden)showTab('D');renderDisc();$('dChips').scrollIntoView({block:'start',behavior:reduce()?'auto':'smooth'});return}
 if((x=T('[data-col]'))){pView='col:'+x.dataset.col;showTab('P');renderProfile();scrollTo(0,0);return}
 if((x=T('[data-newcol]'))){newCol(null);return}
 if((x=T('[data-pv]'))){pView=x.dataset.pv||null;if($('vP').hidden)showTab('P');renderProfile();scrollTo(0,0);return}
 if((x=T('[data-act]'))){const k=x.dataset.act;if(k==='sort')sortMenu();else if(k==='clear')sheetMenu('Retirer tous les livres et vidéos ? Vos positions, signets et collections sont gardés si vous les rajoutez.',[{label:'Tout retirer',danger:true,fn:clearAll}]);else if(k==='covers'){if(typeof lookAll==='function'){for(const b of books)if(!isV(b)&&!b.coverUrl)bm(b.id).lk=0;lookAll();note('Recherche des pochettes manquantes…')}}return}
 if((x=T('[data-go]'))){const m=marks.find(y=>y.id===x.dataset.go);if(!m)return;const b=books.find(y=>y.tracks.some(t=>t.key===m.key));if(!b)return;if(book!==b)openBook(b,false);const i=tracks.findIndex(t=>t.key===m.key);if(i===cur&&url){a.currentTime=m.t;a.play().catch(()=>{})}else load(i,true,m.t);if(curTrack&&curTrack.file)openSheet();return}
 if((x=T('[data-del]'))){marks=marks.filter(y=>y.id!==x.dataset.del);LS.set('marks',marks);queueSync(true);render();return}
});
document.addEventListener('change',e=>{const id=e.target.dataset&&e.target.dataset.note;if(!id)return;const m=marks.find(x=>x.id===id);if(m){m.note=e.target.value;LS.set('marks',marks);queueSync(true)}});
$('avatar').onclick=()=>{pView=null;showTab('P');scrollTo(0,0)};
$('q').addEventListener('input',renderHome);
$('lq').addEventListener('input',renderLib);
$('dq').addEventListener('input',renderDisc);
$('lSearchBtn').onclick=()=>{const s=$('lSearch'),open=s.hidden;s.hidden=!open;$('lSearchBtn').setAttribute('aria-expanded',open);if(open)$('lq').focus();else{$('lq').value='';renderLib()}};
document.addEventListener('click',e=>{if(e.target.closest('#dSearchBtn')){const s=$('dSearch'),open=s.hidden;s.hidden=!open;if(open){$('dq').focus();s.scrollIntoView({block:'center'})}else{$('dq').value='';renderDisc()}}});
$('lHeroBtn').onclick=()=>{const g=items().filter(x=>x.type==='book'&&iProg(x)).sort((x,y)=>iPlayed(y)-iPlayed(x))[0];if(g)openItem(g.k,true);else $('lAll').scrollIntoView({behavior:reduce()?'auto':'smooth'})};
$('sortBtn').onclick=sortMenu;
document.addEventListener('click',e=>{
 if(e.target.closest('#pPhoto')){$('pickPhoto').value='';$('pickPhoto').click()}
 if(e.target.closest('#pName'))sheetMenu('Votre prénom',[{input:true,value:prof.name||'',label:'Enregistrer',fn:v=>{prof.name=(v||'').trim().slice(0,30);saveSets();render()}}]);
});
$('pickPhoto').onchange=async()=>{const f=$('pickPhoto').files[0];if(!f)return;if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=URL.createObjectURL(f);render();try{await idb('readwrite',st=>st.put({id:'cover:__profile',file:f,book:'__profile'}));note('Photo de profil enregistrée.')}catch{note('Photo affichée, mais le navigateur n\'a pas pu la garder.')}};
(async()=>{try{const r=await idb('readonly',st=>st.get('cover:__profile'));if(r&&r.file){photoUrl=URL.createObjectURL(r.file);render()}}catch{}})();
$('demo').onclick=()=>{
 ingest([{id:'demo',auto:'Exemple : le carillon',files:[wav('Chapitre 01 - Le matin.wav',40,[523,659,784,659]),wav('Chapitre 02 - Le marché.wav',45,[440,554,659,880,659]),wav('Chapitre 03 - Le soir.wav',35,[392,494,587,494])]}]);
 openBook(books.find(b=>b.id==='demo'),false);render();probe();
 note('Exemple chargé : trois chapitres de carillon générés dans la page (non gardés). Ajoutez vos propres fichiers quand vous voulez.');
};

/* ---------- Onglets et dock ---------- */
const TABS={H:['vH','t-home','#f4f1ec'],L:['vL','t-books','#f6f3ea'],D:['vD','t-disc','#0a0a0b'],P:['vP','t-prof','#15171b']};
let tabNow='H';
function showTab(w){
 w={T:'D',M:'P',S:'H'}[w]||w;if(!TABS[w])w='H';
 const changed=w!==tabNow;tabNow=w;
 for(const [k,[v,cls]] of Object.entries(TABS)){$('tab'+k).setAttribute('aria-selected',k===w);$(v).hidden=k!==w;document.body.classList.toggle(cls,k===w)}
 $('dock').style.setProperty('--di',Object.keys(TABS).indexOf(w));
 document.querySelector('meta[name=theme-color]').setAttribute('content',TABS[w][2]);
 if(changed&&!reduce()){const v=$(TABS[w][0]);v.classList.remove('enter');void v.offsetWidth;v.classList.add('enter')}
 LS.set('tab',w);
}
for(const k of Object.keys(TABS))$('tab'+k).onclick=()=>{const was=tabNow===k;if(was){if(k==='D'&&det){det=null;renderDisc()}if(k==='P'&&pView){pView=null;renderProfile()}}showTab(k);scrollTo({top:0,behavior:was&&!reduce()?'smooth':'auto'})};

/* ---------- Lecteur ---------- */
const castOK=!!$('a').webkitShowPlaybackTargetPicker;
$('fwd').onclick=()=>skip(book&&isV(book)?30:15);$('miniFwd').onclick=()=>skip(book&&isV(book)?30:15);
document.querySelector('.grab').onclick=closeSheet;$('pMore2').onclick=()=>$('pMore').click();
/* Vidéo : un toucher = lecture/pause, deux touchers = plein écran */
{let tapT=0;$('vbox').addEventListener('click',e=>{if(e.target.closest('.fsb'))return;e.stopPropagation();if(tapT){clearTimeout(tapT);tapT=0;goFull();return}tapT=setTimeout(()=>{tapT=0;toggle()},260)},true)}
function goFull(){try{if(vEl.webkitEnterFullscreen)vEl.webkitEnterFullscreen();else if(vEl.requestFullscreen)vEl.requestFullscreen()}catch{}}
/* Les vidéos sont des fichiers gardés dans le téléphone : l'Apple TV ne peut pas les ouvrir elle-même,
   et l'envoi AirPlay fait planter Safari (essayé sur iPhone). On le bloque : la recopie de l'écran,
   elle, fonctionne, et sans ce blocage l'iPhone basculerait quand même sur l'envoi en plein écran. */
try{vEl.disableRemotePlayback=true}catch{}
$('cast').hidden=!castOK;$('cast').onclick=()=>{if(book&&isV(book))return tvHelp();try{$('a').webkitShowPlaybackTargetPicker()}catch{}};
function tvHelp(){sheetMenu('1. Glissez depuis le coin en haut à droite de l\'écran (Centre de contrôle). 2. Touchez « Recopie de l\'écran » (deux rectangles) et choisissez l\'Apple TV. 3. Revenez ici et mettez la vidéo en plein écran. Bouton absent ? Dans le Centre de contrôle, appuyez longuement sur un espace vide › Ajouter une commande › Recopie de l\'écran.',[{label:'Mettre en plein écran',bold:true,fn:goFull}])}
if(IOS)document.querySelector('.volr').hidden=true;
const fire=(id,v)=>{const s=$(id);s.value=v;s.dispatchEvent(new Event('change'))};
const spLbl=v=>String((+v).toFixed(+v*100%10?2:1)).replace('.',',')+'×';
$('spBtn').onclick=()=>sheetMenu('Vitesse de lecture',[...$('speed').options].map(o=>({label:o.textContent,check:+o.value===speed,fn:()=>{fire('speed',o.value);render()}})));
$('slBtn').onclick=()=>sheetMenu('Minuterie de sommeil',[...$('sleep').options].map(o=>({label:o.value==='ch'?(isV(book)?'Fin de l\'épisode':'Fin du chapitre'):o.textContent,check:$('sleep').value===o.value,fn:()=>{fire('sleep',o.value);if(o.value==='ch')$('sleepLeft').textContent='fin';render()}})));
$('nextCard').onclick=()=>next();
function langItem(){const R=curTrack&&isMkv(curTrack.fname)&&mkvMem.get(curTrack.key);if(!R||R.aud.length<2)return null;const b=book,now=mkvPick(R,b);
 return{label:'Langue audio…',fn:()=>sheetMenu('Langue audio',R.aud.map(x=>({label:x.label,check:x.ix===now,fn:()=>{bm(b.id).alang=x.label;saveMeta();if(x.ix!==now)load(cur,!a.paused,a.currentTime)}})))}}
$('pMore').onclick=()=>{if(!book)return;const k=isV(book)?(isFilm(book)?'b:'+book.id:showKey(book)):'b:'+book.id,it=byK(k);
 sheetMenu(it?iTitle(it):titleOf(book),[
  ...(isV(book)?[{label:'Plein écran',bold:true,fn:goFull},...($('pip').hidden?[]:[{label:'Image dans l\'image',fn:()=>$('pip').click()}]),{label:'Sous-titres…',fn:()=>$('subBtn').click()},{label:'Regarder sur la TV…',fn:tvHelp}]:[{label:'Ajouter un signet ici',bold:true,fn:addMark}]),
  ...(it?[{label:favs.has(k)?'Retirer des favoris':'Ajouter aux favoris',fn:()=>toggleIn(favs,k,'Ajouté aux favoris.','Retiré des favoris.')},{label:'Ajouter à une collection…',fn:()=>colMenu(k)}]:[]),
  ...(isV(book)&&it?[{label:watch.has(k)?'Retirer de ma watchlist':'Ajouter à ma watchlist',fn:()=>toggleIn(watch,k,'Ajouté à votre watchlist.','Retiré de votre watchlist.')},{label:'Voir la fiche',fn:()=>{closeSheet();openDetail(k,book.id)}}]:[]),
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
 const has=!!book;
 $('mini').hidden=!has;document.body.classList.toggle('hasmini',has);
 for(const id of['prev','back','play','fwd','next','miniPlay','miniFwd'])$(id).disabled=!has;
 const tt=has?titleOf(book):'';
 let sub='';
 if(has&&cur>=0){
  if(isV(book))sub=isFilm(book)&&tracks.length===1?'Film':(seasonNo(book)?'Saison '+seasonNo(book)+' · ':'')+curTrack.name;
  else{const au=book.artist?book.artist.split(',')[0]:'';sub=tracks.length>1?curTrack.name+(au?' · '+au:''):(au||'Livre audio')}
 }
 const st=has&&isV(book)&&!isFilm(book)?showTitle(book):tt;
 $('pTitle').textContent=has&&isV(book)&&!isFilm(book)&&curTrack?epTitle(curTrack):st;
 if(has&&isV(book)&&!isFilm(book)&&curTrack)sub=showTitle(book)+(seasonNo(book)?' · Saison '+seasonNo(book):'')+' · Épisode '+epNum(curTrack,cur);$('chap').textContent=sub;$('miniTitle').textContent=st;$('miniSub').textContent=sub;
 $('chapBtn').hidden=!(has&&tracks.length>1);$('subBtn').hidden=!(has&&isV(book));
 $('spBtn').textContent=has&&isV(book)?String(speed).replace('.',',')+'x':spLbl(speed);
 {const v=has&&isV(book);$('fwd').querySelector('.n15').textContent=v?'30':'15';$('fwd').setAttribute('aria-label','Avancer de '+(v?30:15)+' secondes');$('miniFwd').setAttribute('aria-label','Avancer de '+(v?30:15)+' secondes');$('vbg').style.backgroundImage=v&&book.coverUrl?'url("'+book.coverUrl+'")':'none'}$('slBtn').setAttribute('aria-pressed',$('sleep').value!=='0');
 const nx=has&&cur>=0&&cur<tracks.length-1?tracks[cur+1]:null;$('nextCard').hidden=!nx;
 if(nx){$('nextLbl').textContent=isV(book)?'Épisode suivant':'Prochaine lecture';const d=nx.dur||pos[nx.key]?.d||0;$('nextSub').textContent=nx.name+(d?' · '+Math.max(1,Math.round(d/60))+' min':'');$('nextCover').innerHTML=imgOf(book);$('nextCover').style.background=coverBg(tt)}
 $('tracks').innerHTML=tracks.map((t,i)=>{
  const p=pos[t.key],d=t.dur||p?.d||0,t2=i===cur?((url&&a.currentTime)||p?.t||0):(p?.t||0),done=d&&t2>=d-2;
  return `<li class="row${i===cur?' on':''}${done&&i!==cur?' done':''}" data-i="${i}"><span class="n">${isV(book)?epNum(t,i):i+1}</span><span class="t" title="${esc(t.fname)}">${esc(t.name)}</span><span class="d">${done&&i!==cur?(isV(book)?'Vu':'Écouté'):d?fmt(d):'…'}</span><button class="x" type="button" data-rm="${i}" aria-label="Retirer ${esc(t.name)}">×</button><div class="bar"><i style="width:${d?Math.min(100,t2/d*100):0}%"></i></div></li>`}).join('');
 renderHome();renderLib();renderDisc();renderProfile();
 $('sheet').classList.toggle('paused',a.paused);
 tick();
}
