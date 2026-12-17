// Grounded rigs. Every cut line follows the seam between two painted plates,
// with a rounded, shaded joint underneath for poses not in the original atlas.
(() => {
  'use strict';
  const {sin,cos,PI,hypot,atan2}=Math;
  const tau=PI*2;
  const stone=['#100d21','#272044','#514671','#8578a5'];
  const plate=['#100d20','#20172f','#433259','#726491'];
  const marble=['#121725','#354337','#7e776b','#c3b59a'];
  const chitin=['#080927','#0c1745','#1a3286','#728bff'];
  const hide=['#210f1e','#512132','#863836','#d7793b'];
  // Cylindrical links run between moving hinge centres. The highlight is
  // deliberately asymmetric, like the cool rim light on each painted part.
  function link(c,x,y,tx,ty,r,palette){
    const len=hypot(tx-x,ty-y);
    c.save();c.translate(x,y);c.rotate(atan2(ty-y,tx-x));
    const g=c.createLinearGradient(0,-r,0,r);
    g.addColorStop(0,palette[1]);g.addColorStop(.23,palette[3]);
    g.addColorStop(.46,palette[2]);g.addColorStop(.84,palette[1]);g.addColorStop(1,palette[0]);
    c.lineCap='round';c.beginPath();c.moveTo(0,0);c.lineTo(len,0);
    c.lineWidth=2*r+10;c.strokeStyle=palette[0];c.stroke();
    c.lineWidth=2*r;c.strokeStyle=g;c.stroke();c.restore();
  }
  function under(c,x,y,rx,ry,color){
    c.fillStyle=color;
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);c.fill();
  }
  function turn(c,x,y,angle,dx=0,dy=0){
    c.translate(x+dx,y+dy);c.rotate(angle);c.translate(-x,-y);
  }
  function face(c,points,fill,edge,width=4){
    c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.closePath();c.fillStyle=fill;c.fill();
    if(edge){c.lineWidth=width;c.lineJoin='round';c.strokeStyle=edge;c.stroke()}
  }
  function shin(c,nx,ny,x,y,r,palette){
    const l=hypot(y-ny,x-nx);
    c.save();c.translate(nx,ny);c.rotate(atan2(y-ny,x-nx)-PI/2);
    const rock=palette===stone,hero=palette===marble;
    c.scale(r/48,l/104);
    face(c,[-47,0,5,-12,46,2,52,49,41,105,-42,109,-53,50],palette[1],palette[0]);
    face(c,[-47,0,-1,9,-8,42,-49,52],palette[2]);
    face(c,[-6,10,32,0,45,31,18,45,-8,39],palette[3]);
    face(c,[-48,57,-8,47,13,85,-43,102],palette[2]);
    face(c,[16,44,49,34,41,94,23,86],palette[2]);
    if(rock){
      face(c,[-51,48,-12,37,19,44,50,30,46,45,18,55,-13,47,-50,58],'#ff6d08','#ab390c',2);
      face(c,[-44,51,-9,40,20,46,46,34,17,51,-10,45],'#ffda55');
    }else if(hero){
      for(let i=0;i<6;i++)under(c,-39+i*14,45+8*sin(i),15,10,'#394a0a');
      for(let i=0;i<6;i++)under(c,-41+i*14,42+8*sin(i),13,8,i===2?'#a7ca18':'#607d0d');
    }else{
      face(c,[-52,35,8,49,50,30,45,43,5,65,-47,51],'#ae7134','#472232',3);
      face(c,[-52,35,8,49,50,30,8,56],'#ffeeb6');
    }
    c.restore();
  }
  // Foot, shin and thigh each have their own transform. The knee bends
  // forward as the heel comes up. During support only the upper leg swings.
  function leg(c,p,near,palette,art,hipX,hipY,x,y,r,high,offset,tilt=0){
    const q=p.ground(offset,.57,high);
    const k=q.lift/high;
    const tx=x+q.dx,ty=y+q.dy;
    const nx=hipX+(tx-hipX)*.54+56*k,ny=hipY+(ty-hipY)*.41-24*k;
    const kick=sin(q.u*tau+.55)*k;
    link(c,hipX,hipY,nx,ny,r,palette);
    link(c,nx,ny,tx,ty,r*.82,palette);
    shin(c,nx,ny,tx,ty,r*.92,palette);
    if(art.knee)art.knee.draw(c,{x:art.x,y:art.y,dx:nx-art.x,dy:ny-art.y,angle:-q.dx*.0018});
    art.foot.draw(c,{x:art.footX??x,y:art.footY??y,dx:tx-(art.footX??x),dy:ty-(art.footY??y),angle:tilt-kick*(near?.24:.21),sx:art.scale||1,sy:art.scale||1});
  }

  // Three feet support the beetle at a time. Adjacent legs are half a
  // cycle apart and the opposite side mirrors the sequence.
  Motion.register('beetle',{stride:25,draw(c,r,p){
    const t=p.phase,h=sin(2*t),roll=sin(t-.4);
    const shell=r.part('carapace','M0 0L557 0L557 273L474 286L466 313L401 337L313 342L266 328Q244 305 216 326L184 327L137 310L60 293L0 294Z');
    const fang=r.part('foreleg','M198 395L202 361L226 337L263 349L287 390L286 471L249 471L224 439Z');
    const left=r.part('mandible','M308 348Q337 299 397 342Q412 353 391 354Q373 389 416 387L441 445L316 451Z');
    const right=r.part('pincer','M448 362Q443 317 477 315Q518 311 517 372L481 439L457 433L464 399Q482 359 448 362Z');
    const horn=r.part('horn','M251 265L277 216L382 128L412 173L396 52L552 50L554 252L489 280L464 322L432 334L407 349L323 315L288 303Z');
    function side(far){
      for(let j=0;j<3;j++){
        const q=p.ground(((j+(far?1:0))%2)*.5,.56,49);
        const baseX=(far?184:69)+j*(far?112:91),baseY=(far?254:268)+j*20+5*h;
        const footX=(far?248:16)+j*(far?144:127)+q.dx,footY=(far?351:408)+j*(far?24:29)+q.dy;
        const a=(1-j)*.33+(far?-.29:.26)-q.dx*.0025+.08*roll;
        const endX=footX+sin(a)*91,endY=footY-cos(a)*91;
        const jointX=(baseX+endX)*.5+(j-1)*12,jointY=(baseY+endY)*.5-24-q.lift*.32;
        link(c,baseX,baseY,jointX,jointY,18,chitin);
        link(c,jointX,jointY,endX,endY,16,chitin);
        fang.draw(c,{x:280,y:466,dx:footX-280,dy:footY-466,angle:a+.44,sx:far?.78:.91,sy:far?.87:.96});
      }
    }
    side(true);
    under(c,268,282,179,53,'#11123d');
    side(false);
    c.save();turn(c,250,244,.045*roll,-4*cos(t),6*h-10*p.hit);
    shell.draw(c);
    horn.draw(c,{x:369,y:273,angle:.049*sin(2*t-.7),dy:5*h});
    const close=.5+.5*sin(t-.7);
    left.draw(c,{x:343,y:337,angle:.21-.34*close,dy:-3});
    right.draw(c,{x:474,y:339,angle:-.19+.39*close,dy:-3});
    c.restore();
  }});

  Motion.register('chest',{stride:52,draw(c,r,p){
    const t=p.phase,lean=sin(t);
    const boot=r.part('shoe','M439 508Q471 455 502 425Q563 379 590 455L590 550L435 550Z');
    // Two flexible legs are rooted independently under the chest. The sole
    // becomes level on impact and folds back under the shell on the return.
    function run(near){
      const step=p.ground(near?0:.5,.33,86);
      const k=step.lift/86;
      const x=(near?232:363)+step.dx,y=(near?498:473)+step.dy;
      const root=near?228:370;
      const nx=(x+root)*.5+64*k+46,ny=412-44*k+step.dy*.35;
      link(c,root,365,nx,ny,39,hide);
      link(c,nx,ny,x,y,32,hide);
      boot.draw(c,{x:494,y:477,dx:x-494,dy:y-477,angle:.71+k*cos(step.u*tau-.4)*.85,sx:near?.99:.87,sy:near?.92:.8});
    }
    run(false);run(true);
    const dy=-34+24*cos(2*t-1.25)-10*p.hit;
    c.save();turn(c,315,311,.066*lean,0,dy);
    under(c,309,291,195,97,'#270a15');
    face(c,[116,285,175,174,416,70,491,72,477,184,409,248,254,253],'#45171a','#1f0b15',7);
    face(c,[121,279,177,206,354,168,474,109,476,175,433,214,304,230],'#240815');
    // The lower jaw carries the eyes, teeth and the stationary hinge.
    const body=r.part('box','M117 293L230 213L303 174L350 173L414 181L463 135L485 171L481 210L576 233L540 355L519 411L260 476L127 399L94 383L104 349L86 344L72 323L84 301Z');
    body.draw(c);
    const lid=r.part('lid','M49 200L81 0L581 0L581 175L519 166L483 169L471 137L402 182L362 185L333 172L333 193L309 173L282 185L281 219L250 191L236 201L234 255L201 226L116 299Z');
    lid.draw(c,{x:115,y:284,angle:-.153*(.5+.5*cos(2*t-.8))-.04*p.hit});
    const tongue=r.part('tongue','M280 282Q313 252 381 258Q456 224 466 320Q469 377 417 369Q377 367 350 312Q327 275 293 298Z');
    tongue.draw(c,{x:327,y:276,angle:.10*sin(2*t-.9),dy:1});
    const alpha=c.globalAlpha;
    for(let i=0;i<4;i++){
      const v=(p.u+i*.25)%1,n=1-v*.33;
      const coin=r.part('coin','M9 264Q60 235 80 264L82 286L43 323L8 313Z');
      c.globalAlpha=alpha*Math.min(1,v*8,(1-v)*5);
      coin.draw(c,{x:45,y:286,dx:131-v*196,dy:58-88*sin(v*PI)+128*v*v,angle:v*5,sx:n,sy:n*(.3+.7*Math.abs(cos(v*PI*2)))});
    }
    c.restore();
  }});

  // A weight transfer has a soft vertical recoil on each contact followed
  // by a slower rise. Arms swing in opposition to the planted foot.
  function stepPose(p){
    const t=p.phase,down=cos(2*t-.72);
    const weight=sin(t-.34),recoil=sin(PI*p.cast);
    return {t,weight,down,recoil,
      x:11*weight-14*p.hit,
      y:12*down-8+9*p.hit-18*recoil,
      angle:.04*weight-.03*p.hit,
      arm:(p.sprint?.27:.22)*cos(t-.40)+.045*sin(2*t)};
  }
  Motion.register('golem',{stride:37,draw(c,r,p){
    const a=stepPose(p);
    const rear={
      foot:r.part('backFoot','M316 432L332 396L374 377L416 382L431 381L454 402L475 452L446 476L338 468Z'),
      footX:397,footY:425,
      knee:r.part('backKnee','M318 365L402 321L448 346L441 381L388 409L354 394Z'),
      x:391,y:363
    };
    const near={
      foot:rear.foot,footX:397,footY:425,scale:1.16,
      knee:r.part('frontKnee','M192 357L212 309L262 315L289 355L264 405L219 430L232 387Z'),
      x:248,y:357
    };
    leg(c,p,false,stone,rear,359+a.x,327+a.y,397,457,47,63,.5);
    leg(c,p,true,stone,near,276+a.x,334+a.y,205,483,54,72,0);
    c.save();turn(c,302,315,a.angle,a.x,a.y);
    link(c,413,188,487,292,56,stone);
    const fist=r.part('rightArm','M442 315L477 263L503 219L610 228L615 450L506 458L458 402Z');
    fist.draw(c,{x:466,y:220,angle:-a.arm-.25*a.recoil,dy:-16*sin(a.t)-20*a.recoil});
    const torso=r.part('body','M113 188L128 0L547 0L549 212L490 224L415 315L332 380L269 354L219 297L167 268L120 245Z');
    torso.draw(c);
    const head=r.part('face','M272 167Q310 88 369 89L448 113L493 167L478 271L446 314L370 318L309 273L302 218Z');
    head.draw(c,{x:364,y:226,angle:.065*sin(a.t-.4)-.04*a.recoil,dy:6*a.down});
    link(c,188,203,127,285,63,stone);
    c.save();turn(c,180,187,a.arm+.19*a.recoil,0,13*sin(a.t)-22*a.recoil);
    const elbow=r.part('upperArm','M16 322L67 196L76 110L145 56L266 100L275 205L236 274L191 291L174 335Z');
    elbow.draw(c);
    const front=r.part('leftArm','M0 265L71 215L133 256L169 271L194 324L233 387L226 445L178 490L78 498L0 426Z');
    front.draw(c,{x:130,y:280,angle:.09*sin(a.t-.8),dy:-9*a.recoil});
    c.restore();c.restore();
  }});

  Motion.register('boss',{stride:54,draw(c,r,p){
    const a=stepPose(p),rage=p.stage>1?1.18:1;
    const mantle=r.part('cape','M0 608L4 258L120 191L204 161L284 189L335 293L243 283L221 383L133 473L164 574L149 602Z');
    mantle.draw(c,{x:207,y:211,angle:.085*sin(a.t-1.3)+.04,
      dx:a.x,dy:a.y,sy:1+.028*sin(2*a.t-.4)});
    face(c,[168,265,367,247,501,283,513,458,449,450,296,435,148,487],'#350b23','#110916',6);
    const back={
      foot:r.part('rightSabatons','M434 552L471 487L496 480L513 505L551 544L545 569L449 564Z'),
      footX:487,footY:526,
      knee:r.part('rightKnee','M453 442L462 401L506 447L514 490L499 521L464 511Z'),
      x:482,y:463
    };
    const front={
      foot:r.part('leftSabatons','M208 596L237 543L266 506L348 504L353 598L308 630L244 628Z'),
      knee:r.part('leftKnee','M264 504L300 429L380 424L381 475L354 530L310 547Z'),
      x:319,y:485
    };
    leg(c,p,false,plate,back,433+a.x,408+a.y,487,549,43,60,.5);
    leg(c,p,true,plate,front,364+a.x,420+a.y,287,560,53,73,0);
    c.save();turn(c,347,392,a.angle*rage,a.x,a.y);
    link(c,503,289,556,393,39,plate);
    const gauntlet=r.part('farArm','M491 341L540 242L579 245L586 312L637 355L637 508L563 518L523 495L489 401Z');
    gauntlet.draw(c,{x:524,y:306,angle:-a.arm*rage-.52*a.recoil,dy:-17*sin(a.t)});
    const chest=r.part('torso','M141 231L156 183L220 176L450 169L544 207L533 296L509 358L459 430L382 452L278 394L237 315Z');
    chest.draw(c);
    const tabard=r.part('cloth','M368 416L442 413L466 478L464 544L404 581L356 557L382 480Z');
    tabard.draw(c,{x:413,y:417,angle:.20*sin(a.t-.8),sx:.96+.06*cos(a.t)});
    const greaves=r.part('hips','M277 436L322 393L397 409L429 400L479 404L525 481L475 467L452 445L437 499L385 439L371 466L291 496Z');
    greaves.draw(c,{x:420,y:418,angle:-.058*sin(a.t)});
    const helm=r.part('helm','M178 0L617 0L615 210L533 209L497 225L494 309L458 354L345 313L311 246L239 188L183 182Z');
    helm.draw(c,{x:410,y:295,angle:-.058*sin(a.t-.36)-.10*a.recoil,dy:5*a.down+6*p.hit});
    // The left gauntlet swings below its pauldron while the cloak catches up.
    link(c,223,294,192,411,50,plate);
    const glove=r.part('fist','M115 346L159 316L242 348L254 411L243 454L289 466L267 531L219 567L137 548L116 454Z');
    glove.draw(c,{x:208,y:303,angle:a.arm*rage+.52*a.recoil,dy:17*sin(a.t)-20*a.recoil});
    const shoulder=r.part('pauldron','M65 289L115 196L212 178Q277 177 320 266L354 320L323 373L279 345L216 369L150 320L102 333Z');
    shoulder.draw(c,{x:244,y:276,angle:.093*cos(a.t),dy:9*sin(a.t)});
    c.restore();
  }});

  Motion.register('guardian',{stride:62,draw(c,r,p){
    const a=stepPose(p);
    const back={
      foot:r.part('backStones','M341 482L405 464L446 533L341 531Z'),
      footX:387,footY:500,scale:1.22,
      knee:r.part('backThigh','M336 439L387 373L452 423L441 468L382 483Z'),
      x:393,y:429
    };
    const near={
      foot:r.part('toes','M106 546L156 510L220 491L292 478L333 497L387 603L347 611L90 611Z'),
      knee:r.part('knee','M213 490L275 409L324 405L355 469L313 501Z'),
      x:287,y:456
    };
    leg(c,p,false,marble,back,367+a.x,372+a.y,414,539,48,59,.5);
    leg(c,p,true,marble,near,300+a.x,372+a.y,248,548,64,66,0);
    const raise=a.recoil*56;
    c.save();turn(c,302,344,a.angle,a.x,a.y);
    link(c,479,204,512,362,49,marble);
    const far=r.part('farArm','M420 320L480 256L523 280L607 361L620 409L620 544L472 545L466 436L424 415Z');
    far.draw(c,{x:467,y:277,angle:-.77*a.arm-.28*a.recoil,dy:-10*sin(a.t)-raise});
    const body=r.part('chest','M65 87L176 48L477 18L581 117L602 322L524 309L436 353L386 377L352 442L298 390L251 360L225 307L135 258Z');
    body.draw(c);
    const head=r.part('crown','M286 85L292 0L510 0L496 115L460 133L480 200L468 254L419 273L402 236L357 229L322 202L302 160Z');
    head.draw(c,{x:409,y:196,angle:-.055*cos(a.t)+.12*a.recoil,dy:7*a.down-7*a.recoil});
    const gem=r.part('emerald','M310 302L361 268L401 230L455 312L356 400L337 321Z');
    gem.draw(c,{x:377,y:316,angle:.023*sin(a.t-.3),dy:4*a.down});
    link(c,157,211,126,333,70,marble);
    const shoulder=r.part('shoulder','M0 298L0 0L257 0L241 112L261 211L231 288L188 308L88 257Z');
    shoulder.draw(c,{x:150,y:190,angle:.063*sin(a.t)*.5,dy:7*sin(a.t)});
    c.save();turn(c,137,238,.9*a.arm+.24*a.recoil,0,15*sin(a.t)-raise);
    const lower=r.part('arm','M0 269L72 230L166 251L231 334L246 417L174 510L102 535L75 558L0 490Z');
    lower.draw(c);
    const fist=r.part('knuckles','M58 373Q130 255 252 338L277 383Q252 526 159 514Q55 511 58 373Z');
    fist.draw(c,{x:123,y:353,angle:.068*sin(a.t-.28),dy:-12*a.recoil});
    c.restore();c.restore();
  }});
})();
