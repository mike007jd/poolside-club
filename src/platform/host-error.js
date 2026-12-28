'use strict';
// Host messages and textual codes may include paths or account details.
function hostError(err){
  const code=err?.errno??err?.errCode??err?.code;
  const n=typeof code==='string'&&code.trim()?Number(code):code;
  return Number.isFinite(n)?{err_code:n}:{};
}
module.exports={hostError};
