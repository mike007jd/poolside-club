'use strict';
const assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {createGame}=require('../src/game-core.js');
const {LOWER,UPPER,FOREARM,WRIST}=require('../src/arm.js');
const {probe}=require('../src/stroke.js');
const {frustum,palmRange}=require('../src/visibility.js');
const {cameraYaw,cameraPitch}=require('../src/turn.js');

// Compare the cheap joint bounds with actual skinned vertices on both
// sides of the surface. A clipped triangle must miss one common plane.
function visibility(T,rigs,source){
  const view=frustum(),camera=new T.PerspectiveCamera(63,16/9,.012,200);
  const a=new T.Vector3(),b=new T.Vector3(),projected=new T.Vector3();
  const plain=rigs[1].geometry.index.count;
  const shared=[];
  const swimmer=require('../src/swimmer.js').makeSwimmer(T,(geometry,palette,side)=>{
    const mesh=new T.Mesh(geometry);
    shared.push({mesh,clip:palmRange(T,geometry,palette,plain,-side)});
    return mesh;
  },source,true);
  assert.equal(shared[0].mesh.geometry,shared[1].mesh.geometry);
  const hands=rigs.map(({geometry,palette,mesh},index)=>{
    const g=geometry.clone(),{position,rig}=g.attributes;
    const clip=palmRange(T,g,palette,plain),idx=g.index.array;
    assert.deepEqual(idx.subarray(plain),geometry.index.array.subarray(plain),'腕带顺序不能改变');
    let palm;
    return (mirror,frame)=>{
      mesh.updateMatrixWorld();
      const start=clip(mesh.matrixWorld,view);
      const other=shared[index];
      other.mesh.updateMatrixWorld();
      assert.equal(other.clip(other.mesh.matrixWorld,view,frame),start,'共享网格的左右手裁剪范围须与独立网格相同');
      if(!start)return false;
      assert(start<plain&&start%3===0);
      palm??=new Set(idx.subarray(0,start));
      let common=63;
      for(const v of palm){
        a.fromBufferAttribute(position,v);b.copy(a);
        a.applyMatrix4(palette[rig.getX(v)]).lerp(b.applyMatrix4(palette[rig.getY(v)]),rig.getZ(v));
        a.applyMatrix4(mesh.matrixWorld);
        const {x,y,z}=projected.copy(a).applyMatrix4(camera.matrixWorldInverse);
        const dx=x*camera.projectionMatrix.elements[0],dy=y*camera.projectionMatrix.elements[5];
        const hidden=mirror&&(camera.position.y<0?a.y<-.016:a.y>.014);
        common&=(z>0?1:0)|(dx> -z?2:0)|(dx<z?4:0)|(dy> -z?8:0)|(dy<z?16:0)|(hidden?32:0);
      }
      assert(common,'不能裁掉画面内的手指或水中倒影');
      return true;
    };
  });
  let clipped=0,drawn=0,frame=0;
  return s=>{
    if(!s)return assert(clipped&&drawn);
    swimmer.update(s);frame++;
    for(const sign of [1,-1]){
      camera.position.set(s.x,s.y*sign,s.z);
      camera.rotation.set(cameraPitch(s)*sign,-cameraYaw(s),(s.roll+s.twist)*sign,'YXZ');
      camera.updateMatrixWorld();view.prepare(camera,sign<0);
      for(const test of hands)if(test(sign<0,frame))clipped++;else drawn++;
    }
  };
}

// Use the scanned fingers, not the controller, to check first contact.
function fingerBounds(T,{geometry,palette,mesh}){
  const {position,rig}=geometry.attributes,tip=[];
  for(let i=0;i<position.count;i++)if(position.getZ(i)<-.125||rig.getX(i)>=49)tip.push(i);
  const p=new T.Vector3(),q=new T.Vector3();
  return s=>{
    mesh.updateMatrixWorld();
    let gap=Infinity,low=Infinity;
    for(const i of tip){
      p.fromBufferAttribute(position,i);q.copy(p);
      p.applyMatrix4(palette[rig.getX(i)]).lerp(q.applyMatrix4(palette[rig.getY(i)]),rig.getZ(i));
      p.applyMatrix4(mesh.matrixWorld);
      gap=Math.min(gap,s.venue.length/2+s.heading*p.z);
      low=Math.min(low,p.y);
    }
    return {gap,low};
  };
}

