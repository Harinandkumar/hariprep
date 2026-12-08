// FCM HTTP v1 sender using only node crypto. Enabled when FCM_SERVICE_ACCOUNT (service account JSON) is set.
const crypto=require('crypto');
let sa=null;try{if(process.env.FCM_SERVICE_ACCOUNT)sa=JSON.parse(process.env.FCM_SERVICE_ACCOUNT)}catch(e){console.log('FCM_SERVICE_ACCOUNT is not valid JSON')}
const b64=o=>Buffer.from(typeof o==='string'?o:JSON.stringify(o)).toString('base64url');
let tok=null,exp=0;
async function access(){if(tok&&Date.now()<exp)return tok;const n=Math.floor(Date.now()/1000);
 const h=b64({alg:'RS256',typ:'JWT'})+'.'+b64({iss:sa.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:n,exp:n+3600});
 const sig=crypto.createSign('RSA-SHA256').update(h).sign(sa.private_key,'base64url');
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion='+h+'.'+sig});
 const j=await r.json();if(!j.access_token)throw new Error('fcm auth failed');tok=j.access_token;exp=Date.now()+(j.expires_in-120)*1000;return tok}
module.exports=async function push(db,userId,title,body,path){
 if(!sa)return;try{const rows=await db.all('SELECT token FROM push_tokens WHERE user_id=?',[userId]);if(!rows.length)return;const at=await access();
  for(const t of rows){const r=await fetch('https://fcm.googleapis.com/v1/projects/'+sa.project_id+'/messages:send',{method:'POST',headers:{authorization:'Bearer '+at,'content-type':'application/json'},
   body:JSON.stringify({message:{token:t.token,data:{title:String(title).slice(0,80),body:String(body).slice(0,180),path:path||'/'},android:{priority:'HIGH'}}})});
   if(r.status===404||r.status===400){const j=await r.json().catch(()=>({}));if(/UNREGISTERED|INVALID_ARGUMENT/.test(JSON.stringify(j)))await db.run('DELETE FROM push_tokens WHERE token=?',[t.token])}}
 }catch(e){console.error('push error',e.message)}};
