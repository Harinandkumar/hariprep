// Sends via Resend HTTP API when RESEND_API_KEY + MAIL_FROM are set. Otherwise dev mode: logs the message.
module.exports=async(to,subject,text)=>{
 if(process.env.RESEND_API_KEY&&process.env.MAIL_FROM){const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.MAIL_FROM,to,subject,text})});return{sent:r.ok}}
 if(process.env.NODE_ENV==='production'){console.error('[mail] email service not configured, message not sent');return{sent:false}}
 console.log('[mail-dev] to='+to+' subject='+subject+'\n'+text);return{sent:false,dev:true}};