module.exports=function stroke(T,swimmer,rigs,type,source){
  const {position,rig}=rigs[0].geometry.attributes;
  let hinge=0,upper=0;
  for(let j=0;j<position.count;j++){
    const z=position.getZ(j);
    if(z>.024&&z<.09)assert.equal(rig.getX(j),FOREARM,'手表和腕带必须与皮肤同骨');
    if(Math.abs(z-LOWER)<.001&&rig.getX(j)>=WRIST&&rig.getX(j)<FOREARM)hinge++;
    if(z>LOWER+.09&&rig.getX(j)===FOREARM-1)upper++;
  }
  assert(hinge>=24&&upper>=96,'肘和上臂不能与整条前臂绑在一起');
  const v=new T.Vector3();
  const game=createGame({layers(){},stop(){},play(){}},createClub({},'sunset'));
  const s=game.s;
  s.club.setHand(type);
  game.standby();
  const checkView=visibility(T,rigs,source);
  const tip=rigs.map(r=>fingerBounds(T,r));
  let high=0,catchWater=0,entries=0,turn=false,tuck=false,glide=false;
  for(let i=0;i<1900;i++){
    if(i%25===0&&!s.turn){
      const x=i%50?.24:.76;
      game.input('down',x,.3,1);game.input('up',x,.67,1);
    }
    game.tick(1/60);
    if(s.turn)turn=true;
    if(turn&&!s.turn)break;
    swimmer.update(s);
    if(i%67===0)checkView(s);
    for(const [j,a] of s.arms.entries()){
      const p=a.pose,{palette}=rigs[j];
      const segment=(i,k)=>Math.hypot(p[i]-p[k],p[i+1]-p[k+1],p[i+2]-p[k+2]);
      assert(Math.abs(segment(0,6)-LOWER)<1e-6&&Math.abs(segment(6,9)-UPPER)<1e-6);
      // The matrices the vertex shader uses must actually follow the
      // two joints. Checking only the guide would miss a rigid sleeve.
      const near=(joint,z,bone)=>{
        v.set(0,0,z).applyMatrix4(palette[bone]);
        assert(Math.hypot(v.x-p[joint]*a.side,v.y+s.y-p[joint+1],v.z+p[joint+2])<1e-5);
      };
      if(!s.streamline){
        near(6,LOWER,FOREARM);
        near(6,LOWER,FOREARM-1);
        near(9,LOWER+UPPER,FOREARM-1);
      }
      if(s.turn){
        if(s.turn>.51&&s.turn<.63){
          assert(p[2]<-.55,'翻滚前推水到髋旁');tuck=true;
        }
        if(s.turn>1.74&&s.turn<2.7){
          assert(p[0]<.03&&p[2]>.37,'蹬出时先叠掌再滑行');glide=true;
        }
        continue;
      }
      assert(p[2]<.4,'普通划水时手腕过度前探');
      const forward=palette[0].elements;
      const align=(-(p[0]-p[6])*a.side*forward[8]-(p[1]-p[7])*forward[9]+(p[2]-p[8])*forward[10])/LOWER;
      assert(align>Math.cos(36*Math.PI/180),'回臂时手腕过折');
      if(a.phase>.66&&a.phase<.747)assert(tip[j](s).low>0,'指尖不能在空中移臂时提前入水');
      if(a.phase>.816&&a.phase<.85&&p[1]>.005){
        assert(tip[j](s).low<0&&a.entered,'先入指尖，再入手腕');
      }
      if(a.phase>.24&&a.phase<.34&&p[7]>p[1]+.08)catchWater++;
      if(a.phase>.62&&a.phase<.74&&p[7]>p[1]+.04&&probe(s,j,p,.159).y>0)high++;
      if(a.phase>.85&&a.phase<.95&&a.entered)entries++;
    }
  }
  assert(turn&&catchWater&&high&&entries&&tuck&&glide,'划水应有抱水、高肘移臂、入水和转身');
  checkView();
  for(const mode of ['open','breast','finish']){
    s.club.setSetting('calm',mode==='open');game.standby();game.startRound();
    if(mode==='breast')s.scull=require('../src/swim-state.js').newScull();
    if(mode==='finish'){
      const race=require('../src/race.js');
      s.race=race.begin(race.course('sprint',1));s.heading=-1;s.body=s.yaw=Math.PI;s.lengths=1;
    }
    s.advance=24;s.distance=25*s.lengths+s.advance;s.speed=1.95;
    for(let frame=0;frame<90&&s.turn<.549&&s.touch<1;frame++)game.tick(1/60);
    swimmer.update(s);
    assert(mode==='finish'?s.touch===1:s.turn>=.549);
    for(const [i,a] of s.arms.entries()){
      const active=mode==='breast'||a.side===(s.touchSide||s.entry.front);
      const {gap}=tip[i](s);
      assert(active?Math.abs(gap)<.002:gap>.12,type+' '+mode+' 触壁距离 '+gap);
    }
  }
};
