/* NORiA — illustrations dessinées dans la page (aucune image téléchargée)
   landscape() : paysage naturel en couches pour l'univers Bibliothèque.
   cinema()    : décor sombre et lumineux pour l'univers Découvrir. */
function rng(seed){let h=2166136261;for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h=Math.imul(h^(h>>>15),2246822507);h=Math.imul(h^(h>>>13),3266489909);return((h^=h>>>16)>>>0)/4294967296}}
function ridge(r,base,amp,n,rough){
 const pts=[];for(let i=0;i<=n;i++){const x=i/n*400;let y=base-amp*(.5+.5*Math.sin(i*1.7+r()*6))*(.55+r()*.45);if(rough)y+=(r()-.5)*rough;pts.push([x,y])}
 let d=`M0 300L0 ${pts[0][1].toFixed(1)}`;
 for(let i=1;i<pts.length;i++){const [x0,y0]=pts[i-1],[x1,y1]=pts[i],cx=(x0+x1)/2;d+=`Q${x0.toFixed(1)} ${y0.toFixed(1)} ${cx.toFixed(1)} ${((y0+y1)/2).toFixed(1)}`}
 return {d:d+`L400 ${pts[n][1].toFixed(1)}L400 300Z`,pts};
}
function yAt(pts,x){const i=Math.min(pts.length-2,Math.floor(x/400*(pts.length-1))),[x0,y0]=pts[i],[x1,y1]=pts[i+1];return y0+(y1-y0)*((x-x0)/(x1-x0||1))}
function pines(r,pts,count,h0,h1,fill,lift=0){
 let s='';for(let k=0;k<count;k++){const x=r()*410-5,y=yAt(pts,Math.max(0,Math.min(400,x)))+lift+r()*4,h=h0+r()*(h1-h0),w=h*.34;
  s+=`<path d="M${x.toFixed(1)} ${(y-h).toFixed(1)}L${(x+w/2).toFixed(1)} ${y.toFixed(1)}L${(x-w/2).toFixed(1)} ${y.toFixed(1)}Z"/>`}
 return `<g fill="${fill}">${s}</g>`;
}
function landscape(seed='noria',mood='day'){
 const r=rng(seed),id='l'+Math.floor(r()*1e9).toString(36);
 const P=mood==='dusk'?{s0:'#f3d9a4',s1:'#d9dcb0',sun:'#fbe6a2',m0:'#b9bf98',m1:'#93a27a',h:'#62794f',t:'#4a6340',f:'#2b4430',f2:'#1f3524'}
  :{s0:'#efe7c8',s1:'#cfdcb8',sun:'#f7eab0',m0:'#b8c7a2',m1:'#8ea57b',h:'#5f7b50',t:'#4a6742',f:'#2d4a33',f2:'#203826'};
 const m0=ridge(r,150,70,7,0),m1=ridge(r,185,60,9,6),h=ridge(r,222,34,8,4),f=ridge(r,262,26,10,6);
 const sx=230+r()*120,sy=70+r()*30;
 return `<svg class="land" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>
<linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.s0}"/><stop offset="1" stop-color="${P.s1}"/></linearGradient>
<radialGradient id="${id}g"><stop offset="0" stop-color="${P.sun}" stop-opacity=".95"/><stop offset=".35" stop-color="${P.sun}" stop-opacity=".45"/><stop offset="1" stop-color="${P.sun}" stop-opacity="0"/></radialGradient>
<linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".6" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
<rect width="400" height="300" fill="url(#${id}s)"/><circle cx="${sx}" cy="${sy}" r="90" fill="url(#${id}g)"/><circle cx="${sx}" cy="${sy}" r="20" fill="${P.sun}"/>
<path d="${m0.d}" fill="${P.m0}"/><rect y="120" width="400" height="70" fill="url(#${id}m)"/>
<path d="${m1.d}" fill="${P.m1}"/>${pines(r,m1.pts,26,8,16,P.m1,2)}
<rect y="165" width="400" height="60" fill="url(#${id}m)" opacity=".7"/>
<path d="${h.d}" fill="${P.h}"/>${pines(r,h.pts,34,14,30,P.t,3)}
<path d="${f.d}" fill="${P.f}"/>${pines(r,f.pts,22,34,64,P.f2,6)}
<path d="M0 300V286C60 278 120 292 200 284S330 276 400 288V300Z" fill="${P.f2}"/></svg>`;
}
function cinema(seed='noria'){
 const r=rng(seed),id='c'+Math.floor(r()*1e9).toString(36),cx=240+r()*80;
 return `<svg viewBox="0 0 400 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>
<radialGradient id="${id}a" cx="${cx/400}" cy=".32" r=".7"><stop offset="0" stop-color="#ff4b4e" stop-opacity=".9"/><stop offset=".25" stop-color="#a3161f" stop-opacity=".85"/><stop offset=".6" stop-color="#3a0910"/><stop offset="1" stop-color="#0a0a0b"/></radialGradient>
<linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0a0a0b"/></linearGradient></defs>
<rect width="400" height="520" fill="url(#${id}a)"/>
<g stroke="#ff8a8c" stroke-opacity=".08">${Array.from({length:14},(_,i)=>`<line x1="${cx}" y1="166" x2="${i*32-20}" y2="520"/>`).join('')}</g>
<path d="M0 360C90 340 150 372 220 352S340 330 400 346V520H0Z" fill="#120708"/>
<path d="M0 400C100 384 180 410 260 392S360 380 400 388V520H0Z" fill="#0b0506"/>
<rect width="400" height="520" fill="url(#${id}b)"/></svg>`;
}
