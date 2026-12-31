/* Accesso, account e salvataggio. Le regole di sicurezza vere stanno nel database: qui c'e' solo l'interfaccia. */
(()=>{
if(window.top!==window.self){document.documentElement.innerHTML='';return}
const sb=supabase.createClient(CFG.url,CFG.key,{auth:{storageKey:'clm.auth'}}),$=i=>document.getElementById(i),h=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const HERE=location.origin+location.pathname,A=sb.auth;let uid=null,enter,me=null;const ready=new Promise(r=>enter=r);
const LS={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
const wipe=auth=>Object.keys(localStorage).filter(k=>k.startsWith('clm.')&&(auth||!k.startsWith('clm.auth'))).forEach(k=>localStorage.removeItem(k));
const MSG={invalid_credentials:'Email o password non corrette.',email_not_confirmed:'Prima apri il link di conferma che hai ricevuto per email.',weak_password:'Password troppo debole: scegline una più lunga.',same_password:'La nuova password deve essere diversa da quella attuale.',mfa_verification_failed:'Codice non valido. Usa quello che vedi adesso nell\'app dei codici.',mfa_challenge_expired:'Codice scaduto. Usa quello nuovo.'};
const err=x=>MSG[x?.code]||(/rate_limit/.test(x?.code||'')?'Troppi tentativi. Aspetta qualche minuto.':/fetch|network|load failed/i.test(x?.message||'')?'Non c\'è connessione. Riprova.':/duplicate|unique/i.test(x?.message||'')?'Questo nome è già in uso.':/nome non valido/.test(x?.message||'')?'Nome non valido: da 3 a 20 caratteri, solo lettere, numeri e _.':/reinserire/.test(x?.message||'')?'Inserisci di nuovo la password e riprova.':'Non è riuscito. Riprova.');
const run=async p=>{let r;try{r=await p}catch(x){r={error:x}}if(r?.error)throw r.error;return r?.data};
const box=document.createElement('div');box.id='login';box.hidden=true;document.body.append(box);
/* una schermata: campi, pulsante principale, pulsanti secondari */
const inp={email:'type="email" autocomplete="username"',pass:'type="password" autocomplete="current-password"',newpass:'type="password" autocomplete="new-password" minlength="12"',nome:'autocomplete="nickname" autocapitalize="none" autocorrect="off" pattern="[A-Za-z0-9_]{3,20}" title="Da 3 a 20 caratteri: lettere, numeri e _"',invito:'autocomplete="off" autocapitalize="none" autocorrect="off"',code:'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" title="6 cifre"'};
function page({t,text='',f=[],go,act,alt=[],msg='',danger}){box.hidden=false;box.scrollTop=0;
  box.innerHTML=`<form class="stack"><h1>Diario di arrampicata</h1><h2>${t}</h2>${text}${f.map(([k,l])=>`<label>${l}<input id="l-${k}" ${inp[k]} required></label>`).join('')}<p id="l-e" role="status"></p>${go?`<button class="go wide">${go}</button>`:''}${alt.map((a,i)=>`<button type="button" class="wide" data-i="${i}">${a[0]}</button>`).join('')}</form>`;
  $('l-e').textContent=msg;const lock=v=>box.querySelectorAll('button').forEach(b=>b.disabled=v),say=m=>{if($('l-e'))$('l-e').textContent=m};
  const doit=async fn=>{lock(true);say('Un momento');try{await fn()}catch(x){lock(false);say(typeof x==='string'?x:err(x))}};
  box.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{const a=alt[b.dataset.i];if(a[2]&&!b.dataset.ok){b.dataset.ok=1;b.textContent=a[2];return}doit(async()=>{await a[1]();lock(false);if($('l-e')?.textContent==='Un momento')say('')})});
  box.querySelector('form').onsubmit=ev=>{ev.preventDefault();const v={};f.forEach(([k])=>v[k]=k==='pass'||k==='newpass'?$('l-'+k).value:$('l-'+k).value.trim());doit(()=>act(v))}}
const login=(msg='')=>page({t:'Accedi',f:[['email','Email'],['pass','Password']],go:'Accedi',msg,act:async v=>{const d=await run(A.signInWithPassword({email:v.email,password:v.pass}));await step(d.session)},alt:[['Ho un codice di invito',()=>signup()],['Password dimenticata',()=>forgot()],['English',()=>LANG('en')]]});
const signup=(msg='')=>page({t:'Crea il tuo accesso',text:'<p>Si entra solo con un codice di invito. L\'email serve per accedere e recuperare la password: le altre persone non la vedono.</p>',f:[['invito','Codice di invito'],['nome','Nome utente'],['email','Email'],['newpass','Password (almeno 12 caratteri)']],go:'Crea accesso',msg,act:async v=>{
  const c=await run(sb.rpc('controlla_invito',{p_invito:v.invito,p_nome:v.nome}));if(c!=='ok')throw{invito:'Il codice di invito non è valido, è scaduto o è già stato usato.',nome:'Nome non valido: da 3 a 20 caratteri, solo lettere, numeri e _.',occupato:'Questo nome è già in uso.'}[c];
  const d=await run(A.signUp({email:v.email,password:v.newpass,options:{emailRedirectTo:HERE,data:{invito:v.invito,nome:v.nome.toLowerCase()}}}));
  if(d.session)await step(d.session);else login('Ti ho mandato un\'email: apri il link di conferma, poi accedi qui.')},alt:[['Torna ad Accedi',()=>login()]]});
const forgot=()=>page({t:'Password dimenticata',f:[['email','Email']],go:'Mandami il link',act:async v=>{await run(A.resetPasswordForEmail(v.email,{redirectTo:HERE}));login('Se l\'email è giusta, trovi il link nella tua posta.')},alt:[['Torna ad Accedi',()=>login()]]});
const totp=async()=>(await run(A.mfa.listFactors())).totp.find(f=>f.status==='verified');
const verify=async(factorId,code)=>run(A.mfa.challengeAndVerify({factorId,code:code.replace(/\s/g,'')}));
const need2=async()=>{const d=await run(A.mfa.getAuthenticatorAssuranceLevel());return d.nextLevel==='aal2'&&d.currentLevel!=='aal2'};
const ask2=then=>page({t:'Codice a due fattori',text:'<p>Apri la tua app dei codici e scrivi le 6 cifre.</p>',f:[['code','Codice']],go:'Continua',act:async v=>{const f=await totp();if(!f)throw'Non trovo il codice a due fattori di questo account.';await verify(f.id,v.code);await then()},alt:[['Esci',()=>out()]]});
async function step(s){if(await need2())return ask2(async()=>recovery?nuova():go(s));if(recovery)return nuova();go(s)}
const nuova=()=>page({t:'Scegli una nuova password',f:[['newpass','Nuova password (almeno 12 caratteri)']],go:'Salva la password',act:async v=>{await run(A.updateUser({password:v.newpass}));await A.signOut({scope:'others'}).catch(()=>{});recovery=false;history.replaceState(null,'',HERE);go((await A.getSession()).data.session)}});
let recovery=/type=recovery/.test(location.hash);
function go(s){if(!s)return login();if(uid===s.user.id){box.hidden=true;box.innerHTML='';return}
  if(uid)return location.reload();const last=LS.get('clm.uid');if(last&&last!==s.user.id){wipe(false);LS.set('clm.uid',s.user.id);return location.reload()}
  if(!last){const dirty=LS.get('clm.queue')||LS.get('clm.draft');if(dirty){wipe(false);LS.set('clm.uid',s.user.id);return location.reload()}LS.set('clm.uid',s.user.id)}
  uid=s.user.id;box.hidden=true;box.innerHTML='';enter();who()}
const who=async()=>{const d=await run(sb.from('profili').select('nome,gestisce,sospeso').eq('id',uid).maybeSingle()).catch(()=>undefined);if(d===undefined)return me;if(!d){await A.signOut({scope:'local'}).catch(()=>{});wipe(true);location.reload();return}me=d;if(d.sospeso&&box.hidden)account('',true);return d};
A.onAuthStateChange((ev,s)=>{if(ev==='PASSWORD_RECOVERY'){recovery=true;setTimeout(()=>step(s).catch(()=>login()),0)}else if(ev==='SIGNED_OUT'&&uid)location.reload()});
A.getSession().then(({data})=>{if(recovery&&!data.session)return login('Il link è scaduto. Chiedine un altro.');data.session?step(data.session).catch(()=>go(data.session)):login()},()=>login());

/* ---- account e privacy ---- */
const out=async()=>{await A.signOut({scope:'local'}).catch(()=>{});wipe(true);location.reload()};
const back=['Torna al tuo account',()=>account()];
const pending=()=>{try{return(JSON.parse(LS.get('clm.queue'))||[]).length}catch{return 0}};
const re=async pass=>{const{data}=await A.getUser();await run(A.signInWithPassword({email:data.user.email,password:pass}))};
const recheck=async(pass,then)=>{await re(pass);if(await need2())return ask2(then);await then()};
async function account(msg='',fresh){if(!fresh)me=await who()||me;if(!me)return page({t:'Il tuo account',text:'<p>Serve la connessione per aprire questa parte.</p>',alt:[['Torna al diario',()=>{box.hidden=true}]]});
  const f=await totp().catch(()=>null);
  if(me.sospeso)return page({t:'Accesso revocato',msg,text:'<p>Non puoi più registrare allenamenti. I dati restano tuoi: puoi scaricarli o cancellarli.</p>',alt:[['Scarica i miei dati',exportData],['Cancella account e dati',()=>del()],['Esci',out]]});
  page({t:h(me.nome),msg,text:`<p>I tuoi allenamenti e i tuoi video li vedi solo tu dentro l'app. Codice a due fattori: <b>${f?'attivo':'non attivo'}</b>.</p>`,alt:[
    ['Torna al diario',()=>{box.hidden=true}],...(me.gestisce?[['Persone e inviti',()=>people()]]:[]),
    f?['Togli il codice a due fattori',()=>off2(f)]:['Attiva il codice a due fattori',()=>on2()],
    ['Cambia password',()=>chpass()],['Cambia nome utente',()=>page({t:'Cambia nome utente',f:[['nome','Nuovo nome']],go:'Salva',act:async v=>{await run(sb.rpc('cambia_nome',{p_nome:v.nome}));await account('Nome cambiato.')},alt:[back]})],
    ['Scarica i miei dati',exportData],['Carica una copia dei dati',()=>importData()],
    ['Esci da tutti i dispositivi',async()=>{await run(A.signOut({scope:'global'}));wipe(true);location.reload()},'Tocca di nuovo per uscire ovunque'],
    ['Esci da questo telefono',out,pending()?'Ci sono modifiche non ancora salvate online: tocca di nuovo per uscire e perderle':'Tocca di nuovo per uscire'],
    ['Cancella account e dati',()=>del()]]})}
async function on2(){for(const f of(await run(A.mfa.listFactors())).all)if(f.status!=='verified')await A.mfa.unenroll({factorId:f.id});
  const d=await run(A.mfa.enroll({factorType:'totp',friendlyName:'Diario '+Date.now().toString(36),issuer:'Diario di arrampicata'}));
  page({t:'Attiva il codice a due fattori',text:`<p>1. Apri un'app per i codici: su iPhone va bene Password, oppure Google Authenticator.</p><p>2. Se sei su un altro schermo inquadra il disegno. Se sei sullo stesso telefono copia la chiave.</p><img id="l-qr" alt="Codice QR per l'app dei codici" width="180" height="180" style="background:#fff;padding:8px;border-radius:10px"><p style="word-break:break-all"><b id="l-k"></b></p><p>3. Conserva la chiave in un posto sicuro: se perdi il telefono serve per rientrare.</p>`,f:[['code','Le 6 cifre che vedi ora']],go:'Attiva',act:async v=>{await verify(d.id,v.code);await account('Codice a due fattori attivo.')},alt:[['Copia la chiave',async()=>{await navigator.clipboard.writeText(d.totp.secret);$('l-e').textContent='Chiave copiata.'}],back]});
  $('l-qr').src=d.totp.qr_code;$('l-k').textContent=d.totp.secret}
const off2=f=>page({t:'Togli il codice a due fattori',text:`<p>Dopo basterà la password per entrare.${me.gestisce?' Senza codice non puoi gestire persone e inviti.':''}</p>`,f:[['code','Codice']],go:'Togli',act:async v=>{await verify(f.id,v.code);await run(A.mfa.unenroll({factorId:f.id}));await A.refreshSession();await account('Codice a due fattori tolto.')},alt:[back]});
const chpass=()=>page({t:'Cambia password',f:[['pass','Password attuale'],['newpass','Nuova password (almeno 12 caratteri)']],go:'Cambia',act:async v=>recheck(v.pass,async()=>{await run(A.updateUser({password:v.newpass}));await A.signOut({scope:'others'}).catch(()=>{});await account('Password cambiata. Gli altri dispositivi sono usciti.')}),alt:[back]});
async function people(msg=''){if(!await totp())return page({t:'Persone e inviti',text:'<p>Per gestire gli accessi serve prima il codice a due fattori: così chi ruba la password non può invitare nessuno.</p>',alt:[['Attiva il codice a due fattori',()=>on2()],back]});
  const d=await run(sb.rpc('elenco_persone'));page({t:'Persone e inviti',msg,text:`<p>Vedi solo i nomi, non i dati delle persone. Inviti aperti: ${+d.inviti}.</p>`,alt:[
    ['Crea un invito',async()=>{const c=await run(sb.rpc('crea_invito'));page({t:'Nuovo invito',text:`<p>Mandalo a una sola persona. Vale 7 giorni e una volta sola. Non lo potrai rivedere.</p><p style="word-break:break-all"><b>${h(c)}</b></p>`,alt:[['Copia il codice',async()=>{await navigator.clipboard.writeText(c);$('l-e').textContent='Codice copiato.'}],['Fatto',()=>people()]]})}],
    ...(+d.inviti?[['Annulla gli inviti aperti',async()=>{await run(sb.rpc('annulla_inviti'));await people('Inviti annullati.')},'Tocca di nuovo per annullarli']]:[]),
    ...d.persone.filter(p=>p.id!==uid).map(p=>[(p.sospeso?'Riattiva ':'Revoca accesso a ')+h(p.nome),async()=>{await run(sb.rpc('sospendi',{p_id:p.id,p_sospeso:!p.sospeso}));await people(p.sospeso?'Accesso riattivato.':'Accesso revocato.')},'Tocca di nuovo per confermare']),back]})}
const rowsAll=async()=>{const o=[];for(let a=0;;a+=1000){const d=await run(sb.from('docs').select('path,data').order('path').range(a,a+999));o.push(...d);if(d.length<1000)return o}};
async function exportData(){const o={app:'diario-arrampicata',versione:1,creato:new Date().toISOString(),docs:Object.fromEntries((await rowsAll()).map(r=>[r.path,r.data]))};await downloads.save({filename:'diario-arrampicata.json',data:new Blob([JSON.stringify(o,null,1)],{type:'application/json'})});if($('l-e'))$('l-e').textContent='Dati scaricati. I video si scaricano uno per uno dal diario.'}
const importData=()=>{page({t:'Carica una copia dei dati',text:'<p>Scegli il file della copia. Le giornate che esistono già non vengono toccate.</p><label>File<input type="file" id="l-f" accept=".json,application/json" required></label>',go:'Carica',act:async()=>{const f=$('l-f').files[0];let o;try{o=JSON.parse(await f.text())}catch{throw'Questo file non è una copia del diario.'}
  if(o?.app!=='diario-arrampicata'||!o.docs)throw'Questo file non è una copia del diario.';const have=new Set((await rowsAll()).map(r=>r.path));let n=0,skip=0;
  for(const[k,v]of Object.entries(o.docs)){if(!/^(days|settings)\/[A-Za-z0-9_-]{1,40}$/.test(k)||!v||typeof v!=='object'||Array.isArray(v))continue;if(have.has(k)){skip++;continue}await run(sb.rpc('merge_doc',{p_path:k,p_patch:v}));n++;$('l-e').textContent='Caricate '+n}
  refreshers.forEach(r=>r());await account(`Caricate ${n} voci${skip?', '+skip+' c\'erano già e sono rimaste come prima':''}.`)},alt:[back]})};
const del=()=>page({t:'Cancella account e dati',text:'<p><b>Cancella per sempre allenamenti, video e accesso.</b> Non si può annullare. Se vuoi una copia, scaricala prima.</p>',f:[['pass','Password']],go:'Cancella tutto',act:v=>recheck(v.pass,async()=>{
  for(;;){const l=await run(B().list(uid,{limit:100}));if(!l.length)break;const gone=await run(B().remove(l.map(x=>uid+'/'+x.name)));if(!gone?.length)throw'Non riesco a cancellare i video. Riprova.'}
  await run(sb.rpc('elimina_utenza'));uid=null;await A.signOut({scope:'local'}).catch(()=>{});wipe(true);login('Account e dati cancellati.')}),alt:[['Scarica prima i miei dati',exportData],back]});

/* ---- salvataggio ---- */
const bad=()=>{throw{code:'unavailable'}};let ver=0;const refreshers=[];
const cache={get:c=>{try{return JSON.parse(LS.get('clm.c.'+uid+'.'+c))}catch{return null}},set:(c,v)=>LS.set('clm.c.'+uid+'.'+c,JSON.stringify(v))};
const write=async(path,patch)=>{ver++;try{await run(sb.rpc('merge_doc',{p_path:path,p_patch:patch}))}catch{bad()}finally{ver++}};
const db={
  doc:p=>({get:async()=>{let d;try{d=await run(sb.from('docs').select('data').eq('path',p).maybeSingle())}catch{bad()}return{exists:!!d,data:()=>d?.data,metadata:{fromCache:false}}},set:d=>write(p,d),update:d=>write(p,d)}),
  collection:c=>({onSnapshot(f){let first=true,busy=false;const send=(rows,fromCache)=>f({docs:rows.map(r=>({id:r.path.slice(c.length+1),data:()=>r.data})),metadata:{fromCache}});
    const old=cache.get(c);if(old)send(old,true);
    const load=async()=>{if(busy)return;busy=true;try{for(let n=0;n<4;n++){const v=ver,rows=[];for(let a=0;;a+=1000){const d=await run(sb.from('docs').select('path,data').like('path',c+'/%').order('path').range(a,a+999));rows.push(...d);if(d.length<1000)break}
        if(v!==ver)continue;first=false;cache.set(c,rows);send(rows,false);break}}catch{if(first)setTimeout(load,15000)}finally{busy=false}};
    refreshers.push(load);load();return()=>{}}})};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&uid){who();refreshers.forEach(f=>f())}});addEventListener('online',()=>refreshers.forEach(f=>f()));
const B=()=>sb.storage.from('videos');
const assets={
  upload:async(blob,{type})=>{const id=uid+'/'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)+(/mp4/.test(type)?'.mp4':'.webm');const{error}=await B().upload(id,blob,{contentType:type});if(error)throw{code:/exceeded|too large/i.test(error.message||'')?'too_large':/row-level|security/i.test(error.message||'')?'quota_or_state':'store_unavailable'};return{id,sizeBytes:blob.size}},
  delete:async id=>{try{await run(B().remove([id]))}catch{bad()}return{deleted:true}},
  url:async id=>(await run(B().createSignedUrl(id,900))).signedUrl};
const downloads={save:async({filename,data})=>{const f=new File([data],filename,{type:data.type});if(navigator.canShare?.({files:[f]})&&/iPhone|iPad|Android/.test(navigator.userAgent)){try{await navigator.share({files:[f]})}catch(x){if(x.name!=='AbortError')throw x}return}const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}};
window.CLOUD={url:assets.url,account:()=>account()};
window.claude={use:async n=>{await ready;return{db,assets,downloads}[n]||null}};
})();
