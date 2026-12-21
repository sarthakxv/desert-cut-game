import { length, section, samples } from './circuit.js';

export const LAPS = 4;
export const teams = [
  ['Ducati','Ducati Lenovo','#ef3225'], ['Aprilia','Aprilia Racing','#693ad4'],
  ['KTM','Red Bull KTM','#ff7100'], ['Honda','Honda HRC','#e43854'],
  ['Yamaha','Yamaha Factory Racing','#184ce8'], ['Ducati','Gresini','#69c4ec'],
  ['Aprilia','Trackhouse','#246c94'], ['KTM','Tech3','#ffab21'],
  ['Ducati','VR46','#d2ed18'], ['Honda','LCR','#e4e7dc'], ['Yamaha','Pramac','#8657db']
];
const names = ['Costa','Reyes','Hayes','Silva','Okada','Ferri','Park','Marin','Luna','Kato','Gray',
  'Meyer','Bauer','Navarro','Alves','Silveira','Bell','Kim','Vega','Moretti','Sato','Doyle'];
const clamp = (x,a,b) => Math.max(a,Math.min(x,b));
const finish = LAPS * length;

// Carry the braking envelope backwards across the seam. The preview speed
// accounts for the space needed to slow down before the apex.
for (let i=samples.length*2-1;i>=0;i--) {
  const s=samples[i%samples.length], next=samples[(i+1)%samples.length];
  s.limit = Math.min(66,Math.sqrt(18/Math.max(.001,Math.abs(s.bend))));
  s.pace = Math.min(s.limit, Math.sqrt((next.pace ?? 66)**2 + 25*length/samples.length));
}

export function gridSlot(i) {
  return {d:-5 - Math.floor(i/3)*8 - (i%3)*1.8, x:(i%3-1)*4.1};
}

export function createRace(team=0) {
  const riders = names.map((name,i) => ({
    ...gridSlot(i), name:i===10?'You':name, number:i+1,
    team:(i+1+team)%teams.length, speed:0, lean:0, penalty:0, laps:0,
    lastCrossing:0, bestLap:Infinity, time:null, reaction:0.08+(i*13%9)*0.028,
    skill:0.88+(i*17%23)*0.004, throttle:10.7+(i*11%7)*0.32
  }));
  return {riders, player:riders[10], elapsed:0, countdown:3, winner:null, order:[...riders], contact:0};
}

function targetLine(r, road, race) {
  const initial = gridSlot(r.number-1).x;
  const preferred = clamp(road.bend*200,-3.5,3.5) + ((r.number*13)%7-3)*0.6;
  let aim = initial + clamp(race.elapsed/6,0,1)*(preferred-initial);
  let nearest=17;
  for (const other of race.riders) {
    if (other===r || other.time!==null) continue;
    const gap = other.d-r.d - length*Math.round((other.d-r.d)/length);
    if (gap<=0 || gap>nearest || Math.abs(other.x-r.x)>1.8) continue;
    nearest=gap;
    const direction = Math.abs(other.x)>4 ? -Math.sign(other.x) : (r.x>=other.x?1:-1);
    aim = other.x+direction*2.2;
  }
  return clamp(aim,-5.65,5.65);
}

function rideStep(r, race, input, dt) {
  const road=section(r.d), human=r===race.player;
  if (human && input.brake && r.speed<.2) r.stopped=true;
  if (input.accelerate && !input.brake) r.stopped=false;
  const target = human ? (input.brake||r.stopped?0:input.accelerate?68:20) : road.pace*r.skill;
  const power = human ? 13 : r.throttle;
  const braking = human ? (input.brake?19:5) : 15;
  r.speed += clamp(target-r.speed,-braking*dt,power*dt);
  const slip = Math.max(0,r.speed*r.speed*Math.abs(road.bend)-18);
  const steer = human ? input.steer*8.5 : clamp((targetLine(r,road,race)-r.x)*1.9,-4.2,4.2);
  const recovery = Math.abs(r.x)>5.9 ? -Math.sign(r.x)*Math.min(4, r.speed*.4) : 0;
  const sideways = recovery + steer*Math.min(1,r.speed/12) - Math.sign(road.bend)*Math.min(18,slip*.52);
  r.x = clamp(r.x+sideways*dt,-8.2,8.2);
  if (Math.abs(r.x)>6.65 && r.speed>16) r.speed=Math.max(16,r.speed-28*dt);
  else if (slip>0) r.speed=Math.max(0,r.speed-Math.min(38,slip*3)*dt);
  if (human && r.speed>road.pace+3 && !input.brake) r.penalty=1.15;
  if (r.penalty>0) { r.penalty-=dt; r.speed=Math.max(0,r.speed-14*dt); }
  r.lean += (clamp(-road.bend*r.speed*r.speed*.039-steer*.032*Math.min(1,r.speed/10),-.86,.86)-r.lean)*(1-Math.exp(-9*dt));
  // The inside of a turn has a shorter physical path.
  r.d += r.speed*dt/(1-road.bend*r.x);
}

function separate(race) {
  const { riders }=race;
  for (let i=0;i<riders.length;i++) {
    const a=riders[i];
    if (a.time!==null) continue;
    for (let j=i+1;j<riders.length;j++) {
      const b=riders[j];
      if (b.time!==null || Math.abs(a.x-b.x)>=1.02) continue;
      const gap = a.d-b.d-length*Math.round((a.d-b.d)/length);
      if (Math.abs(gap)>=2.25) continue;
      const rear=gap>0?b:a, front=rear===b?a:b;
      rear.d -= 2.25-Math.abs(gap);
      rear.speed = Math.min(rear.speed,front.speed*.96);
      if (front===race.player || rear===race.player) race.contact=.3;
    }
  }
}

export function stepRace(race,input,dt) {
  if (race.order.at(-1).time!==null) return;
  if (race.countdown>0) {
    const held=Math.min(dt,race.countdown);
    race.countdown-=held;
    dt-=held;
    if (dt<=0) return;
  }
  race.elapsed+=dt;
  race.contact=Math.max(0,race.contact-dt);
  for (const r of race.riders) {
    if (r.time!==null || (r!==race.player && race.elapsed<r.reaction)) continue;
    rideStep(r,race,input,dt);
  }
  separate(race);
  for (const r of race.riders) {
    if (r.time!==null || r.d<(r.laps+1)*length) continue;
    const crossing=race.elapsed-Math.min(dt,(r.d-(r.laps+1)*length)/Math.max(r.speed,1));
    r.bestLap=Math.min(r.bestLap,crossing-r.lastCrossing);
    r.lastCrossing=crossing;
    r.laps++;
    if (r.d>=finish) r.time=crossing;
  }
  race.order.sort((a,b)=>a.time!==null || b.time!==null ?
    (a.time??Infinity)-(b.time??Infinity) : b.d-a.d);
  if (race.order[0].time!==null) race.winner=race.order[0];
}

// After the player crosses, simulate the remaining riders without changing
// the player's time or awarded winner. Bound the wait for stalled riders.
export function classify(race) {
  const deadline=race.elapsed+180;
  while (race.order.at(-1).time===null && race.elapsed<deadline) {
    stepRace(race, {steer:0,brake:false,accelerate:false}, 1/90);
  }
  return race.order;
}

export function clock(seconds) {
  const ms=Math.floor(seconds*1000);
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
}
