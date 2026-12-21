import * as T from './vendor/three.module.js';
import { length, point, section, samples } from './circuit.js';
import { teams, gridSlot } from './race.js';

function paint(w,h,draw) {
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  draw(canvas.getContext('2d'),w,h);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function circuit(scene, desert) {
  let seed=770;
  const random=()=> (seed=(seed*16807)%2147483647)/2147483647;
  const asphalt=paint(512,512,(c,w,h)=>{
    c.fillStyle='#504f4c'; c.fillRect(0,0,w,h);
    for(let i=0;i<50000;i++){
      c.fillStyle=random()<.5?'#fff2':'#0002';
      c.fillRect(random()*w,random()*h,1,2);
    }
    for(let i=0;i<300;i++){
      c.fillStyle='#201c1807';
      c.fillRect(random()*w,0,random()*5,h);
    }
  });
  asphalt.wrapT=T.RepeatWrapping;
  function ribbon(left,right,y1,y2,color,map=null,stripes=false) {
    const positions=[], uv=[], indices=[], colors=[];
    const n=Math.ceil(length/2), red=new T.Color('#c72f1e'), white=new T.Color('#fff4dc');
    for(let i=0;i<n;i++){
      const d=i*length/n, end=(i+1)*length/n;
      const tint=i%2?white:red;
      for (const [s,x,y,u] of [[d,left,y1,0],[d,right,y2,1],[end,left,y1,0],[end,right,y2,1]]) {
        const p=point(s,x);
        positions.push(p.x,y,p.z);uv.push(u,s/14);
        if(stripes)colors.push(tint.r,tint.g,tint.b);
      }
      const k=i*4;
      indices.push(k,k+1,k+2,k+2,k+1,k+3);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    if(stripes)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(indices);g.computeVertexNormals();
    scene.add(new T.Mesh(g,new T.MeshStandardMaterial({color,map,side:T.DoubleSide,vertexColors:stripes})));
  }
  const sandMap=paint(512,512,(c,w,h)=>{
    c.fillStyle='#d6a567';c.fillRect(0,0,w,h);
    for(let i=0;i<12000;i++){
      c.fillStyle=i%2?'#ffdfaf25':'#633c251a';
      c.fillRect((i*175.93)%w,(i*i*133.137)%h,1+i%4,1+i%3);
    }
  });
  sandMap.wrapS=sandMap.wrapT=T.RepeatWrapping;
  sandMap.repeat.set(120,120);
  const sand=new T.Mesh(new T.PlaneGeometry(2500,2500),new T.MeshStandardMaterial({map:sandMap}));
  sand.rotation.x=-Math.PI/2;sand.position.y=-.09;scene.add(sand);
  ribbon(-6.7,6.7,0,0,0xffffff,asphalt);
  for (const side of [-1,1]) {
    ribbon(6.48*side,6.7*side,.012,.012,0xfff7da);
    ribbon(6.7*side,7.65*side,0,.035,0xffffff,null,true);
    ribbon(7.65*side,10*side,0,-.03,0xb49a76);
    ribbon(10*side,10*side,-.1,.91,0x586667);
    ribbon(10*side,10*side,.91,1.04,0xe8d9b9);
  }
  const block=new T.BoxGeometry();
  function box(s,x,y,w,h,depth,color) {
    const mesh=new T.Mesh(block,new T.MeshStandardMaterial({color}));
    const p=point(s,x);
    mesh.position.set(p.x,y,p.z);mesh.rotation.y=p.yaw;mesh.scale.set(w,h,depth);
    scene.add(mesh);return mesh;
  }
  function board(s,x,y,w,h,text,color) {
    const map=paint(1024,128,(c,W,H)=>{
      c.fillStyle=color;c.fillRect(0,0,W,H);
      c.fillStyle='#fff4da';c.textAlign='center';c.font='italic 900 86px sans-serif';
      c.fillText(text,W/2,94,W-48);
    });
    const mesh=box(s,x,y,w,h,.25,0xffffff);
    mesh.material.map=map;
  }
  const finish=paint(512,64,(c)=>{
    for(let i=0;i<32;i++) for(let j=0;j<4;j++){
      c.fillStyle=(i+j)%2?'#f8f3db':'#191d20';c.fillRect(i*16,j*16,16,16);
    }
  });
  box(0,0,.012,13,.02,1.62,0xffffff).material.map=finish;
  for(let i=0;i<22;i++){
    const {d,x}=gridSlot(i);
    box(d+1.2,x,.015,2.05,.02,.13,0xfff8e2);
    for(const sign of [-1,1])box(d+.84,x+sign,.015,.1,.02,.75,0xfff8e2);
  }
  for(const sign of [-1,1])box(0,sign*9,3.6,.43,7.2,.7,0x263335);
  board(0,0,6.85,18.8,2.05,'DESERT   CUT     /     GP','#c43c20');
  box(0,0,5.24,4.6,1.14,.44,0x171e21);
  const lights=[-1.36,0,1.36].map(x=>box(-.26,x,5.24,.86,.8,.18,0x2d2726));
  for(let i=0;i<10;i++){
    const s=-71+i*11;
    box(s,-16,3,11,6,10.96,0xd3c6a8);
    box(s,-10.47,4.45,.25,1.78,10.68,0x24424c);
    box(s,-10.43,1.5,.24,2.95,9.3,0x434746);
    box(s,-15.55,6.16,11.8,.33,11,0xb9331d);
    box(s,15,1.55,9,3.1,10.9,0x938775);
    for(let j=0;j<4;j++)box(s,12+j*1.65,3.15+j*.68,1.67,.22+j*1.34,10.9,j%2?0xb24226:0xf2dcad);
    box(s,18,5,.29,6, .3,0x353d3c);
    box(s,15,8.1,10,.26,11,0xf4e6cc);
  }
  // Reuse individual rocks and plants from the highway, centered on their bases.
  const scenery=[];
  desert.traverse(node=>{
    if(!node.isMesh || !/^(pCube|polySurface2[12])/.test(node.name))return;
    const g=node.geometry.clone();
    g.computeBoundingBox();
    const bounds=g.boundingBox, size=bounds.getSize(new T.Vector3());
    if(size.x>22 || size.y<1)return;
    const centre=bounds.getCenter(new T.Vector3());
    g.translate(-centre.x,-bounds.min.y,-centre.z);
    scenery.push({g,size,material:node.material,plant:node.name.startsWith('poly')});
  });
  for(const item of scenery){
    const total=item.plant?13:14;
    const instances=new T.InstancedMesh(item.g,item.material,total);
    const transform=new T.Object3D();
    for(let i=0;i<total;i++){
      const d=55+random()*(length-145),side=random()<.5?-1:1;
      const scale=item.plant ? .28+random()*.65 : .6+random()*2.5;
      const p=point(d,side*(item.plant?13+random()*11:20+scale*7+random()*31));
      const radius=Math.hypot(item.size.x,item.size.z)*scale*.52;
      if(samples.some(s=>(s.x-p.x)**2+(s.z-p.z)**2<(radius+11)**2)) {
        i--; continue;
      }
      transform.position.set(p.x,item.plant?-.32:-.5-item.size.y*scale*.45,p.z);
      transform.rotation.y=random()*6.28;
      transform.scale.set(scale,scale*(item.plant?1:1.6),scale);
      transform.updateMatrix();
      instances.setMatrixAt(i,transform.matrix);
    }
    scene.add(instances);
  }
  for(let d=110;d<length-80;d+=38){
    const bend=section(d).bend;
    if(Math.abs(bend)<.006)continue;
    const side=-Math.sign(bend);
    board(d,side*10.25,1.6,4.4,1.22,bend>0?'❯  ❯  ❯':'❮  ❮  ❮','#323d3c');
  }
  return lights;
}

function suit(source,color) {
  const material=source.clone(), image=source.map?.image;
  if(!image){material.color.set(color);return material;}
  material.map=paint(image.width,image.height,(c,w,h)=>{
    c.drawImage(image,0,0);
    const pixels=c.getImageData(0,0,w,h), data=pixels.data;
    const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
    for(let i=0;i<data.length;i+=4){
      const v=Math.max(data[i],data[i+1],data[i+2]);
      if(v<55)continue;
      for(let k=0;k<3;k++)data[i+k]=Math.min(255,v*(.12+rgb[k]/190));
    }
    c.putImageData(pixels,0,0);
  });
  material.map.flipY=source.map.flipY;
  return material;
}

export function createRaceView(template,desert) {
  const scene=new T.Scene();
  scene.background=new T.Color('#e4e5d5');
  scene.fog=new T.Fog('#e4e5d5',88,280);
  scene.add(new T.HemisphereLight(0xfff7e4,0x787360,2));
  const sun=new T.DirectionalLight(0xffedd5,2.5);
  sun.position.set(-30,60,24);scene.add(sun);
  const lights=circuit(scene,desert);
  const shadowMap=paint(64,64,c=>{
    const shade=c.createRadialGradient(32,32,0,32,32,32);
    shade.addColorStop(0,'#140d08ed');shade.addColorStop(.6,'#140d08a0');shade.addColorStop(1,'#140d0800');
    c.fillStyle=shade;c.fillRect(0,0,64,64);
  });
  const shadow=new T.Mesh(new T.PlaneGeometry(1.55,3.35),new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.024;
  const liveries=new Map();
  // Leave tires and brakes neutral below the fairing.
  const bikeGeometry = new Map();
  const grid=Array.from({length:22},(_,i)=>{
    const root=new T.Group(), bike=template.clone(true);
    bike.position.set(0,0,0);
    root.add(shadow.clone(),bike);
    const map=paint(96,64,(c,w,h)=>{
      c.fillStyle='#1b2223';c.fillRect(0,0,w,h);
      c.fillStyle='#fff6dc';c.font='italic 900 56px sans-serif';c.textAlign='center';c.fillText(i+1,48,53);
    });
    const plate=new T.Mesh(new T.PlaneGeometry(.38,.24),new T.MeshBasicMaterial({map}));
    plate.position.set(0,.77,1.26);bike.add(plate);
    scene.add(root);return {root,bike};
  });
  function colors(race) {
    for(const [i,r] of race.riders.entries())grid[i].bike.traverse(node=>{
      if(!node.isMesh || node.name==='') return;
      const source=node.userData.base ??= node.material;
      const key=r.team+node.name;
      if(!liveries.has(key))liveries.set(key,suit(source,teams[r.team][2]));
      const color=liveries.get(key);
      if(source.name!=='bike'){ node.material=color;return; }
      if (!bikeGeometry.has(node.name)) {
        const g=node.geometry.clone(), index=g.index.array, xyz=g.attributes.position;
        const neutral=[], painted=[];
        for(let j=0;j<index.length;j+=3) {
          const vertices=[index[j],index[j+1],index[j+2]];
          const low=vertices.every(k=>xyz.getY(k)<.066);
          (low?neutral:painted).push(...vertices);
        }
        g.setIndex([...neutral,...painted]);
        g.clearGroups();
        g.addGroup(0,neutral.length,0);
        g.addGroup(neutral.length,painted.length,1);
        bikeGeometry.set(node.name,g);
      }
      node.geometry=bikeGeometry.get(node.name);
      node.material=[source,color];
    });
  }
  function draw(race,camera,reduced,menu=false) {
    const player=race.player;
    for(const [i,r] of race.riders.entries()){
      const {root,bike}=grid[i];
      const p=point(r.d,r.x);
      root.visible=r.time===null || r===player;
      root.position.set(p.x,0,p.z);root.rotation.y=p.yaw;bike.rotation.z=r.lean;
    }
    lights.forEach((light,i)=>light.material.emissive.set(!menu && race.countdown>0 ?
      (3-Math.ceil(race.countdown)>=i ? 0xff1100 : 0x000000) : !menu && race.elapsed<1 ? 0x00ff55 : 0));
    const v=player.speed/68;
    const eye=point(player.d-(menu?5.5:7.6),player.x*(menu?1:.95)+(menu?-4.5:0));
    const look=point(player.d+(menu?4:10),player.x*(menu ? .45 : .89)+(menu?-1.4:0));
    camera.position.set(eye.x,menu?2.2:3.7-(reduced?0:v*.55),eye.z);
    camera.lookAt(look.x,menu ? .94 : 1.1,look.z);
    if(!reduced && !menu)camera.rotation.z-=player.lean*.073;
    camera.fov=menu?48:52+(reduced?0:v*7);
    camera.updateProjectionMatrix();
  }
  return {scene,draw,colors};
}
