'use strict';
// The loader can run before the world script. Whichever asks first must
// create the same presentation context, including the GPU preference.
function context(canvas){
  return canvas.getContext('webgl2',{alpha:false,depth:false,antialias:false,powerPreference:'high-performance'});
}
module.exports={context};
