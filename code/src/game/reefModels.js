import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Original geometry. Curved, tapered tissue replaces straight cylinders and overlapping balls.
function branch(points, radius, tip = .008, segments = 7, sides = 8) {
  const curve=new THREE.CatmullRomCurve3(points),frames=curve.computeFrenetFrames(segments,false);
  const positions=[],colors=[],indices=[],uvs=[];
  for(let i=0;i<=segments;i++) {
    const t=i/segments,p=curve.getPoint(t),r=THREE.MathUtils.lerp(radius,tip,t),n=frames.normals[i],b=frames.binormals[i];
    for(let j=0;j<=sides;j++) {
      const a=j/sides*Math.PI*2,texture=1+.065*Math.sin(j*3.7+i*2.8),shade=.7+.2*t+.1*Math.sin(a+.8);
      positions.push(p.x+r*texture*(n.x*Math.cos(a)+b.x*Math.sin(a)),p.y+r*texture*(n.y*Math.cos(a)+b.y*Math.sin(a)),p.z+r*texture*(n.z*Math.cos(a)+b.z*Math.sin(a)));
      // Pale growing tips and shaded crevices, independent of instance colour.
      const pale=THREE.MathUtils.smoothstep(t,.65,1);
      colors.push(shade+pale*.16,shade+pale*.23,shade+pale*.25);uvs.push(j/sides,t);
      if(i<segments&&j<sides){const k=i*(sides+1)+j;indices.push(k,k+sides+1,k+1,k+1,k+sides+1,k+sides+2);}
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();return g;
}
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
export function createCoralGeometry(kind) {
  const parts=[];
  if(kind===0) {
    for(let i=0;i<7;i++) {
      const a=i*2.399,h=.36+(i%3)*.12,r=.24+(i%2)*.06;
      const end=v(Math.cos(a)*r,h,Math.sin(a)*r);
      parts.push(branch([v(0,-.03,0),v(Math.cos(a)*.07,h*.4,Math.sin(a)*.07),end],.061,.025));
      for(const side of [-1,1]) {
        const tip=end.clone().add(v(Math.cos(a+side*.7)*.18,.17+(i%2)*.06,Math.sin(a+side*.7)*.18));
        const middle=end.clone().lerp(tip,.5);middle.y+=.025;
        parts.push(branch([end,middle,tip],.031,.009));
        const bud=middle.clone().add(v(Math.cos(a-side)*.09,.10,Math.sin(a-side)*.09));
        parts.push(branch([middle,middle.clone().lerp(bud,.5),bud],.017,.005,4,6));
      }
    }
  } else if(kind===1) {
    // Curving radial veins with interconnecting fine vessels form an organic sea fan.
    const spokes=13,levels=6,rows=[];
    for(let j=0;j<spokes;j++) {
      const a=-1.2+j/(spokes-1)*2.4,points=[];
      for(let i=0;i<=levels;i++) {
        const t=i/levels;points.push(v(Math.sin(a)*.56*t,.08+Math.cos(a)*.65*t,Math.sin(a*2+t*3)*.065*t));
      }
      rows.push(points);parts.push(branch(points,.022,.004,8,6));
    }
    parts.push(branch([v(0,-.02,0),v(.02,.05,0),v(0,.15,.02)],.05,.025,5,8));
    for(let j=0;j<spokes-1;j++)for(let i=2;i<=levels;i++) {
      const a=rows[j][i],b=rows[j+1][i],mid=a.clone().lerp(b,.5);mid.y+=.012*Math.sin(i+j);
      parts.push(branch([a,mid,b],.0065,.0065,3,5));
    }
  } else {
    // One continuous lobed dome; sinuous raised septa surround darker coral grooves.
    const positions=[],colors=[],indices=[],uvs=[],rows=28,columns=56;
    for(let i=0;i<=rows;i++)for(let j=0;j<=columns;j++) {
      const t=i/rows,theta=t*Math.PI*.52,a=j/columns*Math.PI*2;
      const x=Math.sin(theta)*Math.cos(a),z=Math.sin(theta)*Math.sin(a),y=Math.cos(theta);
      const maze=Math.sin(x*19+Math.sin(z*11)*1.7+Math.sin(y*14)) * Math.cos(z*17+Math.sin(x*9)*1.3);
      const ridge=Math.pow(1-Math.abs(maze),5),radius=.34+.027*ridge+.013*Math.sin(a*5)*Math.sin(theta);
      positions.push(x*radius,y*(.30+.025*ridge)-.006,z*radius);
      const shade=.57+ridge*.4;colors.push(shade,shade*.97,shade*.83);uvs.push(j/columns,t);
      if(i<rows&&j<columns){const k=i*(columns+1)+j;indices.push(k,k+1,k+columns+1,k+1,k+columns+2,k+columns+1);}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();parts.push(g);
  }
  const g=mergeGeometries(parts);parts.forEach(p=>p.dispose());return g;
}

// Cross-section has a raised midrib, curled margins and five vertices rather than a flat card.
export function createGrassGeometry() {
  const positions=[],colors=[],indices=[],rows=22,columns=4;
  const dark=new THREE.Color('#155d46'),light=new THREE.Color('#a9c873'),c=new THREE.Color();
  for(let i=0;i<=rows;i++)for(let j=0;j<=columns;j++) {
    const t=i/rows,s=j/columns*2-1,width=.062*Math.pow(Math.sin(Math.PI*(.025+t*.975)),.75)+.001;
    const centre=Math.sin(t*2.8)*.10;
    positions.push(centre+s*width,t*.8,Math.sin(t*3.3)*.055+(1-s*s)*.018*Math.sin(t*Math.PI)+Math.abs(s)*Math.sin(t*22)*.009);
    c.copy(dark).lerp(light,t*.85).multiplyScalar(j===2?1.14:1-.1*Math.abs(s));colors.push(c.r,c.g,c.b);
    if(i<rows&&j<columns){const k=i*(columns+1)+j;indices.push(k,k+1,k+columns+1,k+1,k+columns+2,k+columns+1);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g;
}

export function createKelpGeometry() {
  const parts=[branch([v(0,0,0),v(.025,.3,.02),v(-.035,.65,.04)],.018,.004,12,7)];
  for(let i=0;i<12;i++)for(const side of [-1,1]) {
    const y=.1+i*.043,length=.12+Math.sin(i/12*Math.PI)*.12,positions=[],colors=[],indices=[];
    for(let row=0;row<=8;row++)for(let col=0;col<3;col++) {
      const t=row/8,s=col-1,width=Math.sin(t*Math.PI)*.055;
      positions.push(Math.sin(y*8)*.025+side*length*t,y+.09*t+s*width*.4,.025+s*width+Math.sin(t*3)*.05);
      colors.push(.28+t*.15,.53+t*.20,.30+t*.07);
      if(row<8&&col<2){const k=row*3+col;indices.push(k,k+1,k+3,k+1,k+4,k+3);}
    }
    const leaf=new THREE.BufferGeometry();leaf.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));leaf.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));leaf.setIndex(indices);leaf.computeVertexNormals();parts.push(leaf);
  }
  const pieces=parts.map(p=>{p.deleteAttribute('uv');return p.toNonIndexed();});
  const g=mergeGeometries(pieces);pieces.forEach(p=>p.dispose());parts.forEach(p=>p.dispose());return g;
}

export function createCoralBumpMap() {
  const size=128,data=new Uint8Array(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const u=x/size*Math.PI*2,w=y/size*Math.PI*2;
    const pits=Math.pow(Math.max(0,Math.cos(u*14+Math.sin(w*5)) * Math.cos(w*13+Math.sin(u*4))),5);
    data[y*size+x]=Math.round(145+Math.sin(u*41+w*27)*12-pits*85);
  }
  const texture=new THREE.DataTexture(data,size,size,THREE.RedFormat);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.magFilter=texture.minFilter=THREE.LinearFilter;texture.needsUpdate=true;return texture;
}
