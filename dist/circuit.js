import { CatmullRomCurve3, Vector3 } from './vendor/three.module.js';

// The grid straddles the home straight just before distance zero.
const path = new CatmullRomCurve3([
  [0,0],[0,-110],[30,-200],[118,-244],[220,-213],
  [248,-135],[176,-56],[174,8],[241,34],[340,-26],
  [422,-4],[450,105],[357,176],[232,142],[115,195],
  [20,151],[0,82]
].map(([x,z]) => new Vector3(x,0,z)), true);
path.arcLengthDivisions = 4096;
export const length = path.getLength();
const count = Math.ceil(length);
export const wrap = d => ((d%length)+length)%length;
export const samples = Array.from({length:count}, (_,i) => {
  const {x,z} = path.getPointAt(i/count);
  const tangent = path.getTangentAt(i/count);
  return {x,z,rx:-tangent.z,rz:tangent.x};
});
for (let i=0;i<count;i++) {
  const a=samples[(i+count-6)%count], b=samples[(i+6)%count];
  samples[i].bend = Math.atan2(a.rx*b.rz-a.rz*b.rx,a.rx*b.rx+a.rz*b.rz)/12;
}
export function section(d) {
  return samples[Math.floor(wrap(d)*count/length)%count];
}
export function point(d,offset=0) {
  const u = wrap(d)*count/length, i = Math.floor(u), t = u-i;
  const a=samples[i%count], b=samples[(i+1)%count];
  const rx=a.rx+(b.rx-a.rx)*t, rz=a.rz+(b.rz-a.rz)*t;
  return {x:a.x+(b.x-a.x)*t+rx*offset, z:a.z+(b.z-a.z)*t+rz*offset, yaw:Math.atan2(-rz,rx)};
}
