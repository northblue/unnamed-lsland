import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Original scarlet macaw. Feather surfaces include curved vanes, a raised rachis and fine barbs.
export function createParrotModel() {
  const root=new THREE.Group();root.name='scarlet-macaw';
  const geometries=new Set(),materials=new Set();
  const sphere=new THREE.SphereGeometry(1,32,24);geometries.add(sphere);
  function mat(color,extra={}) {const m=new THREE.MeshStandardMaterial({color,roughness:.72,...extra});materials.add(m);return m;}
  const red=mat('#c72e32'),ivory=mat('#f5e7d5'),horn=mat('#333536',{roughness:.44}),toe=mat('#7e7976'),iris=mat('#f3cc70',{roughness:.3}),pupil=mat('#121b1b',{roughness:.16}),shine=mat('#ffffff',{roughness:.1});
  const plumage=mat('#ffffff',{vertexColors:true,side:THREE.DoubleSide,roughness:.82});
  function oval(material,x,y,z,sx,sy,sz,parent=root) {const m=new THREE.Mesh(sphere,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m;}
  function tube(points,r,material,parent=root,segments=16) {const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),segments,r,7,false);geometries.add(g);const m=new THREE.Mesh(g,material);parent.add(m);return m;}
  function feather(length,width,base,tip) {
    const positions=[],colors=[],uvs=[],indices=[],c=new THREE.Color(),a=new THREE.Color(base),b=new THREE.Color(tip),rows=20,cols=6;
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++) {
      const t=i/rows,s=j/cols*2-1,w=width*Math.pow(Math.sin(Math.PI*(.035+t*.965)),.68)*(1-.08*Math.sin(t*71));
      positions.push(s*w,-t*length,Math.sin(t*Math.PI)*width*.24+(1-s*s)*width*.14);
      const barb=.94+.06*Math.sin(t*160+Math.abs(s)*17),shaft=Math.exp(-s*s*100)*.12;
      c.copy(a).lerp(b,THREE.MathUtils.smoothstep(t,.45,1)).multiplyScalar(barb+shaft);colors.push(c.r,c.g,c.b);uvs.push(j/cols,t);
      if(i<rows&&j<cols){const k=i*(cols+1)+j;indices.push(k,k+1,k+cols+1,k+1,k+cols+2,k+cols+1);}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();return g;
  }
  function putFeather(parts,length,width,color,tip,x,y,z,rx=0,ry=0,rz=0) {
    const g=feather(length,width,color,tip);g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)),new THREE.Vector3(1,1,1)));parts.push(g);
  }
  function batch(parts,parent,name) {const g=mergeGeometries(parts);parts.forEach(p=>p.dispose());geometries.add(g);const m=new THREE.Mesh(g,plumage);m.name=name;parent.add(m);return m;}
  const body=new THREE.Group();root.add(body);
  oval(red,0,.34,.025,.153,.243,.128,body);
  oval(red,0,.50,-.018,.117,.145,.108,body);
  const breast=[];
  for(let row=0;row<9;row++)for(let col=0;col<14;col++) {
    const a=col/14*Math.PI*2+(row%2)*.19,y=.52-row*.036,r=Math.sqrt(Math.max(.14,1-((y-.34)/.25)**2));
    putFeather(breast,.065,.021,'#cc3434','#e1503c',Math.sin(a)*.151*r,y,.025+Math.cos(a)*.127*r,0,a,Math.sin(a)*.08);
  }
  batch(breast,body,'overlapping-body-feathers');
  const tail=new THREE.Group();tail.name='macaw-tail';tail.position.set(0,.19,.12);tail.rotation.x=-.32;body.add(tail);
  const tailParts=[];
  for(let i=-3;i<=3;i++)putFeather(tailParts,.69-Math.abs(i)*.10,.027,i===0?'#b93238':'#227ca1',i===0?'#c95744':'#164d80',i*.018,0,Math.abs(i)*.007,0,0,i*.035);
  batch(tailParts,tail,'seven-long-tail-feathers');
  const wings=[];
  for(const side of [-1,1]) {
    const wing=new THREE.Group();wing.name=side<0?'macaw-left-wing':'macaw-right-wing';wing.position.set(side*.132,.47,.045);body.add(wing);wings.push(wing);
    oval(red,side*.025,-.09,0,.063,.178,.101,wing);
    const feathers=[];
    for(let i=0;i<11;i++)putFeather(feathers,.25+i*.009,.027,'#2484ae','#1b467b',side*.056,-.09+i*.008,-.07+i*.015,0,side*Math.PI/2,side*(i-5)*.028);
    for(let row=0;row<3;row++)for(let i=0;i<8;i++)putFeather(feathers,.095,.024,row===2?'#e1b335':'#d33432',row===2?'#f3d65b':'#e4513c',side*(.071+row*.003),.025-row*.050,-.074+i*.020,0,side*Math.PI/2,side*(i-4)*.024);
    batch(feathers,wing,'layered-wing-coverts-and-primaries');
  }
  const head=new THREE.Group();head.name='macaw-head';head.position.set(0,.58,-.025);body.add(head);
  oval(red,0,.052,-.01,.12,.132,.111,head);
  const crown=[];
  for(let row=0;row<4;row++)for(let i=0;i<9;i++) {
    const a=i/9*Math.PI*2;
    putFeather(crown,.037,.014,'#d63235','#e65640',Math.sin(a)*(.065+row*.012),.167-row*.026,Math.cos(a)*(.06+row*.011),0,a,0);
  }
  batch(crown,head,'crown-and-neck-feather-layers');
  const eyes=[];
  for(const side of [-1,1]) {
    oval(ivory,side*.104,.045,-.068,.025,.073,.079,head);
    const eye=new THREE.Group();eye.name=side<0?'macaw-left-eye':'macaw-right-eye';eye.position.set(side*.128,.077,-.085);head.add(eye);eyes.push(eye);
    oval(ivory,0,0,0,.008,.024,.024,eye);oval(iris,side*.006,0,0,.005,.016,.016,eye);oval(pupil,side*.010,0,-.002,.003,.009,.010,eye);oval(shine,side*.013,.005,-.006,.002,.003,.003,eye);
    for(let i=0;i<5;i++)tube([[side*.126,.031-i*.008,-.105],[side*.130,.025-i*.008,-.080],[side*.123,.02-i*.008,-.052]],.0016,red,head,10);
  }
  // Tapered upper mandible follows a hooked centreline, rather than a cone.
  const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(0,.073,-.10),new THREE.Vector3(0,.074,-.168),new THREE.Vector3(0,.020,-.226),new THREE.Vector3(0,-.047,-.195)]);
  const frames=curve.computeFrenetFrames(28,false),positions=[],colors=[],indices=[],c=new THREE.Color();
  for(let i=0;i<=28;i++)for(let j=0;j<=20;j++) {
    const t=i/28,a=j/20*Math.PI*2,p=curve.getPoint(t),r=.052*Math.pow(1-t,.65)+.001;
    const n=frames.normals[i],b=frames.binormals[i];positions.push(p.x+r*(n.x*Math.cos(a)+b.x*Math.sin(a)),p.y+r*(n.y*Math.cos(a)+b.y*Math.sin(a)),p.z+r*(n.z*Math.cos(a)+b.z*Math.sin(a)));
    c.set('#efe0bb').lerp(new THREE.Color('#333536'),THREE.MathUtils.smoothstep(t,.68,.98));colors.push(c.r,c.g,c.b);
    if(i<28&&j<20){const k=i*21+j;indices.push(k,k+21,k+1,k+1,k+21,k+22);}
  }
  const beakGeometry=new THREE.BufferGeometry();beakGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));beakGeometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));beakGeometry.setIndex(indices);beakGeometry.computeVertexNormals();geometries.add(beakGeometry);
  const beak=new THREE.Mesh(beakGeometry,mat('#ffffff',{vertexColors:true,roughness:.5}));beak.name='hooked-upper-beak';head.add(beak);
  const jaw=new THREE.Group();jaw.name='macaw-lower-jaw';jaw.position.set(0,-.015,-.10);head.add(jaw);
  oval(horn,0,-.018,-.045,.038,.027,.061,jaw);
  for(const side of [-1,1])oval(horn,side*.040,.068,-.137,.009,.006,.010,head);
  const feet=new THREE.Group();feet.name='macaw-gripping-feet';root.add(feet);
  for(const side of [-1,1]) {
    tube([[side*.068,.17,.015],[side*.073,.08,-.005],[side*.075,.012,0]],.018,toe,feet);
    for(const direction of [-1,1])for(const offset of [-1,1]) {
      const x=side*.075+offset*.012,z=direction*.065;
      tube([[x,.018,0],[x+offset*.012,.004,z*.55],[x+offset*.015,-.03,z],[x+offset*.014,-.055,z*.8]],.009,toe,feet,12);
      tube([[x+offset*.014,-.055,z*.8],[x+offset*.014,-.06,z*.62],[x+offset*.012,-.047,z*.51]],.004,horn,feet,8);
      for(let k=0;k<3;k++)oval(ivory,x+offset*.008,.012-k*.009,direction*(.022+k*.013),.010,.002,.004,feet);
    }
  }
  root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  return {root,update(time,{reduceMotion=false,daylight=1,chat='idle',flight=0,flightTime=0}={}) {
    const t=reduceMotion?0:time,phase=((t%23)+23)%23,preen=reduceMotion||chat!=='idle'||flight>0?0:Math.sin(Math.PI*THREE.MathUtils.clamp((phase-14)/4,0,1))**2;
    head.rotation.set(-preen*.52,Math.sin(t*.43)*.20*(1-preen)+preen*1.15,Math.sin(t*.7)*.055+preen*.27);
    body.scale.y=1+(reduceMotion?0:Math.sin(t*1.8)*.008);tail.rotation.z=reduceMotion?0:Math.sin(t*.7)*.025;
    const flap = reduceMotion ? 0 : Math.sin(flightTime * 28);
    body.rotation.x = flight * 0.38;
    feet.rotation.x = flight * 0.55;
    wings.forEach((wing, i) => {
      const side = i === 0 ? -1 : 1;
      wing.rotation.z = side * (preen * 0.10 + flight * (1.35 + flap * 0.58));
      wing.rotation.y = -side * preen * 0.13;
    });
    const blink=reduceMotion?1:daylight<.15&&chat==='idle'?.18:((t%4.7)<.13?.12:1);eyes.forEach(e=>{e.scale.y=blink;});jaw.rotation.x=reduceMotion?0:chat==='speaking'?-(.04+Math.max(0,Math.sin(t*13))*.17):0;
    if(chat==='thinking'&&!reduceMotion){head.rotation.z=.12+Math.sin(t*1.2)*.05;head.rotation.y=Math.sin(t*.7)*.08;}
  },dispose(){root.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}};
}
