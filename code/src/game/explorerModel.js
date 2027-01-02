import * as THREE from 'three';

// Original articulated explorer; visual joints never enter gameplay or saves.
export function createExplorerModel(appearance = 'boy') {
  const root=new THREE.Group();root.name='island-explorer';
  const visual=new THREE.Group();visual.name='explorer-body';visual.scale.setScalar(0.9);root.add(visual);
  const geometries=new Set(),materials=new Set();
  const sphere=new THREE.SphereGeometry(1,28,20);geometries.add(sphere);
  function material(color,roughness=0.8,extra={}){const m=new THREE.MeshStandardMaterial({color,roughness,...extra});materials.add(m);return m;}
  const skin=material('#edbd92',0.65),shirt=material('#d87954'),pants=material('#46666b'),boots=material('#65513e'),sole=material('#3c403b'),hair=material('#503d30');
  const canvas=material('#74866a'),strap=material('#b99463'),brass=material('#d4b370',0.45,{metalness:0.25}),eye=material('#253b39',0.3),ivory=material('#fff1d4');
  const hatMaterial=material('#efc881',0.95);
  const band = material('#257e7c'), trim = material('#ffd16a');
  const hairLight = material('#75462e'), cheeks = material('#ef9277');
  const shortHair = new THREE.Group(), braids = new THREE.Group();
  shortHair.name = 'explorer-short-hair';
  braids.name = 'explorer-braids';
  const weave=new Uint8Array(128*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<128;x++){
    const k=(y*128+x)*4,tone=0.87+0.1*Math.sin(x*Math.PI/2)*Math.cos(y*Math.PI/2)+0.025*Math.sin(x*0.7+y);
    weave[k]=Math.round(255*tone);weave[k+1]=Math.round(250*tone);weave[k+2]=Math.round(225*tone);weave[k+3]=255;
  }
  const texture=new THREE.DataTexture(weave,128,64);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.colorSpace=THREE.SRGBColorSpace;texture.needsUpdate=true;hatMaterial.map=texture;
  function mesh(g,m,x,y,z,parent=visual){geometries.add(g);const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;parent.add(o);return o;}
  function oval(m,x,y,z,sx,sy,sz,parent=visual){const o=mesh(sphere,m,x,y,z,parent);o.scale.set(sx,sy,sz);return o;}
  function capsule(m,r,length,x,y,z,parent=visual){return mesh(new THREE.CapsuleGeometry(r,length,8,20),m,x,y,z,parent);}
  capsule(shirt,0.225,0.22,0,0.83,0).scale.set(1,1,0.8);
  oval(pants,0,0.54,0,0.22,0.145,0.16);
  // Shirt placket, collar and small buttons catch the light without hard boxes.
  for(let i=0;i<3;i++)oval(brass,0,0.78+i*0.085,-0.187,0.014,0.014,0.009);
  for(const side of [-1,1]){const collar=oval(ivory,side*0.065,1.04,-0.12,0.085,0.025,0.055);collar.rotation.z=side*0.3;}
  capsule(skin,0.075,0.09,0,1.12,0);
  const head=new THREE.Group();head.name='explorer-head';head.position.y=1.31;visual.add(head);
  oval(skin,0,0,0,0.215,0.245,0.205,head);
  head.add(shortHair, braids);
  oval(hair,0,.077,.053,.225,.177,.185,head);
  const eyes = [];
  for(const side of [-1,1]){
    oval(skin,side*0.211,-0.015,0,0.04,0.064,0.035,head);
    const pupil = new THREE.Group();
    pupil.position.set(side*.081,.017,-.185);
    head.add(pupil);
    eyes.push(pupil);
    oval(eye,0,0,0,.025,.036,.016,pupil);
    oval(ivory,.006,.011,-.014,.008,.009,.005,pupil);
    oval(ivory,-.007,-.014,-.014,.004,.004,.003,pupil);
    const brow=oval(hair,side*0.076,0.087,-0.182,0.036,0.01,0.012,head);brow.rotation.z=side*0.09;
    oval(cheeks,side*.128,-.043,-.159,.035,.017,.009,head).rotation.y=-side*.58;
    oval(hair,side*0.182,0.13,0.025,0.04,0.12,0.11,head);
  }
  // Two silhouettes on the same articulated head. Keep the shoulder perch clear.
  for (const side of [-1, 1]) {
    oval(hair,side*.17,.094,-.096,.049,.103,.063,head).rotation.z=side*.26;
    oval(hair,side*.083,.16,-.127,.106,.051,.067,braids).rotation.z=-side*.4;
    for (let i=0; i<4; i++) {
      const x = side*(.204 + i*.012);
      oval(i%2 ? hair : hairLight,x,-.048-i*.054,.075,.056-i*.004,.062,.071,braids).rotation.z=side*(i%2 ? .48 : -.48);
    }
    oval(band,side*.246,-.253,.075,.049,.025,.051,braids);
    oval(hair,side*.254,-.292,.075,.036,.05,.045,braids).rotation.z=side*.28;
  }
  for (let i=-2; i<=2; i++) {
    oval(i===1 ? hairLight : hair,i*.062,.157+.012*Math.cos(i*3),-.152+.012*i*i,
      .047,.069,.054,shortHair).rotation.z=-.46+i*.12;
  }
  oval(skin,0,-.027,-.204,.026,.027,.022,head);
  const smileCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(-0.039,-0.095,-0.184),new THREE.Vector3(0,-0.104,-0.19),new THREE.Vector3(0.039,-0.095,-0.184)]);
  mesh(new THREE.TubeGeometry(smileCurve,12,0.005,5,false),hair,0,0,0,head);
  const hat=new THREE.Group();visual.add(hat);
  const brimProfile=[[0,0],[0.23,0],[0.34,-0.015],[0.375,0],[0.385,0.018],[0.35,0.032],[0.24,0.044],[0,0.04]].map(([r,y])=>new THREE.Vector2(r,y));
  mesh(new THREE.LatheGeometry(brimProfile,48),hatMaterial,0,1.51,0,hat);
  const hatProfile=[[0.25,0],[0.25,0.05],[0.233,0.16],[0.205,0.21],[0.15,0.235],[0,0.24]].map(([r,y])=>new THREE.Vector2(r,y));
  mesh(new THREE.LatheGeometry(hatProfile,48),hatMaterial,0,1.54,0,hat);
  mesh(new THREE.CylinderGeometry(.249,.253,.06,48),band,0,1.594,0,hat);
  mesh(new THREE.TorusGeometry(.25,.005,6,48),trim,0,1.619,0,hat).rotation.x=Math.PI/2;
  const flower = new THREE.Group(), compass = new THREE.Group();
  hat.add(flower,compass);
  flower.position.set(-.151,1.616,-.204); flower.rotation.y=.64;
  for (let i=0; i<5; i++) {
    const a=i*Math.PI*2/5;
    oval(ivory,Math.sin(a)*.046,Math.cos(a)*.046,0,.029,.045,.016,flower).rotation.z=-a;
  }
  oval(trim,0,0,-.017,.034,.034,.022,flower);
  compass.position.set(.137,1.61,-.215); compass.rotation.y=-.57;
  oval(brass,0,0,0,.063,.063,.017,compass);
  oval(ivory,0,0,-.012,.052,.052,.01,compass);
  for (const side of [-1,1]) {
    const needle=mesh(new THREE.ConeGeometry(.015,.048,6),side>0?shirt:band,
      side*.009,side*.021,-.024,compass);
    needle.rotation.z=(side>0 ? 0 : Math.PI)-.4;
  }
  function setAppearance(id) {
    const girl = id === 'girl';
    shortHair.visible = compass.visible = !girl;
    braids.visible = flower.visible = girl;
    shirt.color.set(girl ? '#139995' : '#e76b3f');
    band.color.set(girl ? '#d84750' : '#187373');
    canvas.color.set(girl ? '#af5b42' : '#416750');
    pants.color.set(girl ? '#384d71' : '#40606b');
    hair.color.set(girl ? '#56302a' : '#462a20');
  }
  setAppearance(appearance);
  // A soft canvas pack with rolled blanket, flap, straps and brass buckle.
  const pack=new THREE.Group();visual.add(pack);
  const shoulderPerch = new THREE.Object3D();
  shoulderPerch.position.set(-0.31, 1.035, 0.035);
  visual.add(shoulderPerch);
  oval(canvas,0,0.82,0.245,0.19,0.235,0.105,pack);
  oval(canvas,0,1.005,0.28,0.185,0.065,0.095,pack);
  const blanket=capsule(strap,0.065,0.24,0,0.61,0.29,pack);blanket.rotation.z=Math.PI/2;
  for(const side of [-1,1]){
    oval(strap,side*0.12,0.84,0.32,0.018,0.19,0.017,pack);
    const shoulderStrap=new THREE.CatmullRomCurve3([
      new THREE.Vector3(side*0.16,0.65,-0.16),new THREE.Vector3(side*0.185,0.98,-0.14),
      new THREE.Vector3(side*0.17,1.09,-0.02),new THREE.Vector3(side*0.16,1.04,0.18),new THREE.Vector3(side*0.15,0.84,0.315),
    ]);
    mesh(new THREE.TubeGeometry(shoulderStrap,20,0.025,8,false),canvas,0,0,0,pack);
    mesh(new THREE.TorusGeometry(0.028,0.006,6,12),brass,side*0.12,0.74,0.339,pack);
  }
  const legs=[],arms=[];
  for(const side of [-1,1]){
    const leg=new THREE.Group();leg.name=side<0?'left-leg':'right-leg';leg.position.set(side*0.115,0.53,0);visual.add(leg);
    capsule(pants,0.087,0.16,0,-0.12,0,leg);
    const knee=new THREE.Group();knee.name=side<0?'left-knee':'right-knee';knee.position.y=-0.26;leg.add(knee);
    capsule(pants,0.073,0.1,0,-0.075,0,knee);
    const ankle=new THREE.Group();ankle.name=side<0?'left-ankle':'right-ankle';ankle.position.y=-.185;knee.add(ankle);
    oval(boots,0,0,-0.04,0.095,0.075,0.145,ankle);
    oval(sole,0,-0.052,-0.045,0.099,0.022,0.15,ankle);
    for(let j=0;j<3;j++)oval(strap,0,.035+j*0.018,-0.155,0.05,0.006,0.007,ankle);
    legs.push({leg,knee,ankle});
    const arm=new THREE.Group();arm.name=side<0?'left-arm':'right-arm';arm.position.set(side*0.265,1,0);arm.rotation.z=side*0.08;visual.add(arm);
    capsule(shirt,0.075,0.1,0,-0.09,0,arm);
    oval(ivory,0,-.152,0,.078,.018,.078,arm);
    capsule(skin,0.058,0.09,0,-0.19,0,arm);
    const elbow=new THREE.Group();elbow.position.y=-0.26;arm.add(elbow);
    capsule(skin,0.054,0.105,0,-0.09,0,elbow);
    const hand=oval(skin,0,-0.205,-0.01,0.06,0.075,0.045,elbow);hand.name=side<0?'left-hand':'right-hand';
    oval(skin,-side*0.043,-0.19,-0.025,0.025,0.043,0.027,elbow);
    arms.push({arm,elbow,hand});
  }
  const diveGear=new THREE.Group();diveGear.name='explorer-dive-gear';visual.add(diveGear);diveGear.visible=false;
  const maskMaterial=material('#187e85'),lensMaterial=material('#91e3df',.15,{transparent:true,opacity:.65}),tankMaterial=material('#e7b843');
  const diveMask=new THREE.Group();diveMask.name='diver-mask';head.add(diveMask);diveMask.visible=false;
  for(const side of [-1,1]){
    const rim=mesh(new THREE.TorusGeometry(.076,.014,8,20),maskMaterial,side*.078,.032,-.197,diveMask);rim.scale.y=.78;
    oval(lensMaterial,side*.078,.032,-.204,.063,.048,.013,diveMask);
  }
  oval(maskMaterial,0,-.075,-.23,.05,.035,.025,diveMask);
  mesh(new THREE.CylinderGeometry(.105,.105,.48,16),tankMaterial,0,.88,.32,diveGear);
  for(const y of [.64,1.12])oval(tankMaterial,0,y,.32,.105,.045,.105,diveGear);
  capsule(brass,.025,.045,0,1.185,.32,diveGear);
  for(const side of [-1,1])oval(maskMaterial,side*.16,.85,-.135,.018,.19,.018,diveGear);
  const hose=new THREE.CatmullRomCurve3([new THREE.Vector3(0,1.19,.32),new THREE.Vector3(.28,1.27,.20),new THREE.Vector3(.25,1.47,-.10),new THREE.Vector3(.02,1.46,-.185)]);
  mesh(new THREE.TubeGeometry(hose,22,.014,8,false),maskMaterial,0,0,0,diveGear);
  const fins=[];
  for(let i=0;i<legs.length;i++){
    const fin=new THREE.Group();fin.name=i===0?'left-fin':'right-fin';legs[i].ankle.add(fin);fin.visible=false;
    oval(maskMaterial,0,-.045,-.23,.105,.021,.235,fin);fins.push(fin);
  }
  let lastTime,wasDiving=false,motion=0,diveMotion=0,swimPhase=0;
  return {root, shoulderPerch, setAppearance,
    update(time,{moving=false,diving=false,riding=false,surfing=false,surfLean=0,fishing=false,jumping=false,carrying=false,shooting=false,reduceMotion=false}={}){
      const dt=lastTime===undefined||wasDiving!==diving?0:Math.min(0.1,Math.max(0,time-lastTime));lastTime=time;wasDiving=diving;
      motion=reduceMotion?0:THREE.MathUtils.lerp(motion,moving?1:0,1-Math.exp(-dt*14));
      hat.visible=!diving;pack.visible=!diving;diveGear.visible=diving;diveMask.visible=diving;
      const blink = reduceMotion || diving ? 1 : THREE.MathUtils.clamp(Math.abs(time%4.6-3.7)*12,.06,1);
      for (const pupil of eyes) pupil.scale.y=blink;
      braids.rotation.x = diving ? -.45 : reduceMotion ? 0 : .085*motion*Math.sin(time*10);
      diveMotion=reduceMotion?0:THREE.MathUtils.lerp(diveMotion,moving?1:0,1-Math.exp(-dt*4));
      if(diving&&!reduceMotion)swimPhase+=dt*(2.2+diveMotion*1.7);
      const effort=reduceMotion?0:.18+.82*diveMotion,breath=reduceMotion?0:Math.sin(swimPhase*.55);
      visual.rotation.x=diving?-Math.PI/2+.07+breath*.008:0;visual.position.z=diving?.78:0;
      visual.rotation.z=diving?(reduceMotion?0:Math.sin(swimPhase)*.012*effort):surfing?surfLean:0;
      fins.forEach(fin=>{fin.visible=diving;});
      legs.forEach(({leg,knee,ankle},i)=>{
        leg.rotation.z=riding?(i===0?-.84:.84):0;
        if(riding){leg.rotation.x=1.15;knee.rotation.x=-1.3;ankle.rotation.x=0;return;}
        const step=Math.sin(time*10+i*Math.PI),kick=Math.sin(swimPhase+i*Math.PI);
        leg.rotation.x=diving?.04+kick*.16*effort:surfing?.3:jumping?.22:step*.48*motion;
        knee.rotation.x=diving?-.12-(.5+.5*Math.sin(swimPhase+i*Math.PI-.65))*.20*effort:surfing?-.6:jumping?-.65:-Math.max(0,-step)*.55*motion;
        // Relaxed pointed ankles carry the entire boot and fin through each delayed kick.
        ankle.rotation.x=diving?-1.3+Math.sin(swimPhase+i*Math.PI-1)*.10*effort:0;
      });
      arms.forEach(({arm,elbow},i)=>{
        arm.rotation.z=diving?(i===0?-1:1)*(.24+breath*.035*(1-diveMotion)):surfing?(i===0?-0.65:0.65):(i===0?-0.08:0.08);
        arm.rotation.x=diving?.32+breath*.04*(1-diveMotion):surfing?-0.3:shooting?2.1:jumping?-0.65:fishing?0.95:carrying&&i===1?0.35+Math.sin(time*10)*0.18*motion:-Math.sin(time*10+i*Math.PI)*0.38*motion;
        elbow.rotation.x=diving?2.05-diveMotion*.22+breath*.04*(1-diveMotion):shooting?0.25:fishing?0.95:carrying&&i===1?0.4:0.07+Math.max(0,Math.sin(time*10+i*Math.PI))*0.18*motion;
        elbow.rotation.z=diving?(i===0?1:-1)*.5:0;
        arm.rotation.y=diving?(i===0?-1:1)*(.08+breath*.05*(1-diveMotion)):fishing?(i?0.45:-0.45):0;
      });
      if(riding)arms.forEach(({arm,elbow})=>{arm.rotation.x=1.27;elbow.rotation.x=.51;});
      head.rotation.x=diving?1.02+breath*.015:0;
      head.rotation.y=diving?breath*.018:reduceMotion||moving||fishing||jumping?0:Math.sin(time*.45)*.045;
      visual.position.y=diving?.05+breath*.006:surfing?-0.12:reduceMotion||jumping?0:Math.sin(time*2)*0.006*(1-motion);
    },
    gripPosition(target=new THREE.Vector3()){root.updateWorldMatrix(true,true);return arms[1].hand.getWorldPosition(target);},
    dispose(){root.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());texture.dispose();},
  };
}
