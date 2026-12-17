// Tower defense simulation. All world distances are in map pixels, times in seconds.
(() => {
  'use strict';

  // Reuse the samples on a restart, but never share the active path between maps.
  const routes = new WeakMap();
  function curve(a, b, c, d, t) {
    return b + 0.5 * t * (c - a + t * (2*a - 5*b + 4*c - d + t * (3*(b-c) + d-a)));
  }
  function sampleRoute(points) {
    if (routes.has(points)) return routes.get(points);
    // Arc length keeps movement uniform even through tight Catmull–Rom bends.
    const path = [{ x: points[0][0], y: points[0][1], at: 0 }];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i-1] || points[i], b = points[i];
      const c = points[i+1], d = points[i+2] || c;
      for (let j = 1; j <= 20; j++) {
        const prev = path[path.length - 1];
        const x = curve(a[0],b[0],c[0],d[0],j / 20);
        const y = curve(a[1],b[1],c[1],d[1],j / 20);
        const delta = Math.hypot(x - prev.x, y - prev.y);
        if (delta > 0) path.push({ x, y, at: prev.at + delta, dx:(x-prev.x)/delta, dy:(y-prev.y)/delta });
      }
    }
    routes.set(points, path);
    return path;
  }

  function pointAt(path, distance, out = {}) {
    let lo = 0, hi = path.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (path[mid].at < distance) lo = mid;
      else hi = mid;
    }
    const a = path[lo], b = path[hi], span = b.at - a.at;
    const offset = Math.max(0, Math.min(distance - a.at, span));
    out.dx = (b.x - a.x) / span;
    out.dy = (b.y - a.y) / span;
    out.x = a.x + out.dx * offset;
    out.y = a.y + out.dy * offset;
    return out;
  }

  const towers = {
    arrow: {name:'风弩塔', cost:80, desc:'高速单体攻击', range:210, damage:19, interval:0.43, special:'处决 · 对生命低于 30% 的敌人增伤 40%'},
    fire:  {name:'炎爆塔', cost:120, desc:'火球范围爆炸', range:205, damage:48, interval:1.32, special:'熔岩领域 · 爆炸留下持续灼烧的火池'},
    ice:   {name:'寒霜塔', cost:100, desc:'群体减速 30–40%', range:195, damage:16, interval:0.96, special:'极寒爆发 · 每第 4 击冻结周围敌人'},
    bolt:  {name:'雷鸣塔', cost:150, desc:'闪电连锁弹射', range:220, damage:35, interval:0.92, special:'雷霆过载 · 双倍破盾，击碎护盾引发电爆'}
  };
  const skills = {
    meteor: {name:'陨星坠落', desc:'召唤陨石，重创范围内的敌人', radius:165, cooldown:24},
    freeze: {name:'极寒冰封', desc:'冻结普通敌人 3.5 秒，首领 2 秒', radius:182, cooldown:18}
  };
  const types = {
    slime:  {name:'暗影软泥', desc:'结群涌来，用炎爆清场', speed:86, gold:3, damage:1, hp:1},
    bat:    {name:'夜翼蝠', desc:'飞行迅捷，所有塔均可命中', speed:153, gold:3, damage:1, hp:.65},
    golem:  {name:'熔岩巨像', desc:'抵消每次伤害的前 8 点，至少承受 1 点', speed:65, gold:6, damage:2, hp:2.1},
    wolf:   {name:'疾风魔狼', desc:'半血后冲刺，后场减速拦截', speed:123, gold:4, damage:1, hp:.88},
    beetle: {name:'晶盾甲虫', desc:'携带额外护盾，三星雷鸣可过载破盾', speed:81, gold:5, damage:2, hp:1.18},
    split:  {name:'分裂魔体', desc:'阵亡后分裂为三只小魔体', speed:82, gold:4, damage:2, hp:1.16},
    mini:   {name:'小魔体', desc:'从魔体中分裂或由翼龙投放', speed:119, gold:1, damage:1, hp:.26},
    priest: {name:'幽魂祭司', desc:'每 3 秒治疗周围的非首领同伴', speed:77, gold:6, damage:2, hp:1.26},
    worm:   {name:'掘地蠕虫', desc:'钻地躲避攻击，在路程 56% 处出现', speed:89, gold:5, damage:1, hp:.83},
    wyvern: {name:'虚空翼龙', desc:'飞至路线 52% 处空投三只小魔体', speed:115, gold:6, damage:2, hp:1.68},
    chest:  {name:'黄金宝箱怪', desc:'击杀获得 42 金，逃脱不扣生命', speed:148, gold:42, damage:0, hp:1.9},
    boss:   {name:'深渊统领', desc:'半血召唤护卫，突破防线扣 6 生命', speed:53, gold:36, damage:6}
  };
  const perks = {
    blaze:{name:'地狱烈焰', desc:'三星炎爆塔的熔岩领域持续时间翻倍', icon:'fire'},
    chain:{name:'无限连锁', desc:'雷鸣塔每次攻击额外弹射 2 个目标', icon:'bolt'},
    shatter:{name:'碎冰之力', desc:'所有攻击对冰冻敌人额外造成 45% 伤害', icon:'ice'},
    volley:{name:'狂风骤雨', desc:'风弩塔每第 5 击三连射，造成 3 倍伤害', icon:'arrow'},
    fortune:{name:'黄金时代', desc:'接下来 3 波击杀赏金增加 25%', icon:'coins'},
    haste:{name:'天灾降临', desc:'两种法术的冷却时间缩短 25%', icon:'meteor'},
    repair:{name:'水晶复苏', desc:'立即恢复 5 点生命，并获得 60 金', icon:'heart', instant:true},
    attune:{name:'星核共鸣', desc:'消耗 500 金，所有塔直接伤害永久提高 12%，可叠加', icon:'bolt'},
    grant:{name:'星界援军', desc:'立即获得 140 金，可直接用于布防', icon:'coins', instant:true}
  };
  const campaigns = {
    realm:{length:20, pace:1, boss:'遗迹守护者', sprite:'guardian', desc:'碎甲时召唤石像护卫，狂暴时再次召唤', pack:'sgbss', elite:'gwks'},
    frost:{length:22, pace:1, boss:'极寒狼王', sprite:'king', desc:'唤来魔狼，最后 30% 生命进入高速冲刺', pack:'bbwbb', elite:'wbbwuw'},
    ember:{length:24, pace:1.51, boss:'熔岩巨兽', sprite:'titan', desc:'碎甲后凝聚熔岩护盾，狂暴时召唤甲虫', pack:'gsgs', elite:'gkkg'},
    bloom:{length:26, pace:1.12, boss:'九尾妖王', sprite:'fox', desc:'变身时召唤分裂魔体与幽魂祭司', pack:'ssssbs', elite:'psdhss'}
  };
  const codes = {s:'slime', b:'bat', g:'golem', w:'wolf', k:'beetle', d:'split', h:'priest',
    u:'worm', p:'wyvern', c:'chest', B:'boss'};
  // Two map-specific flocks, '*' and '+', let the same lesson play out differently.
  // A pause between packs gives players time to react to the next silhouette.
  const formations = [
    [1.00,'sssss sssss'], [.89,'ssbbs bbbss *'], [.83,'gsss wwws *'],
    [.75,'ksssb * sbbwk'], [.83,'gsbss * B bbsw'],
    [.36,'sssssssssss * sssssssssssss'], [.72,'gksds * dssgss'],
    [.65,'bswws uuss * wwksb'], [.55,'bbsssc * sssccss'],
    [.67,'gkssb hsgks B * gwws'],
    [.64,'gppsb * kwwsus sbusb'], [.62,'gsdhs * wppw + sgsss'],
    [.32,'ssssssdsssss * sssbssssss * ssssdssss'],
    [.60,'gkwksw * hpwkb + gssu'], [.63,'ggwsh + B * pkusw'],
    [.57,'uubwks * pssbpp + sbwws'], [.52,'gsshgk * ddsbds + wkggs'],
    [.52,'wwsbcbs * sssdkhs + cbsuw'],
    [.51,'gphksu * wdpsgs + uuwskps'],
    [.60,'ggksdh + B * wkpwsu'],
    [.50,'kwuwbw * dpswhp + ggwuhs'],
    [.48,'ggshdk * pkwubs + kdgdus'],
    [.42,'dsssdssss * sskhssdss + gsswusw'],
    [.46,'upwhku * kggdww + kpwsuhs'],
    [.46,'ggwkhu * pdkswd + uhgukpw']
  ];
  const finale = [.60,'gksww * hgb B + swwks'];
  const baseHealth = [64,104,145,185,208,215,267,295,310,354,393,418,420,470,505,540,576,601,640,668,700,735,762,790,820,850];
  const lengthFor = map => (campaigns[map.id] || campaigns.realm).length;
  function planWave(cfg, wave) {
    const extra = wave - cfg.length;
    const final = extra===0 || (extra>0 && extra%5===0);
    let [spacing, pattern] = final ? finale : formations[extra>0 ? 15+(extra-1)%4 : wave-1];
    if (!final && extra<0 && extra>-3) pattern=pattern.replace('B','k');
    if(wave===1 && cfg.sprite!=='guardian') pattern={king:'sss bb sss bb',titan:'sssg sssss',fox:'ssssss ssssss'}[cfg.sprite];
    if(extra>0) {
      spacing=Math.max(.32,spacing*.95);
      pattern+=' +';
    }
    const queue = [];
    let time = 0;
    for (const code of pattern.replaceAll('*',cfg.pack).replaceAll('+',cfg.elite)) {
      if(code===' ') time+=.78;
      else {
        queue.push({ time, type:codes[code] });
        time+=spacing;
      }
    }
    const growth = extra>0 ? 1.037**extra : 1;
    const hp = baseHealth[Math.min(wave,cfg.length)-1]*growth;
    const health = {};
    for(const [key, def] of Object.entries(types)) health[key] = Math.round(hp*(def.hp || 1));
    health.boss = final ? Math.round(({guardian:7400,king:7600,titan:10700,fox:11900}[cfg.sprite])*growth)
      : ({5:1800,10:3290,15:5200,20:6880}[wave] || 7200);
    // The late burrowers should emerge even when the entrance is fully upgraded.
    if(wave>=12)health.worm=Math.round(hp*(wave<16?1.12:1.52));
    return {queue,health,final};
  }
  const preview = plan => plan.queue.map(e=>e.type);
  const campaignPlans = Object.fromEntries(Object.entries(campaigns).map(([id,cfg]) =>
    [id,Array.from({length:cfg.length},(_,i)=>planWave(cfg,i+1))]));
  function makeTower(type,level=1) {
    const base=towers[type], cost=base.cost, finalCost=Math.round(cost*1.8);
    return {
      type,level,range:base.range+14*(level-1),
      damage:Math.round(base.damage*[0,1,1.85,3.25][level]),
      interval:+(base.interval*(1-.065*(level-1))).toFixed(3),
      upgradeCost:level===1?cost:level===2?finalCost:0,
      sellValue:Math.floor(.8*(cost+(level>=2?cost:0)+(level===3?finalCost:0))),
      cooldown:0,shots:0
    };
  }
  function dist2(a,b) { return (a.x-b.x)**2+(a.y-b.y)**2; }
  const STEP=1/120;
  const bounty = wave => 32 + Math.min(18,Math.floor(wave/2)) + (wave<=4?5:0);
  const visible = e => e.hp>0 && !e.burrow;
  const available = e => visible(e) && e.hp+e.shield>e.reserved;
  class Game {
    static bossFor(map){
      const {sprite,boss,desc,pace}=campaigns[map.id];
      return {sprite,name:boss,desc,pace};
    }
    constructor(map=globalThis.MAPS[0],emit=()=>{},random=Math.random) {
      this.map=Array.isArray(map)?{...globalThis.MAPS[0],pads:map}:map;
      this._path=sampleRoute(this.map.path);
      this.pathLength=this._path.at(-1).at;
      const config=this._config=campaigns[this.map.id]||campaigns.realm;
      this._plans=(campaignPlans[this.map.id]||campaignPlans.realm).slice();
      this.campaignLength=config.length;
      this.bossSprite=config.sprite;
      this.bossName=config.boss;
      this.bossDesc=config.desc;
      this.waves=this._plans.map(preview);
      this.pads=this.map.pads.map(({x,y,type})=>({x,y,tower:type?makeTower(type):null}));
      this.recommendations=this.pads.length;
      this.layoutVersion=0;
      this.emit=emit;
      this.random=random;
      this.phase='ready';
      this.wave=1;
      this.gold=280;
      this.hp=20;
      this.kills=0;
      this.time=0;
      this.spawned=0;
      this.enemies=[];
      this.zones=[];
      this.cooldowns={meteor:0,freeze:0};
      this.perks=[];
      this.choices=[];
      this.attunements=0;
      this.focus=null;
      this.endless=false;
      this.combo=this.bestCombo=0;
      this._comboTime=0;
      this._fortuneEnd=0;
      this._fraction=0;
      this._pending=[];
      this._id=0;
      this._buffer=0;
      this._overlap=0;
      this._checkpoint=null;
      this.retried=false;
    }
    pointAt(distance,out) { return pointAt(this._path,distance,out); }
    get total(){return this._plans[this.wave-1].queue.length}
    get canBuild(){return this.phase==='ready'||this.phase==='battle'}
    get stars(){return this.hp>=18?3:this.hp>=10?2:this.hp>0?1:0}
    get canRetry(){return this.phase==='lost'&&!this.endless&&!this.retried&&!!this._checkpoint}
    get retryWave(){return this._checkpoint?.wave}
    get rushGold(){
      if(this.phase!=='battle'||this.spawned!==this.total||this._overlap||!this.enemies.length||
          this.waves[this.wave-1].includes('boss'))return 0;
      const last=Math.min(...this.enemies.map(e=>e.distance));
      return Math.min(40,5+Math.floor(35*(1-last/this.pathLength)));
    }
    _begin(){
      this.phase='battle';
      this._elapsed=0;
      this._buffer=0;
      this.spawned=0;
    }
    start(){
      if(this.phase!=='ready')return false;
      if(!this.retried&&!this.endless){
        // A rush is one continuous fight. Retrying rolls back the entire chain,
        // including all gold earned since the last manual start.
        this._checkpoint={
          wave:this.wave,hp:this.hp,gold:this.gold,kills:this.kills,time:this.time,
          combo:this.combo,bestCombo:this.bestCombo,_comboTime:this._comboTime,_id:this._id,
          cooldowns:{...this.cooldowns},perks:this.perks.slice(),
          _fortuneEnd:this._fortuneEnd,_fraction:this._fraction,
          pads:this.pads.map(p=>({...p,tower:p.tower?{...p.tower}:null}))
        };
      }
      this._begin();
      this.emit({type:'start',wave:this.wave});
      this._spawn();
      return true;
    }
    retry(){
      if(!this.canRetry)return false;
      Object.assign(this,this._checkpoint);
      this._layoutChanged();
      this._checkpoint=null;
      this.retried=true;
      this.focus=null;
      this.enemies.length=this.zones.length=this._pending.length=0;
      this._overlap=this._buffer=this.spawned=0;
      this.phase='ready';
      return true;
    }
    rush(){
      const gold=this.rushGold;
      if(!gold)return false;
      const bonus=bounty(this.wave);
      this.gold+=gold+bonus;
      this._overlap=this.wave;
      this._advance();
      this._begin();
      this.emit({type:'rush',wave:this.wave,gold,bonus});
      this._spawn();
      return true;
    }
    _advance(){
      this.wave++;
      this.spawned=0;
      if(this.endless) while(this._plans.length<this.wave+1){
        const next=planWave(this._config,this._plans.length+1);
        this._plans.push(next);
        this.waves.push(preview(next));
      }
    }
    continueEndless(){
      if(this.phase!=='won'||this.endless)return false;
      this.endless=true;
      this._advance();
      this.phase='ready';
      return true;
    }
    _draft(){
      const pool=Object.keys(perks).filter(id=>id!=='attune'&&!this.perks.includes(id)&&(id!=='repair'||this.hp<20));
      // Give surplus income a use after the last tower has reached three stars.
      this.choices=this.endless&&this.gold>=500?['attune']:[];
      if(pool.length+this.choices.length<3&&!pool.includes('repair'))pool.push('repair');
      while(this.choices.length<3 && pool.length){
        this.choices.push(pool.splice(Math.floor(this.random()*pool.length),1)[0]);
      }
      this.phase='choice';
      this.emit({type:'choice',choices:this.choices});
    }
    choose(id){
      if(this.phase!=='choice'||!this.choices.includes(id))return false;
      if(id==='attune'){
        this.gold-=500;
        this.attunements++;
        if(!this.perks.includes(id))this.perks.push(id);
      }
      else if(id==='repair'){this.hp=Math.min(20,this.hp+5);this.gold+=60}
      else if(id==='grant')this.gold+=140;
      else{
        this.perks.push(id);
        if(id==='fortune')this._fortuneEnd=this.wave+2;
        if(id==='haste')for(const key in this.cooldowns)this.cooldowns[key]*=.75;
      }
      this.choices=[];
      this.phase='ready';
      return true;
    }
    skillCooldown(key){return skills[key].cooldown*(this.perks.includes('haste')?.75:1)}
    // Empty suggested pads reserve no space. The road uses the same sampled
    // spline as enemy movement, including the sharp bends of the caldera.
    placement(x,y,ignore=-1){
      const result=reason=>({x,y,valid:!reason,reason});
      if(!Number.isFinite(x)||!Number.isFinite(y)||x<80||x>1506||y<194||y>766)
        return result('请往场地内侧移动');
      for(const point of [this.map.portal,this.map.core]){
        if(point&&(point[0]-x)**2+(point[1]-y)**2<136**2)return result('请避开传送门和水晶');
      }
      for(let i=0;i<this.pads.length;i++){
        const p=this.pads[i];
        if(i!==ignore&&p.tower&&((p.x-x)/138)**2+((p.y-y)/128)**2<1)
          return result('与已有防御塔太近');
      }
      for(let i=1;i<this._path.length;i++){
        const a=this._path[i-1],b=this._path[i];
        if(x<Math.min(a.x,b.x)-73||x>Math.max(a.x,b.x)+73||
           y<Math.min(a.y,b.y)-73||y>Math.max(a.y,b.y)+73)continue;
        const t=Math.max(0,Math.min(b.at-a.at,(x-a.x)*b.dx+(y-a.y)*b.dy));
        if((a.x+b.dx*t-x)**2+(a.y+b.dy*t-y)**2<73**2)return result('道路上不能建塔');
      }
      return result('');
    }
    padVisible(index){
      const p=this.pads[index];
      return !!p && (!!p.tower || (index<this.recommendations&&!p.blocked));
    }
    _layoutChanged(){
      this.layoutVersion++;
      for(let i=0;i<this.recommendations;i++){
        const p=this.pads[i];
        p.blocked=!p.tower && !this.placement(p.x,p.y).valid;
      }
    }
    _slot(x,y){
      const i=this.pads.findIndex(p=>p.x===x&&p.y===y);
      if(i!==-1)return i;
      // Retain stable indices for projectile animation and keyboard focus.
      const free=this.pads.findIndex((p,j)=>j>=this.recommendations&&!p.tower);
      const index=free===-1?this.pads.length:free;
      this.pads[index]={x,y,tower:null};
      return index;
    }
    buildAt(x,y,type){
      if(!this.canBuild||!Object.hasOwn(towers,type)||this.gold<towers[type].cost||
          !this.placement(x,y).valid)return false;
      return this.build(this._slot(x,y),type);
    }
    move(index,x,y){
      const source=this.pads[index];
      if(this.phase!=='ready'||!source?.tower||!this.placement(x,y,index).valid)return false;
      const tower=source.tower;
      source.tower=null;
      const dest=this._slot(x,y);
      this.pads[dest].tower=tower;
      this._layoutChanged();
      this.emit({type:'move',from:index,index:dest,x,y,tower});
      return true;
    }
    focusEnemy(enemy){
      if(this.phase!=='battle'||!this.enemies.includes(enemy)||!visible(enemy))return false;
      this.focus=this.focus===enemy?null:enemy;
      return true;
    }
    build(index,type){
      const pad=this.pads[index];
      if(!this.canBuild||!pad||pad.tower||!Object.hasOwn(towers,type)||this.gold<towers[type].cost||
          !this.placement(pad.x,pad.y).valid)return false;
      this.gold-=towers[type].cost;
      pad.tower=makeTower(type);
      this._layoutChanged();
      this.emit({type:'build',index,...pad});
      return true;
    }
    upgrade(index){
      const pad=this.pads[index],tower=pad?.tower;
      if(!this.canBuild||!tower||tower.level>=3||this.gold<tower.upgradeCost)return false;
      this.gold-=tower.upgradeCost;
      const next=makeTower(tower.type,tower.level+1);
      next.cooldown=tower.cooldown*next.interval/tower.interval;
      pad.tower=next;
      this.emit({type:'upgrade',index,...pad});
      return true;
    }
    sell(index){
      const pad=this.pads[index];
      if(!this.canBuild||!pad?.tower)return false;
      const tower=pad.tower;
      this.gold+=tower.sellValue;
      pad.tower=null;
      this._layoutChanged();
      this.emit({type:'sell',index,x:pad.x,y:pad.y,tower});
      return true;
    }
    cast(skill,x,y){
      if(this.phase!=='battle'||!Object.hasOwn(skills,skill)||this.cooldowns[skill]>0||
        !Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1586||y<0||y>992)return false;
      const {radius}=skills[skill];
      this.cooldowns[skill]=this.skillCooldown(skill);
      const duration=skill==='meteor'?.45:0;
      this.emit({type:'cast',skill,x,y,radius,duration});
      const spell={skill,x,y,radius,due:this.time+duration,wave:this.wave};
      if(duration)this._pending.push(spell);
      else this._resolveSkill(spell);
      return true;
    }
    _resolveSkill({skill,x,y,radius,wave}){
      this.emit({type:'skillImpact',skill,x,y,radius});
      for(const e of this.enemies.slice()){
        if(!visible(e)||dist2(e,{x,y})>radius**2)continue;
        if(skill==='freeze')e.freeze=e.type==='boss'?2:3.5;
        else this._damage(e,350+wave*45);
      }
    }

    _spawn(){
      const plan=this._plans[this.wave-1];
      while(this.spawned<plan.queue.length && plan.queue[this.spawned].time<=this._elapsed){
        this._create(plan.queue[this.spawned++].type,this.wave);
      }
    }
    _create(type,wave,distance=0,scale=1,airborne=0){
      const plan=this._plans[wave-1],def=types[type],final=type==='boss'&&plan.final;
      const hp=Math.round(plan.health[type]*scale);
      const shield=type==='beetle'?Math.round(hp*.63):0;
      const enemy={
        id:++this._id,type,wave,name:final?this.bossName:def.name,sprite:final?this.bossSprite:type,
        hp,maxHp:hp,shield,maxShield:shield,speed:def.speed*this._config.pace,distance,airborne,
        stage:1,final,freeze:0,slow:0,chill:0,hit:0,reserved:0,healTimer:3,burrow:false,sprint:false,
        ...this.pointAt(distance)
      };
      this.enemies.push(enemy);
      this.emit({type:'spawn',enemy,child:distance>0});
      return enemy;
    }
    _children(enemy,group,scale=1,fall=0){
      group.forEach((type,i)=>{
        // Spawn behind the parent. A split at the last bend is still defendable.
        this._create(type,enemy.wave,Math.max(0,enemy.distance-12-28*i),scale,fall);
      });
    }
    _bossPhase(enemy){
      const ratio=enemy.hp/enemy.maxHp;
      if(!enemy.final){
        if(ratio<=.5 && enemy.stage===1){
          enemy.stage=2;
          this._children(enemy,['bat','bat','bat'],.75);
          this.emit({type:'summon',enemy});
          this.emit({type:'phase',enemy});
        }
        return;
      }
      while(enemy.stage<3 && ratio<=(enemy.stage===1?.6:.3)){
        enemy.stage++;
        const rage=enemy.stage===3;
        enemy.speed=types.boss.speed*this._config.pace*(rage?(enemy.sprite==='king'?1.54:1.33):1.12);
        enemy.sprint=rage;
        let guards;
        if(enemy.sprite==='guardian')guards=rage?['golem','golem']:['golem'];
        else if(enemy.sprite==='king')guards=rage?['wolf','wolf','wolf']:['wolf','wolf'];
        else if(enemy.sprite==='fox')guards=rage?['priest','split']:['split','split'];
        else if(rage)guards=['beetle','beetle'];
        else enemy.shield=enemy.maxShield=Math.round(enemy.maxHp*.07);
        if(guards){
          this._children(enemy,guards,.54);
          this.emit({type:'summon',enemy});
        }
        this.emit({type:'phase',enemy});
      }
    }
    _damage(enemy,amount,overload=false){
      if(!visible(enemy))return;
      if(enemy.freeze>0&&this.perks.includes('shatter'))amount=Math.round(amount*1.45);
      if(enemy.type==='golem')amount=Math.max(1,amount-8);
      let absorbed=0,broken=false;
      if(enemy.shield>0){
        const factor=overload?2:1;
        absorbed=Math.min(enemy.shield,amount*factor);
        enemy.shield-=absorbed;
        amount-=Math.ceil(absorbed/factor);
        broken=enemy.shield===0;
        if(broken)this.emit({type:'shatter',enemy});
      }
      const damage=Math.min(amount,enemy.hp);
      enemy.hp-=damage;
      enemy.hit=.12;
      this.emit({type:'hit',enemy,damage:damage+absorbed});
      if(enemy.hp===0)this._kill(enemy);
      else if(enemy.type==='boss')this._bossPhase(enemy);
      else if(enemy.type==='wolf'&&!enemy.sprint&&enemy.hp<=enemy.maxHp*.5){
        enemy.sprint=true;
        enemy.speed*=1.68;
      }
      if(broken&&overload){
        this.emit({type:'overload',x:enemy.x,y:enemy.y});
        for(const e of this.enemies.slice()){
          if(visible(e)&&dist2(e,enemy)<=102**2)this._damage(e,85);
        }
      }
    }
    _kill(enemy){
      let gold=types[enemy.type].gold;
      if(enemy.wave<=this._fortuneEnd){
        this._fraction+=gold*.25;
        gold+=Math.floor(this._fraction);
        this._fraction%=1;
      }
      this.gold+=gold;
      this.kills++;
      this.combo++;
      this.bestCombo=Math.max(this.bestCombo,this.combo);
      this._comboTime=4;
      if([10,30,50,100].includes(this.combo))this.emit({type:'combo',count:this.combo});
      this.emit({type:'kill',enemy,gold});
      if(enemy.type==='split'){
        this.emit({type:'split',enemy});
        this._children(enemy,['mini','mini','mini']);
      }
    }

    _fire(pad,index){
      const {tower,x,y}=pad;
      const {type,level,range,damage,interval}=tower;
      let primary=null;
      for(const e of this.enemies){
        if(!available(e)||dist2(pad,e)>range**2)continue;
        if(e===this.focus){primary=e;break}
        if(!primary||e.distance>primary.distance)primary=e;
      }
      if(!primary)return;
      tower.cooldown=interval;
      tower.shots++;
      const burst=type==='arrow'&&this.perks.includes('volley')&&tower.shots%5===0;
      const nova=type==='ice'&&level===3&&tower.shots%4===0;
      const targets=[primary];
      if(type==='bolt'){
        const count=2+level+(this.perks.includes('chain')?2:0);
        while(targets.length<count){
          let nearest=null,best=170**2;
          for(const e of this.enemies){
            if(!available(e)||targets.includes(e))continue;
            const d=dist2(targets.at(-1),e);
            if(d<best){nearest=e;best=d}
          }
          if(!nearest)break;
          targets.push(nearest);
        }
      }
      const speed={arrow:1000,fire:680,ice:825}[type];
      const duration=type==='bolt'?.05:Math.max(.085,Math.sqrt(dist2(primary,pad))/speed);
      // Snapshot the volley: upgrading or selling a tower never changes a projectile in flight.
      const hits=targets.map((enemy,i)=>{
        const amount=Math.round(damage*(1+.12*this.attunements)*.78**i)*(burst?3:1);
        enemy.reserved+=amount;
        return {enemy,amount};
      });
      this._pending.push({tower:type,level,hits,due:this.time+duration,nova});
      this.emit({
        type:'shot',index,tower:type,level,x,y,duration,burst,
        targets:targets.map(e=>{
          const dt=Math.max(0,duration-e.freeze);
          const travel=dt-Math.min(dt,Math.max(0,e.slow-e.freeze))*e.chill;
          const point=this.pointAt(e.distance+e.speed*travel);
          return {id:e.id,type:e.type,x:point.x,y:point.y};
        })
      });
    }
    _impact({tower,level,hits,nova}){
      const radius=tower==='fire'?99+level*6:tower==='ice'?76+level*6:0;
      for(const {enemy,amount} of hits){
        enemy.reserved-=amount;
        const {x,y}=enemy;
        this.emit({type:'impact',tower,level,x,y,radius,targetType:enemy.type});
        if(!radius){
          const execute=tower==='arrow'&&level===3&&enemy.hp<enemy.maxHp*.3&&visible(enemy);
          if(execute)this.emit({type:'execute',enemy});
          this._damage(enemy,execute?Math.round(amount*1.4):amount,tower==='bolt'&&level===3);
          continue;
        }
        if(tower==='fire'&&level===3){
          const duration=this.perks.includes('blaze')?3.2:1.6;
          this.zones.push({x,y,radius:88,life:duration,duration,tick:.4});
        }
        if(nova)this.emit({type:'nova',x,y});
        for(const target of this.enemies.slice()){
          const d=dist2(target,enemy);
          if(!visible(target)||d>radius**2)continue;
          if(tower==='ice'){
            const boss=target.type==='boss';
            const chill=(.25+.05*level)*(boss?.5:1);
            target.chill=target.slow>0?Math.max(chill,target.chill):chill;
            target.slow=1.25+.2*level;
            if(nova)target.freeze=Math.max(target.freeze,boss?.24:.65);
          }
          const outer=tower==='fire'&&d>(radius*.61)**2;
          this._damage(target,outer?Math.round(amount*.55):amount);
        }
      }
    }
    _zones(){
      for(let i=this.zones.length-1;i>=0;i--){
        const zone=this.zones[i];
        zone.life-=STEP;
        zone.tick-=STEP;
        if(zone.tick<1e-8){
          zone.tick+=.4;
          for(const e of this.enemies.slice()){
            if(visible(e)&&dist2(e,zone)<=zone.radius**2)this._damage(e,9);
          }
        }
        if(zone.life<1e-8)this.zones.splice(i,1);
      }
    }

    _move(e){
      const speed=e.freeze>0?0:e.burrow?2.1:e.slow>0?1-e.chill:1;
      e.distance+=speed*e.speed*STEP;
      e.hit=Math.max(0,e.hit-STEP);
      e.slow=Math.max(0,e.slow-STEP);
      e.freeze=Math.max(0,e.freeze-STEP);
      e.airborne=Math.max(0,e.airborne-STEP);
      this.pointAt(e.distance,e);
      if(e.distance>=this.pathLength){
        const damage=e.final?20:types[e.type].damage;
        this.hp=Math.max(0,this.hp-damage);
        e.hp=0;
        this.emit({type:damage?'leak':'escape',enemy:e,damage});
        if(!this.hp){
          this.phase='lost';
          this.emit({type:'lost',wave:this.wave});
        }
        return;
      }
      if(e.type==='worm'){
        const tunnel=e.distance>=this.pathLength*.085&&e.distance<this.pathLength*.56;
        if(e.burrow!==tunnel){
          e.burrow=tunnel;
          this.emit({type:tunnel?'dive':'rise',enemy:e});
        }
      }else if(e.type==='wyvern'&&!e.dropped&&e.distance>=this.pathLength*.52){
        e.dropped=true;
        this.emit({type:'drop',enemy:e});
        this._children(e,['mini','mini','mini'],1,.45);
      }else if(e.type==='priest'&&!e.freeze){
        e.healTimer-=STEP;
        if(e.healTimer<=0){
          e.healTimer=3;
          const targets=this.enemies.filter(other=>other!==e&&visible(other)&&other.type!=='boss'&&
            other.hp<other.maxHp&&dist2(e,other)<165**2);
          for(const other of targets)other.hp=Math.min(other.maxHp,other.hp+Math.round(other.maxHp*.14));
          if(targets.length)this.emit({type:'heal',enemy:e,targets});
        }
      }
    }
    _clear(){
      const wave=this.wave,gold=bounty(wave);
      this.gold+=gold;
      this._pending.length=0;
      this.zones.length=0;
      for(const pad of this.pads)if(pad.tower)pad.tower.cooldown=0;
      if(!this.endless&&wave===this.campaignLength){
        this.phase='won';
        this.emit({type:'won',wave});
        return;
      }
      this._advance();
      this.phase='ready';
      this.emit({type:'clear',wave,gold});
      if(this.waves[wave-1].includes('boss'))this._draft();
    }
    _tick(){
      this.time+=STEP;
      this._elapsed+=STEP;
      this.cooldowns.meteor=Math.max(0,this.cooldowns.meteor-STEP);
      this.cooldowns.freeze=Math.max(0,this.cooldowns.freeze-STEP);
      this._comboTime-=STEP;
      if(this._comboTime<=0)this.combo=0;
      this._spawn();
      for(let i=this.enemies.length-1;i>=0;i--){
        this._move(this.enemies[i]);
        if(this.phase==='lost')return;
      }
      for(let i=this._pending.length-1;i>=0;i--){
        const event=this._pending[i];
        if(event.due>this.time)continue;
        this._pending.splice(i,1);
        if(event.skill)this._resolveSkill(event);
        else this._impact(event);
      }
      this._zones();
      if(this.focus&&!this.focus.hp)this.focus=null;
      for(let i=this.enemies.length-1;i>=0;i--){
        if(!this.enemies[i].hp)this.enemies.splice(i,1);
      }
      if(this._overlap&&!this.enemies.some(e=>e.wave===this._overlap)){
        this.emit({type:'settled',wave:this._overlap});
        this._overlap=0;
      }
      if(this._fortuneEnd && this.wave>=this._fortuneEnd && !this._overlap &&
          (this.wave>this._fortuneEnd||this.spawned===this.total&&!this.enemies.length)){
        this.perks=this.perks.filter(key=>key!=='fortune');
        this._fortuneEnd=0;
        this._fraction=0;
      }
      for(let i=0;i<this.pads.length;i++){
        const pad=this.pads[i];
        if(!pad.tower)continue;
        pad.tower.cooldown=Math.max(0,pad.tower.cooldown-STEP);
        if(!pad.tower.cooldown)this._fire(pad,i);
      }
      if(this.spawned===this.total&&!this.enemies.length)this._clear();
    }
    update(dt){
      if(this.phase!=='battle'||!Number.isFinite(dt)||dt<=0)return;
      this._buffer+=dt;
      while(this._buffer+1e-10>=STEP&&this.phase==='battle'){
        this._buffer-=STEP;
        this._tick();
      }
    }
  }
  Object.assign(Game,{towers,types,skills,perks,lengthFor,towerStats:makeTower,waves:campaignPlans.realm.map(preview)});
  globalThis.Game=Game;
})();
