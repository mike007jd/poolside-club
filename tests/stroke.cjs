'use strict';
const assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {createGame}=require('../src/game-core.js');
const {LOWER,UPPER,FOREARM,WRIST}=require('../src/arm.js');
const {probe}=require('../src/stroke.js');

module.exports=function stroke(T,swimmer,rigs){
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
  game.standby();
  let high=0,catchWater=0,entries=0,turn=false;
  for(let i=0;i<1900;i++){
    if(i%25===0&&!s.turn){
      const x=i%50?.24:.76;
      game.input('down',x,.3,1);game.input('up',x,.67,1);
    }
    game.tick(1/60);
    if(s.turn)turn=true;
    if(turn&&!s.turn)break;
    swimmer.update(s);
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
      if(s.turn)continue;
      assert(p[2]<.4,'普通划水时手腕过度前探');
      if(a.phase>.24&&a.phase<.34&&p[7]>p[1]+.08)catchWater++;
      if(a.phase>.62&&a.phase<.74&&p[7]>p[1]+.04&&probe(s,j,p,.159).y>0)high++;
      if(a.phase>.85&&a.phase<.95&&a.entered)entries++;
    }
  }
  assert(turn&&catchWater&&high&&entries,'划水应有抱水、高肘移臂、入水和转身');
};
