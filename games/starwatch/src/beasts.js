// Four-legged locomotion. Coordinates are in the individual atlas cells.
// A stride is driven by distance travelled. The pelvis and shoulder girdle
// move independently of planted paws, including on steep sections of road.
(() => {
  'use strict';
  const {sin,cos,atan2,hypot,PI}=Math;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const skins={
    wolf:['#080c2d',135,207,50,71],
    king:['#071332',315,272,69,61],
    titan:['#1a0919',119,353,91,141],
    fox:['#371329',301,350,50,63]
  };
  const skeletons={
    // Socket, neutral wrist, top of painted lower limb, original wrist,
    // wrist radius and key to its cutout. Far legs are drawn before the body.
    wolf:[
      [173,235,164,386,214,309,162,354,31,'rear'],
      [387,276,477,393,431,351,506,414,39,'fore'],
      [134,236,79,426,85,288,33,374,40,'heel'],
      [317,277,403,457,332,355,447,469,46,'claw']
    ],
    king:[
      [204,292,184,472,104,374,60,453,46,'heel'],
      [417,302,501,471,477,392,542,478,68,'fore'],
      [136,296,94,506,104,374,60,453,53,'heel'],
      [261,330,314,545,222,414,299,553,77,'claw']
    ],
    fox:[
      [276,381,275,484,202,449,191,510,34,'heel'],
      [458,389,529,497,487,448,575,537,43,'fore'],
      [243,355,182,509,207,432,191,510,38,'heel'],
      [321,386,369,565,308,476,401,573,54,'claw']
    ],
    titan:[
      [286,376,327,443,316,419,313,465,51,'rear'],
      [443,320,498,463,454,385,495,474,74,'fore'],
      [104,322,67,496,316,419,313,465,62,'rear'],
      [184,263,183,529,141,405,191,543,96,'claw']
    ]
  };
  // A tiny shaded bridge underneath each joint fills the area that was
  // originally occluded by the torso. It has no independent collision shape.
  function joint(c,a,b,w,skin,far,r){
    const x=b.x-a.x,y=b.y-a.y,len=hypot(x,y);
    if(len<2)return;
    c.save();
    c.translate(a.x,a.y);c.rotate(atan2(y,x));
    const [edge,tx,ty,tw,th]=skin;
    const g=c.createLinearGradient(0,-w,0,w);
    g.addColorStop(0,edge+'b3');g.addColorStop(.14,far?'#11153549':'#f3f4ff21');
    g.addColorStop(.57,edge+(far?'84':'20'));g.addColorStop(1,edge+'bb');
    c.beginPath();c.moveTo(0,-w);
    c.quadraticCurveTo(len*.37,-w*1.14,len*.72,-w*.87);
    c.lineTo(len*.61,-w*.86); c.lineTo(len,-w*.68);
    c.bezierCurveTo(len+w*.83,-w*.55,len+w*.81,w*.77,len,w*.69);
    c.lineTo(len*.58,w*.75);c.lineTo(len*.78,w*.96);
    c.quadraticCurveTo(len*.29,w*.82,0,w);
    c.bezierCurveTo(-w*1.15,w,-w*1.15,-w,0,-w);
    c.strokeStyle=edge;c.lineWidth=7;c.stroke();
    c.clip();c.fillStyle=edge;c.fill();
    c.drawImage(r.img,r.rect[0]+tx,r.rect[1]+ty,tw,th,-w,-1.1*w,len+2*w,2.2*w);
    c.fillStyle=g;c.fill();
    c.restore();
  }
  // Two-link solve. The lower segment turns about the wrist, then the
  // shoulder rotates into its new elbow. Thus a foot can bear weight while
  // the torso rises, rather than moving vertically along with the torso.
  function solve(p,rig,off,duty,lift,bob,pitch,index){
    const [sx,sy,dx,dy,ex,ey,wx,wy,w,name]=rig;
    const foreshorten=Math.min(1,Math.abs(p.dirY));
    const foot=p.ground(off,duty*(1-.3*foreshorten),lift*(1-.35*foreshorten));
    const paw={x:dx+foot.dx,y:dy+foot.dy};
    const socket={x:sx,y:sy+bob+(sx-300)*pitch};
    const vx=paw.x-socket.x, vy=paw.y-socket.y;
    const d=hypot(vx,vy), tx=wx-ex,ty=wy-ey;
    const front=index%2===1;
    const base=atan2(dy-sy,dx-sx);
    const a=atan2(vy,vx);
    const folded=Math.max(0,1-d/Math.max(1,hypot(dx-sx,dy-sy)));
    const angle=clamp(atan2(sin(a-base),cos(a-base))*.64+(front?-1:1)*folded*.55,-.79,.79);
    const bend=clamp(d/hypot(tx,ty),.74,1);
    const kx=(tx*cos(angle)-ty*sin(angle))*bend, ky=(tx*sin(angle)+ty*cos(angle))*bend;
    const elbow={x:paw.x-kx,y:paw.y-ky};
    return {foot,socket,elbow,paw,w,name,front,far:index<2,
      transform:{x:wx,y:wy,dx:paw.x-wx,dy:paw.y-wy,angle,sx:bend,sy:bend}};
  }
  function drawLimb(c,r,p,leg,cuts){
    const {socket,elbow,w,name,transform,far}=leg;
    joint(c,socket,elbow,w,skins[p.key],far,r);
    r.part(name,cuts[name]).draw(c,transform);
  }
  function tracks(c,p,legs){
    if(p.reduced)return;
    c.save();
    const rock=p.key==='titan';
    for(const {foot,paw,w,far} of legs){
      if(!foot.contact)continue;
      c.fillStyle='#0c052e48';
      c.beginPath();c.ellipse(paw.x,paw.y+w*.56,w*1.18,w*.28,0,0,2*PI);c.fill();
      if(foot.u>.16||far||p.frozen)continue;
      const a=foot.u/.16;
      c.save();c.globalAlpha*=(1-a)*.65;
      c.fillStyle=rock?'#ff9f38':p.key==='fox'?'#ff91bb':'#d1f7ff';
      for(let i=0;i<3;i++){
        const size=(rock?10:6)*(1-a*.5);
        const x=paw.x-w*(.52+i*.48)-37*a;
        const y=paw.y+w*.53-Math.sin(PI*a)*(23+7*i);
        c.beginPath();c.moveTo(x-size,y);c.lineTo(x,y-size*1.4);c.lineTo(x+size,y);c.lineTo(x,y+size*1.35);c.closePath();c.fill();
      }
      if(rock){
        c.strokeStyle='#ff751f';c.lineWidth=5;
        c.beginPath();c.ellipse(paw.x,paw.y+w*.56,60+a*97,24+a*32,0,0,2*PI);c.stroke();
      }
      c.restore();
    }
    c.restore();
  }
  function quad(c,r,p,opts){
    const {phase:t,sprint}=p;
    const burst=sin(p.cast*PI);
    const lead=cos(2*t-.56),lift=opts.lift*(sprint?1.13:1);
    const bob=opts.rise*lead-opts.rise*.45+(p.hit||0)*6-burst*16;
    const pitch=opts.rock*sin(t-.58)+opts.rock*.36*sin(t*2)+(sprint?.035:0)-burst*.08;
    const offsets=sprint&&p.key!=='titan'?[.54,.08,.42,.93]:opts.offsets;
    const limbs=skeletons[p.key].map((rig,i)=>solve(p,rig,offsets[i],
      sprint?opts.duty-.09:opts.duty,lift*(i%2?1:.85),bob,pitch,i));
    tracks(c,p,limbs);
    const leg=i=>drawLimb(c,r,p,limbs[i],opts.cuts);
    const torso=(fn)=>{
      c.save();c.translate(300,304+bob);c.rotate(pitch);c.translate(-300,-304);
      fn();c.restore();
    };
    const part=(name,x,y,angle=0,dx=0,dy=0,scale=1)=>r.part(name,opts.cuts[name]).draw(c,{x,y,angle,dx,dy,sx:scale,sy:scale});
    leg(0);leg(1);
    torso(()=>opts.back(part,t,sprint,burst,p));
    leg(2);
    torso(()=>{
      if(opts.belly)opts.belly(c,part,t,burst);
      part('body',300,280);
    });
    leg(3);
    torso(()=>opts.front(part,t,sprint,burst,p));
  }

  const wolf={
    rise:19,rock:.058,duty:.39,lift:72,offsets:[.54,.04,.39,.89],
    cuts:{
      tail:'M0 0L208 0L208 77L178 110Q150 112 210 160L229 190L184 190L117 237L0 242Z',
      rear:'M204 263L242 293L249 327L220 356L184 385L129 392L130 333L177 319Z',
      heel:'M117 214L204 248L180 302Q127 361 94 322Q72 332 71 376L51 418L0 420L0 275L86 258L112 263Z',
      fore:'M373 343L434 322L470 340L486 361L588 386L588 449L464 445L426 390Z',
      claw:'M253 344L274 335L294 281Q314 263 353 301L384 351L400 370L432 419L489 440L525 510L523 514L340 514L341 447L270 399L319 397Z',
      body:'M106 249Q118 198 187 157L252 173L379 182L464 277L427 342Q345 359 274 312L213 273L192 300L166 316L116 309L134 272Z',
      belly:'M145 208L289 185L367 257L323 318L236 286L207 271L187 300L137 296Z',
      mane:'M206 100L272 120L258 33L381 26L421 70L412 249L362 313L279 252L240 263L254 244Q215 213 186 230L233 204Z',
      head:'M354 0L587 0L587 375L507 369L474 328L414 307L365 355L379 310L328 266L392 269L321 198L369 214L350 160L391 186Z'
    },
    back(draw,t,run){draw('tail',191,182,.23*sin(t-1.08)+(run?.14:0),-4,8*cos(t))},
    belly(c,draw){draw('belly',224,251,.035,10,27,1.12)},
    front(draw,t,run,cast){
      draw('mane',367,197,.13*sin(t*2-.9));
      draw('head',381,225,-.08*sin(t*2-.26)-cast*.19+(run?.045:0),run?8:0,7*sin(t-.4));
    }
  };
  const king={
    rise:15,rock:.046,duty:.52,lift:83,offsets:[.05,.51,.54,0],
    cuts:{
      tail:'M0 0L242 0L221 63L232 92L151 116L189 156L128 154L145 196L143 234L93 281L0 293Z',
      heel:'M24 347L76 302L133 316L124 393L99 425L110 470L74 501L8 500L13 415Z',
      claw:'M105 343Q228 315 253 350L301 420L320 467L411 522L401 609L177 609L146 493L93 434L105 411L134 400Z',
      fore:'M396 451L417 419L482 346L546 368L617 439L617 556L405 539L404 475L426 462Z',
      body:'M24 354L66 273L192 154L283 198L460 245L474 363L390 457L337 464L226 330L127 343L72 352Z',
      armor:'M97 270L163 220L256 208L315 269L350 359L288 420Q278 281 132 367L145 319Z',
      collar:'M251 245L411 203L536 331L487 373L461 394L417 442L384 501L351 446L319 419L341 373L317 330Z',
      crest:'M80 161L176 179L147 117L248 137L215 43L270 69L251 0L455 0L408 221L366 257L303 267L283 277L305 232L219 254L194 242L144 207L154 223L99 195Z',
      belly:'M108 251L222 191L330 259L341 379L353 464L311 476L284 407L246 394L197 429L135 468L159 426L100 406L168 390L111 351L118 305Z',
      head:'M326 162L419 9L617 0L617 366L545 358L526 373L491 331L452 317L378 320L406 264L342 262L392 231L356 196L404 205Z'
    },
    back(draw,t,run){draw('tail',144,242,.17*sin(t-.7)+(run?.07:0))},
    belly(c,draw){
      c.fillStyle='#17275c';
      c.beginPath();c.ellipse(256,354,170,109,.12,0,PI*2);c.fill();
      draw('belly',250,306,0,-4,7,1.06);
    },
    front(draw,t,run,cast){
      draw('armor',258,302,.063*sin(t+.85));
      draw('collar',373,320,.025*sin(t));
      draw('crest',353,224,.105*sin(t-.86),2,4*cos(t));
      draw('head',454,216,.085*sin(t*2+.7)-.28*cast,6*cos(t),4*sin(2*t)-8*cast);
    }
  };
  // Six broad tails are visible in the profile painting. Three more sit
  // behind the fan, each with its own root, angle and delayed sweep.
  const fans=[
    ['flower',256,225,.205,.33,1.06,30,-10,.78],
    ['snow',273,268,.21,1.72,-.89,48,-46,.78],
    ['curl',145,385,.16,-1.45,0,0,4,1],
    ['back',465,220,.155,2.28,0,0,1,1],
    ['top',279,202,.18,1.5,0,0,0,1],
    ['flower',257,235,.18,.58,0,0,0,1],
    ['snow',321,225,.22,1.15,0,0,0,1],
    ['tuft',244,283,.19,.06,0,0,0,1],
    ['plume',224,298,.18,-.63,0,0,0,1]
  ];
  const fox={
    rise:12,rock:.035,duty:.51,lift:70,offsets:[0,.54,.49,.04],
    cuts:{
      curl:'M17 425L129 345L185 355L146 481L115 502L156 493L157 539L33 551Z',
      back:'M426 25L600 27L584 182L556 208L519 162L466 202L425 183Z',
      top:'M170 0L270 0Q317 24 327 85L276 159L280 239L224 242L207 98L162 73Z',
      flower:'M15 89Q117 -5 198 51Q259 93 259 225L280 256L228 245L141 199L93 177L71 91Z',
      snow:'M313 82L337 67L357 43L327 27L337 0L451 0L455 89L446 148L402 133L390 184L339 162L342 224L282 205Q253 119 313 82Z',
      tuft:'M0 111L76 106L52 163L93 189Q189 192 235 269L128 293L94 338L0 305Z',
      plume:'M0 311L56 310L42 331L63 363L97 333Q195 204 277 265L310 310L241 335L211 374L179 438L133 452L5 477Z',
      heel:'M183 422L205 387L250 347L316 344L260 435L219 476L234 543L147 550L150 502Z',
      fore:'M475 463L499 426L532 452L564 495L633 523L633 572L513 556L491 502Z',
      claw:'M271 435L307 444L363 461L392 497L434 543L469 619L282 619L252 462Z',
      body:'M166 410L183 307L205 244L291 194L425 198L503 268L534 384L517 448L489 466L395 481L299 438L240 439L208 430Z',
      puff:'M240 348L349 310L400 391L366 438L322 460L267 448L308 402L255 421L290 379L238 387Z',
      bow:'M276 152L358 146L387 202L414 242L375 282L383 310L310 331L276 304L295 266L264 239L296 248Z',
      tie:'M225 351L289 312L319 309L300 340L274 369Z',
      tassel:'M440 450L462 446L490 498L448 504Z',
      bell:'M409 528L421 462L425 440L443 444L463 531Z',
      head:'M399 137L464 187L518 136L573 197L606 139L622 300L632 367L550 387L467 398L415 406L392 375L426 359L377 351L411 320L373 302L399 284L388 247L418 252L399 202Z',
      beard:'M382 348L434 367L500 358L508 404L489 466L458 456L442 455L407 464L373 458L388 413L356 441Z'
    },
    back(draw,t,run,cast){
      for(const [name,x,y,amp,delay,angle,dx,dy,scale] of fans){
        const sway=(amp+cast*.075)*sin(t+delay)+.034*sin(2*t+delay*1.5);
        // Independent origins avoid turning the fan as a single wheel.
        draw(name,x,y,sway+angle,dx,dy,scale);
      }
    },
    front(draw,t,run,cast){
      draw('puff',321,375,.08*sin(t*2));
      draw('bow',333,256,.05*sin(t*2-.9));
      draw('tie',303,313,.23*sin(t*2-1.26));
      draw('head',450,319,-.28*cast+.064*sin(t*2),7*cos(t-.2),3*sin(t*2+.2));
      draw('beard',446,400,.042*sin(2*t-.8));
      draw('bell',429,450,.28*sin(2*t-1.42));
      draw('tassel',455,450,.24*sin(t*2-.55));
    }
  };
  const titan={
    rise:14,rock:.055,duty:.63,lift:69,offsets:[.07,.52,.57,.02],
    cuts:{
      rear:'M252 420L305 376L364 398L358 452L383 493L258 491Z',
      claw:'M52 300L141 324L177 305L240 366L247 452L248 478L301 506L352 579L343 619L72 619L82 556L50 536L62 517L43 469L17 400L44 412Z',
      fore:'M363 362L430 320L471 343L523 355L551 432L603 466L603 556L424 539L384 481L374 425Z',
      body:'M3 395L0 213L15 121L50 32L147 26L215 68L215 119L260 163L374 128L464 211L457 334L405 382L332 404L284 416L211 378L146 342L103 356Z',
      flank:'M3 390L0 244L32 135L103 123L127 170L114 263L86 317L67 318Z',
      crest:'M171 0L400 0L459 109L373 182L313 165L301 208L252 177L176 137Z',
      shoulder:'M89 237L196 167L243 134L305 217L316 305L280 333L230 318L159 286L109 305Z',
      head:'M311 153L415 0L532 39L604 111L604 279L512 283L460 257L404 281L364 275L399 231L371 213L387 235L323 182Z',
      jaw:'M394 276L441 255L460 242L492 239L520 309L564 286L571 347L548 391L514 350L477 339L463 316Z'
    },
    back(draw,t){draw('flank',117,259,.095*cos(t))},
    belly(c,draw,t,cast){
      const fire=c.createRadialGradient(512,263,3,512,263,62);
      fire.addColorStop(0,'#fffbd1');fire.addColorStop(.42,'#ffbd13');fire.addColorStop(.72,'#ec4703');fire.addColorStop(1,'#661411');
      c.fillStyle=fire;
      c.beginPath();c.ellipse(504,265,48,54+15*cast,.14,0,PI*2);c.fill();
    },
    front(draw,t,run,cast){
      draw('crest',312,163,.079*sin(t-.54));
      draw('shoulder',158,263,.124*sin(t-.27));
      draw('jaw',456,246,.1*sin(t*2-.8)+.23*cast,3*cos(t),14*cast);
      draw('head',387,212,.078*sin(t*2)-cast*.18,7*sin(t),6*cos(t*2));
    }
  };
  for(const [key,stride,rig] of [['wolf',54,wolf],['king',92,king],['fox',86,fox],['titan',74,titan]]){
    Motion.register(key,{stride,draw:(c,r,p)=>quad(c,r,p,rig)});
  }
})();
