/* Garde l'application disponible hors connexion. Ne touche qu'aux fichiers de l'application :
   les livres audio et les pochettes (adresses blob:) ne passent jamais par ici. */
const V='noria-v21';
const SHELL=['./','./index.html','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png','./css/noria.css','./css/livres.css','./css/decouvrir.css','./css/profil.css','./css/lecteur.css','./js/icones.js','./js/moteur.js','./js/art.js','./js/interface.js','./js/demarrage.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||r.headers.has('range'))return;
  let u;try{u=new URL(r.url)}catch{return}
  if(u.protocol!=='https:'&&u.protocol!=='http:')return;
  if(u.origin===location.origin){
    const scope=new URL(self.registration.scope);
    const path=u.pathname.slice(scope.pathname.length);
    if(r.mode!=='navigate'&&!['','index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','icon-512-maskable.png'].includes(path))return;
    /* Réseau d'abord (pour recevoir les mises à jour), sinon la copie gardée */
    e.respondWith(fetch(r.mode==='navigate'?new Request(r.url,{cache:'no-cache',credentials:'same-origin'}):new Request(r,{cache:'no-cache'})).then(res=>{if(res.ok){const c=res.clone();caches.open(V).then(x=>x.put(r,c)).catch(()=>{})}return res}).catch(()=>caches.match(r).then(m=>m||caches.match('./index.html'))));
  }else if(u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com'){
    e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{const c=res.clone();caches.open(V).then(x=>x.put(r,c)).catch(()=>{});return res})));
  }
});
