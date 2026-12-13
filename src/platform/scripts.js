'use strict';
// Use normal external scripts. WebViews may serve the H5 zip from a custom URL scheme.
function loadScript(url,name){
  if(window[name])return Promise.resolve(window[name]);
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const finish=()=>{
      clearTimeout(timeout);script.onload=script.onerror=null;script.remove();
      if(window[name])resolve(window[name]);
      else reject(Error('无法载入 '+name));
    };
    const timeout=setTimeout(finish,20000);
    script.onload=script.onerror=finish;script.src=url;
    document.head.appendChild(script);
  });
}
// A failed optional download must never prevent the initial race or an ordinary swim.
function panelLoader(url,screens,changed,load=loadScript){
  let state='idle';
  return function request(retry=false){
    if(state==='idle'||retry&&state==='failed'){
      state='loading';
      load(url,'PoolPanels').then(module=>{
        Object.assign(screens,module);state='ready';changed();
      },()=>{state='failed';changed();});
    }
    return state;
  };
}
module.exports={loadScript,panelLoader};
