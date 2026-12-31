/* Sceglie la lingua e carica i testi giusti. La scelta resta su questo dispositivo. */
(()=>{const K='diario.lang',get=k=>{try{return localStorage.getItem(k)}catch{return null}};
const l=get(K)||(get('clm.uid')||/^it/i.test(navigator.language)?'it':'en');
window.LANG=v=>{if(!v)return l;try{localStorage.setItem(K,v)}catch{}location.reload()};
if(l==='en'){document.documentElement.lang='en';document.title='Climbing diary';const q=s=>document.querySelector(s);q('#main h1').textContent='Climbing diary';q('#main p').textContent='Opening your diary…';q('nav').setAttribute('aria-label','Sections');q('#sheet').setAttribute('aria-label','Panel');q('meta[name=apple-mobile-web-app-title]').content='Diary'}
for(const f of ['cloud','app']){const s=document.createElement('script');s.async=false;s.src=f+(l==='en'?'.en':'')+'.js';document.body.append(s)}})();
