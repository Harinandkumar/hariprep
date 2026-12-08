const fs=require('fs');const B='http://localhost:3111';let ck={};
async function f(p,o={}){const r=await fetch(B+p,{redirect:'manual',...o,headers:{cookie:Object.entries(ck).map(([k,v])=>k+'='+v).join('; '),...(o.headers||{})}});(r.headers.getSetCookie()).forEach(c=>{const[kv]=c.split(';');const i=kv.indexOf('=');ck[kv.slice(0,i)]=kv.slice(i+1)});return r}
(async()=>{let t=await (await f('/register')).text();const cs=t.match(/name="_csrf" value="([a-f0-9]+)"/)[1];
 await f('/register',{method:'POST',body:new URLSearchParams({name:'Asha',email:'a@x.com',password:'password1',_csrf:cs}),headers:{'content-type':'application/x-www-form-urlencoded'}});
 for(const s of ['gate-cse-mock-1','ssc-cgl-mock-1','ibps-po-prelims-mini-1','jee-main-mini-mock-1','neet-ug-mini-mock-1']){const r=await f('/mock/'+s+'/start');let h=await (await f(r.headers.get('location'))).text();
  h=h.replace('href="/site.css"','');fs.writeFileSync('/tmp/p_'+s+'.html',h);
  const x=h.replace('render();\n</script>',"render();\n{ if(location.hash=='#calc'){calcOpen();['sin(','3','0',')','+','2','^','3'].forEach(ck);ck('=');} if(location.hash=='#nat'){S=SEC.length-1;I=SEC[S].q.length-1;render()} }\n</script>");fs.writeFileSync('/tmp/p_'+s+'.html',x)}
 for(const p of ['/exams/gate-cse','/admin','/forgot','/blog']){fs.writeFileSync('/tmp/pg'+p.replace(/\//g,'_')+'.html',(await (await f(p)).text()).replace('href="/site.css"','href="file:///downloads/mockhub/public/site.css"'))}
})();
