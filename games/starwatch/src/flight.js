// Wing bones and the membrane between the fingers are projected together.
// The near shoulder is in front of the ribs, the far shoulder behind the head.
(() => {
  'use strict';
  const {PI,sin,cos}=Math;
  const tau=PI*2;
  const mix=(a,b,t)=>a+(b-a)*t;
  const pulse=p=>Math.sin(PI*p.cast);
  const fill=(c,path,col)=>{
    c.fillStyle=col;
    c.fill(typeof path==='string'?new Path2D(path):path);
  };
  function stroke(c,path,col,w){
    c.lineWidth=w;
    c.strokeStyle=col;
    c.stroke(path);
  }
  function radiance(c,x,y,r,inner,outer){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,inner);
    g.addColorStop(1,outer);
    c.fillStyle=g;
    c.fillRect(x-r,y-r,r*2,r*2);
  }
  function tendon(c,path,width,profile){
    for(let i=0;i<profile.length;i++)stroke(c,path,profile[i],width*[1,.72,.26][i]);
  }

  // Shoulder, elbow and carpus lead in succession. The distal digits lag the
  // downstroke and curl in on recovery. The dragon glides between power strokes.
  function wing(c,x,y,side,scaleX,scaleY,phase,dragon,flaring){
    c.save();
    c.translate(x,y);c.scale(side*scaleX,scaleY);
    c.lineJoin=c.lineCap='round';
    const phaseAt=lag=>{
      const a=phase-lag;
      return dragon? a+.46*sin(a-.12)+.28*sin(2*a-.3) : a+.16*sin(a);
    };
    const bend=lag=>.5-.5*cos(phaseAt(lag));
    const upper=bend(0),arm=bend(.36),finger=bend(.8);
    const fold=Math.max(0,-sin(phaseAt(.67)));
    const extension=1-(dragon?.19:.24)*fold;
    const a=mix(-1.24,-.08,upper)-flaring*.19;
    const b=mix(-1.76,.32,arm)-fold*.56;
    const ex=114*cos(a),ey=114*sin(a);
    const wx=ex+113*cos(b),wy=ey+113*sin(b);
    const reach=(dragon?305:297)*extension;
    const tips=[
      [reach+20*arm, mix(-151,124,finger)-32*flaring+22*fold],
      [reach*.94+13*arm, mix(-22,186,finger)+18*fold],
      [reach*.56,mix(57,193,finger)],
      [18,29+53*finger]
    ];
    const [tip,knee,heel,root]=tips;
    const arcX=.48*tip[0]+.52*wx+16,arcY=Math.min(wy,tip[1])-56+100*finger;
    const web=new Path2D();
    web.moveTo(-12,12);web.lineTo(ex,ey);web.lineTo(wx,wy);
    web.quadraticCurveTo(arcX,arcY,...tip);
    for(let i=1;i<tips.length;i++){
      const [fx,fy]=tips[i-1],[tx,ty]=tips[i];
      const back=i===1?.28:.17;
      web.quadraticCurveTo(mix((fx+tx)/2,wx,back),mix((fy+ty)/2,wy,back)-36+10*i,tx,ty);
    }
    web.closePath();
    const gradient=c.createRadialGradient(knee[0]*.85,knee[1]-40,8,knee[0]*.85,knee[1]-40,265);
    const palette=dragon?['#55ffff','#04badc','#017097','#142456','#140d33']:['#ff5caa','#f9006b','#9b0846','#580930','#230839'];
    palette.forEach((h,i)=>gradient.addColorStop(i/4,h));
    fill(c,web,gradient);
    c.save();c.clip(web);
    // The arched rim casts a little shade across the soft, backlit membrane.
    const rim=new Path2D();
    rim.moveTo(wx,wy);rim.quadraticCurveTo(arcX,arcY,...tip);
    rim.quadraticCurveTo(arcX-8,arcY+51,wx,wy);
    fill(c,rim,'#2208424d');
    for(const [tx,ty] of [knee,heel]){
      // Fold shadows along the individual rays of the outstretched hand.
      const crease=new Path2D();
      crease.moveTo(wx,wy);crease.lineTo(tx,ty);crease.quadraticCurveTo((tx+wx)*.5-54,(ty+wy)*.5-42,wx,wy);
      fill(c,crease,'#150b3770');
      const vein=new Path2D();
      vein.moveTo(wx,wy);vein.quadraticCurveTo((wx+tx)*.5+4,(wy+ty)*.5-4,tx,ty);
      tendon(c,vein,dragon?14:10,dragon?['#0b123f','#38316c','#907eb6']:['#420a35','#752355','#c4487c']);
    }
    c.restore();
    stroke(c,web,'#12102f',7);
    const frame=new Path2D();
    frame.moveTo(-12,18);frame.quadraticCurveTo(ex*.67+13,ey*.58+12,ex,ey);
    frame.quadraticCurveTo(.56*ex+.44*wx+14,(ey+wy)*.5,wx,wy);
    const edge=new Path2D();edge.moveTo(wx,wy);edge.quadraticCurveTo(arcX,arcY,...tip);
    const bone=dragon?['#0d0928','#392354','#6f489b']:['#090c2c','#252054','#584798'];
    tendon(c,frame,dragon?34:27,bone);
    tendon(c,edge,dragon?19:17,bone);
    const gleam=new Path2D();
    gleam.moveTo(wx+12,wy-5);gleam.quadraticCurveTo(arcX,arcY-6,...tip);
    stroke(c,gleam,dragon?'#c89dea':'#979bf9',3);
    c.translate(wx,wy);c.rotate(b*.48+.62);
    const hook=new Path2D('M-14 16 Q-36 -18 -40 -39 Q-3 -26 14 0 Q11 14 -14 16Z');
    fill(c,hook,dragon?'#543369':'#343575');stroke(c,hook,'#0f0b2f',6);
    fill(c,'M-35 -33 Q-11 -21 7 0 L-9 -6Z',dragon?'#d5b0ff':'#a3b9ff');
    c.restore();
  }

  Motion.register('bat',{
    stride:49,
    hover:p=>-4.6*cos(p.phase-.88),
    draw(c,r,p){
      const t=p.phase,kick=sin(t-.9);
      const body=r.part('body','M203 321 Q268 308 286 345 L294 289 374 231 480 321 380 380 348 391 317 386 270 371 224 368Z');
      const face=r.part('face','M315 108 L405 178 462 100 Q506 181 497 260 L501 273 528 274 510 354 453 406 379 408 377 375 340 360 350 339 312 346 325 325 290 311 308 280 Q277 266 294 199Z');
      const footL=r.part('leftToe','M236 373 L283 358 320 369 293 418 238 415Z');
      const footR=r.part('rightToe','M305 398 L345 368 375 374 360 437 301 434Z');
      wing(c,438,251,1,.78,.91,t+.1,false,0);
      footL.draw(c,{x:288,y:370,angle:.36*kick,dy:8*kick});
      footR.draw(c,{x:338,y:380,angle:.28*sin(t-1.3),dy:6*kick});
      body.draw(c);
      wing(c,312,289,-1,1,1,t,false,0);
      face.draw(c,{x:370,y:321,dy:8*sin(t+.56),angle:.041*sin(t-.17)-.075*p.hit});
    }
  });

  Motion.register('wyvern',{
    stride:80,
    hover:p=>-7.5*cos(p.phase-.76)+10*pulse(p),
    draw(c,r,p){
      const t=p.phase,release=pulse(p);
      const tail=r.part('tail','M22 423 L38 350 94 317 180 286 220 280 206 348 159 355 Q76 386 107 434 L84 442 42 438Z');
      const tip=r.part('tailEnd','M65 439 Q73 453 84 470 L154 500 185 500 151 433 123 418 104 431 96 402 75 409Z');
      const spine=r.part('spine','M101 338 L127 260 212 245 268 249 285 209 248 180 275 177 254 143 326 184 415 212 389 301 334 326 288 349 219 351 140 361 104 388Z');
      const backFoot=r.part('backFoot','M153 389 L176 357 188 346 240 344 226 417 197 448 152 445Z');
      const foreFoot=r.part('foreFoot','M299 350 L341 311 374 321 392 378 324 423 277 419 280 365Z');
      const arm=r.part('arm','M181 318 Q190 261 305 243 L326 283 266 310 Q310 342 271 404 L226 395 217 354Z');
      const snout=r.part('snout','M245 127 L299 92 347 68 348 132 392 148 404 96 Q408 136 440 147 L477 179 481 212 510 241 501 318 467 332 441 314 407 305 384 323 326 295 344 284 302 266 328 258 294 219 326 224Z');
      const jaw=r.part('jaw','M337 298 L397 284 451 304 449 356 431 375 393 375 380 344Z');
      c.save();
      c.translate(185,319);c.rotate(.14*sin(t-.67));c.translate(-185,-319);
      tip.draw(c,{x:87,y:413,angle:.30*sin(t-1.36)});
      tail.draw(c);
      c.restore();
      const tuck=.25*sin(t-.61);
      wing(c,363,226,1,.69,.85,t+.12,true,release);
      backFoot.draw(c,{x:192,y:357,angle:tuck-.5*release,dy:8*cos(t)});
      foreFoot.draw(c,{x:332,y:327,angle:tuck-.88*release,dy:16*release});
      spine.draw(c);
      arm.draw(c,{x:258,y:271,angle:.17*sin(t-.37)-.42*release});
      wing(c,265,235,-1,.84,.94,t,true,release);
      c.save();c.translate(335,244);c.rotate(.048*sin(t-.16)+.14*release-.08*p.hit);c.translate(-335,-244);
      jaw.draw(c,{x:355,y:291,angle:.11*cos(t-.92)+.15*release});
      snout.draw(c);
      c.restore();
    }
  });

  function soulFire(c,x,y,t,cast){
    c.save();c.translate(x,y);c.scale(1+cast*.44,1+cast*.31);
    const sway=16*sin(t),wave=12*sin(t*2-.57);
    radiance(c,0,9,106,'#d3ff48da','#33ff0000');
    const plume=new Path2D();
    plume.moveTo(-8,58);
    plume.bezierCurveTo(-62,35,-51,-12,-22+sway,-30);
    plume.quadraticCurveTo(6+sway,-48,-1+wave,-84);
    plume.bezierCurveTo(49+sway,-59,12,-23,29,-9);
    plume.quadraticCurveTo(54,12,45+wave,-29);
    plume.bezierCurveTo(85,24,22,64,-8,58);
    const light=c.createLinearGradient(0,-80,0,62);
    light.addColorStop(0,'#f5ff7d');light.addColorStop(.38,'#8bff26');light.addColorStop(1,'#0cc86c');
    fill(c,plume,light);stroke(c,plume,'#caff89',3);
    c.rotate(.21*sin(t-.72));
    fill(c,'M3 50 Q-40 30 -13 3 Q14 -17 5 -42 Q32 -11 20 2 Q6 24 38 15 Q40 41 3 50Z','#ffffad');
    fill(c,'M-1 45 Q-26 16 8 -1 Q9 24 23 23 Q21 41 -1 45Z','#fff');
    c.restore();
  }
  Motion.register('priest',{
    stride:96,
    hover:p=>6.6*sin(p.phase)+10*pulse(p),
    draw(c,r,p){
      const t=p.phase,cast=pulse(p);
      const mantle=r.part('mantle','M0 143 L206 101 291 154 389 274 289 363 190 359 130 314 41 302 0 329Z');
      const coat=r.part('coat','M174 337 L195 280 268 224 402 223 487 243 481 347 465 392 Q452 460 352 477 L282 478 247 446 186 447 158 367Z');
      const train=r.part('train','M120 477 L222 474 228 430 409 419 439 462 399 573 106 571Z');
      const sleeveL=r.part('sleeveL','M0 352 Q56 307 169 330 L258 268 304 284 318 339 Q293 422 197 468 L178 473 76 482 0 471Z');
      const left=r.part('handL','M274 353 Q299 307 352 294 L378 300 391 328 368 355 350 390 326 373 306 359Z');
      const sleeveR=r.part('sleeveR','M470 255 L574 269 584 414 517 457 495 422 478 345Z');
      const right=r.part('handR','M452 315 L453 297 477 276 508 287 539 313 531 349 489 372 461 349 445 353 449 330Z');
      const hood=r.part('hood','M162 42 L278 0 397 0 537 181 523 231 411 302 402 328 391 330 373 281 290 262 185 225 226 124 181 101Z');
      const hatTip=r.part('hatTip','M83 40 L215 21 230 41 220 103 153 132 76 123Z');
      mantle.draw(c,{x:276,y:226,angle:.102*sin(t-.5)});
      train.draw(c,{x:335,y:440,angle:.16*sin(t-1.1),dx:-14*cos(t)});
      coat.draw(c);
      // The lit underside of both sleeves and the flame silhouette are hidden
      // in the resting art. Rebuild that interior before moving the two hands.
      const tunic=c.createRadialGradient(400,378,14,382,365,144);
      tunic.addColorStop(0,'#3c8a05');tunic.addColorStop(.66,'#124017');tunic.addColorStop(1,'#02271f');
      fill(c,'M237 364 Q264 244 382 249 Q473 225 503 321 L488 401 Q461 476 397 451 Q344 466 321 442 L303 392Z',tunic);
      const swing=sin(t-.78);
      c.save();c.translate(467,283);c.rotate(-.22*swing-.57*cast);c.translate(-467,-283);
      sleeveR.draw(c);
      right.draw(c,{x:496,y:313,angle:.045*swing-.17*cast});
      c.restore();
      c.save();c.translate(253,315);c.rotate(.15*swing+.18*cast);c.translate(-253,-315);
      sleeveL.draw(c);
      left.draw(c,{x:310,y:335,angle:-.062*swing+.18*cast,dy:-5*swing});
      c.restore();
      c.save();c.translate(370,266);c.rotate(.04*sin(t+.77)-.053*cast-.055*p.hit);c.translate(-370,-266);
      hatTip.draw(c,{x:198,y:68,angle:.17*sin(t-1.31)});
      hood.draw(c);
      radiance(c,394,296,30+25*cast,'#f9ff8eaf','#a9fc2100');
      c.restore();
      const fx=407+8*cos(t)+21*cast,fy=393-11*sin(t+.6)-40*cast;
      soulFire(c,fx,fy,t,cast);
      for(let i=0;i<5;i++){
        const f=(p.u+.2*i)%1,s=(1-f)*(5+4*cast);
        c.fillStyle='#caff8f';
        c.beginPath();c.arc(fx+sin(t+i*3.9)*(30+f*48),fy-120*f,s,0,tau);c.fill();
      }
    }
  });
})();
