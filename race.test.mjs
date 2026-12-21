import assert from 'node:assert/strict';
import { createRace, stepRace, teams, LAPS } from './dist/race.js';
import { length, point, section } from './dist/circuit.js';

const gas={accelerate:true,brake:false,steer:0};
const hold={accelerate:false,brake:true,steer:0};
const dt=1/90;
for (let team=0;team<teams.length;team++) {
  const race=createRace(team);
  assert.equal(race.riders.length,22);
  assert.equal(race.player.team,team);
  assert.equal(race.order.indexOf(race.player),10);
  assert.equal(new Set(race.riders.map(r=>r.d)).size,22);
  const allocation={};
  for (const r of race.riders) {
    const make=teams[r.team][0];
    allocation[make]=(allocation[make]??0)+1;
  }
  assert.deepEqual(allocation,{Ducati:6,Aprilia:4,KTM:4,Honda:4,Yamaha:4});
  for(let i=0;i<11;i++)assert.equal(race.riders.filter(r=>r.team===i).length,2);
  const start=race.riders.map(r=>r.d);
  for(let i=0;i<299;i++)stepRace(race,gas,.01);
  assert.deepEqual(start,race.riders.map(r=>r.d));
  assert.equal(race.elapsed,0);
}
assert.deepEqual(point(0),point(length));
for(const d of [-30,0,80,240,length-1]) {
  const a=point(d), b=point(d+length);
  assert(Math.hypot(a.x-b.x,a.z-b.z)<1e-6);
}

for(const compete of [true,false]) {
  const race=createRace();
  let winner=null;
  for(let i=0;i<300/dt && race.order.at(-1).time===null;i++) {
    const p=race.player, road=section(p.d);
    const line=Math.max(-4,Math.min(4,road.bend*230));
    const controls=compete ? {...gas,brake:p.speed>road.pace,steer:Math.sign(line-p.x)} : gas;
    stepRace(race,controls,dt);
    if (winner) assert.equal(race.winner,winner);
    if (race.winner) {
      winner=race.winner;
      assert.equal(winner.laps,4);
      assert(winner.d>=length*4);
    }
    assert(p.laps<=Math.max(0,Math.floor(p.d/length)));
  }
  assert.equal(winner===race.player,compete);
  assert(race.riders.every(r=>r.laps===LAPS && r.time>0 && r.bestLap>0));
  assert(race.order.every((r,i,all)=>!i || r.time>=all[i-1].time));
}
const parked=createRace();
for(let i=0;i<210*60;i++)stepRace(parked,hold,1/60);
assert.equal(parked.player.laps,0);
assert.equal(parked.winner.laps,4);
assert(parked.player.d<0);
console.log('Race checks passed: team allocation, grid lock, loop closure, player and AI victories, four laps, lapping and classification.');
