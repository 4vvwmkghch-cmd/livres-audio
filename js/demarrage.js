/* NORiA — démarrage : recharger la bibliothèque gardée sur l'appareil */
/* Écran de lancement NORiA (une fois par ouverture) */
{const sp=$('splash');if(sessionStorage.getItem('noria-sp')||reduce()){sp.remove()}else{sessionStorage.setItem('noria-sp','1');setTimeout(()=>{sp.classList.add('out');setTimeout(()=>sp.remove(),700)},1100)}}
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