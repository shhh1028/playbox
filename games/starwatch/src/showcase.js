// A moving close-up in the bestiary. Only this local actor advances while
// the real match is paused. The same renderer and distance-based poses are
// used by the battlefield, including transitions into a boss's next phase.
(() => {
  'use strict';
  const {sin,cos,PI}=Math;
  const lords=MAPS.map(map=>({...Game.bossFor(map),map:map.id}));
  const info=Object.fromEntries(lords.map(m=>[m.sprite,m]));
  const home={bat:'frost',wolf:'frost',beetle:'realm',golem:'ember',boss:'ember',
    priest:'realm',chest:'bloom',mini:'bloom',worm:'ember',split:'bloom'};
  const settings={
    realm:[344,0,808,179,'#565687','#95ffff'],
    ember:[598,0,820,146,'#a95538','#ffad42'],
    frost:[42,0,765,175,'#456292','#bfffff'],
    bloom:[54,0,810,161,'#a47669','#ffbee6']
  };
  const scenery=new Map();
  function layer(w,h){
    const cv=document.createElement('canvas');
    cv.width=w;cv.height=h;
    return cv.getContext('2d');
  }
  function landscape(id){
    if(scenery.has(id))return scenery.get(id);
    const [x,y,w,h,tint,accent]=settings[id];
    const img=Renderer.landscape(id),sx=img.width/1586,sy=img.height/992;
    // A shallow depth of field isolates the silhouette. Each landscape is
    // prepared once, including the tiled stone strip used to track the feet.
    const bg=layer(1440,448);
    bg.filter='blur(3px)';
    bg.drawImage(img,x*sx,y*sy,w*sx,h*sy,-20,-15,1480,478);
    bg.filter='none';
    const fade=bg.createLinearGradient(0,0,0,448);
    fade.addColorStop(0,'#040a2e49');fade.addColorStop(.62,'#06133468');fade.addColorStop(1,'#060e22ad');
    bg.fillStyle=fade;bg.fillRect(0,0,1440,448);
    const stone=Renderer.landscape('ember'),road=layer(1600,168);
    for(let i=0;i<2;i++){
      road.save();
      if(i){road.translate(1600,0);road.scale(-1,1)}
      road.drawImage(stone,stone.width*420/1586,stone.height*265/992,stone.width*307/1586,stone.height*72/992,0,0,801,168);
      road.restore();
    }
    road.globalCompositeOperation='color';road.fillStyle=tint;road.fillRect(0,0,1600,168);
    road.globalCompositeOperation='source-over';
    const edge=road.createLinearGradient(0,0,0,168);
    for(const [u,color] of [[0,'#081120'],[.19,'#0612326b'],[.5,'#08163620'],[.84,'#05133099'],[1,'#02091e']])edge.addColorStop(u,color);
    road.fillStyle=edge;road.fillRect(0,0,1600,168);
    const layers={bg:bg.canvas,road:road.canvas,accent};
    scenery.set(id,layers);
    return layers;
  }
  const scale={bat:.39,wyvern:.385,priest:.455,mini:.41,slime:.47,split:.51,
    golem:.57,chest:.52,worm:.53,beetle:.53,wolf:.56};
  class CreatureStage {
    static lords=lords;
    static entry(key){return info[key]||Game.types[key]}
    constructor(key){
      const boss=info[key],type=boss?'boss':key;
      this.map=boss?.map||home[key]||'realm';
      this.speed=Game.types[type].speed*(boss?.pace||1);
      this.e={type,sprite:key,final:!!boss,id:3,x:0,y:0,dx:1,dy:0,stage:1,distance:125,speed:this.speed,hit:0};
      this.time=0;
    }
    advance(dt){
      const e=this.e;
      const t=this.time+=dt;
      if(e.type==='boss'){
        const k=t%7;
        const stage=k<2.35?1:(k<5.1||!e.final)?2:3;
        if(e.stage!==stage){
          e.stage=stage;
          e.sprint=stage===3;
          e.speed=this.speed*(e.sprint?(e.sprite==='king'?1.54:1.33):stage===2&&e.final?1.12:1);
          if(stage!==1)Motion.cue(e,'phase');
        }
      }else if(e.type==='wolf'){
        e.sprint=t%4.2>2.5;
        e.speed=this.speed*(e.sprint?1.68:1);
      }else if(e.type==='wyvern'||e.type==='priest'){
        if((t+1.7)%3<dt)Motion.cue(e,e.type==='priest'?'heal':'drop');
      }
      e.distance+=e.speed*dt;
    }
    draw(c,w,h){
      const e=this.e,t=this.time;
      const {bg,road,accent}=landscape(this.map);
      const zoom=h*(scale[e.sprite]||.536)/Renderer.actorHeight(e.sprite);
      const scroll=e.distance*zoom;
      c.save();
      c.beginPath();c.rect(0,0,w,h);c.clip();
      c.fillStyle='#050d21';c.fillRect(0,0,w,h);
      const bw=Math.max(w*1.24,2.28*h);
      c.drawImage(bg,(w-bw)*(.5+.45*sin(scroll*.00048)),0,bw,h*.705);
      const width=h*2.9;
      for(let x=-(scroll%width);x<w;x+=width)c.drawImage(road,x,h*.694,width+1,h*.307);
      const shade=c.createRadialGradient(w*.5,h*.52,h*.22,w*.5,h*.52,Math.hypot(w*.57,h*.54));
      shade.addColorStop(0,'#05092200');shade.addColorStop(.65,'#030a1d4d');shade.addColorStop(1,'#010916da');
      c.fillStyle=shade;c.fillRect(0,0,w,h);
      c.fillStyle=accent;
      for(let i=0;i<31;i++){
        const u=(3+i*.61803+t*(.095+.02*(i%4)))%1;
        const x=(.5+.56*sin(i*415+u*.37))*w;
        const y=(this.map==='bloom'||this.map==='frost'?u:1-u)*h*.91;
        c.globalAlpha=(.62+.22*cos(t*5+i))*sin(PI*u);
        c.beginPath();c.ellipse(x,y,h*(i%3+1)*.0027,h*.0035,i+t,0,2*PI);c.fill();
      }
      c.globalAlpha=1;
      c.translate(.5*w,.792*h);
      c.scale(zoom,zoom);
      Renderer.actor(c,e,t);
      c.restore();
    }
  }
  globalThis.CreatureStage=CreatureStage;
})();
