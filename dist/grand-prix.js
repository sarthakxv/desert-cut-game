import { classify, clock, createRace, LAPS, stepRace, teams } from './race.js';
import { point, samples, section } from './circuit.js';
import { createRaceView } from './race-view.js';

const $ = id => document.getElementById(id);
const map = $('map').getContext('2d');
const outline=new Path2D();
for (const s of samples) outline.lineTo(30+s.x*.75,220+s.z*.75);
outline.closePath();
function drawMap(race) {
  map.clearRect(0,0,400,400);
  map.strokeStyle='#182321aa';map.lineWidth=16;map.stroke(outline);
  map.strokeStyle='#fff4d9';map.lineWidth=5;map.stroke(outline);
  for(const r of [...race.riders,race.player]) {
    if(r.time!==null)continue;
    const p=point(r.d);
    const you=r===race.player;
    map.fillStyle=you?'#ef5026':'#23302c';
    map.beginPath();map.arc(30+p.x*.75,220+p.z*.75,you?14:6,0,Math.PI*2);
    map.fill();map.lineWidth=you?4:2;map.stroke();
  }
}

export function grandPrix(template,desert,camera,audio,reduced) {
  const view=createRaceView(template,desert);
  const select=$('team');
  teams.forEach(([make,name],i)=>select.add(new Option(name.startsWith(make)?name:make+' / '+name,i)));
  let race, lastTick, hudTime;
  function grid() {
    race=createRace(Number(select.value));
    view.colors(race);
    view.draw(race,camera,reduced,true);
    select.parentElement.style.borderLeft='4px solid '+teams[race.player.team][2];
  }
  select.onchange=grid;
  $('standings').onclick=()=>$('race-table').showModal();
  $('close-table').onclick=()=>$('race-table').close();
  grid();

  function hud() {
    const p=race.player;
    const pos=race.order.indexOf(p)+1;
    $('place').innerHTML=pos+'<span>/ 22</span>';
    $('lap').innerHTML=Math.min(LAPS,p.laps+1)+'<span>/ '+LAPS+'</span>';
    $('elapsed').textContent=clock(race.elapsed).slice(0,-2);
    $('best-lap').textContent=Number.isFinite(p.bestLap)?clock(p.bestLap):'—';
    $('speed').textContent=Math.round(p.speed*3.6);
    $('speed-fill').style.transform='scaleX('+p.speed/68+')';
    const road=section(p.d);
    const advice=race.elapsed<1?'':race.winner?'WINNER  /  '+race.winner.name.toUpperCase():
      Math.abs(p.x)>6.65?'OFF TRACK':race.contact?'CONTACT':
      p.speed>road.pace-3 && road.pace<65 ? 'BRAKE  /  '+Math.round(road.pace*3.6)+' KM/H':
      p.penalty>0?'WIDE LINE':p.speed<1?'THROTTLE TO MOVE':'';
    $('advice').textContent=advice;
    $('advice').hidden=!advice;
    drawMap(race);
  }
  function start() {
    grid();
    lastTick=4;hudTime=0;
    $('gp-hud').hidden=$('map').hidden=false;
    hud();
    update({steer:0},0);
  }
  function hide() {
    for(const id of ['gp-hud','map','count','advice','gp-results'])$(id).hidden=true;
  }
  function result() {
    hide();
    const position=race.order.indexOf(race.player)+1;
    $('flag').textContent=position===1?'VICTORY':'CHECKERED FLAG';
    $('classification').textContent='P'+position+' / 22';
    $('winner').textContent='Winner · '+race.winner.name+' · '+teams[race.winner.team][1]+' · '+clock(race.winner.time);
    $('your-time').textContent=clock(race.player.time);
    $('your-lap').textContent=clock(race.player.bestLap);
    $('positions').replaceChildren();
    const final=classify(race);
    final.forEach((r,i)=>{
      const row=$('positions').insertRow();
      if(r===race.player)row.className='player-row';
      const fields=[i+1, '#'+r.number+' '+r.name, teams[r.team][1], r.time===null?'DNF':clock(r.time)];
      for(const field of fields)row.insertCell().textContent=field;
      row.cells[2].style.borderLeft='4px solid '+teams[r.team][2];
    });
    $('gp-results').hidden=false;
    $('race-retry').focus();
  }
  function update(input,dt) {
    const player=race.player;
    const previous=race.order.indexOf(player);
    const contact=race.contact;
    const steps=Math.ceil(dt*90);
    for(let i=0;i<steps;i++)stepRace(race,input,dt/steps);
    const tick=Math.ceil(race.countdown);
    if(tick!==lastTick) {
      audio.play(tick?'tick':'go',.57);
      $('count').textContent=tick||'GO!';
      lastTick=tick;
    }
    $('count').hidden=race.elapsed>.85;
    if(!contact && race.contact)audio.play('crash',.15);
    if(race.order.indexOf(player)<previous && race.elapsed>2)audio.overtake(1,20);
    audio.update(player.speed,input);
    $('speed-fill').dataset.drive=input.accelerate?'on':'off';
    view.draw(race,camera,reduced);
    hudTime+=dt;
    if(hudTime>=.08){hudTime=0;hud();}
    return player.time!==null;
  }
  function state() {
    return {speed:race.player.speed,distance:race.player.d,lap:Math.min(4,race.player.laps+1),
      position:race.order.indexOf(race.player)+1,elapsed:race.player.time??race.elapsed,countdown:race.countdown,
      winner:race.winner?.name??null,grid:race.order.map(r=>({name:r.name,number:r.number,
        team:teams[r.team][1],make:teams[r.team][0],distance:r.d,laps:r.laps,time:r.time}))};
  }
  return {scene:view.scene,grid,start,update,result,hide,state};
}
