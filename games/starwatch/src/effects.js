// Projectiles, spell geometry and tier-specific effects all use simulation time.
(() => {
  'use strict';
  const names = {
    arrow: ['疾风矢','双弩齐射','金翼箭雨'],
    fire: ['炽焰弹','双星爆燃','炎龙吐息'],
    ice: ['冰锥','三棱冰刺','永冬霜域'],
    bolt: ['电弧','双极雷链','天降雷暴']
  };
  const {sin,cos,PI,min,max,hypot,atan2}=Math;
  const TAU=PI*2;
  const clamp=n=>min(1,max(0,n));
  const ease=n=>1-(1-clamp(n))**3;

  function crystal(c,x,y,angle,length,width,tint,light='#efffff'){
    c.save();
    c.translate(x,y);c.rotate(angle);
    c.beginPath();c.moveTo(0,-length);c.lineTo(width,0);c.lineTo(0,width);c.lineTo(-width,0);c.closePath();
    c.fillStyle=tint;c.fill();c.strokeStyle=light;c.lineWidth=1;c.stroke();
    c.beginPath();c.moveTo(0,-length);c.lineTo(-width,0);c.lineTo(0,0);c.fillStyle=light;c.fill();
    c.restore();
  }
  function flake(c,x,y,r,angle,opacity) {
    c.save(); c.translate(x,y);c.scale(1,.7);c.rotate(angle);c.globalAlpha*=opacity;
    c.beginPath();
    for(let k=0;k<6;k++){
      c.rotate(PI/3);
      c.moveTo(0,0);c.lineTo(0,r);
      for(const sign of [-1,1]){
        c.moveTo(0,r*.37);c.lineTo(sign*r*.24,r*.48);
        c.moveTo(0,r*.58);c.lineTo(sign*r*.22,r*.83);
        c.moveTo(0,r); c.lineTo(sign*r*.05,r*.9);
      }
    }
    c.strokeStyle='#1576e3a0';c.lineWidth=7;c.stroke();
    c.strokeStyle='#9fffff';c.lineWidth=2.6;c.stroke();c.restore();
  }
  // Tapered ribbons are sampled along the curved flight path, not along the chord.
  function ribbon(c,point,from,to,span,paint,count=10){
    if(to<=from)return;
    c.beginPath();
    for(const side of [1,-1]){
      for(let i=0;i<=count;i++){
        const k=side===1 ? i/count : 1-i/count;
        const {x,y,angle}=point(from+k*(to-from));
        const w=span(k)*side;
        c.lineTo(x-sin(angle)*w,y+cos(angle)*w);
      }
    }
    c.closePath();c.fillStyle=paint;c.fill();
  }
  function flightPath(source,dest,spread,lift,offset=0){
    const dx=dest.x-source.x-offset,dy=dest.y-source.y;
    const distance=max(1,hypot(dx,dy));
    const bx=-dy/distance*spread,by=dx/distance*spread-lift;
    return u=>{
      const curve=4*u*(1-u),slope=4-8*u;
      return {x:source.x+offset+dx*u+curve*bx,y:source.y+dy*u+curve*by,
        angle:atan2(dy+slope*by,dx+slope*bx)};
    };
  }
  function crescent(c,x,y,r,angle,hue){
    c.save();c.translate(x,y);c.rotate(angle);
    c.beginPath();c.moveTo(-r,0);c.quadraticCurveTo(0,-1.62*r,r,0);
    c.quadraticCurveTo(0,-1.17*r,-r,0); c.fillStyle=hue;c.fill();
    c.beginPath();c.moveTo(-r,0);c.quadraticCurveTo(0,-1.6*r,r,0);
    c.strokeStyle='#fcffe3';c.lineWidth=1.8;c.stroke();c.restore();
  }

  function create({glow,ring,particleStar:star,zigzag,sigil,reduced}) {
    function launch(c,f,point,r,hue,head,trail){
      const p=point(head),tail=point(trail);
      const g=c.createLinearGradient(tail.x,tail.y,p.x,p.y);
      g.addColorStop(0,hue+'00');g.addColorStop(.65,hue+'c0');g.addColorStop(1,'#fffee7');
      ribbon(c,point,trail,head,k=>r*k*1.35,g);
      ribbon(c,point,trail,head,k=>r*k*.26,'#f7fff5');
      if(f.age>=f.duration)return;
      c.save();
      c.translate(p.x,p.y);c.rotate(p.angle);
      c.globalCompositeOperation='lighter';
      glow(c,0,0,4.7*r,hue,.9);
      c.globalCompositeOperation='source-over';
      if(f.tower==='fire'){
        for(let k=1;k<=6;k++){
          const a=k*7+f.age*45;
          glow(c,-k*r*.44,r*.53*sin(a),r*(1.96-.15*k),'#ff4b03',.88);
        }
        const core=c.createRadialGradient(1,0,0,0,0,r);
        core.addColorStop(0,'#ffffef');core.addColorStop(.46,'#ffec72');core.addColorStop(1,'#ff5b02');
        c.beginPath();c.arc(0,0,r,0,TAU);c.fillStyle=core;c.fill();
        c.strokeStyle='#ffcd52';c.lineWidth=1.7;c.stroke();
        crescent(c,0,0,r*1.55,PI*.5,'#fff9b2');
      }else if(f.tower==='ice'){
        crystal(c,-8,0,PI/2,28,r,'#268af5','#dbffff');
        star(c,1,0,r*1.8,'#dfffff',f.age*12);
      }else{
        c.beginPath();c.moveTo(15,0);c.lineTo(-11,-r);c.lineTo(-5,0);c.lineTo(-11,r);c.closePath();
        c.fillStyle='#feffe5';c.fill(); c.lineWidth=1.3;c.strokeStyle=hue;c.stroke();
        if(f.level===3){
          for(const side of [-1,1]){
            c.beginPath();c.moveTo(-5,0);c.lineTo(-25,r*side*1.9);c.lineTo(-15,0);c.fillStyle='#fff1a5';c.fill();
          }
        }
      }
      c.restore();
    }
    function breath(c,f,t,b){
      const from=f.source,to=f.targets[0],head=clamp(f.age/f.duration);
      const tail=clamp((f.age-f.duration)/.24);
      const axis=flightPath(from,to,0,12);
      const headPos=axis(head);
      const jets=[['#e5200baf',29],['#ff7400ee',21],['#ffc534',13],['#fff5b0',6]];
      c.globalAlpha=clamp(4*b);
      // A growing then retracting cone with a flickering core and two curling flames.
      for(const [hue,w] of jets){
        ribbon(c,axis,tail,head,k=>w*(.32+k)*(.89+.19*sin(29*k-t*42+w))*clamp((1-k)*5)**.55,hue,22);
      }
      for(const side of [-1,1]){
        const edge=flightPath(from,to,side*(22+sin(t*24)*7),12);
        ribbon(c,edge,tail,head,k=>sin(PI*k)*(5+sin(15*k-t*37)*4),'#ffcc47',16);
      }
      c.globalCompositeOperation='lighter';
      for(let i=0;i<13;i++){
        const k=(t*3+i*.287)%1;
        const pos=axis(tail+k*(head-tail));
        const dx=sin(54*i+t*5)*k*25,dy=cos(27*i+t*4)*k*33;
        glow(c,pos.x+dx,pos.y+dy,24*k+11,'#ff6600',.56);
        star(c,pos.x+dx,pos.y+dy,2+k*4,'#ffd86d',k*3);
      }
      glow(c,from.x,from.y,49,'#ff6d15',.9);
      glow(c,headPos.x,headPos.y,62,'#ff6500',.72);
      for(let j=0;j<7;j++){
        const a=j*TAU/7+t*7;
        glow(c,headPos.x+cos(a)*17,headPos.y+sin(a)*17,27+sin(a*6)*8,'#ff731e',.62);
      }
    }
    function discharge(c,f,t,b){
      const {level,source,targets,hue}=f;
      const clock=reduced?0:t;
      let previous=source;
      c.globalAlpha=clamp(b*1.65);
      for(const [i,end] of targets.entries()){
        if(f.age<.015*i)break;
        if(level===1)zigzag(c,previous,end,hue,clock,2.1);
        else{
          const dx=end.x-previous.x,dy=end.y-previous.y,d=max(1,hypot(dx,dy));
          // The violet and turquoise channels spiral around one another.
          for(const side of [-1,1]){
            const arc=side*(16+6*sin(clock*26+i));
            const mid={x:(previous.x+end.x)*.5-dy/d*arc,y:(previous.y+end.y)*.5+dx/d*arc};
            const paint=side===1?'#ad53ff':level===3?'#ff63ee':'#60cfff';
            zigzag(c,previous,mid,paint,clock,2.1);
            zigzag(c,mid,end,paint,clock,1.8);
          }
        }
        if(level===3 && i===0){
          const sky={x:end.x-34,y:max(-70,end.y-377)};
          const fork={x:end.x+21,y:end.y-116};
          const elbow={x:end.x-19,y:end.y-83};
          zigzag(c,sky,fork,'#8760ff',clock,4.4*b+.8);
          zigzag(c,fork,elbow,'#b335ff',clock,4.1*b+1);
          zigzag(c,elbow,end,'#d43cff',clock,4.8*b+1);
          for(const side of [-1,1])zigzag(c,fork,{x:end.x+side*72,y:end.y-42},'#bd90ff',clock,1.2);
          glow(c,end.x,end.y,78,hue,.8);
        }
        star(c,end.x,end.y,(level*7+10)*b,'#fff7ff',t*1.4);
        previous=end;
      }
    }
    function attack(c,f,t,a,b) {
      const {source,targets,tower,level,duration,age,hue,h}=f;
      if(tower==='bolt')return discharge(c,f,t,b);
      if(tower==='fire'&&level===3)return breath(c,f,t,b);
      const head=clamp(age/duration),trail=clamp((age-.105)/duration);
      c.globalAlpha=clamp(b*3);
      const ice=tower==='ice',fire=tower==='fire';
      // The volley perk adds two golden flanks even to a single bow.
      if(f.burst){
        for(const side of [-1,1]){
          const path=flightPath(source,targets[0],side*76,48,side*h*.17);
          launch(c,f,path,9,'#ffad23',head,trail);
        }
        star(c,source.x,source.y,20*b,'#fff4ac',t*4);
      }
      // Grouped bolts share a single physical hit and converge on the simulated target.
      const count=level===1?1:level===2?(ice?3:2):(ice?6:5);
      for(let i=0;i<count;i++){
        const s=count===1?0:(i/(count-1)-.5)*2;
        const offset=s*h*(ice?.235:fire?.18:level===2?.19:.31);
        const spread=s*(targets[0].y>source.y?-1:1)*(level===3?48:28);
        const high=fire?63:ice?28+(1-s*s)*23:level===3?36*(1-s*s):4;
        const path=flightPath(source,targets[0],spread,high,offset);
        const paint=tower==='arrow' && level===3 && i%2===0?'#ffc938':hue;
        launch(c,f,path,fire?13:ice?7:6,paint,head,trail);
      }
    }
    function shatter(c,r,a,b,count) {
      // Shards erupt from a receding ring, then fall back into the ground.
      for(let i=0;i<count;i++){
        const phase=clamp((a-.09*(i%3))*1.24);
        const angle=i*TAU/count;
        const size=sin(phase*PI)**.7;
        if(size<.05)continue;
        const x=cos(angle)*r*.82,y=sin(angle)*r*.54;
        const height=(.28+.36*(.5+.5*sin(i*17)))*r*size;
        crystal(c,x,y,.45*cos(angle),height,min(12,r*.12)*size,'#237adc','#c5fdff');
        if(b>.25)star(c,x+cos(angle)*height*.42,y-height*.92,6*size,'#efffff',angle);
      }
    }
    function eruption(c,r,a,b,count) {
      for(let i=0;i<count;i++){
        const angle=i*TAU/count;
        const x=cos(angle)*r*.75,y=sin(angle)*r*.48;
        const h=r*(.24+.22*sin(29*i)+.31)*sin(PI*a)**.65;
        const dx=h*.3*cos(i+10*a);
        const w=6+r*.12;
        const bend=sin(i*13+a*16)*w*.96;
        const flame=c.createLinearGradient(x,y+5,x+dx,y-h);
        flame.addColorStop(0,'#ea260627');flame.addColorStop(.32,'#ff540cef');flame.addColorStop(1,'#ffad1a67');
        c.beginPath();c.moveTo(x-w,y);
        c.bezierCurveTo(x-w*1.6,y-h*.52,x+bend-w*.35,y-h*.4,x+dx,y-h);
        c.bezierCurveTo(x+dx*.7,y-h*.68,x+w*1.7+bend,y-h*.4,x+w,y);
        c.quadraticCurveTo(x,y+w*.6,x-w,y);c.fillStyle=flame;c.fill();
        c.beginPath();c.moveTo(x-w*.63,y);
        c.bezierCurveTo(x-w*.93,y-h*.29,x+bend-w*.38,y-h*.24,x+dx*.61,y-h*.72);
        c.quadraticCurveTo(x+bend+w,y-h*.24,x+w*.58,y);
        c.quadraticCurveTo(x,y+w*.42,x-w*.63,y);c.fillStyle='#ffda646e';c.fill();
        glow(c,x+bend*.3,y-h*.3,16,'#fff248',.84);
        glow(c,x,y-h*.43,39,'#ff6300',.62);
        star(c,x+dx,y-h*(1.1+a),5*b,'#ffe894',angle);
      }
    }
    function impact(c,f,t,a,b){
      const {x,y,tower,hue,level,radius}=f;
      const r=radius*ease(a*1.45);
      c.translate(x,y);
      c.globalAlpha=min(1,b*1.75);
      glow(c,0,0,r*1.12,hue,.75*b,r*.84);
      if(tower==='arrow'){
        for(let i=0;i<level;i++){
          const angle=PI*i/level+.4+a*1.2;
          crescent(c,0,0,r,angle,level===3?'#ffcc43':'#52ffad');
          if(level===3)crescent(c,0,0,r*.75,angle+PI,'#96ffa7');
        }
      }else if(tower==='fire'){
        ring(c,0,0,r,'#ff8d28',5*b+2,r*.66);
        ring(c,0,0,r*.9,'#ffe885',2*b,r*.59);
        if(level>1){
          c.globalAlpha=.67*b;
          c.beginPath(); c.ellipse(0,0,r*.88,r*.55,0,0,TAU);
          c.fillStyle='#561118';c.fill();
          for(let i=0;i<8;i++){
            const ang=TAU*i/8;
            zigzag(c,{x:0,y:0},{x:cos(ang)*r*.81,y:sin(ang)*r*.47},'#f73c10',0,1.2);
          }
          c.globalAlpha=clamp(2*b);
        }
        eruption(c,r,a,b,[0,5,9,13][level]);
      }else if(tower==='ice'){
        ring(c,0,0,r,'#5bffff',3*b+1,r*.68);
        if(level===3)flake(c,0,0,r,.21,.94);
        shatter(c,r,a,b,level===1?4:level===2?8:12);
      }else{
        for(let i=0;i<level;i++){
          c.save();c.rotate(i*PI/level+t*3);
          ring(c,0,0,r,hue,b*3+1,r*.43);
          star(c,r,0,8*b,'#ffdaff',a*5);
          c.restore();
        }
      }
      c.globalCompositeOperation='lighter';
      glow(c,0,0,r*.76,'#ffe8b9',b*b);
      star(c,0,0,r*b*.69,'#fffced',a*.85);
    }
    function aura(c,type,level,t,h,flash){
      c.save();
      const hue={arrow:'#7bffa3',fire:'#ff8637',ice:'#5eeeff',bolt:'#c576ff'}[type];
      const clock=reduced?0:t;
      if(level===3){
        c.save();c.translate(0,-8);c.scale(1,.47);
        c.rotate(clock*.6);
        c.globalAlpha=.63+flash*.27;
        for(let j=0;j<6;j++){
          c.rotate(PI/3);c.beginPath();c.arc(0,0,73,0,.84);
          c.strokeStyle=hue;c.lineWidth=3;c.stroke();
          star(c,70,0,9,'#ffea9b',clock);
        }
        c.restore();
      }
      c.globalCompositeOperation='lighter';
      if(level===2 && (type==='fire'||type==='arrow')){
        const dy=type==='arrow'?-.89:-.74;
        for(const side of [-1,1])glow(c,side*h*.17,dy*h,32,hue,.5+.3*sin(t*6));
      }else if(type==='ice' || type==='bolt'){
        const y=-h*.74;
        for(let i=0;i<4+level;i++){
          const angle=clock*1.8+i*TAU/(4+level);
          const x=cos(angle)*h*.35,py=y+sin(angle)*h*.18-x*.23;
          star(c,x,py,4+level,'#efffff',clock*.6);
          glow(c,x,py,13,hue,.56);
        }
        if(type==='bolt'&&level===3){
          zigzag(c,{x:-h*.25,y:y-24},{x:0,y:y+28},'#b036ff',clock,1.3);
        }
      }else if(type==='arrow'){
        for(const side of [-1,1])for(let k=0;k<3;k++){
          const a=(clock*.6+k/3)%1;
          c.globalAlpha=sin(a*PI);
          crystal(c,side*h*(.25+.14*a),-h*(.71+.26*a),side*.55,14,3.2,hue,'#ffde63');
        }
      }else{
        glow(c,-h*.16,-h*.59,36,hue,.55+.22*sin(t*12));
        for(let i=0;i<10;i++){
          const a=(i*.123+clock*1.12)%1;
          glow(c,h*(.04+.21*sin(i*16)+.09*a),-h*(.78+.31*a),15*(1-a),hue,1-a);
        }
      }
      c.restore();
    }
    function ascend(c,f,t,a,b){
      c.translate(f.x,f.y);
      const r=(f.level===3?117:98)*ease(a*2.1);
      const h=240*ease(a*2.8);
      c.globalCompositeOperation='lighter';
      c.globalAlpha=(reduced?.36:.79)*sin(PI*a)**.8;
      c.save();c.scale(1,.5);
      sigil(c,0,0,r,f.hue,a*1.6);ring(c,0,0,r,'#ffe79e',2.5);
      c.restore();
      for(let i=0;i<12;i++){
        const angle=TAU*i/12+t*.72;
        const x=cos(angle)*r*.67,y=sin(angle)*r*.27,top=y-h*(.72+.28*sin(i*2.66));
        const grad=c.createLinearGradient(x,y,x,top);
        grad.addColorStop(0,i%2?f.hue:'#ffdc83');
        grad.addColorStop(1,f.hue+'00');
        c.fillStyle=grad;c.fillRect(x-2,top,4,y-top);
        star(c,x,y-(y-top)*a,8,'#fff6bb',angle);
      }
      const rise=-a*202;
      ring(c,0,rise,r*.76,'#fff0a4',2.8,r*.23);
      glow(c,0,rise,r*1.1,f.hue,.92,24);
      for(let i=0;i<f.level;i++){
        const x=(i-(f.level-1)*.5)*34;
        star(c,x,-165-a*52,23*sin(PI*a),'#ffce5b',0);
      }
    }
    function spell(c,f,t,a,b){
      const r=f.radius*ease(a*1.9);
      c.translate(f.x,f.y);c.globalAlpha=clamp(b*1.5);
      if(f.magic==='freeze'){
        flake(c,0,0,r,.18,.82);
        shatter(c,r,a,b,18);
        for(let i=0;i<25;i++){
          const n=i*2.4;
          star(c,cos(n)*r*(.64+.25*sin(n)),sin(n)*r*.63-a*70,8*b,'#d3ffff',n+t);
        }
      }else{
        eruption(c,r,a,b,14);
        for(let i=0;i<13;i++){
          const n=i*TAU/13,speed=.75+.25*cos(i*17);
          const x=cos(n)*r*speed,y=sin(n)*r*.58*speed-92*sin(a*PI);
          glow(c,x,y,26,'#ff5b0c',.9);
          crystal(c,x,y,n+a*5,11*speed+2,6,'#843222','#ffa32d');
        }
      }
    }
    // Ground effects are drawn below the marching units and tower bases.
    function lava(c,zone,t){
      const {x,y,radius:r,life,duration}=zone;
      const clock=reduced?0:t;
      c.save();c.translate(x,y);
      c.globalAlpha=min(1,life*2.6,(duration-life)*6)*.78;
      glow(c,0,0,r*1.23,'#ff410d',.7,r*.96);
      c.beginPath();
      for(let j=0;j<32;j++){
        const a=j*PI/16,rad=r*(.92+.07*sin(j*12+x));
        c.lineTo(cos(a)*rad,sin(a)*rad*.82);
      }
      c.closePath();c.fillStyle='#6f190de5';c.fill();
      c.strokeStyle='#ff9b29';c.lineWidth=2.6;c.stroke();
      glow(c,0,0,r*.89,'#ff5e00',.9,r*.6);
      for(let i=0;i<8;i++){
        const a=i*TAU/8+x,k=(clock*.94+i*.37)%1,dx=cos(a)*r,dy=sin(a)*r*.8;
        c.beginPath();c.moveTo(dx*.91,dy*.91);
        c.lineTo(dx*.59-dy*.09,dy*.59+dx*.09);
        c.lineTo(dx*.41,dy*.41);
        c.lineTo(dx*.17-dy*.13,dy*.17+dx*.13);
        c.lineWidth=2+sin(clock*7+i);c.strokeStyle='#ffac36';c.stroke();
        const left=dx*(.7+.11*sin(i*10)),top=dy*.65-k*27;
        glow(c,left,top,14*(1-k),'#ffa620',.88);
        star(c,left,top,sin(k*PI)*4,'#ffec91',k);
      }
      c.restore();
    }
    function nova(c,f,t,a,b){
      const r=f.radius*ease(a*1.6);
      c.translate(f.x,f.y);c.globalAlpha=min(1,b*1.9);
      ring(c,0,0,r,'#dbffff',b*6,r*.71);
      flake(c,0,0,r*.92,PI/6+b*.32,.85);
      shatter(c,r,a,b,12);
    }
    function overload(c,f,t,a,b){
      const r=f.radius*ease(a*1.52);
      c.translate(f.x,f.y);
      c.globalAlpha=min(1,b*1.8);
      let prev={x:r,y:0};
      for(let i=1;i<=7;i++){
        const angle=TAU*i/7;
        const end={x:cos(angle)*r,y:sin(angle)*r*.77};
        zigzag(c,prev,end,i%2?'#9d50ff':'#53aeff',reduced?0:t,1.65);
        star(c,end.x,end.y,8*b,'#f8eaff',angle);
        prev=end;
      }
    }
    function execute(c,f,t,a,b){
      c.translate(f.x,f.y);c.rotate(-.68);
      const length=63*ease(a*2.3);
      c.globalAlpha=min(1,b*2);
      glow(c,0,0,length*1.35,'#ffc02f',.8,20);
      for(const s of [1,-1]){
        crescent(c,0,s*length*.57,length,s>0?0:PI,s>0?'#ffcb49':'#6dff9a');
      }
      star(c,0,0,length*.71*b,'#fff7c3',.62);
    }
    return {attack,impact,aura,ascend,spell,lava,nova,overload,execute};
  }
  globalThis.TowerFX={names,create};
})();
