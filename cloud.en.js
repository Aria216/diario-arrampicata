/* Accesso, account e salvataggio. Le regole di sicurezza vere stanno nel database: qui c'e' solo l'interfaccia. */
(()=>{
if(window.top!==window.self){document.documentElement.innerHTML='';return}
const sb=supabase.createClient(CFG.url,CFG.key,{auth:{storageKey:'clm.auth'}}),$=i=>document.getElementById(i),h=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const HERE=location.origin+location.pathname,A=sb.auth;let uid=null,enter,me=null;const ready=new Promise(r=>enter=r);
const LS={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
const wipe=auth=>Object.keys(localStorage).filter(k=>k.startsWith('clm.')&&(auth||!k.startsWith('clm.auth'))).forEach(k=>localStorage.removeItem(k));
const MSG={invalid_credentials:'Wrong email or password.',email_not_confirmed:'First open the confirmation link you received by email.',weak_password:'Password too weak: choose a longer one.',same_password:'The new password must be different from the current one.',mfa_verification_failed:'Invalid code. Use the one you see now in your authenticator app.',mfa_challenge_expired:'Code expired. Use the new one.'};
const err=x=>MSG[x?.code]||(/rate_limit/.test(x?.code||'')?'Too many attempts. Wait a few minutes.':/fetch|network|load failed/i.test(x?.message||'')?'No connection. Try again.':/duplicate|unique/i.test(x?.message||'')?'This name is already taken.':/nome non valido/.test(x?.message||'')?'Invalid name: 3 to 20 characters, only letters, numbers and _.':/reinserire/.test(x?.message||'')?'Enter your password again and retry.':'That didn\'t work. Try again.');
const run=async p=>{let r;try{r=await p}catch(x){r={error:x}}if(r?.error)throw r.error;return r?.data};
const box=document.createElement('div');box.id='login';box.hidden=true;document.body.append(box);
/* una schermata: campi, pulsante principale, pulsanti secondari */
const inp={email:'type="email" autocomplete="username"',pass:'type="password" autocomplete="current-password"',newpass:'type="password" autocomplete="new-password" minlength="12"',nome:'autocomplete="nickname" autocapitalize="none" autocorrect="off" pattern="[A-Za-z0-9_]{3,20}" title="3 to 20 characters: letters, numbers and _"',invito:'autocomplete="off" autocapitalize="none" autocorrect="off"',code:'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" title="6 digits"'};
function page({t,text='',f=[],go,act,alt=[],msg='',danger}){box.hidden=false;box.scrollTop=0;
  box.innerHTML=`<form class="stack"><h1>Climbing diary</h1><h2>${t}</h2>${text}${f.map(([k,l])=>`<label>${l}<input id="l-${k}" ${inp[k]} required></label>`).join('')}<p id="l-e" role="status"></p>${go?`<button class="go wide">${go}</button>`:''}${alt.map((a,i)=>`<button type="button" class="wide" data-i="${i}">${a[0]}</button>`).join('')}</form>`;
  $('l-e').textContent=msg;const lock=v=>box.querySelectorAll('button').forEach(b=>b.disabled=v),say=m=>{if($('l-e'))$('l-e').textContent=m};
  const doit=async fn=>{lock(true);say('One moment');try{await fn()}catch(x){lock(false);say(typeof x==='string'?x:err(x))}};
  box.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{const a=alt[b.dataset.i];if(a[2]&&!b.dataset.ok){b.dataset.ok=1;b.textContent=a[2];return}doit(async()=>{await a[1]();lock(false);if($('l-e')?.textContent==='One moment')say('')})});
  box.querySelector('form').onsubmit=ev=>{ev.preventDefault();const v={};f.forEach(([k])=>v[k]=k==='pass'||k==='newpass'?$('l-'+k).value:$('l-'+k).value.trim());doit(()=>act(v))}}
const login=(msg='')=>page({t:'Sign in',f:[['email','Email'],['pass','Password']],go:'Sign in',msg,act:async v=>{const d=await run(A.signInWithPassword({email:v.email,password:v.pass}));await step(d.session)},alt:[['I have an invite code',()=>signup()],['Forgot password',()=>forgot()],['Italiano',()=>LANG('it')]]});
const signup=(msg='')=>page({t:'Create your account',text:'<p>You can join only with an invite code. Your email is used to sign in and recover your password: other people don\'t see it.</p>',f:[['invito','Invite code'],['nome','User name'],['email','Email'],['newpass','Password (at least 12 characters)']],go:'Create account',msg,act:async v=>{
  const c=await run(sb.rpc('controlla_invito',{p_invito:v.invito,p_nome:v.nome}));if(c!=='ok')throw{invito:'The invite code is not valid, has expired or was already used.',nome:'Invalid name: 3 to 20 characters, only letters, numbers and _.',occupato:'This name is already taken.'}[c];
  const d=await run(A.signUp({email:v.email,password:v.newpass,options:{emailRedirectTo:HERE,data:{invito:v.invito,nome:v.nome.toLowerCase()}}}));
  if(d.session)await step(d.session);else login('I sent you an email: open the confirmation link, then sign in here.')},alt:[['Back to sign in',()=>login()]]});
const forgot=()=>page({t:'Forgot password',f:[['email','Email']],go:'Send me the link',act:async v=>{await run(A.resetPasswordForEmail(v.email,{redirectTo:HERE}));login('If the email is right, you\'ll find the link in your inbox.')},alt:[['Back to sign in',()=>login()]]});
const totp=async()=>(await run(A.mfa.listFactors())).totp.find(f=>f.status==='verified');
const verify=async(factorId,code)=>run(A.mfa.challengeAndVerify({factorId,code:code.replace(/\s/g,'')}));
const need2=async()=>{const d=await run(A.mfa.getAuthenticatorAssuranceLevel());return d.nextLevel==='aal2'&&d.currentLevel!=='aal2'};
const ask2=then=>page({t:'Two-factor code',text:'<p>Open your authenticator app and type the 6 digits.</p>',f:[['code','Code']],go:'Continue',act:async v=>{const f=await totp();if(!f)throw'I can\'t find the two-factor code of this account.';await verify(f.id,v.code);await then()},alt:[['Sign out',()=>out()]]});
async function step(s){if(await need2())return ask2(async()=>recovery?nuova():go(s));if(recovery)return nuova();go(s)}
const nuova=()=>page({t:'Choose a new password',f:[['newpass','New password (at least 12 characters)']],go:'Save password',act:async v=>{await run(A.updateUser({password:v.newpass}));await A.signOut({scope:'others'}).catch(()=>{});recovery=false;history.replaceState(null,'',HERE);go((await A.getSession()).data.session)}});
let recovery=/type=recovery/.test(location.hash);
function go(s){if(!s)return login();if(uid===s.user.id){box.hidden=true;box.innerHTML='';return}
  if(uid)return location.reload();const last=LS.get('clm.uid');if(last&&last!==s.user.id){wipe(false);LS.set('clm.uid',s.user.id);return location.reload()}
  if(!last){const dirty=LS.get('clm.queue')||LS.get('clm.draft');if(dirty){wipe(false);LS.set('clm.uid',s.user.id);return location.reload()}LS.set('clm.uid',s.user.id)}
  uid=s.user.id;box.hidden=true;box.innerHTML='';enter();who()}
const who=async()=>{const d=await run(sb.from('profili').select('nome,gestisce,sospeso').eq('id',uid).maybeSingle()).catch(()=>undefined);if(d===undefined)return me;if(!d){await A.signOut({scope:'local'}).catch(()=>{});wipe(true);location.reload();return}me=d;if(d.sospeso&&box.hidden)account('',true);return d};
A.onAuthStateChange((ev,s)=>{if(ev==='PASSWORD_RECOVERY'){recovery=true;setTimeout(()=>step(s).catch(()=>login()),0)}else if(ev==='SIGNED_OUT'&&uid)location.reload()});
A.getSession().then(({data})=>{if(recovery&&!data.session)return login('The link has expired. Ask for another one.');data.session?step(data.session).catch(()=>go(data.session)):login()},()=>login());

/* ---- account e privacy ---- */
const out=async()=>{await A.signOut({scope:'local'}).catch(()=>{});wipe(true);location.reload()};
const back=['Back to your account',()=>account()];
const pending=()=>{try{return(JSON.parse(LS.get('clm.queue'))||[]).length}catch{return 0}};
const re=async pass=>{const{data}=await A.getUser();await run(A.signInWithPassword({email:data.user.email,password:pass}))};
const recheck=async(pass,then)=>{await re(pass);if(await need2())return ask2(then);await then()};
async function account(msg='',fresh){if(!fresh)me=await who()||me;if(!me)return page({t:'Your account',text:'<p>You need a connection to open this part.</p>',alt:[['Back to the diary',()=>{box.hidden=true}]]});
  const f=await totp().catch(()=>null);
  if(me.sospeso)return page({t:'Access revoked',msg,text:'<p>You can no longer log workouts. The data is still yours: you can download or delete it.</p>',alt:[['Download my data',exportData],['Delete account and data',()=>del()],['Sign out',out]]});
  page({t:h(me.nome),msg,text:`<p>Only you can see your workouts and videos in the app. Two-factor code: <b>${f?'on':'off'}</b>.</p>`,alt:[
    ['Back to the diary',()=>{box.hidden=true}],...(me.gestisce?[['People and invites',()=>people()]]:[]),
    f?['Turn off the two-factor code',()=>off2(f)]:['Turn on the two-factor code',()=>on2()],
    ['Change password',()=>chpass()],['Change user name',()=>page({t:'Change user name',f:[['nome','New name']],go:'Save',act:async v=>{await run(sb.rpc('cambia_nome',{p_nome:v.nome}));await account('Name changed.')},alt:[back]})],
    ['Download my data',exportData],['Load a copy of your data',()=>importData()],
    ['Sign out of all devices',async()=>{await run(A.signOut({scope:'global'}));wipe(true);location.reload()},'Tap again to sign out everywhere'],
    ['Sign out of this device',out,pending()?'Some changes are not saved online yet: tap again to sign out and lose them':'Tap again to sign out'],
    ['Delete account and data',()=>del()]]})}
async function on2(){for(const f of(await run(A.mfa.listFactors())).all)if(f.status!=='verified')await A.mfa.unenroll({factorId:f.id});
  const d=await run(A.mfa.enroll({factorType:'totp',friendlyName:'Diary '+Date.now().toString(36),issuer:'Climbing diary'}));
  page({t:'Turn on the two-factor code',text:`<p>1. Open an authenticator app: on iPhone, Passwords works, or Google Authenticator.</p><p>2. If you are on another screen, scan the picture. If you are on the same phone, copy the key.</p><img id="l-qr" alt="QR code for the authenticator app" width="180" height="180" style="background:#fff;padding:8px;border-radius:10px"><p style="word-break:break-all"><b id="l-k"></b></p><p>3. Keep the key in a safe place: if you lose your phone, you need it to get back in.</p>`,f:[['code','The 6 digits you see now']],go:'Turn on',act:async v=>{await verify(d.id,v.code);await account('Two-factor code is on.')},alt:[['Copy the key',async()=>{await navigator.clipboard.writeText(d.totp.secret);$('l-e').textContent='Key copied.'}],back]});
  $('l-qr').src=d.totp.qr_code;$('l-k').textContent=d.totp.secret}
const off2=f=>page({t:'Turn off the two-factor code',text:`<p>After this, the password alone is enough to sign in.${me.gestisce?' Without the code you can\'t manage people and invites.':''}</p>`,f:[['code','Code']],go:'Turn off',act:async v=>{await verify(f.id,v.code);await run(A.mfa.unenroll({factorId:f.id}));await A.refreshSession();await account('Two-factor code is off.')},alt:[back]});
const chpass=()=>page({t:'Change password',f:[['pass','Current password'],['newpass','New password (at least 12 characters)']],go:'Change',act:async v=>recheck(v.pass,async()=>{await run(A.updateUser({password:v.newpass}));await A.signOut({scope:'others'}).catch(()=>{});await account('Password changed. Your other devices were signed out.')}),alt:[back]});
async function people(msg=''){if(!await totp())return page({t:'People and invites',text:'<p>To manage access you first need the two-factor code, so that someone who steals your password can\'t invite anyone.</p>',alt:[['Turn on the two-factor code',()=>on2()],back]});
  const d=await run(sb.rpc('elenco_persone'));page({t:'People and invites',msg,text:`<p>You only see names, not people's data. Open invites: ${+d.inviti}.</p>`,alt:[
    ['Create an invite',async()=>{const c=await run(sb.rpc('crea_invito'));page({t:'New invite',text:`<p>Send it to one person only. It works once, within 7 days. You won't be able to see it again.</p><p style="word-break:break-all"><b>${h(c)}</b></p>`,alt:[['Copy the code',async()=>{await navigator.clipboard.writeText(c);$('l-e').textContent='Code copied.'}],['Done',()=>people()]]})}],
    ...(+d.inviti?[['Cancel open invites',async()=>{await run(sb.rpc('annulla_inviti'));await people('Invites cancelled.')},'Tap again to cancel them']]:[]),
    ...d.persone.filter(p=>p.id!==uid).map(p=>[(p.sospeso?'Restore access for ':'Revoke access for ')+h(p.nome),async()=>{await run(sb.rpc('sospendi',{p_id:p.id,p_sospeso:!p.sospeso}));await people(p.sospeso?'Access restored.':'Access revoked.')},'Tap again to confirm']),back]})}
const rowsAll=async()=>{const o=[];for(let a=0;;a+=1000){const d=await run(sb.from('docs').select('path,data').order('path').range(a,a+999));o.push(...d);if(d.length<1000)return o}};
async function exportData(){const o={app:'diario-arrampicata',versione:1,creato:new Date().toISOString(),docs:Object.fromEntries((await rowsAll()).map(r=>[r.path,r.data]))};await downloads.save({filename:'diario-arrampicata.json',data:new Blob([JSON.stringify(o,null,1)],{type:'application/json'})});if($('l-e'))$('l-e').textContent='Data downloaded. Videos are downloaded one by one from the diary.'}
const importData=()=>{page({t:'Load a copy of your data',text:'<p>Choose the copy file. Days that already exist are not touched.</p><label>File<input type="file" id="l-f" accept=".json,application/json" required></label>',go:'Load',act:async()=>{const f=$('l-f').files[0];let o;try{o=JSON.parse(await f.text())}catch{throw'This file is not a copy of the diary.'}
  if(o?.app!=='diario-arrampicata'||!o.docs)throw'This file is not a copy of the diary.';const have=new Set((await rowsAll()).map(r=>r.path));let n=0,skip=0;
  for(const[k,v]of Object.entries(o.docs)){if(!/^(days|settings)\/[A-Za-z0-9_-]{1,40}$/.test(k)||!v||typeof v!=='object'||Array.isArray(v))continue;if(have.has(k)){skip++;continue}await run(sb.rpc('merge_doc',{p_path:k,p_patch:v}));n++;$('l-e').textContent='Loaded '+n}
  refreshers.forEach(r=>r());await account(`Loaded ${n} items${skip?', '+skip+' were already there and stayed as before':''}.`)},alt:[back]})};
const del=()=>page({t:'Delete account and data',text:'<p><b>Permanently deletes workouts, videos and access.</b> This can\'t be undone. If you want a copy, download it first.</p>',f:[['pass','Password']],go:'Delete everything',act:v=>recheck(v.pass,async()=>{
  for(;;){const l=await run(B().list(uid,{limit:100}));if(!l.length)break;const gone=await run(B().remove(l.map(x=>uid+'/'+x.name)));if(!gone?.length)throw'I can\'t delete the videos. Try again.'}
  await run(sb.rpc('elimina_utenza'));uid=null;await A.signOut({scope:'local'}).catch(()=>{});wipe(true);login('Account and data deleted.')}),alt:[['Download my data first',exportData],back]});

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
