// Joint animation is evaluated in the original atlas cell's coordinates. Parts
// are cut once at full resolution; neither GPU readback nor network access is
// required, so the exact same animation works when opened from a local file.
(() => {
  'use strict';
  const TAU=2*Math.PI;
  const rigs=new Map(), textures=new Map();
  const cues=new WeakMap();
  const accelerations=new WeakMap();
  const wrap=u=>u-Math.floor(u);
  let sources;
  function register(key,rig){
    if(rigs.has(key))throw Error('Duplicate motion: '+key);
    rigs.set(key,rig);
  }
  function texture(key){
    if(textures.has(key))return textures.get(key);
    const {img,rect}=sources[key];
    const [sx,sy,w,h]=rect;
    const pieces=new Map();
    function part(name,outline,rule='nonzero'){
      if(pieces.has(name))return pieces.get(name);
      // A Bezier curve is contained in the convex hull of its control points.
      // Tight bounds avoid holding full-size canvases for every foot and claw.
      let left=0,top=0,right=w,bottom=h;
      if(typeof outline==='string' && /^[MLQCZ\d\s.,+\-]+$/.test(outline)){
        const xy=outline.match(/-?\d*\.?\d+/g)?.map(Number);
        if(xy?.length&&xy.length%2===0){
          const xs=xy.filter((_,i)=>i%2===0),ys=xy.filter((_,i)=>i%2);
          left=Math.max(0,Math.floor(Math.min(...xs))-2);
          right=Math.min(w,Math.ceil(Math.max(...xs))+2);
          top=Math.max(0,Math.floor(Math.min(...ys))-2);
          bottom=Math.min(h,Math.ceil(Math.max(...ys))+2);
        }
      }
      const layer=document.createElement('canvas');
      layer.width=right-left;layer.height=bottom-top;
      const g=layer.getContext('2d');
      g.translate(-left,-top);
      if(outline)g.clip(new Path2D(outline),rule);
      g.drawImage(img,sx,sy,w,h,0,0,w,h);
      const piece={draw(c,transform){
        if(transform){
          const {x=0,y=0,dx=0,dy=0,angle=0,sx=1,sy=1}=transform;
          c.save();
          c.translate(x+dx,y+dy);
          if(angle)c.rotate(angle);
          if(sx!==1||sy!==1)c.scale(sx,sy);
          c.drawImage(layer,left-x,top-y);
          c.restore();
        }else c.drawImage(layer,left,top);
      }};
      pieces.set(name,piece);
      return piece;
    }
    const resource={w,h,part,img,rect};
    textures.set(key,resource);
    return resource;
  }
  // Exact opposition to body travel while planted. During the swing, a smooth
  // return has the same derivative at both contacts to avoid a sliding foot.
  function ground(offset=0,duty=.56,lift=60){
    const u=wrap(this.u+offset);
    const contact=u<duty;
    const swing=contact?0:(u-duty)/(1-duty);
    const height=lift*Math.sin(Math.PI*swing)**2;
    const shift=this.stride*(duty*.5-u+swing*swing*(3-2*swing));
    return {u,contact,lift:height,dx:shift*this.dirX,dy:shift*this.dirY-height};
  }
  function cue(e,kind){
    if(!e)return;
    cues.set(e,{kind,start:e.distance,span:Math.max(1,e.speed*(kind==='phase'?.74:kind==='rise'?.36:.6))});
  }
  function pose(key,e,height,ratio=1,reduced=false){
    const rig=rigs.get(key),r=texture(key);
    const direction=e.dx<-.25?-1:1;
    const distance=e.distance??0;
    const stride=rig.stride*(e.sprint?1.2:1);
    let anchor=accelerations.get(e);
    if((anchor?.stride??rig.stride)!==stride){
      const start=anchor?anchor.step+(distance-anchor.distance)/anchor.stride:distance/rig.stride;
      anchor={distance,step:start,stride};
      accelerations.set(e,anchor);
    }
    const step=(anchor?anchor.step+(distance-anchor.distance)/stride:distance/stride)+(e.id||0)*.381966;
    const u=reduced?.16:wrap(step);
    const action=cues.get(e),cast=action&&!reduced?Math.max(0,1-(distance-action.start)/action.span):0;
    const p={
      key,u,phase:TAU*u,step,distance,stage:e.stage||1,hit:e.freeze>0||reduced?0:Math.min(1,(e.hit||0)/.12),cast,action:action?.kind,
      sprint:!!e.sprint,slow:e.slow>0,frozen:e.freeze>0,reduced,direction,
      stride:stride*r.h/height,period:stride,dirX:(e.dx??1)*direction*ratio,dirY:(e.dy??0)/ratio,ground
    };
    p.hover=rig.hover?.(p)||0;
    return p;
  }
  function draw(c,key,p){
    c.save();
    rigs.get(key).draw(c,texture(key),p);
    c.restore();
  }
  globalThis.Motion={register,init(sprites){sources=sprites;textures.clear()},pose,draw,cue,texture,
    has:key=>rigs.has(key),keys:()=>Array.from(rigs.keys())};
})();
