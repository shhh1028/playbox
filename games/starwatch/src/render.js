(() => {
  'use strict';
  const W = 1586, H = 992, TAU = 2*Math.PI;
  const {sin,cos,PI,random,min,max} = Math;
  const atlas = {
    towers: {arrow:[48,0,480,615],fire:[703,0,472,603],ice:[100,619,428,621],bolt:[680,608,520,631]},
    elite: {arrow2:[106,0,458,616],fire2:[682,0,499,616],ice2:[98,622,474,614],bolt2:[688,620,451,618]},
    mythic: {arrow3:[51,0,552,606],fire3:[673,0,534,606],ice3:[46,609,566,631],bolt3:[674,607,517,636]},
    icons: {heart:[40,42,572,530],coins:[626,74,585,489],meteor:[30,618,572,572],freeze:[630,618,575,575]},
    monsters: {slime:[56,106,498,403],bat:[573,64,680,435],golem:[0,635,615,542],boss:[617,572,637,633]},
    creeps: {beetle:[36,78,557,471],wolf:[641,58,587,514],split:[26,670,573,532],priest:[638,651,575,561]},
    raiders: {worm:[26,30,572,536],wyvern:[649,52,582,496],chest:[20,653,583,550],mini:[681,697,514,487]},
    lords: {guardian:[5,3,620,611],king:[631,7,617,609],titan:[3,632,604,619],fox:[619,631,633,619]},
    props: {pad:[20,132,587,424],ruin:[610,0,644,611],rock:[22,649,580,558],flower:[611,643,612,536]}
  };
  const sprites = {};
  const color = {arrow:'#88ff8c',fire:'#ff7a2e',ice:'#45dfff',bolt:'#bc75ff',freeze:'#57eaff',meteor:'#ff8139'};
  const enemySize = {
    slime:46,bat:46,golem:71,boss:113,beetle:58,wolf:55,split:64,priest:69,
    worm:58,wyvern:72,chest:53,mini:33,guardian:136,king:122,titan:138,fox:133
  };
  const bossColors = {boss:'#ff3549',guardian:'#66ff67',king:'#50caff',titan:'#ff6724',fox:'#ff5bca'};
  // Anchor the energy on the four different armor designs in lords.webp.
  const armorGem = {guardian:[.12,-.49],king:[.16,-.34],titan:[.18,-.41],fox:[.15,-.47]};
  const monsterKey = e => e.sprite || e.type;
  const flying = {bat:23,wyvern:37,priest:14};
  const keyFor = (type,level) => level>1 ? type+level : type;
  // Position of the emitter on each new building, relative to its base.
  const origin = {
    arrow:[-.15,.46],arrow2:[0,.47],arrow3:[0,.64],
    fire:[0,.69],fire2:[0,.75],fire3:[-.16,.59],
    ice:[0,.73],ice2:[0,.79],ice3:[0,.74],
    bolt:[0,.72],bolt2:[0,.76],bolt3:[0,.72]
  };
  const towerH = level => [0,149,163,179][level];
  const lift = type => enemySize[type]*.43 + (flying[type]||0);
  const hueCache = {};
  function glow(c,x,y,r,hue,alpha=1,ry=r) {
    if (alpha<=0 || r<=0) return;
    if(!hueCache[hue]){
      const b=document.createElement('canvas');
      b.width=b.height=128;
      const g=b.getContext('2d'), grad=g.createRadialGradient(64,64,0,64,64,64);
      for(const [t,a] of [[0,'ff'],[.2,'bb'],[.45,'57'],[.75,'15'],[1,'00']]) grad.addColorStop(t,hue+a);
      g.fillStyle=grad;
      g.fillRect(0,0,128,128);
      hueCache[hue]=b;
    }
    const prev=c.globalAlpha;
    c.globalAlpha=prev*min(1,alpha);
    c.drawImage(hueCache[hue],x-r,y-ry,r*2,ry*2);
    c.globalAlpha=prev;
  }
  let spriteRatio=1;
  function sprite(c,key,x,y,h,w=h*sprites[key].aspect) {
    const {img,rect}=sprites[key];
    // Keep illustrated props legible as the terrain fills different aspect ratios.
    if(key!=='pad'){
      h*=spriteRatio;
      w/=spriteRatio;
    }
    c.drawImage(img,...rect,x-w*.5,y-h,w,h);
  }
  function particleStar(c,x,y,r,hue,angle=0){
    c.save();
    c.translate(x,y); c.rotate(angle);
    c.beginPath(); c.moveTo(0,-r);
    for(let i=0;i<4;i++){
      c.quadraticCurveTo(.09*r,-.09*r,r*.76,0); c.rotate(PI/2);
    }
    c.closePath(); c.fillStyle=hue; c.fill(); c.restore();
  }
  function ring(c,x,y,r,hue,width=2,ry=r){
    c.beginPath(); c.ellipse(x,y,r,ry,0,0,TAU); c.strokeStyle=hue; c.lineWidth=width; c.stroke();
  }
  function text(c,label,x,y,size,hue){
    c.font='900 '+size+'px "Avenir Next",Arial,"PingFang SC",sans-serif';
    c.lineJoin='round'; c.textBaseline='middle'; c.textAlign='center';
    c.strokeStyle='#0b1328'; c.lineWidth=5; c.strokeText(label,x,y);
    c.fillStyle=hue; c.fillText(label,x,y);
  }
  function shadow(c,x,y,r){
    glow(c,x,y,r*1.45,'#00081a',.9,r*.63);
    glow(c,x,y,r,'#001826',.85,r*.42);
  }
  function drawPad(c,p) {
    shadow(c,p.x,p.y+21,72);
    sprite(c,'pad',p.x,p.y+45,91,130);
  }
  function addIcon(el,name){
    const {img,rect}=sprites[name];
    const canvas=document.createElement('canvas');
    const scale=min(1,240/rect[3]);
    canvas.width=Math.round(rect[2]*scale);canvas.height=Math.round(rect[3]*scale);
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(img,...rect,0,0,canvas.width,canvas.height);
    el.append(canvas);
  }
  function drawPlus(c,p,active,t) {
    c.save();
    c.translate(p.x,p.y-3);
    const k=(active ? 1.16 : 1)+.032*sin(2*t+p.x*.02);
    c.scale(k,k);
    glow(c,0,0,42,active?'#39faff':'#ffd16c',active?.86:.24);
    const g=c.createLinearGradient(0,-16,0,16);
    g.addColorStop(0,'#fffeed'); g.addColorStop(.5,active?'#a4fffb':'#ffe099'); g.addColorStop(1,active?'#40f1ff':'#edaa41');
    c.beginPath();
    for(let i=0;i<4;i++){
      c.lineTo(-5,-16);c.lineTo(5,-16);c.lineTo(5,-5); c.rotate(PI/2);
    }
    c.closePath(); c.lineJoin='round'; c.lineWidth=4.5;
    c.strokeStyle='#40231a';c.stroke();
    c.lineWidth=2;c.strokeStyle='#fff9c8';c.stroke();c.fillStyle=g;c.fill();
    c.restore();
  }
  function rank(c,x,y,level){
    c.save();c.translate(x,y);
    const width=13+level*18;
    c.beginPath();c.roundRect(-width/2,-10,width,20,7);
    c.fillStyle='#0d1835';c.fill(); c.strokeStyle='#c28844'; c.lineWidth=1.7;c.stroke();
    for(let i=0;i<level;i++){
      c.beginPath();
      for(let j=0;j<10;j++){
        const a=TAU*.1*j-PI/2, r=j%2===0?9:4.4;
        c.lineTo((i-(level-1)/2)*18+cos(a)*r,sin(a)*r);
      }
      c.closePath(); c.fillStyle='#ffca4d'; c.fill(); c.strokeStyle='#fff0aa'; c.lineWidth=.8;c.stroke();
    }
    c.restore();
  }
  function range(c,x,y,r,hue,t,target=false){
    c.save(); c.beginPath(); c.arc(x,y,r,0,TAU);
    c.fillStyle=hue+'1f'; c.fill(); c.strokeStyle=hue+'bd'; c.lineWidth=2.2; c.stroke();
    c.beginPath();c.arc(x,y,r-6,0,TAU); c.setLineDash(target?[18,9]:[6,9]);
    c.lineDashOffset=-t*16; c.strokeStyle=hue+'a1';c.lineWidth=1.6; c.stroke();
    if(target){
      c.translate(x,y); c.rotate(t*.7); c.setLineDash([]);
      for(let k=0;k<4;k++){
        c.rotate(PI/2); c.beginPath();c.moveTo(0,r-27);c.lineTo(8,r-5);c.lineTo(0,r+8);c.lineTo(-8,r-5);c.closePath();
        c.fillStyle=hue;c.fill();
      }
      ring(c,0,0,14,hue,3);
    }
    c.restore();
  }
  // Illuminate the actual sections of road in range, including return bends.
  // Using arc length here keeps the preview aligned with the simulation.
  function coveredRoad(c,road,p,r,t){
    c.save();
    c.beginPath();c.arc(p.x,p.y,r,0,TAU);c.clip();
    c.beginPath();c.moveTo(road[0].x,road[0].y);
    for(let i=1;i<road.length;i++)c.lineTo(road[i].x,road[i].y);
    c.lineCap='round';c.lineJoin='round';
    c.strokeStyle='#00474778';c.lineWidth=19;c.stroke();
    c.strokeStyle='#4effc7cc';c.lineWidth=9;c.stroke();
    c.strokeStyle='#ffffe3';c.lineWidth=4;c.setLineDash([14,17]);
    c.lineDashOffset=-t*31;c.stroke();
    c.restore();
  }
  function placementGhost(c,p,type,height,t){
    const {x,y,valid}=p, hue=valid?'#51ffb5':'#ff5265';
    c.save();
    c.translate(x,y);
    const pulse=.5+.5*sin(t*4);
    glow(c,0,4,125,hue,.51+pulse*.18,70);
    if(valid)drawPad(c,{x:0,y:0});
    ring(c,0,0,76,'#07182bcc',8,48);
    ring(c,0,0,76,hue,4,48);
    ring(c,0,0,83+pulse*5,hue+'91',1.6,53+pulse*3);
    for(const sign of [-1,1]){
      particleStar(c,sign*77,0,11+pulse*4,'#ffde83',0);
      particleStar(c,sign*77,0,6,'#ffffff',0);
    }
    if(type){
      c.globalAlpha=valid?.8:.53;
      sprite(c,keyFor(type,p.level||1),type==='arrow'?-6:0,24,height);
      c.globalAlpha=1;
    }else if(valid)drawPlus(c,{x:0,y:0},true,t);
    // A check or cross makes the result readable even over snow or lava.
    if(type||!valid){
      const offset=y>740?-30:27;
      c.translate(x>W-84?-49:49,offset);
      c.beginPath();c.arc(0,0,21,0,TAU);
      c.fillStyle=valid?'#085642':'#912633';c.fill();
      c.lineWidth=6;c.strokeStyle='#091629';c.stroke();
      c.lineWidth=3;c.strokeStyle=hue;c.stroke();
      c.lineCap='round';c.lineJoin='round';c.lineWidth=5;c.strokeStyle='#ffffed';
      c.beginPath();
      if(valid){c.moveTo(-10,0);c.lineTo(-3,7);c.lineTo(10,-8)}
      else{c.moveTo(-7,-7);c.lineTo(7,7);c.moveTo(7,-7);c.lineTo(-7,7)}
      c.stroke();
    }
    c.restore();
  }
  function zigzag(c,from,to,hue,t,width=3) {
    const dx=to.x-from.x,dy=to.y-from.y,n=max(4,Math.ceil(Math.hypot(dx,dy)/15));
    c.save(); c.beginPath();c.moveTo(from.x,from.y);
    for(let i=1;i<n;i++){
      const seed=31*i+Math.floor(t*40)*17+from.x;
      c.lineTo(from.x+dx*i/n+sin(seed*128)*9,from.y+dy*i/n+cos(seed*13)*9);
    }
    c.lineTo(to.x,to.y); c.lineJoin='round';c.lineCap='round';
    c.strokeStyle=hue+'5f';c.lineWidth=width*4.4;c.stroke();
    c.strokeStyle=hue;c.lineWidth=width*2;c.stroke();
    c.strokeStyle='#fffaff';c.lineWidth=width;c.stroke();c.restore();
  }
  // Two counter-rotating rings mark the radius of a cast on the ground.
  function sigil(c,x,y,r,hue,angle){
    c.save();c.translate(x,y);c.scale(1,.82);c.rotate(angle);
    c.strokeStyle=hue;c.lineWidth=2.3;
    for(let i=0;i<2;i++){
      c.beginPath();
      for(let k=0;k<3;k++)c.lineTo(cos(k*TAU/3)*r,sin(k*TAU/3)*r);
      c.closePath();c.stroke();c.rotate(PI/3);
    }
    ring(c,0,0,r*.97,hue,2);
    ring(c,0,0,r*.79,hue,1.5);
    c.rotate(-angle*2);
    for(let i=0;i<24;i++){
      c.rotate(PI/12);
      c.beginPath();
      c.moveTo(-4,r*.91);c.lineTo(0,r*.83);c.lineTo(4,r*.91);
      c.stroke();
      if(i%4===0)particleStar(c,0,r*.98,12,'#fff8d6',0);
    }
    c.restore();
  }
  // Phase two opens a rune halo. The halo cracks, spins faster and glows
  // scarlet on enrage. These rings always sit behind the painted character.
  function bossHalo(c,e,key,h,t){
    const stage=e.stage||1,hue=bossColors[key],rage=stage===3;
    const r=h*(rage?.76:.68);
    glow(c,0,-h*.43,h*1.1,hue,.45+.11*sin(t*3));
    if(stage>1){
      c.save();
      c.translate(0,-h*.46);
      c.rotate(t*(rage?1.65:.61));
      ring(c,0,0,r,hue,2.3);
      ring(c,0,0,r*.94,'#ffe292',1.5);
      for(let i=0;i<12;i++){
        c.rotate(PI/6);
        c.beginPath();c.moveTo(-6,-r);
        c.lineTo(0,-r-(rage?20:10));c.lineTo(6,-r);c.lineTo(0,-r+9);c.closePath();
        c.fillStyle=rage?'#ff3833':hue;c.fill();c.strokeStyle='#ffe297';c.lineWidth=1.8;c.stroke();
        if(i%3===0)particleStar(c,0,-r,14,'#fff7bf',-t);
      }
      c.restore();
    }
    for(let i=0;i<stage*4+2;i++){
      const k=(i*.413+t*(rage?1.19:.65))%1;
      const x=cos(t*2+i*2.4)*r,y=-k*h*1.27;
      particleStar(c,x,y,3+sin(PI*k)*5,rage?'#ff895b':hue,t+i);
    }
  }
  function bossAura(c,e,key,h,t){
    const hue=bossColors[key],stage=e.stage;
    const [gx,gy]=armorGem[key];
    const x=gx*h/spriteRatio,y=gy*h*spriteRatio;
    c.save();c.globalCompositeOperation='lighter';
    const pulse=.7+.23*sin((3+stage)*t);
    glow(c,x,y,24+stage*6,hue,pulse);
    particleStar(c,x,y,11*pulse,'#fffce5',t);
    if(key==='fox'){
      // Foxfires orbit the fan of tails, crossing in front of the fox.
      for(let i=0;i<3;i++){
        const a=t*(1.3+stage*.3)+TAU*i/3;
        const u=cos(a)*h*.54,v=-h*.39+sin(a)*h*.27;
        glow(c,u,v,22,'#ff41bb',.83);
        particleStar(c,u,v,9,'#ffd5e9',.2);
        particleStar(c,u+4*sin(7*t+i),v-12,5,'#ff72cb');
      }
    }else if(key==='titan'){
      // A breathing plume from the molten jaw.
      for(let i=0;i<8;i++){
        const k=(t*1.21+i*.375)%1;
        const u=h*(.39+k*.27),v=h*(-.51+.11*sin(i*7+k*4)-.16*k);
        glow(c,u,v,18*(1-k),'#ff4713',.8);
        particleStar(c,u,v,4*(1-k),'#ffc56c',i);
      }
    }else{
      for(const side of [-1,1]){
        const jump=(t*1.22+(side===1?.5:0))%1;
        const sx=side*h*.31;
        c.globalAlpha=1-jump;
        if(key==='king'){
          for(let i=0;i<4;i++){
            particleStar(c,sx-i*8-jump*32,-jump*h*.36+sin(i*24+t)*12,8,hue,t);
          }
        }else ring(c,sx,-h*.08,7+jump*31,hue,2.2,4+jump*9);
      }
    }
    c.restore();
  }
  function shield(c,e,h,w,t){
    const ratio=e.shield/e.maxShield;
    c.save();c.translate(0,-h*.49);c.scale(w*.6,h*.7);
    const pulse=.8+.1*sin(5*t+e.id);
    c.beginPath();
    for(let j=0;j<6;j++)c.lineTo(sin(j*PI/3),cos(j*PI/3));
    c.closePath();
    c.fillStyle='#3ecaff26';c.fill();
    c.lineWidth=.11;c.strokeStyle='#006ac495';c.stroke();
    c.strokeStyle='#aeffff';c.lineWidth=.053;c.stroke();
    c.globalAlpha=pulse;
    for(let j=0;j<6;j++){
      c.rotate(PI/3);
      if(j>=ratio*6)continue;
      c.beginPath();c.moveTo(-.28,-.79);c.lineTo(0,-.96);c.lineTo(.28,-.79);
      c.lineTo(0,-.6);c.closePath();c.fillStyle='#53efffd1';c.fill();
    }
    c.restore();
  }
  function drawBurrow(c,e,t){
    // Dirt and short cracks follow the tangent, including on return passages.
    c.save();c.translate(e.x,e.y);c.rotate(Math.atan2(e.dy,e.dx));
    shadow(c,0,0,42);
    for(let i=0;i<12;i++){
      const k=(i*.33+t*2.3)%1,x=9-60*k,y=(i%2?1:-1)*(9+10*k);
      c.globalAlpha=1-k;
      c.fillStyle=i%3?'#64413b':'#fff1ae';
      c.beginPath();c.ellipse(x,y,6,4,i,0,TAU);c.fill();
    }
    c.globalAlpha=1;
    c.beginPath();c.moveTo(-31,2);c.lineTo(-12,-4);c.lineTo(-6,5);c.lineTo(12,0);
    c.lineWidth=8;c.strokeStyle='#462537';c.stroke();c.lineWidth=2.5;c.strokeStyle='#fbab56';c.stroke();
    for(const side of [-1,1]){
      c.beginPath();c.moveTo(2,side*14);c.lineTo(16,side*4);c.stroke();
    }
    c.restore();
  }
  function drawWarning(c,p,air,t){
    const hue=air?'#e378ff':'#ff9242';
    c.save();c.translate(p.x,p.y);
    const r=36+sin(t*5)*4;
    glow(c,0,0,63,hue,.6,40);
    c.beginPath();c.ellipse(0,0,r,r*.65,0,0,TAU);c.fillStyle='#2116328f';c.fill();
    ring(c,0,0,r+3,'#391828',5,(r+3)*.65);
    ring(c,0,0,r+3,hue,2.5,(r+3)*.65);
    c.setLineDash([8,5]);c.lineDashOffset=-t*32;
    ring(c,0,0,r-4,'#fff2b0',2.5,(r-4)*.65);
    c.setLineDash([]);
    const d=air?1:-1;
    for(let i=0;i<2;i++){
      const y=d*(i*12-11+4*sin(t*6));
      c.beginPath();c.moveTo(-13,y);c.lineTo(0,y+7*d);c.lineTo(13,y);
      c.strokeStyle=hue;c.lineWidth=7;c.stroke();c.strokeStyle='#fff9d5';c.lineWidth=3;c.stroke();
    }
    c.restore();
  }
  const footTint={golem:'#ff8437',guardian:'#d4e798',boss:'#ffa650',chest:'#ffd954'};
  // Track the last footfalls in ground space. Their location stays put as the
  // actor advances, while dust/shards dissipate and the trailing foot lifts.
  function footfall(c,e,key,p,height){
    if(p.reduced||e.airborne>0||p.frozen)return;
    const gel=['mini','slime','split'].includes(key);
    if(!gel&&!footTint[key])return;
    const stamp=gel?p.u:p.u*2,delta=(stamp%1)*p.period/(gel?1:2);
    const f=delta/(height*(gel?.32:.39));
    if(f>=1||e.distance<delta)return;
    const side=stamp>=1?1:-1,heavy=height>65;
    const tint=footTint[key]||'#ff79ef';
    c.save();
    c.translate(e.x-(e.dx??1)*delta+(gel?0:side*height*.17),e.y-(e.dy??0)*delta);
    c.globalAlpha=.58*(1-f);
    ring(c,0,0,height*(.10+.32*f),tint,(heavy?1.5:.85)*(1-f),height*(.044+.13*f));
    if(!gel){
      const n=heavy?7:3;
      for(let j=0;j<n;j++){
        const a=j*2.4+e.id,h=(.16+f*.39)*height;
        const x=h*cos(a),y=h*.17*sin(a)-4*f*(1-f)*height*(.09+.11*(j%3));
        if(heavy)glow(c,x,y,12*(1-f),tint,.45);
        particleStar(c,x,y,(heavy?4:2.5)*(1-f),tint,a+f*3);
      }
    }
    c.restore();
  }
  function actor(c,key,p,height){
    if(!p){sprite(c,key,0,0,height);return}
    const r=Motion.texture(key);
    c.save();
    c.scale(height/(spriteRatio*r.h),height*spriteRatio/r.h);
    c.translate(-r.w*.5,-r.h);
    Motion.draw(c,key,p);
    c.restore();
  }
  function drawEnemy(c,e,t,reduced=false,pathLength=Infinity) {
    if(e.burrow){drawBurrow(c,e,e.distance*.006);return}
    const {type,x,y,id}=e,key=monsterKey(e);
    const frozen=e.freeze>0,slow=e.slow>0;
    const flyer=flying[type]||0;
    const height=enemySize[key],width=height*sprites[key].aspect;
    const pose=Motion.has(key)?Motion.pose(key,e,height,spriteRatio,reduced):null;
    const phase=pose?.phase||0;
    let bob=flyer+(pose?.hover||0);
    if(e.airborne>0)bob+=114*(1-(1-e.airborne/.45)**2);
    const hit=e.hit/.12,spawn=min(1,.3+e.distance/41);
    shadow(c,x,y,width*(flyer?.47:.66)*max(.48,1-bob/(height*2.25)));
    if(pose)footfall(c,e,key,pose,height);
    if(slow || frozen){
      glow(c,x,y,width,'#42eaff',.9,width*.37);
      ring(c,x,y,width*.65,'#bbffff',2,width*.23);
    }
    if(e.sprint && !reduced&&!frozen){
      // Two afterimages and slipstream streaks point back along the route.
      const dx=e.dx,dy=e.dy;
      c.save();
      for(let i=1;i<=2;i++){
        c.globalAlpha=.4/i;
        const tx=x-23*dx*i,ty=y-23*dy*i-bob;
        glow(c,tx,ty-height*.4,width,bossColors[key]||'#82faff',.89);
        c.save();c.translate(tx,ty);if(dx<-.25)c.scale(-1,1);
        actor(c,key,pose,height);
        c.restore();
      }
      c.globalAlpha=.88;c.strokeStyle=bossColors[key]||'#c7ffff';c.lineWidth=2;
      for(let j=0;j<3;j++){
        const tx=x-dy*(j-1)*18,ty=y-height*.45+dx*(j-1)*18;
        const length=69+18*cos(phase+j);
        c.beginPath();c.moveTo(tx,ty);c.lineTo(tx-dx*length,ty-dy*length);c.stroke();
      }
      c.restore();
    }
    c.save();c.translate(x,y-bob);c.scale(e.dx<-.25?-spawn:spawn,spawn);
    if(key==='worm'&&!reduced){
      const dive=pathLength*.085-e.distance;
      const sinking=dive>0?max(0,1-dive/28):0;
      const depth=pose.action==='rise'?pose.cast:sinking;
      if(depth>0){
        c.beginPath();c.rect(-width,-height*2,width*2,height*2+2);c.clip();
        c.translate(0,height*spriteRatio*depth*depth*(3-2*depth));
        c.rotate(sinking*.29);
      }
    }
    if(type==='boss')bossHalo(c,e,key,height,t);
    if(type==='priest'){
      glow(c,0,-34,74,'#3dffc6',.53);
      c.save();c.scale(1,.39);c.rotate(t*1.3);
      ring(c,0,0,36,'#83ffd0',2.4);
      for(let i=0;i<4;i++){c.rotate(PI/2);particleStar(c,0,36,10,'#baffba',t)}
      c.restore();
    }
    if(type==='split'||type==='chest'||type==='wyvern'){
      const gold=type==='chest',winged=type==='wyvern';
      const hue=gold?'#ffbd23':winged?'#9b6eff':'#f75dfb';
      glow(c,0,-height*.4,width*.82,hue,.42);
      for(let i=0;i<5;i++){
        const k=(t*1.33+i*.2)%1;
        const dx=winged?(i%2?1:-1)*width*(.34+.15*k):cos(2*t+i*1.7)*width*.49;
        const dy=winged?-height*.45+k*26:-k*height*1.24;
        if(type==='split'){
          c.beginPath();c.arc(dx,dy,5*sin(PI*k),0,TAU);
          c.fillStyle='#d44dfd';c.fill();c.strokeStyle='#ffb4fc';c.lineWidth=1.3;c.stroke();
        }else particleStar(c,dx,dy,8*sin(PI*k),gold?'#fff7aa':'#e2d7ff',t);
      }
    }
    if(hit>0&&!frozen&&!reduced)c.translate(-hit*height*.05,0);
    actor(c,key,pose,height);
    if(e.final)bossAura(c,e,key,height,t);
    if(hit>0 || frozen){
      c.globalCompositeOperation='lighter'; c.globalAlpha=frozen?.5:hit*.8;
      actor(c,key,pose,height);c.globalAlpha=1;c.globalCompositeOperation='source-over';
    }
    if(e.shield>0)shield(c,e,height,width,t);
    if(frozen){
      c.beginPath();
      for(let i=0;i<8;i++)c.lineTo(cos(i*PI/4)*width*.62,sin(i*PI/4)*height*.64-height*.44);
      c.closePath(); c.fillStyle='#37cbff80';c.fill();c.lineWidth=2.5;c.strokeStyle='#99ffff';c.stroke();
      for(let i=-1;i<=1;i++){
        const a=i*width*.32;
        c.beginPath();c.moveTo(a-9,0);c.lineTo(a+4*i,-height*(.52+.14*i));c.lineTo(a+7,-4);c.fillStyle='#c8ffff9e';c.fill();
      }
    }
    c.restore();
    if(e.distance<12 || !e.maxHp)return;
    const bw=type==='boss'?94:type==='mini'?34:height>64?64:48;
    c.save(); c.translate(x,y-height*spriteRatio-bob-(e.shield>0?26:15));
    c.fillStyle='#080d23'; c.beginPath();c.roundRect(-bw/2-2,-2,bw+4,e.shield>0?16:10,4);c.fill();
    const fraction=e.hp/e.maxHp;
    c.fillStyle=frozen?'#8bffff':fraction>.5?'#86f264':fraction>.25?'#ffbe37':'#ff545d';
    c.fillRect(-bw/2,0,bw*fraction,6);
    c.fillStyle='#ffffff77';c.fillRect(-bw/2,0,bw*fraction,2);
    if(e.shield>0){
      c.fillStyle='#3dfbff';c.fillRect(-bw/2,8,bw*e.shield/e.maxShield,4);
    }
    c.restore();
  }
  class Renderer {
    static landscape(id){return sprites[id]}
    static actorHeight(key){return enemySize[key]}
    static actor(c,enemy,t,reduced=false){
      const prev=spriteRatio;
      spriteRatio=1;
      drawEnemy(c,enemy,t,reduced);
      spriteRatio=prev;
    }
    static enemyAt(enemies, point) {
      let target=null,nearest=Infinity;
      for(const e of enemies){
        if(e.hp<=0||e.burrow)continue;
        const h=enemySize[monsterKey(e)], dy=e.y-point.y-(flying[e.type]||0)-h*.4;
        const d=((point.x-e.x)/Math.max(34,h*.51))**2+(dy/Math.max(36,h*.6))**2;
        if(d<1 && d<nearest){target=e;nearest=d}
      }
      return target;
    }
    static asset(key) {return globalThis.STARWATCH_ART?.[key] ?? 'assets/'+key+'.webp'}
    static icon(el,type,level=1) {addIcon(el,keyFor(type,level))}
    static async load() {
      await Promise.all([...MAPS.map(m=>m.id),...Object.keys(atlas)].map(async key=>{
        const img=new Image();
        img.src=this.asset(key);
        await img.decode();
        if(!atlas[key]) sprites[key]=img;
        else for(const [name,rect] of Object.entries(atlas[key])) sprites[name]={img,rect,aspect:rect[2]/rect[3]};
      }));
      Motion.init(sprites);
      document.querySelectorAll('[data-sprite]').forEach(el=>addIcon(el,el.dataset.sprite));
    }
    constructor(ground,action) {
      this.ground=ground;this.canvas=action;
      this.fx=[];this.t=0;this.shake=0;
      this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.effects=TowerFX.create({glow,ring,particleStar,zigzag,sigil,reduced:this.reduced});
      this.dust=Array.from({length:120},()=>[random()*W,random()*H,random()*TAU,random()]);
      this.reset();
    }
    reset(){this.fx.length=0;this.flashes={};this.rises={};this.shake=0;this.finale=null;this.survey=null}
    // A separate renderer shares the battle animations without ticking or
    // changing the live game. The slower preview keeps short volleys legible.
    preview(type,onShot) {
      this.reset();
      this.t=0;
      this.map=MAPS[0];
      this.demo=[1,2,3].map(level=>({
        tower:{type,level}, x:148+360*(level-1), y:174,
        target:{type:type==='bolt'?'beetle':'golem',x:202+360*(level-1),y:346,id:level,
          distance:45,hit:0,freeze:0,shield:type==='bolt'?1:0,maxShield:1},
        next:.21,arrival:Infinity,shots:0
      }));
      this.onShot=onShot;
    }
    previewFrame(dt) {
      const c=this.canvas.getContext('2d');
      const oldRatio=spriteRatio;
      spriteRatio=1;
      c.save();
      c.setTransform(this.canvas.width/1080,0,0,this.canvas.height/398,0,0);
      c.clearRect(0,0,1080,398);
      this.t+=dt;
      this.demo.forEach((p,index)=>{
        const {x,y,tower:{type,level},target}=p;
        const duration=type==='bolt'?.075:type==='fire'?.36:.28;
        if(this.t>=p.next){
          this.effect({type:'shot',tower:type,level,index,x,y,targets:[target],duration});
          if(level===3)this.onShot(type,level);
          if(type==='bolt')target.shield=1;
          p.shots++;
          p.next+=type==='arrow'?.78:1.33;p.arrival=this.t+duration;
        }
        if(this.t>=p.arrival){
          const radius=type==='ice'?76+level*6:type==='fire'?99+level*6:0;
          this.effect({type:'impact',tower:type,level,x:target.x,y:target.y,radius,targetType:target.type});
          if(level===3){
            const {x,y}=target;
            if(type==='fire')p.zone={x,y,radius:88,life:1.6,duration:1.6};
            if(type==='arrow')this.effect({type:'execute',enemy:target});
            if(type==='ice'&&p.shots%4===0){
              this.effect({type:'nova',x,y});
              target.freeze=.65;
            }
            if(type==='bolt'){
              target.shield=0;
              this.effect({type:'shatter',enemy:target});
              this.effect({type:'overload',x,y});
            }
          }
          target.hit=.12;p.arrival=Infinity;
        }
        target.hit=max(0,target.hit-dt);
        target.freeze=max(0,target.freeze-dt);
        glow(c,x,128,197,color[type],.28+.06*level);
        for(let j=1;j<=19;j++){
          const m=(j*.431+this.t*.25)%1;
          glow(c,x+sin(101*j)*143,275-m*267,5+j%5,color[type],.6*sin(m*PI));
        }
        drawPad(c,p);
        this.drawTower(c,p,index,false);
        ring(c,target.x,target.y-2,53,'#859ab27a',2,17);
        if(p.zone){
          p.zone.life=max(0,p.zone.life-dt);
          this.effects.lava(c,p.zone,this.t);
        }
        drawEnemy(c,target,this.t,this.reduced);
      });
      this.drawEffects(c,dt);
      c.restore();
      spriteRatio=oldRatio;
    }
    size(game){
      this.map=game.map;
      const r=this.canvas.getBoundingClientRect();
      spriteRatio=min(1.085,max(.85,Math.sqrt(r.width*H/(r.height*W))));
      const coin=document.querySelector('.money .stat-gem').getBoundingClientRect();
      this.bank={x:(coin.x+coin.width/2-r.left)*W/r.width,y:(coin.y+coin.height/2-r.top)*H/r.height};
      const density=min(2,window.devicePixelRatio||1);
      const w=Math.round(r.width*density),h=Math.round(r.height*density);
      for(const el of [this.ground,this.canvas]){
        el.width=w;el.height=h;
        const ctx=el.getContext('2d');
        ctx.setTransform(w/W,0,0,h/H,0,0);
        ctx.imageSmoothingQuality='high';
      }
      const c=this.ground.getContext('2d');
      c.drawImage(sprites[this.map.id],0,0,W,H);
      for(const [key,x,y,height] of this.map.decor||[]){
        shadow(c,x,y-10,height*.58);
        sprite(c,key,x,y,height);
      }
      this.road=[];
      for(let d=0;d<game.pathLength;d+=10)this.road.push(game.pointAt(d));
      this.road.push(game.pointAt(game.pathLength));
      this.survey=null;
    }
    terrain(c,game,moving){
      // A coarse, softly interpolated light wash is enough to suggest open
      // terrain. The check on the moving tower itself uses exact coordinates.
      const key=moving+'|'+game.layoutVersion;
      if(this.survey?.key!==key){
        const mask=document.createElement('canvas');
        mask.width=132;mask.height=83;
        const ctx=mask.getContext('2d');
        ctx.fillStyle='#00102c45';ctx.fillRect(0,0,mask.width,mask.height);
        ctx.fillStyle='#4fffc932';
        for(let y=0;y<mask.height;y++)for(let x=0;x<mask.width;x++){
          if(!game.placement((x+.5)*W/mask.width,(y+.5)*H/mask.height,moving).valid)continue;
          ctx.clearRect(x,y,1,1);ctx.fillRect(x,y,1,1);
        }
        this.survey={key,mask};
      }
      c.drawImage(this.survey.mask,0,0,W,H);
    }
    towerHeight(level) {
      // The two switchbacks leave less vertical clearance in the caldera.
      return towerH(level) * (this.map.id==='ember' ? .83 : 1);
    }
    burst(x,y,hue,count,speed=150,gravity=180){
      // Preserve spell telegraphs and hits through dense, overlapping rushes.
      // The expendable spark budget is shared across the whole frame.
      count=min(max(0,(this.reduced?94:300)-this.fx.length),this.reduced?Math.ceil(count*.4):count);
      for(let i=0;i<count;i++){
        const a=random()*TAU,v=(.25+random()*.85)*speed;
        this.fx.push({kind:'spark',x,y,hue,vx:v*cos(a),vy:v*sin(a)-speed*.3,gravity,
          size:1+random()*4,life:.28+random()*.62,age:0});
      }
    }
    effect(e) {
      const {x,y,type,tower,skill,enemy}=e;
      if(enemy&&['heal','drop','rise','dive','phase','summon'].includes(type))Motion.cue(enemy,type);
      const add=(kind,life,params)=>this.fx.push({kind,life,age:0,...params});
      if(type==='shot'){
        this.flashes[e.index]=this.t;
        const [ox,oy]=origin[keyFor(tower,e.level)];
        const h=this.towerHeight(e.level);
        const source={x:x+ox*h/spriteRatio,y:y+24-oy*h*spriteRatio};
        const targets=e.targets.map(p=>({x:p.x,y:p.y-lift(p.type)}));
        const linger=tower==='bolt' ? .24+e.level*.04 : (tower==='fire' && e.level===3 ? .24 : .109);
        add('attack',e.duration+linger,{source,targets,tower,level:e.level,duration:e.duration,hue:color[tower],h,burst:e.burst});
      }else if(type==='impact'){
        const radius=e.radius || (tower==='arrow'?23+e.level*6:35+e.level*5);
        const hue=color[tower];
        const life=e.radius ? .34+.115*e.level : .18+.055*e.level;
        add('impact',life,{x,y:y-lift(e.targetType)*.68,radius,hue,tower,level:e.level});
        this.burst(x,y-22,hue,e.radius?13:5,e.radius?185:105);
      }else if(type==='cast' && skill==='meteor'){
        add('missile',e.duration,{source:{x:x+325,y:y-680},dest:{x,y},tower:'meteor',hue:color.meteor});
        add('marker',e.duration,{x,y,radius:e.radius,hue:color.meteor});
      }else if(type==='skillImpact'){
        const hue=color[skill];
        add('spell',1.18,{x,y,hue,radius:e.radius,magic:skill});
        add('sigil',1.02,{x,y,hue,radius:e.radius,magic:skill});
        add('shock',.76,{x,y,hue,radius:e.radius,magic:skill});
        add('shock',.47,{x,y,hue:'#fff8cc',radius:e.radius*.87});
        this.burst(x,y,hue,56,335);
        this.shake=skill==='meteor'?13:4;
      }else if(type==='phase'||type==='summon'){
        const hue=enemy.stage===3?'#ff353f':bossColors[monsterKey(enemy)];
        const {x,y}=enemy;
        if(type==='phase'){
          add('shock',.63,{x,y:y-32,radius:154,hue});
          this.burst(x,y-53,hue,25,244,-80);
          this.shake=8;
        }else add('sigil',.9,{x,y,radius:106,hue});
      }else if(type==='shatter'){
        add('chips',.5,{x:enemy.x,y:enemy.y-27,hue:'#6eeeff'});
        this.burst(enemy.x,enemy.y-26,'#5cf1ff',10,177);
      }else if(type==='heal'){
        add('heal',.54,{enemy,targets:e.targets,hue:'#58ffae'});
        this.burst(enemy.x,enemy.y-44,'#6eff8c',7,98,-120);
      }else if(type==='split'||type==='dive'||type==='rise'||type==='drop'){
        const hue=type==='split'?'#ff49ed':type==='drop'?'#b680ff':'#ff9f3d';
        add('shock',.39,{x:enemy.x,y:enemy.y,radius:type==='split'?43:61,hue});
        this.burst(enemy.x,enemy.y,hue,11,157,310);
      }else if(type==='execute'){
        add('execute',.32,{x:enemy.x,y:enemy.y-lift(enemy.type)});
      }else if(type==='nova'||type==='overload'){
        const frost=type==='nova';
        add(type,.6,{x,y,radius:e.radius||(frost?94:102)});
        this.burst(x,y,frost?'#72faff':'#c190ff',13,190);
      }else if(type==='combo'&&e.count>=30){
        add('victoryGlow',.64,{hue:e.count>=100?'#ff9c28':'#ffcb49',strength:e.count>=50?.75:.43});
      }else if(type==='kill'){
        const {x,y}=enemy;
        const chest=enemy.type==='chest';
        this.burst(x,y-18,chest?'#ffbb30':'#ea80ff',chest?22:10,135);
        if(e.gold>0&&!this.reduced&&this.bank.y>0){
          const n=chest?7:enemy.type==='boss'?10:1;
          for(let i=0;i<n;i++)add('coin',.88+.21*sin(i*1.77),{x:x+sin(i*4)*47,y:y-20-8*i});
        }
        if(enemy.type==='boss'){
          this.burst(x,y-65,'#ffd363',42,288);
          add('shock',.8,{x,y:y-30,radius:160,hue:'#ff5269'});
          this.shake=8;
          if(enemy.final){
            const key=monsterKey(enemy);
            // Preserve the exact pose at impact as the body breaks apart.
            const pose=Motion.pose(key,enemy,enemySize[key],spriteRatio,this.reduced);
            const body=document.createElement('canvas');
            body.width=body.height=512;
            const g=body.getContext('2d');
            g.translate(256,384);
            const r=Motion.texture(key);
            g.scale(256/r.h,256/r.h);g.translate(-r.w*.5,-r.h);
            Motion.draw(g,key,pose);
            this.finale={kind:'finale',life:.9,age:0,x,y,key,body,hue:bossColors[key],flip:enemy.dx<-.25};
            this.fx.push(this.finale);
            add('victoryGlow',.89,{hue:'#ffd04a',strength:.9});
          }
        }
        if(!e.gold)return;
        const group=this.fx.find(f=>f.reward && f.age<.18 && Math.hypot(f.x-x,f.ground-y)<78);
        if(group){
          group.reward+=e.gold;
          group.label='+'+group.reward;
        }else add('label',1.02,{x,y:y-enemySize[monsterKey(enemy)]-13,ground:y,reward:e.gold,label:'+'+e.gold,hue:'#ffdc54'});
      }else if(type==='escape'){
        add('label',.94,{x:enemy.x,y:enemy.y-72,label:'宝箱逃脱',hue:'#ffdc54'});
      }else if(type==='leak'){
        if(!e.damage)return;
        this.shake=8;
        const [cx,cy]=this.map.core;
        add('label',1.2,{x:cx,y:cy,label:'−'+e.damage,hue:'#ff6576'});
        this.burst(cx,cy,'#ff5771',28,195);
      }else if(type==='hit' && e.damage>=100 && enemy.hp>0){
        const y=enemy.y-enemySize[monsterKey(enemy)]-(flying[enemy.type]||0)-10;
        const busy=this.fx.some(f=>f.kind==='label' && f.age<.3 && Math.abs(enemy.x+20-f.x)<72 && Math.abs(y-f.y)<45);
        if(!busy)add('label',.6,{x:enemy.x+20,y,label:e.damage,hue:'#fff0ca'});
      }else if(type==='spawn'){
        this.burst(enemy.x,enemy.y-15,'#eb94ff',10,102,0);
        if(enemy.type==='boss')this.shake=7;
      }else if(['build','move','upgrade','sell'].includes(type)){
        const hue=type==='sell'?'#ffda6e':color[tower.type];
        if(type!=='sell')this.rises[e.index]=this.t;
        if(type==='upgrade')add('ascend',.92,{x,y,hue,level:tower.level});
        this.burst(x,y-50,hue,32,160,-180);
        add('shock',.6,{x,y,radius:106,hue});
        if(type==='sell')add('label',1,{x,y:y-60,label:'+'+tower.sellValue,hue:'#ffe27d'});
      }
    }
    ambience(c,game){
      const t=this.t;
      const {id,portal:[px,py],core:[cx,cy]}=this.map;
      c.save();c.globalCompositeOperation='lighter';
      for(const [x,y] of this.map.lights){
        const f=sin(8*t+x)*.08+sin(t*5+y)*.06;
        glow(c,x,y,53,'#ff8125',.55+f);
        glow(c,x,y,18,'#ffab46',.66+f);
      }
      for(const [x,y,rad] of [[cx,cy,111],[px,py,102],[cx,cy+77,62]]){
        glow(c,x,y,rad,x===px?'#bc21ff':'#24bcff',.37+.12*sin(2.8*t));
      }
      // Rings and trails are live geometry, independent of the painted terrain.
      for(let i=0;i<3;i++){
        c.beginPath(); c.ellipse(px,py,18+i*6,32+i*8,.2,t*2+i*2,t*2+i*2+PI*.94);
        c.strokeStyle=['#ffd0ffba','#ef7fffa1','#c946ffb8'][i];c.lineWidth=2.5;c.stroke();
      }
      for(let i=0;i<12;i++){
        const a=i*1.95+t*2.2;
        const k=(i*.39+t*.43)%1;
        const x=px+cos(a)*(16+k*27),y=py+16-k*97+sin(a)*22;
        glow(c,x,y,8,'#ca6cff',.68);
        particleStar(c,x,y,sin(PI*k)*3.4,'#fff1ff');
      }
      for(let i=0;i<2;i++){
        const a=t*1.72+i*PI;
        c.beginPath(); c.ellipse(cx,cy,59,17,-.26,a,a+1.9);
        c.strokeStyle='#9bffff9f';c.lineWidth=1.55;c.stroke();
        const x=cx+cos(a+1.9)*57+sin(a+1.9)*4,y=cy+sin(a+1.9)*17-cos(a+1.9)*15;
        glow(c,x,y,22,'#49dfff');particleStar(c,x,y,7,'#ffffff',t);
      }
      for(let i=0;i<17;i++){
        const k=(t*.24+i*.35)%1;
        const x=cx+sin(37*i+t*.77)*68,y=cy+91-187*k;
        particleStar(c,x,y,(i%4+1)*sin(k*PI),'#92ffff',t*.3);
      }
      if(id==='bloom')c.globalCompositeOperation='source-over';
      const weatherTime=this.reduced?0:t;
      for(const [px,py,seed,size] of this.dust){
        if(id==='frost'){
          const depth=size+.5;
          const x=(px+W+sin(t*.77+seed)*27+weatherTime*depth*26)%W;
          const y=(py+weatherTime*depth*71)%H;
          c.fillStyle='#faffff';c.globalAlpha=.34+size*.6;
          c.beginPath();c.arc(x,y,depth*1.9,0,TAU);c.fill();
          if(seed>5.5)particleStar(c,x,y,depth*5,'#efffff',t);
          continue;
        }
        if(id==='bloom'){
          const x=(px+W+sin(t+seed)*44+weatherTime*(20+size*34))%W;
          const y=(py+weatherTime*(size*44+33))%H;
          c.fillStyle=seed>3?'#ffdbe7':'#ff8ec1';
          c.globalAlpha=.48+.48*size;
          c.beginPath();c.ellipse(x,y,2+size*5,.6+Math.abs(sin(t*2+seed))*3,t*.9+seed,0,TAU);c.fill();
          continue;
        }
        if(id==='ember'){
          const x=px+29*sin(seed+t*.8),y=H-((py+weatherTime*(36+size*80))%H);
          c.globalAlpha=.43+.4*sin(seed+2*t);
          glow(c,x,y,20*size,'#ff610a',.94);
          c.fillStyle='#ffb64c';c.fillRect(x,y,1+size*2,2+size*4);
          continue;
        }
        const j=(sin(seed*5+1.6*t)+1)*.5;
        const x=px+cos(t*.53+seed)*29,y=py+sin(t*.72+seed*3)*21;
        const hue=seed>3.2?'#ffd947':'#38eaf7';
        glow(c,x,y,size*14+3,hue,.63*j);
        c.globalAlpha=j*.9;c.fillStyle=seed>3.2?'#ffe884':'#b2ffff';
        c.beginPath(); c.arc(x,y,.95+size*1.45,0,TAU); c.fill(); c.globalAlpha=1;
      }
      c.restore();
      if(game.phase==='battle'){
        let worm=false,air=false;
        for(const e of game.enemies){
          if(e.type==='worm' && e.distance<game.pathLength*.56)worm=true;
          if(e.type==='wyvern' && e.distance<game.pathLength*.52)air=true;
          if(e.type==='boss'&&e.stage===3){
            this.borderGlow(c,'#e00025',.23+(this.reduced?0:.09*sin(t*5)));
          }
        }
        for(const zone of game.zones)this.effects.lava(c,zone,t);
        if(worm)drawWarning(c,game.pointAt(game.pathLength*.56),false,t);
        if(air)drawWarning(c,game.pointAt(game.pathLength*.52),true,t);
      }
      if(game.phase!=='ready')return;
      // Dashed guide markers follow the same arc length as the enemy simulation.
      for(let d=100;d<game.pathLength-75;d+=285){
        for(let i=0;i<2;i++){
          const m=sin(t*2.6);
          const p=game.pointAt(d+17*i+m*5);
          c.save(); c.translate(p.x,p.y);c.rotate(Math.atan2(p.dy,p.dx));
          c.globalAlpha=.66+.19*cos(t*3-d);
          c.beginPath();c.moveTo(-9,-11);c.lineTo(-1,-11);c.lineTo(9,0);c.lineTo(-1,11);c.lineTo(-9,11);c.lineTo(0,0);c.closePath();
          c.lineWidth=2.9;c.strokeStyle='#565078b9';c.stroke();c.fillStyle='#fff7cf';c.fill();c.restore();
        }
      }
    }
    drawTower(c,p,i,hover) {
      const {x,y,tower}=p,{level,type}=tower,t=this.t,opacity=c.globalAlpha;
      const elapsed=t-(this.rises[i]??-10), flash=max(0,1-(t-(this.flashes[i]??-10))*4);
      const key=keyFor(type,level),h=this.towerHeight(level),hue=color[type];
      const [ox,oy]=origin[key];
      c.save(); c.translate(x,y+24);shadow(c,0,-4,75);
      if(elapsed<.42 && !this.reduced) {
        const a=elapsed/.42; const size=1-(1-a)**3*cos(a*8);
        c.scale(size,size);
      }
      if(hover || level>1){
        glow(c,0,-3,106,hue,hover?.8:.44,52);
        if(hover)ring(c,0,-5,69,hue,3,40);
      }
      if(flash && !this.reduced)c.scale(1+.035*flash,1-.075*flash);
      glow(c,0,-h*.68*spriteRatio,88,hue,.42+.14*sin(2*t+x)+flash*.45);
      sprite(c,key,key==='arrow'?-6:0,0,h);
      if(level>1)this.effects.aura(c,type,level,t,h*spriteRatio,flash);
      c.globalCompositeOperation='lighter';
      const cy=(type==='arrow' && level<3?-h*.916:-h*oy)*spriteRatio;
      glow(c,type==='arrow'?0:ox*h/spriteRatio,cy,45+level*4,hue,.29+.14*sin(t*4)+flash*.62);
      for(let n=0;n<5+level*3;n++){
        const s=(n*.38+t*.64)%1;
        const dx=sin(n*44+t)*34,dy=cy+7-s*55;
        if(type==='fire')glow(c,dx,dy,(1-s)*17,hue,.7);
        c.globalAlpha=opacity*sin(s*PI)**2;
        particleStar(c,dx,dy,type==='fire'?4.5:3.2,hue,t);
      }
      c.globalAlpha=opacity;
      if(type==='bolt' && sin(t*8)>.4)zigzag(c,{x:-26,y:cy+14},{x:30,y:cy-18},hue,t,1.5);
      if(flash)particleStar(c,ox*h/spriteRatio,-oy*h*spriteRatio,27*flash,'#fffedd',t);
      c.restore();
      rank(c,x,y+23,level);
    }
    borderGlow(c,hue,strength) {
      c.save();c.globalAlpha=strength;
      glow(c,-59,H*.52,W*.29,hue,.85,H);
      glow(c,W+59,H*.52,W*.29,hue,.85,H);
      glow(c,W*.54,H+34,W*.73,hue,.96,H*.23);
      c.restore();
    }
    drawFinale(c,f,a,b){
      const {key,x,y,hue,flip}=f,h=enemySize[key];
      const progress=max(0,(a-.17)/.83),r=h*(1-b**4);
      c.translate(x,y-h*.49*spriteRatio);
      glow(c,0,0,h*1.3,hue,b);
      // Render the defeated guardian as twelve detached pieces moving along
      // their own outward trajectories. The cracks meet at its glowing core.
      c.save();
      c.scale(flip?-1:1,1);
      const body=()=>c.drawImage(f.body,-h/spriteRatio,-1.01*h*spriteRatio,2*h/spriteRatio,2*h*spriteRatio);
      if(this.reduced||!progress){
        c.globalAlpha=min(1,b*1.66);
        body();
      }else{
        c.globalAlpha=(1-progress)**1.45;
        for(let i=0;i<12;i++){
          const theta=i*PI/6,phi=theta+PI/6,mid=(theta+phi)*.5;
          const d=progress*h*(.37+.71*Math.abs(sin(i*14)));
          c.save();
          c.translate(d*cos(mid),d*sin(mid)-sin(PI*progress)*18+progress**2*h*.43);
          c.rotate(progress*(i%2?1:-1)*.88);
          c.beginPath();c.moveTo(0,0);
          c.lineTo(cos(theta)*h*1.5,sin(theta)*h*1.5);
          c.lineTo(cos(phi)*h*1.5,sin(phi)*h*1.5);
          c.closePath();c.clip();
          body();
          c.restore();
        }
      }
      c.restore();
      const flash=sin(PI*a)**.78;
      c.globalAlpha=flash*(this.reduced?.48:1);
      c.globalCompositeOperation='lighter';
      glow(c,0,0,r*1.38,'#ffae1a',.97);
      glow(c,0,0,r*2.8,'#ffea96',.86,15);
      ring(c,0,0,r*1.11,'#ffe78e',4*b+1,r*.71);
      for(let i=0;i<12;i++){
        const angle=TAU*i/12+.21;
        const rad=r*(1+.36*sin(i*19));
        particleStar(c,rad*cos(angle),rad*sin(angle)*.84,10*b+3,'#ffe789',a);
      }
      particleStar(c,0,0,r*b*1.75,'#fffcd3',.1);
    }
    drawEffect(c,f,t){
      const {x,y,hue,kind,age,life}=f;
      const a=age/life,b=1-a;
      c.save();
      if(Object.hasOwn(this.effects,kind)){
        this.effects[kind](c,f,t,a,b);
      }else if(kind==='victoryGlow'){
        this.borderGlow(c,hue,f.strength*sin(a*PI)*(this.reduced?.4:1));
      }else if(kind==='finale'){
        this.drawFinale(c,f,a,b);
      }else if(kind==='chips'){
        c.translate(x,y);
        c.globalAlpha=b;
        for(let i=0;i<10;i++){
          const theta=i*TAU/10,rad=40+59*a;
          c.save();
          c.translate(cos(theta)*rad,sin(theta)*rad*.7-18*sin(PI*a));
          c.rotate(theta+a*4);c.beginPath();
          c.moveTo(-7,14);c.lineTo(1,-15);c.lineTo(7,-2);c.closePath();
          c.fillStyle=hue;c.fill();c.strokeStyle='#ecffff';c.lineWidth=2;c.stroke();c.restore();
        }
      }else if(kind==='heal'){
        c.globalAlpha=sin(PI*a);
        const source=f.enemy;
        for(const e of f.targets){
          const x=e.x,y=e.y-lift(e.type)-a*24;
          const x0=source.x,y0=source.y-49;
          c.beginPath();c.moveTo(x0,y0);
          c.quadraticCurveTo((x0+x)*.5,min(y,y0)-68,x,y);
          c.strokeStyle='#1bb075';c.lineWidth=5;c.stroke();
          c.strokeStyle='#9fffbc';c.lineWidth=2.4;c.stroke();
          glow(c,x,y,31,hue,.9);
          c.fillStyle='#acffad';
          c.fillRect(x-3,y-10,6,20);c.fillRect(x-10,y-3,20,6);
        }
      }else if(kind==='coin'){
        const k=a*a,px=x+(this.bank.x-x)*k,py=y+(this.bank.y-y)*k-80*sin(PI*a);
        c.translate(px,py);c.scale(.4+.6*Math.abs(cos(a*PI*4)),1);
        c.globalAlpha=min(1,3*a,6*b);
        glow(c,0,0,21,'#ffa72c',.9);
        c.fillStyle='#ffbb2e';c.beginPath();c.arc(0,0,8,0,TAU);c.fill();
        ring(c,0,0,8,'#ffef88',1.7);
        particleStar(c,0,0,6,'#fffbdd');
      }else if(kind==='label'){
        c.globalAlpha=min(1,b*3);
        text(c,f.label,x,y-58*a,24+5*b,hue);
      }else if(kind==='marker'){
        range(c,x,y,f.radius,hue,t,true);
        sigil(c,x,y,f.radius*a,hue,t*2);
      }else if(kind==='sigil'){
        c.globalCompositeOperation='lighter';
        c.globalAlpha=b**.72;
        sigil(c,x,y,f.radius*(1-b**6),hue,t);
        if(f.magic==='freeze'){
          for(let j=0;j<9;j++){
            const ang=j*TAU/9;
            const p={x:x+cos(ang)*f.radius*(1-b**6),y:y+sin(ang)*f.radius*.82*(1-b**6)};
            zigzag(c,{x,y},p,hue,1.5,1.8);
          }
        }
      }else if(kind==='spark'){
        const px=x+f.vx*age,py=y+f.vy*age+f.gravity*age*age;
        c.globalAlpha=min(1,b*2.2);
        c.globalCompositeOperation='lighter';
        glow(c,px,py,f.size*3,hue,.75);
        c.translate(px,py);c.rotate(Math.atan2(f.vy+2*f.gravity*age,f.vx));
        c.fillStyle=hue;c.fillRect(-f.size*2,-f.size*b*.5,f.size*2.4,f.size*b);
        particleStar(c,0,0,1+f.size*b,'#fffed0');
      }else if(kind==='shock'){
        const r=f.radius*(1-b**3);
        c.globalAlpha=b;
        c.globalCompositeOperation='lighter';
        glow(c,x,y,r*1.23,hue,.92,r);
        ring(c,x,y,r,hue,3+b*4,r*.74);
        ring(c,x,y,r*.92,'#fff6d9',1.6*b,r*.68);
        const icy=f.magic==='freeze';
        if(f.magic==='meteor'||icy){
          const n=18;
          for(let i=0;i<n;i++){
            const angle=TAU*i/n;
            const dx=x+cos(angle)*r*.76,dy=y+sin(angle)*r*.56;
            if(icy){
              c.beginPath(); c.moveTo(dx-10,dy); c.lineTo(dx+cos(angle)*22,dy-r*.45*b); c.lineTo(dx+9,dy-2);
              c.closePath(); c.fillStyle='#b4ffffc6'; c.fill();
            }else glow(c,dx,dy-30*a,33+b*19,hue,.9);
          }
        }
        glow(c,x,y,r*.63,'#ffe8b9',b);
        particleStar(c,x,y,r*.75*b,'#ffffff',a);
      }else if(kind==='missile'){
        const {source,dest}=f;
        const dx=dest.x-source.x,dy=dest.y-source.y,arc=6;
        const px=source.x+dx*a,py=source.y+dy*a-arc*sin(PI*a);
        const r=35;
        c.translate(px,py); c.rotate(Math.atan2(dy-arc*PI*cos(PI*a),dx));
        const tail=234;
        const g=c.createLinearGradient(-tail,0,0,0);
        g.addColorStop(0,hue+'00');g.addColorStop(.68,hue);g.addColorStop(1,'#fffde0');
        c.fillStyle=g;c.beginPath();c.moveTo(-tail,0);c.lineTo(0,-r);c.lineTo(0,r);c.closePath();c.fill();
        c.globalCompositeOperation='lighter';
        glow(c,0,0,r*3.7,hue,.95);
        for(let j=0;j<10;j++)glow(c,-j*r*.52,sin(t*45+j*9)*r*.52,r*(1.7-j*.1),hue,.76);
        c.globalCompositeOperation='source-over';c.beginPath();c.arc(0,0,r*.95,0,TAU);
        c.fillStyle='#fff9b6';c.strokeStyle='#ffb63b';c.lineWidth=3;c.fill();c.stroke();
      }
      c.restore();
    }
    drawEffects(c,dt) {
      let live=0;
      for(const f of this.fx){
        // A poor frame rate at 3× speed should still show a projectile in flight.
        const step=f.kind==='attack' && f.age===0 ? min(dt,f.duration*.55) : dt;
        f.age+=step;
        if(f.age>=f.life)continue;
        this.drawEffect(c,f,this.t);
        this.fx[live++]=f;
      }
      this.fx.length=live;
    }
    frame(game,ui,dt){
      const c=this.canvas.getContext('2d');
      this.t+=dt;const t=this.t;
      c.clearRect(0,0,W,H);
      c.save();
      if(this.finale&&this.finale.age>=this.finale.life)this.finale=null;
      if(this.finale&&!this.reduced&&game.phase==='won'){
        const {x,y,age,life}=this.finale;
        const zoom=1+.135*sin(PI*age/life);
        c.translate(x,y);c.scale(zoom,zoom);c.translate(-x,-y);
        // Repaint the static layer under the same camera transform.
        c.drawImage(this.ground,0,0,W,H);
      }
      if(this.shake>.3 && !this.reduced){
        c.translate(this.shake*sin(t*121),this.shake*cos(t*87));
        this.shake*=.003**dt;
      }
      const {selected,hover,build,skill,pointer,placement,moving=-1}=ui;
      const choosing=!!build||moving>=0;
      const ghostType=placement?.type||ui.preview;
      const ghostRange=placement?.range||Game.towers[ghostType]?.range;
      if(choosing)this.terrain(c,game,moving);
      // Suggested sockets disappear when the player uses the surrounding
      // terrain. Don't leave their bases painted permanently on the map.
      game.pads.forEach((p,i)=>{
        if(!game.padVisible(i))return;
        if(!p.tower&&placement&&Math.hypot(placement.x-p.x,placement.y-p.y)<127)return;
        if(choosing&&!p.tower)c.globalAlpha=.56;
        drawPad(c,p);
        c.globalAlpha=1;
      });
      this.ambience(c,game);
      const active=game.pads[selected], hovered=game.pads[hover];
      if(placement&&ghostRange){
        range(c,placement.x,placement.y,ghostRange,placement.valid?'#53ffcb':'#ff5265',t);
        if(placement.valid)coveredRoad(c,this.road,placement,ghostRange,this.reduced?0:t);
      }else if(!skill&&!placement&&!choosing){
        if(active?.tower)range(c,active.x,active.y,active.tower.range,color[active.tower.type],t);
        else if(hovered?.tower && !build)range(c,hovered.x,hovered.y,hovered.tower.range,color[hovered.tower.type],t);
        const pending=build || ui.preview;
        const ghost=build?hovered:active;
        if(pending && ghost && !ghost.tower)range(c,ghost.x,ghost.y,Game.towers[pending].range,color[pending],t);
      }
      const queue=[];
      game.pads.forEach((p,i)=>{
        if(!game.padVisible(i))return;
        const lit=selected===i||(!skill && hover===i);
        if(p.tower)queue.push({y:p.y,p,i,lit});
        else {
          if(placement&&Math.hypot(placement.x-p.x,placement.y-p.y)<127)return;
          if(lit&&!choosing){
            glow(c,p.x,p.y,96,'#4ff9ff',.85,68);
            ring(c,p.x,p.y,68,'#80ffffd5',2.4,47);
          }
          if(!placement&&!skill&&selected===i&&ui.preview){
            c.globalAlpha=.77;sprite(c,ui.preview,p.x,p.y+24,this.towerHeight(1));c.globalAlpha=1;
          }else{
            if(choosing)c.globalAlpha=.62;
            drawPlus(c,p,lit&&!choosing,t);
            c.globalAlpha=1;
          }
        }
      });
      for(const e of game.enemies)queue.push({y:e.y,e});
      queue.sort((a,b)=>a.y-b.y);
      for(const item of queue){
        if(item.e)drawEnemy(c,item.e,t,this.reduced,game.pathLength);
        else{
          if(item.i===moving)c.globalAlpha=.32;
          this.drawTower(c,item.p,item.i,item.lit&&!choosing);
          c.globalAlpha=1;
        }
      }
      this.drawEffects(c,dt);
      if(game.focus?.hp>0&&!game.focus.burrow){
        const e=game.focus,h=enemySize[monsterKey(e)],r=Math.max(28,h*.5);
        c.save();
        c.translate(e.x,e.y-h*.42-(flying[e.type]||0));
        c.lineCap='round';
        for(let i=0;i<4;i++){
          c.rotate(PI/2);
          c.beginPath();
          c.moveTo(-r*.5,-r);c.lineTo(-r,-r);c.lineTo(-r,-r*.5);
          c.strokeStyle='#591722';c.lineWidth=7;c.stroke();
          c.strokeStyle='#ffdd59';c.lineWidth=3.5;c.stroke();
        }
        c.restore();
      }
      if(placement)placementGhost(c,placement,ghostType,this.towerHeight(placement.level||1),this.reduced?0:t);
      if(skill && pointer)range(c,pointer.x,pointer.y,Game.skills[skill].radius,color[skill],t,true);
      c.restore();
    }
  }
  globalThis.Renderer=Renderer;
})();
