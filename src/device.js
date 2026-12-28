'use strict';
// The pool uses a fixed set of 2D samplers, indexed triangle meshes and
// unlit fullscreen passes. Three still owns transforms, poses and geometry.
// Keep program layouts, vertex bindings and texture units across passes.
const {frustum}=require('./visibility.js');
const {dropImage,install}=require('./bitmap.js');
const {readKtx2}=require('./ktx2.js');
const {context}=require('./context.js');
function createDevice(T,canvas){
  // Only the final fullscreen triangle goes to the canvas. Scene depth
  // belongs to the offscreen passes, never to the presentation surface.
  const gl=context(canvas);
  if(!gl)throw Error('需要 WebGL 2');
  const programs=new Map(),geometries=new Map(),images=new Map(),targets=new Map();
  const linking=new Set();
  const bound=[],view=frustum(),center=new T.Vector3();
  const frameData=new Float32Array(28);
  const environment=[],transientDepth=[gl.DEPTH_ATTACHMENT];
  let current,active,depth,write,blend,side,cw,fbo,w,h,aniso,maxAniso,parallel,multi,astc,rendererName='',fallback,vertexArray,skipLevels=0;
  function reset(){
    current=null;depth=write=blend=side=cw=fbo=null;active=-1;w=h=0;
    vertexArray=null;
    bound.length=0;linking.clear();
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0,0,0,0);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    // Don't overwrite the mirror's uniforms while it is still rendering.
    for(let i=0;i<2;i++){
      environment[i]=gl.createBuffer();
      gl.bindBuffer(gl.UNIFORM_BUFFER,environment[i]);
      gl.bufferData(gl.UNIFORM_BUFFER,frameData.byteLength,gl.DYNAMIC_DRAW);
    }
    aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    maxAniso=aniso?gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT):1;
    parallel=gl.getExtension('KHR_parallel_shader_compile');
    multi=gl.getExtension('WEBGL_multi_draw');
    // Compressed formats are usable only after their extension is enabled on this context.
    astc=gl.getExtension('WEBGL_compressed_texture_astc');
    try{
      const debug=gl.getExtension('WEBGL_debug_renderer_info');
      rendererName=debug?String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)||''):'';
    }catch(_){rendererName='';}
    fallback=gl.createTexture();
    bind(0,fallback);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
  }
  function setView(data,u,camera){
    view.prepare(camera,false);
    data.eye.toArray(frameData);frameData[3]=u.now.value;
    data.sun.toArray(frameData,4);frameData[7]=u.speed.value;
    data.look.toArray(frameData,8);frameData[11]=u.wash.value;
    data.rightV.toArray(frameData,12);data.upV.toArray(frameData,16);
    data.fieldInfo.toArray(frameData,20);data.lens.toArray(frameData,24);
    frameData[26]=u.night.value;frameData[27]=u.veil.value;
    gl.bindBufferBase(gl.UNIFORM_BUFFER,0,environment[u.mirror.value]);
    gl.bufferSubData(gl.UNIFORM_BUFFER,0,frameData);
  }
  function own(cache,item,data,remove){
    cache.set(item,data);
    function release(){
      item.removeEventListener('dispose',release);
      cache.delete(item);remove(data);
    }
    item.addEventListener('dispose',release);
    return data;
  }
  function program(m){
    const p=programs.get(m)||link(m);
    if(!p.ready){
      inspect(p,m);
      if(!p.ready)return;
    }else if(current!==p){
      current=p;gl.useProgram(p.handle);
    }
    return p;
  }
  function bind(unit,handle){
    if(bound[unit]===handle)return;
    if(active!==unit){active=unit;gl.activeTexture(gl.TEXTURE0+unit);}
    bound[unit]=handle;gl.bindTexture(gl.TEXTURE_2D,handle);
  }
  function forget(tex){
    for(let i=0;i<bound.length;i++)if(bound[i]===tex)bound[i]=null;
    gl.deleteTexture(tex);
  }
  function allocate(tex,unit){
    const t=gl.TEXTURE_2D,image=tex.image,handle=gl.createTexture();
    bind(unit,handle);
    // ASTC from ktx2.js carries its own mip chain. One- and two-channel maps
    // were encoded with the other channels zeroed, so they read the same.
    const packed=image.mipmaps;
    const skip=packed&&skipLevels>0&&tex.generateMipmaps&&packed.length>1?Math.min(skipLevels,packed.length-1):0;
    const top=packed?packed[skip]:image;
    const format=packed?image.internalFormat:tex.format===T.RedFormat?gl.RED:tex.format===T.RGFormat?gl.RG:gl.RGBA;
    const storage=packed?format:tex.format===T.DepthFormat?gl.DEPTH_COMPONENT16:format===gl.RED?gl.R8:format===gl.RG?gl.RG8:gl.RGBA8;
    const levels=!tex.generateMipmaps?1:packed?packed.length-skip:1+Math.floor(Math.log2(Math.max(image.width,image.height)));
    gl.texStorage2D(t,levels,storage,top.width,top.height);
    gl.texParameteri(t,gl.TEXTURE_WRAP_S,tex.wrapS===T.RepeatWrapping?gl.REPEAT:gl.CLAMP_TO_EDGE);
    gl.texParameteri(t,gl.TEXTURE_WRAP_T,tex.wrapT===T.RepeatWrapping?gl.REPEAT:gl.CLAMP_TO_EDGE);
    gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,tex.magFilter===T.NearestFilter?gl.NEAREST:gl.LINEAR);
    gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,tex.minFilter===T.NearestFilter?gl.NEAREST:levels>1?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    if(aniso&&tex.anisotropy>1&&levels>1)gl.texParameterf(t,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(tex.anisotropy,maxAniso));
    const imageGL={handle,format,levels,skip,packed:!!packed,version:tex.isRenderTargetTexture?tex.version:-1};
    return own(images,tex,imageGL,()=>forget(handle));
  }
  function sample(tex,unit){
    let rec=images.get(tex);
    if(!rec){
      // A compressed picture without the extension would be an invalid upload.
      if(!tex.image||(tex.image.mipmaps&&!astc)){bind(unit,fallback);return;}
      rec=allocate(tex,unit);
    }
    bind(unit,rec.handle);
    if(rec.version===tex.version||tex.isRenderTargetTexture)return;
    if(active!==unit){active=unit;gl.activeTexture(gl.TEXTURE0+unit);}
    const t=gl.TEXTURE_2D,image=tex.image;
    if(tex.isDataTexture){
      gl.texSubImage2D(t,0,0,0,image.width,image.height,rec.format,gl.UNSIGNED_BYTE,image.data);
    }else if(rec.packed){
      // Leaves were premultiplied and every map flipped (if needed) before encoding.
      for(let i=0;i<rec.levels;i++){
        const m=image.mipmaps[i+rec.skip];
        gl.compressedTexSubImage2D(t,i,0,0,m.width,m.height,rec.format,m.data);
      }
      if(tex.asset)dropImage(tex);
    }else{
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,tex.flipY);
      // ImageBitmap already applies this during decoding. WebViews that
      // fall back to an HTMLImageElement instead use this upload flag.
      if(tex.premultiplyAlpha)gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
      gl.texSubImage2D(t,0,0,0,rec.format,gl.UNSIGNED_BYTE,image);
      if(tex.premultiplyAlpha)gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      if(tex.flipY)gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      if(tex.asset)dropImage(tex);
    }
    if(rec.levels>1&&!rec.packed)gl.generateMipmap(t);
    rec.version=tex.version;
  }
  function targetBuffer(rt){
    const handle=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,handle);fbo=handle;
    const img=images.get(rt.texture)||allocate(rt.texture,0);
    const shadow=rt.texture.format===T.DepthFormat;
    gl.framebufferTexture2D(gl.FRAMEBUFFER,shadow?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,img.handle,0);
    if(shadow){gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);}
    let z;
    if(rt.depthBuffer&&!shadow){
      z=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,z);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,rt.width,rt.height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,z);
    }
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
      if(z)gl.deleteRenderbuffer(z);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo=null);
      gl.deleteFramebuffer(handle);
      rt.texture.dispose();
      throw Error('离屏缓冲创建失败');
    }
    return own(targets,rt,handle,()=>{
      if(z)gl.deleteRenderbuffer(z);
      gl.deleteFramebuffer(handle);rt.texture.dispose();
      if(fbo===handle)fbo=null;
    });
  }
  function setRenderTarget(rt){
    const next=rt?(targets.get(rt)||targetBuffer(rt)):null;
    if(fbo!==next){fbo=next;gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);}
    const x=rt?rt.width:canvas.width,y=rt?rt.height:canvas.height;
    if(w!==x||h!==y){gl.viewport(0,0,x,y);w=x;h=y;}
  }
  function clear(){
    if(!write)gl.depthMask(write=true);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  }
  function discardDepth(){
    // End a tile pass without saving its transient Z renderbuffer. Keep
    // the sampled color (including encoded distance) and the solar map.
    gl.invalidateFramebuffer(gl.FRAMEBUFFER,transientDepth);
  }
  function copy(source,target){
    setRenderTarget(target);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,targets.get(source));
    gl.blitFramebuffer(0,0,source.width,source.height,0,0,target.width,target.height,gl.COLOR_BUFFER_BIT,gl.LINEAR);
  }
  function setup(m){
    if(depth!==m.depthTest){
      depth=m.depthTest;if(depth)gl.enable(gl.DEPTH_TEST);else gl.disable(gl.DEPTH_TEST);
    }
    if(write!==m.depthWrite)gl.depthMask(write=m.depthWrite);
    if(blend!==m.blending){
      blend=m.blending;
      if(!blend)gl.disable(gl.BLEND);
      else{
        gl.enable(gl.BLEND);
        if(blend===1)gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        else if(blend===2)gl.blendFunc(gl.ONE,gl.ONE);
        else gl.blendFuncSeparate(gl.ONE,gl.ONE,gl.ONE,gl.ZERO);
      }
    }
    const nextSide=m.side??T.DoubleSide;
    if(side!==nextSide){
      side=nextSide;
      if(side===T.DoubleSide)gl.disable(gl.CULL_FACE);
      else{
        gl.enable(gl.CULL_FACE);
        gl.cullFace(side===T.BackSide?gl.FRONT:gl.BACK);
      }
    }
  }
  // Queue linking while assets load. Even without KHR_parallel_shader_compile
  // the driver can work ahead. Defer all blocking queries until first use.
  function link(mat){
    const handle=gl.createProgram();
    function shader(stage,src){
      const s=gl.createShader(stage);
      gl.shaderSource(s,'#version 300 es\n'+src);gl.compileShader(s);
      gl.attachShader(handle,s);gl.deleteShader(s);
    }
    shader(gl.VERTEX_SHADER,mat.vertexShader);shader(gl.FRAGMENT_SHADER,mat.fragmentShader);
    gl.linkProgram(handle);
    return own(programs,mat,{handle,ready:false},p=>{
      // A quick venue switch can cancel a precompile. ANGLE may still
      // query the program asynchronously until the link finishes.
      if(!p.ready&&parallel&&!gl.isContextLost())linking.add(p.handle);
      else gl.deleteProgram(p.handle);
      if(current===p)current=null;
    });
  }
  function beginFrame(){
    frame++;
    if(!linking.size)return;
    for(const handle of linking){
      if(!gl.getProgramParameter(handle,parallel.COMPLETION_STATUS_KHR))continue;
      gl.deleteProgram(handle);
      linking.delete(handle);
    }
  }
  // Unit numbers are shared across all programs. No single stage needs
  // all of them at once. Keep static maps bound when switching passes.
  const units={waveMap:0,solar:1,horizon:2,waterMap:3,baseMap:4,mirrorMap:5,mainMap:6,
    glow:7,halation:8,underlay:9,handDepth:10,pores:11,albedo:12,mineral:13,
    rockMap:14,bounce:15,finishMap:16,stoneMap:17,teakMap:18,dermis:19,
    firMap:20,summits:21,cabins:22,fanMap:23,plantMap:24,islets:25,yachts:26,
    plaster:27,whaleSkin:28,koiSkin:29,source:30,indirectMap:31,
    // Palms and ferns reuse the alpine slots. The island has dedicated
    // cliff and tower maps in the two building slots.
    pinnaMap:20,fernMap:21,outlook:25,cladding:27};
  function inspect(p,m){
    const id=p.handle;
    if(!gl.getProgramParameter(id,gl.LINK_STATUS)){
      if(gl.isContextLost())return;
      const shaders=gl.getAttachedShaders(id)||[];
      const error=Error('着色器编译失败 '+(gl.getProgramInfoLog(id)||'')+' '+shaders.map(s=>gl.getShaderInfoLog(s)).join('\n'));
      m.dispose(); // A user retry must create a fresh program.
      throw error;
    }
    current=p;gl.useProgram(id);
    const attrs=p.attrs=[],values=p.values=[],textures=p.textures=[];
    // Only these cells can be changed by a per-mesh onBeforeRender.
    const instance=p.instance={values:[],textures:[]};
    for(let i=0,n=gl.getProgramParameter(id,gl.ACTIVE_ATTRIBUTES);i<n;i++){
      const {name}=gl.getActiveAttrib(id,i);
      const loc=gl.getAttribLocation(id,name);
      if(loc>=0)attrs.push({name,loc});
    }
    for(let i=0,n=gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS);i<n;i++){
      const u=gl.getActiveUniform(id,i),name=u.name.replace(/\[0\]$/,''),loc=gl.getUniformLocation(id,u.name);
      if(!loc)continue; // The environment block has no per-field locations.
      if(name==='projectionMatrix'||name==='viewMatrix'||name==='modelMatrix'){
        p[name]={loc,previous:new T.Matrix4(),sent:false};continue;
      }
      const cell=m.uniforms[name];if(!cell)throw Error('缺少着色器参数 '+name);
      if(u.type===gl.SAMPLER_2D){
        const unit=units[name];
        if(unit==null)throw Error('缺少纹理单元 '+name);
        if(name==='source'){p.source={cell,loc,unit:-1};continue;}
        (name==='albedo'?instance.textures:textures).push({cell,unit});
        gl.uniform1i(loc,unit);
      }else{
        const array=u.size>1&&u.type===gl.FLOAT_VEC4&&!(cell.value instanceof Float32Array)?new Float32Array(4*u.size):null;
        const variable=name==='bones'||name==='flipX'||name==='alloy'||name==='transforms';
        if(name==='flipX')p.flipX=cell;
        (variable?instance.values:values).push({cell,name,loc,type:u.type,array,
          last:NaN,x:NaN,y:NaN,z:NaN,w:NaN,frame:-1});
      }
    }
    p.ready=true;
  }
  const matrix=new Float32Array(16),palettes=new WeakMap();
  function sendMatrix(u,x){
    if(u.sent&&u.previous.equals(x))return;
    u.sent=true;u.previous.copy(x);
    gl.uniformMatrix4fv(u.loc,false,x.toArray(matrix));
  }
  function bones(u,x){
    if(u.frame===frame&&u.last===x)return;
    u.frame=frame;u.last=x;
    let cached=palettes.get(x);
    if(!cached){
      cached={frame:-1,data:new Float32Array(x.length*16)};
      palettes.set(x,cached);
    }
    // The contact, reflection and main views share one pose.
    if(cached.frame!==frame){
      cached.frame=frame;
      for(let i=0;i<x.length;i++)x[i].toArray(cached.data,i*16);
    }
    gl.uniformMatrix4fv(u.loc,false,cached.data);
  }
  function upload(p){
    if(p.source){
      const s=p.source,tex=s.cell.value,unit=units[tex.name];
      if(s.unit!==unit)gl.uniform1i(s.loc,s.unit=unit);
      sample(tex,unit);
    }
    for(const {unit,cell} of p.textures)sample(cell.value,unit);
    for(const u of p.values){
      const x=u.cell.value,l=u.loc;
      if(u.type===gl.FLOAT){
        if(u.last!==x)gl.uniform1f(l,u.last=x);
      }else if(u.type===gl.FLOAT_VEC2){
        if(u.x!==x.x||u.y!==x.y)gl.uniform2f(l,u.x=x.x,u.y=x.y);
      }else if(u.type===gl.FLOAT_VEC3){
        if(u.x!==x.x||u.y!==x.y||u.z!==x.z)gl.uniform3f(l,u.x=x.x,u.y=x.y,u.z=x.z);
      }else if(u.type===gl.FLOAT_VEC4){
        if(u.array){
          if(u.name==='alloy'&&u.last===x)continue;
          u.last=x;
          for(let i=0;i<x.length;i++)x[i].toArray(u.array,i*4);
          gl.uniform4fv(l,u.array);
        }else if(x instanceof Float32Array)gl.uniform4fv(l,x);
        else if(u.x!==x.x||u.y!==x.y||u.z!==x.z||u.w!==x.w)gl.uniform4f(l,u.x=x.x,u.y=x.y,u.z=x.z,u.w=x.w);
      }else if(u.type===gl.FLOAT_MAT4){
        if(u.name==='bones')bones(u,x);
        else gl.uniformMatrix4fv(l,false,x);
      }
    }
  }
  function buffer(type,attr){
    const buf=gl.createBuffer(),a=attr.array;
    gl.bindBuffer(type,buf);gl.bufferData(type,a,attr.isInstancedBufferAttribute?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
    if(attr.dirtyRanges)attr.dirtyRanges.length=0;
    const format=a instanceof Float32Array?gl.FLOAT:a instanceof Uint32Array?gl.UNSIGNED_INT:
      a instanceof Int16Array?gl.SHORT:a instanceof Uint16Array?gl.UNSIGNED_SHORT:gl.UNSIGNED_BYTE;
    return {buf,attr,format,version:attr.version};
  }
  function geometry(g){
    gl.bindVertexArray(vertexArray=null);
    const buffers={},updates=[];
    for(const name in g.attributes){
      const data=buffer(gl.ARRAY_BUFFER,g.attributes[name]);
      buffers[name]=data;
      if(data.attr.isInstancedBufferAttribute)updates.push(data);
    }
    const index=g.index?buffer(gl.ELEMENT_ARRAY_BUFFER,g.index):null,layouts=new Map();
    return own(geometries,g,{buffers,index,layouts,updates},()=>{
      for(const v of layouts.values())gl.deleteVertexArray(v);
      for(const name in buffers)gl.deleteBuffer(buffers[name].buf);
      if(index)gl.deleteBuffer(index.buf);
    });
  }
  function layout(rec,p){
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vertexArray=vao);
    if(rec.index)gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,rec.index.buf);
    for(const {name,loc} of p.attrs){
      const b=rec.buffers[name];
      if(!b)continue;
      gl.bindBuffer(gl.ARRAY_BUFFER,b.buf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc,b.attr.itemSize,b.format,b.attr.normalized,0,0);
      if(b.attr.isInstancedBufferAttribute)gl.vertexAttribDivisor(loc,1);
    }
    rec.layouts.set(p,vao);
  }
  // A viewport triangle is generated from gl_VertexID. All fullscreen
  // passes share the empty VAO, independent of scene graphs and cameras.
  function fullscreen(m){
    const p=program(m);
    if(!p)return;
    setup(m);upload(p);
    if(vertexArray)gl.bindVertexArray(vertexArray=null);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function draw(mesh,scene,camera,m){
    const g=mesh.geometry;
    mesh.onBeforeRender(api,scene,camera,g,m);
    const first=g.drawRange.start;
    const count=Math.min(g.drawRange.count,(g.index||g.attributes.position).count-first);
    if(count<=0)return;
    const p=program(m);
    if(!p)return;
    if(m!==lastMat){
      setup(m);
      if(p.viewMatrix)sendMatrix(p.viewMatrix,camera.matrixWorldInverse);
      if(p.projectionMatrix)sendMatrix(p.projectionMatrix,camera.projectionMatrix);
      upload(p);
    }
    if((m.uniformsNeedUpdate||m!==lastMat)&&(p.instance.values.length||p.instance.textures.length))upload(p.instance);
    if(side!==T.DoubleSide){
      const nextCW=!!(p.flipX&&p.flipX.value<0);
      if(cw!==nextCW)gl.frontFace((cw=nextCW)?gl.CW:gl.CCW);
    }
    lastMat=m;m.uniformsNeedUpdate=false;
    if(p.modelMatrix)sendMatrix(p.modelMatrix,mesh.matrixWorld);
    const rec=geometries.get(g)||geometry(g);
    const vao=rec.layouts.get(p);
    if(!vao)layout(rec,p);
    else if(vao!==vertexArray)gl.bindVertexArray(vertexArray=vao);
    for(const b of rec.updates){
      if(b.version===b.attr.version)continue;
      b.version=b.attr.version;
      const a=b.attr.array,ranges=b.attr.dirtyRanges;
      gl.bindBuffer(gl.ARRAY_BUFFER,b.buf);
      if(ranges&&ranges.length){
        const bpe=a.BYTES_PER_ELEMENT;
        for(let i=0;i<ranges.length;i++){
          const off=ranges[i][0],len=ranges[i][1];
          gl.bufferSubData(gl.ARRAY_BUFFER,off*bpe,a.subarray(off,off+len));
        }
        ranges.length=0;
      }else gl.bufferSubData(gl.ARRAY_BUFFER,0,a);
    }
    if(rec.index){
      const offset=first*g.index.array.BYTES_PER_ELEMENT;
      const r=g.userData.ranges;
      if(r?.length){
        if(r.length>1&&multi)multi.multiDrawElementsWEBGL(gl.TRIANGLES,r.counts,0,rec.index.format,r.offsets,0,r.length);
        else for(let i=0;i<r.length;i++)gl.drawElements(gl.TRIANGLES,r.counts[i],rec.index.format,r.offsets[i]);
      }else if(g.isInstancedBufferGeometry)gl.drawElementsInstanced(gl.TRIANGLES,count,rec.index.format,offset,g.instanceCount);
      else gl.drawElements(gl.TRIANGLES,count,rec.index.format,offset);
    }else gl.drawArrays(gl.TRIANGLES,first,count);
  }
  const opaque=[],transparent=[];
  let lastMat,frame=0;
  function gather(mesh,camera,stamp){
    if(!mesh.visible)return;
    // A patch or animal can enter only the second view. Update each
    // visible transform on demand, including its visible ancestors.
    if(mesh.poolFrame!==stamp){
      mesh.updateWorldMatrix(false,false);
      mesh.poolFrame=stamp;
    }
    const g=mesh.geometry;
    if(g&&mesh.layers.test(camera.layers)){
      if(mesh.frustumCulled){
        if(!g.boundingSphere)g.computeBoundingSphere();
        center.copy(g.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
        if(view.outside(center,g.boundingSphere.radius*mesh.matrixWorld.getMaxScaleOnAxis()))return;
      }
      (mesh.material.transparent?transparent:opaque).push(mesh);
    }
    const children=mesh.children;
    for(let i=0;i<children.length;i++)gather(children[i],camera,stamp);
  }
  function render(scene,camera,baking=false){
    if(!scene.visible)return;
    lastMat=null;
    opaque.length=transparent.length=0;
    // A static sun bake can precede the movement of the island.
    gather(scene,camera,baking?-frame:frame);
    for(const m of opaque)draw(m,scene,camera,scene.overrideMaterial||m.material);
    for(const m of transparent)draw(m,scene,camera,scene.overrideMaterial||m.material);
  }
  function compile(m){
    if(!programs.has(m)&&!gl.isContextLost())link(m);
  }
  function needsUpload(tex){
    return !!(tex?.image&&!tex.isRenderTargetTexture&&(!images.has(tex)||images.get(tex).version!==tex.version));
  }
  function setSkipLevels(n){
    const next=n>0?Math.floor(n):0;
    // Reduced ASTC storage cannot grow in place. Reuse the original bytes,
    // releasing old handles before the next frame allocates any larger ones.
    if(next<skipLevels)for(const [tex,rec] of images){
      if(rec.skip>next&&tex.asset instanceof Uint8Array)install(tex,tex.asset,readKtx2(tex.asset));
    }
    skipLevels=next;
  }
  function uploadTexture(tex){
    if(gl.isContextLost()||!needsUpload(tex))return false;
    sample(tex,12);
    return true;
  }
  function uploadGeometry(g){
    if(gl.isContextLost()||!g||geometries.has(g))return false;
    geometry(g);
    return true;
  }
  function prepareTarget(rt){
    if(gl.isContextLost()||!rt||targets.has(rt))return false;
    targetBuffer(rt);
    if(fbo!==null){gl.bindFramebuffer(gl.FRAMEBUFFER,fbo=null);}
    return true;
  }
  function dispose(){
    for(const cache of [geometries,programs,targets,images])for(const key of cache.keys())key.dispose();
    for(const handle of linking)gl.deleteProgram(handle);
    linking.clear();
    for(const buffer of environment)gl.deleteBuffer(buffer);
    gl.deleteTexture(fallback);
  }
  const pixel=new Uint8Array(4);
  function hasPicture(){
    const x=gl.drawingBufferWidth,y=gl.drawingBufferHeight;
    if(!x||!y)return false;
    for(const u of [.5,.25,.75]){
      pixel.fill(0);
      gl.readPixels(x*u|0,y*u|0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      if(pixel[0]||pixel[1]||pixel[2])return true;
    }
    return false;
  }
  const api={domElement:canvas,setView,setRenderTarget,clear,discardDepth,copy,render,fullscreen,compile,
    hasPicture,get lost(){return gl.isContextLost();},
    needsUpload,uploadTexture,uploadGeometry,prepareTarget,dispose,reset,
    hasTexture(tex){return images.has(tex);},
    setSkipLevels,
    get astc(){return !!astc;},
    get renderer(){return rendererName;},
    get frame(){return frame;},
    beginFrame,setSize(x,y){canvas.width=x;canvas.height=y;w=h=0;}};
  reset();
  return api;
}
module.exports={createDevice};
