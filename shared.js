// The shared family album: one private Supabase project, opened with the family PIN.
// The key below is meant to be public. It opens nothing without the PIN.
window.SHARED=(()=>{
const URL_='https://xiipzywhhfkxabfucqjm.supabase.co',KEY='sb_publishable_D80XMOCCH3DHaI7RBroRZw_nWeNIsPH',S='bardwell-memories-door',L='bardwell-memories-links';
// The way in lasts only as long as this window: a new tab, a new window or a new visit always asks for the PIN.
const get=(k,d)=>{try{return JSON.parse(sessionStorage.getItem(k))??d}catch{return d}},put=(k,v)=>{try{v==null?sessionStorage.removeItem(k):sessionStorage.setItem(k,JSON.stringify(v))}catch{}};
try{localStorage.removeItem(S);localStorage.removeItem(L)}catch{}
const SEEN='bardwell-memories-seen',D='bardwell-memories-device',here=()=>put(SEEN,Date.now());
// a tab brought back after half an hour or more counts as a new visit
if(Date.now()-get(SEEN,0)>18e5){put(S,null);put(L,null)}
setInterval(()=>{if(!document.hidden&&get(S,null))here()},20000);addEventListener('pagehide',()=>{if(get(S,null))here()});
const device=()=>{try{return localStorage.getItem(D)||undefined}catch{}};
let mine=null;const seat=()=>get(S,null)||mine,keep=s=>{mine=s;put(S,s)};
class Shut extends Error{}
const raw=(path,o={})=>fetch(URL_+path,{...o,headers:{apikey:KEY,...o.headers}});
async function token(path,body){const r=await raw(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),j=await r.json().catch(()=>({}));
  if(r.status===400||r.status===401||r.status===403)throw Object.assign(new Shut('no'),{wait:j.seconds||0});if(r.status===429)throw Object.assign(Error('many'),{wait:j.seconds||300});if(!r.ok)throw Error('down');
  if(j.device)try{localStorage.setItem(D,j.device)}catch{}
  here();keep({a:j.access_token,r:j.refresh_token,x:Date.now()+(j.expires_in-90)*1000})}
let renewing=null;
async function pass(){const s=seat();if(!s)throw new Shut('no');if(Date.now()<s.x)return s.a;
  const go=async()=>{const n=seat();if(!n)throw new Shut('no');if(Date.now()>=n.x)await token('/auth/v1/token?grant_type=refresh_token',{refresh_token:n.r})};
  await(renewing??=(navigator.locks?navigator.locks.request('bardwell-door',go):go()).finally(()=>renewing=null));return seat().a}
async function call(path,o={}){let r=await raw(path,{...o,headers:{...o.headers,Authorization:'Bearer '+await pass()}});
  if(r.status===401){const s=seat();if(s)keep({...s,x:0});r=await raw(path,{...o,headers:{...o.headers,Authorization:'Bearer '+await pass()}})}return r}
const json=(m,b,x={})=>({method:m,headers:{'Content-Type':'application/json',Prefer:'return=representation',...x},body:JSON.stringify(b)});
const ok=async r=>{if(!r.ok)throw Error('save '+r.status);return r.json()};
const setup=body=>raw('/functions/v1/choose-passcode',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:window.SETUP_KEY,...body})});
async function all(table,since){const out=[];for(let o=0;;o+=500){const l=await ok(await call(`/rest/v1/${table}?select=*&order=updated_at,${table==='notes'?'photo_id':'id'}&limit=500&offset=${o}${since?'&updated_at=gte.'+encodeURIComponent(since):''}`));out.push(...l);if(l.length<500)return out}}
return{Shut,
  inside:()=>!!seat(),leave(){keep(null);put(L,null)},
  enter:pin=>token('/functions/v1/open-door',{pin,device:device()}),
  async ready(){const r=await setup({});if(!r.ok)throw Error('down');return(await r.json()).ready},
  async choose(pin){const r=await setup({pin});if(!r.ok&&r.status!==409)throw Error('down');return r.ok},
  photos:s=>all('photos',s),about:async()=>Object.fromEntries((await ok(await call('/rest/v1/settings?select=*'))).map(r=>[r.id,r.data])),notes:s=>all('notes',s),stories:s=>all('stories',s),
  async story(id,change){const l=await ok(await call('/rest/v1/stories?id=eq.'+id,json('PATCH',change)));if(!l.length)await ok(await call('/rest/v1/stories',json('POST',{id,...change})))},
  async films(names){const l=await ok(await call('/storage/v1/object/sign/videos',json('POST',{expiresIn:21600,paths:names})));return Object.fromEntries(names.map((n,i)=>[n,l[i]?.signedURL?URL_+'/storage/v1'+l[i].signedURL:'']))},
  async addFilm(name,blob){const f=await call('/storage/v1/object/videos/'+name,{method:'POST',headers:{'Content-Type':name.endsWith('.jpg')?'image/jpeg':'video/mp4'},body:blob});if(!f.ok&&!/Duplicate|already exists/i.test(await f.text()))throw Error('upload')},
  // short-lived private links to the pictures, kept only for this visit
  async links(ids){const now=Date.now(),c=get(L,{}),need=ids.filter(i=>!(c[i]?.x>now+36e5));
    for(let k=0;k<need.length;k+=200){const l=await ok(await call('/storage/v1/object/sign/photos',json('POST',{expiresIn:21600,paths:need.slice(k,k+200).map(i=>i+'.jpg')})));l.forEach((e,j)=>{if(e.signedURL)c[need[k+j]]={u:URL_+'/storage/v1'+e.signedURL,x:now+216e5}})}
    put(L,c);return Object.fromEntries(ids.filter(i=>c[i]).map(i=>[i,c[i].u]))},
  async addPhoto(id,blob,data){const f=await call('/storage/v1/object/photos/'+id+'.jpg',{method:'POST',headers:{'Content-Type':'image/jpeg','cache-control':'max-age=31536000'},body:blob});
    if(!f.ok){const t=await f.text();if(!/Duplicate|already exists/i.test(t))throw Error('upload')}
    const r=await call('/rest/v1/photos',json('POST',{id,data}));if(!r.ok&&r.status!==409)throw Error('save')},
  async hide(id,removed=true){const l=await ok(await call('/rest/v1/photos?id=eq.'+id,json('PATCH',{removed})));if(!l.length)throw Error('save')},
  // write a note only if nobody else changed it since we last looked; otherwise hand back what is there now
  async write(id,data,version){const r=version?await call(`/rest/v1/notes?photo_id=eq.${id}&version=eq.${version}`,json('PATCH',{data})):await call('/rest/v1/notes',json('POST',{photo_id:id,data}));
    if(r.status!==409){const l=await ok(r);if(l[0])return{saved:l[0]}}
    const l=await ok(await call('/rest/v1/notes?select=*&photo_id=eq.'+id));if(!l[0])throw Error('save');return{theirs:l[0]}}}
})();
