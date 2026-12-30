/* Login e salvataggio: offre all'app le stesse funzioni che aveva dentro Claude. */
(()=>{
const sb=supabase.createClient(CFG.url,CFG.key,{auth:{storageKey:'clm.auth'}}),$=i=>document.getElementById(i);
const HERE=location.origin+location.pathname;let uid=null,enter;const ready=new Promise(r=>enter=r);
const err=x=>{const c=x?.code||'',m=x?.message||'';return c==='invalid_credentials'?'Email o password non corrette.':c==='email_not_confirmed'?'Prima apri il link di conferma che hai ricevuto per email.':c==='weak_password'?'Password troppo debole: usane una più lunga.':/rate_limit/.test(c)?'Troppi tentativi. Aspetta qualche minuto.':/registrazioni chiuse|saving new user/i.test(m)?'Esiste già un accesso per questo diario. Usa Accedi.':/fetch|network|load failed/i.test(m)?'Non c\'è connessione. Riprova.':'Non è riuscito. Riprova.'};
const box=document.createElement('div');box.id='login';box.hidden=true;document.body.append(box);
function form(mode,msg=''){const T={in:['Accedi','Accedi'],up:['Crea il tuo accesso','Crea accesso'],reset:['Password dimenticata','Mandami il link'],nuova:['Scegli una nuova password','Salva la password']}[mode];box.hidden=false;
  box.innerHTML=`<form class="stack"><h1>Diario di arrampicata</h1><h2>${T[0]}</h2>${mode==='nuova'?'':'<label>Email<input id="l-m" type="email" autocomplete="username" required></label>'}${mode==='reset'?'':`<label>Password${mode==='in'?'':' (almeno 10 caratteri)'}<input id="l-p" type="password" autocomplete="${mode==='in'?'current':'new'}-password" ${mode==='in'?'':'minlength="10"'} required></label>`}<p id="l-e" role="status"></p><button class="go wide">${T[1]}</button>${mode==='in'?'<button type="button" class="wide" data-m="up">È la prima volta: crea l\'accesso</button><button type="button" class="wide" data-m="reset">Password dimenticata</button>':mode==='nuova'?'':'<button type="button" class="wide" data-m="in">Torna ad Accedi</button>'}</form>`;
  $('l-e').textContent=msg;
  box.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>form(b.dataset.m));
  box.querySelector('form').onsubmit=async ev=>{ev.preventDefault();const b=box.querySelector('.go'),email=$('l-m')?.value.trim(),password=$('l-p')?.value;b.disabled=true;$('l-e').textContent='Un momento';let r;
    try{
      if(mode==='in')r=await sb.auth.signInWithPassword({email,password});
      if(mode==='up')r=await sb.auth.signUp({email,password,options:{emailRedirectTo:HERE}});
      if(mode==='reset')r=await sb.auth.resetPasswordForEmail(email,{redirectTo:HERE});
      if(mode==='nuova')r=await sb.auth.updateUser({password});
    }catch(x){r={error:x}}
    if(r.error){b.disabled=false;$('l-e').textContent=err(r.error);return}
    if(mode==='reset')return form('in','Se l\'email è giusta, trovi il link nella tua posta.');
    if(mode==='up'&&!r.data.session)return form('in','Ti ho mandato un\'email: apri il link di conferma, poi accedi qui.');
    const s=r.data.session||(await sb.auth.getSession()).data.session;if(s)go(s);else form('in')}}
let recovery=/type=recovery/.test(location.hash);
function go(s){if(!s)return;if(uid&&uid!==s.user.id){location.reload();return}uid=s.user.id;box.hidden=true;box.innerHTML='';enter()}
sb.auth.onAuthStateChange((ev,s)=>{if(ev==='PASSWORD_RECOVERY'){recovery=true;form('nuova')}else if(ev==='SIGNED_OUT'&&uid)location.reload()});
sb.auth.getSession().then(({data})=>{if(recovery)return;data.session?go(data.session):form('in')},()=>form('in'));

const bad=()=>{throw{code:'unavailable'}};let ver=0;const refreshers=[];
const cache={get:c=>{try{return JSON.parse(localStorage.getItem('clm.c.'+uid+'.'+c))}catch{return null}},set:(c,v)=>{try{localStorage.setItem('clm.c.'+uid+'.'+c,JSON.stringify(v))}catch{}}};
const write=async(path,patch)=>{ver++;const{error}=await sb.rpc('merge_doc',{p_path:path,p_patch:patch}).then(r=>r,()=>({error:1}));ver++;if(error)bad()};
const db={
  doc:p=>({get:async()=>{const{data,error}=await sb.from('docs').select('data').eq('path',p).maybeSingle().then(r=>r,()=>({error:1}));if(error)bad();return{exists:!!data,data:()=>data?.data,metadata:{fromCache:false}}},set:d=>write(p,d),update:d=>write(p,d)}),
  collection:c=>({onSnapshot(f,fail){let first=true,busy=false;const send=(rows,fromCache)=>f({docs:rows.map(r=>({id:r.path.slice(c.length+1),data:()=>r.data})),metadata:{fromCache}});
    const old=cache.get(c);if(old)send(old,true);
    const load=async()=>{if(busy)return;busy=true;try{for(let n=0;n<4;n++){const v=ver,rows=[];let e=null;for(let a=0;;a+=1000){const r=await sb.from('docs').select('path,data').like('path',c+'/%').order('path').range(a,a+999).then(r=>r,x=>({error:x}));if(r.error){e=r.error;break}rows.push(...r.data);if(r.data.length<1000)break}
        if(e){if(first)setTimeout(load,15000);break}
        if(v!==ver)continue;first=false;cache.set(c,rows);send(rows,false);break}}finally{busy=false}};
    refreshers.push(load);load();return()=>{}}})};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&uid)refreshers.forEach(f=>f())});addEventListener('online',()=>refreshers.forEach(f=>f()));
const B=()=>sb.storage.from('videos');
const assets={
  upload:async(blob,{type})=>{const id=uid+'/'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)+(/mp4/.test(type)?'.mp4':'.webm');const{error}=await B().upload(id,blob,{contentType:type});if(error)throw{code:/exceeded|too large/i.test(error.message||'')?'too_large':'store_unavailable'};return{id,sizeBytes:blob.size}},
  delete:async id=>{const{error}=await B().remove([id]);if(error)bad();return{deleted:true}},
  url:async id=>{const{data,error}=await B().createSignedUrl(id,3600);if(error)bad();return data.signedUrl}};
const downloads={save:async({filename,data})=>{const f=new File([data],filename,{type:data.type});if(navigator.canShare?.({files:[f]})&&/iPhone|iPad|Android/.test(navigator.userAgent)){try{await navigator.share({files:[f]})}catch(x){if(x.name!=='AbortError')throw x}return}const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}};
window.CLOUD={url:assets.url,out:async b=>{let q=[];try{q=JSON.parse(localStorage.getItem('clm.queue'))||[]}catch{}if(q.length&&!b.dataset.ok){b.dataset.ok=1;b.textContent='Ci sono modifiche non ancora salvate online. Tocca di nuovo per uscire e perderle';return}
  await sb.auth.signOut({scope:'local'}).catch(()=>{});Object.keys(localStorage).filter(k=>k.startsWith('clm.')).forEach(k=>localStorage.removeItem(k));location.reload()}};
window.claude={use:async n=>{await ready;return{db,assets,downloads}[n]||null}};
})();
