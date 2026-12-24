'use strict';
// Host failures as registered analytics fields. err_code is numeric on every
// event, so a textual code goes into the message.
function hostError(err){
  const code=err?.errno??err?.errCode??err?.code,n=typeof code==='string'&&!code.trim()?NaN:Number(code??NaN);
  const parts=[];
  if(code!=null&&!Number.isFinite(n))parts.push(code);
  if(err?.errno!=null&&err.errCode!=null&&err.errCode!==err.errno)parts.push('errCode '+err.errCode);
  parts.push(typeof err==='string'?err:err?.errMsg||err?.message||'');
  const err_msg=parts.join(' ').replace(/\s+/g,' ').trim().slice(0,80);
  return {...(Number.isFinite(n)?{err_code:n}:{}),...(err_msg?{err_msg}:{})};
}
module.exports={hostError};
