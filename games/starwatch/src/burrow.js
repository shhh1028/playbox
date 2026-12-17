// The three gel creatures have different compression and flight times. Each
// trajectory starts at touchdown. Recoil travels up through the body, then
// through the horns or the smaller passengers on the split creature's back.
(() => {
  'use strict';
  const {sin,cos,PI}=Math;
  const tau=2*PI;
  const air=u=>Math.max(0,(u-.29)/.71);
  const heights={slime:14,split:9,mini:17};
  const spring=(p)=>4*air(p.u)*(1-air(p.u));
  function gel(c,x,y,w,h,top,edge){
    const g=c.createRadialGradient(x-w*.24,y-h*.48,0,x,y,w);
    g.addColorStop(0,top);g.addColorStop(1,edge);
    c.fillStyle=g;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill();
  }
  function blob(c,x,y,r){
    if(r<1)return;
    gel(c,x,y,r,r*1.16,'#fb86ff','#a30083');
    c.fillStyle='#ffe6ff';c.beginPath();c.ellipse(x-r*.24,y-r*.43,r*.42,r*.24,-.6,0,tau);c.fill();
  }
  function horns(c,r,p){
    const swing=sin(p.phase-.6);
    // Small overlapping roots hide the seam as the tips lag behind the jump.
    gel(c,220,124,111,45,'#9e30b9','#730a83');
    r.part('crown','M108 107 L124 0 L206 0 L179 54 Q195 82 234 75 L211 180 L117 162 Z')
      .draw(c,{x:163,y:128,angle:.16*swing});
    r.part('farHorn','M333 60 L327 0 L433 0 L438 137 L405 140 Q385 98 333 82Z')
      .draw(c,{x:373,y:90,angle:.14*sin(p.phase-1)});
    r.part('core','M0 403 L0 105 L110 114 Q144 174 187 126 L186 70 Q275 17 377 85 L498 157 L498 403Z').draw(c);
  }
  function little(c,r,p){
    const flick=sin(p.phase-1.2);
    gel(c,240,167,137,73,'#f632dd','#d1169a');
    r.part('crest','M96 0 H375 L363 175 L147 182Z').draw(c,{x:240,y:151,angle:.23*flick});
    r.part('jelly','M0 487 V22 L133 77 L146 130 Q210 92 299 131 L353 100 L490 5 L514 487Z').draw(c);
  }
  function trio(c,r,p){
    const rear=sin(p.phase-1.4), bounce=sin(p.phase+.3);
    gel(c,275,297,192,147,'#fc7eea','#ad12ad');
    gel(c,147,373,111,100,'#bf38ca','#8751e7');
    gel(c,407,372,114,98,'#d848eb','#e749d7');
    r.part('passenger','M75 0 H481 V248 Q410 198 347 258 Q298 303 250 260 Q143 203 90 246 Z')
      .draw(c,{x:290,y:273,dx:18*rear,dy:20*rear-6,angle:.083*rear});
    r.part('left','M0 532 V184 H113 L117 232 Q239 204 287 300 L294 440 L249 523 Z')
      .draw(c,{x:140,y:487,dx:7*bounce,dy:13*bounce,angle:.053*bounce});
    r.part('right','M247 532 L226 469 Q291 440 286 328 Q306 250 393 240 L462 252 L466 184 H573 V532 Z')
      .draw(c,{x:431,y:488,dx:-10*bounce,dy:-15*bounce,angle:-.065*bounce});
    // Viscous strand at the centre of the cluster.
    blob(c,319+5*rear,382+19*rear,13);
  }
  for(const [key,stride,body] of [['slime',50,horns],['mini',44,little],['split',54,trio]]){
    Motion.register(key,{
      stride,hover:p=>spring(p)*heights[key],
      draw(c,r,p){
        const {w,h}=r;
        const u=p.u,land=Math.max(0,sin(Math.min(1,u/.225)*PI));
        const takeoff=Math.max(0,1-Math.abs(u-.31)*7.7);
        const press=land*(key==='split'?.14:.22)-takeoff*.14-spring(p)*.035;
        const s=air(u),delta=p.stride*(.145-u+s*s*(3-2*s));
        const tail=(u+.9)%1;
        if(key!=='split'&&tail<.47){
          const a=tail/.47;
          blob(c,47-73*a,h*(.77-.38*sin(PI*a)),26*(1-a));
          blob(c,10-64*a,h*(.79-.23*sin(PI*a)),13*(1-a));
        }
        c.save();
        c.translate(w*.5+delta*p.dirX,h+delta*p.dirY);
        c.scale(1/Math.sqrt(1-press),1-press);
        c.rotate(.07*sin(p.phase-.4));
        c.translate(-w*.5,-h);
        body(c,r,p);
        c.restore();
      }
    });
  }
  // A travelling wave pulls the plated abdomen towards the head. The mandible
  // folds about the cheek and closes over a separately painted mouth cavity.
  Motion.register('worm',{
    stride:61,
    draw(c,r,p){
      const a=p.phase,pull=sin(a),rear=sin(a-1.3),tip=sin(a-2.6);
      const jaw=(1-cos(a))*.5,emerge=p.action==='rise'?p.cast:0;
      c.save();
      gel(c,186+rear*9,250,124,192,'#ad6638','#40182a');
      gel(c,220+pull*9,364,153,135,'#7d472f','#341527');
      r.part('tail','M126 0 H402 L397 142 Q334 113 293 123 L215 192 L94 160Z')
        .draw(c,{x:172,y:127,angle:.18*tip,dx:18*rear,dy:-14*rear});
      r.part('arch','M0 0 L168 0 L176 61 L250 83 Q264 148 177 201 L182 367 L52 328 L0 273Z')
        .draw(c,{x:100,y:285,angle:.11*rear,dx:17*rear,dy:-13*pull});
      r.part('mid','M0 167 L44 174 Q148 88 201 150 L153 246 L177 411 L191 503 L0 432Z')
        .draw(c,{x:126,y:355,dx:21*pull,dy:4*rear,angle:.13*sin(a-.6)});
      r.part('neck','M54 340 L99 258 L112 201 L145 175 L271 148 L319 209 L347 412 L462 480 L391 536 L119 536 L98 413Z')
        .draw(c,{x:199,y:439,dx:14*sin(a+.9),dy:-6*pull,angle:.06*pull});
      c.translate(8*pull,-11*sin(a+.87));
      gel(c,355,337,112,132,'#892534','#2c0e25');
      gel(c,378,378,98,97,'#701024','#33091c');
      gel(c,362,406+8*jaw,54,27,'#ff7760','#a11b43');
      r.part('teeth','M269 319 Q265 410 361 431 Q437 454 472 370 L472 464 L421 513 L283 480 L226 421Z')
        .draw(c,{x:280,y:348,angle:.16*jaw-.08,dx:4*jaw,dy:3*jaw});
      r.part('skull','M165 253 L228 212 L258 156 L299 83 L572 107 L572 381 L485 412 L458 347 L448 312 L431 338 L405 306 L384 354 L358 317 L340 352 L326 368 L318 354 L295 378 L262 402 L202 371Z')
        .draw(c,{x:235,y:296,angle:-.08*jaw-.08*emerge});
      c.restore();
    }
  });
})();
