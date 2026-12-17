(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const maps=globalThis.MAPS;
  const keys=Object.keys(Game.towers);
  const skills=['meteor','freeze'];
  const auras={arrow:'#31ce7aab',fire:'#f365239c',ice:'#35c7ffae',bolt:'#974bffce',meteor:'#ff762a94',freeze:'#38caffad'};
  const enemyOrder=['boss','chest','wyvern','worm','priest','beetle','wolf','split','golem','bat','slime','mini'];
  const ui={selected:-1,hover:-1,build:null,skill:null,pointer:null,preview:null,placement:null,moving:-1};
  const sound=new Soundscape();
  const field=$('#world'),info=$('#info'),hint=$('#hint'),float=$('#float');
  let game,renderer,modal='',speed=1,noticeTimer,drag=null,previousFocus=null,infoKey='';
  let lastTime=0,tipTimer,comboTimer;
  let previewWave=0,intelTab='wave',intelOrigin='';
  let slowRemaining=0,pendingDialog='';
  let mapOrigin='',pendingMap,started=false;
  let demonstration=null, inspectSlot=-1;
  const roster=[...enemyOrder].reverse().concat(CreatureStage.lords.map(m=>m.sprite));
  let actor=null,actorKey='',actorOrigin='',bookScroll=0,actorPaused=false,actorSpeed=1;
  const recordKey=map=>'starwatch-campaign-v2-'+map.id;
  const records=maps.map(map=>{
    try{
      const record=JSON.parse(localStorage.getItem(recordKey(map)));
      if(['cleared','hp','stars','endless'].every(k=>Number.isInteger(record?.[k]) && record[k]>=0))return record;
    }catch{}
    return {cleared:0,hp:0,stars:0,endless:0};
  });
  function saveRecord(cleared) {
    const best=records[maps.indexOf(game.map)];
    if(game.endless){
      if(cleared<=best.endless)return;
      best.endless=cleared;
    }else{
      if(best.cleared>cleared || best.cleared===cleared && best.hp>=game.hp)return;
      Object.assign(best,{cleared,hp:game.hp,stars:cleared===game.campaignLength?game.stars:0});
    }
    try{localStorage.setItem(recordKey(game.map),JSON.stringify(best))}catch{}
  }
  const cards={},spells={};
  const price=n=>'<span class="price">'+n+'</span>';
  const label=(el,value)=>{if(el.textContent!==String(value))el.textContent=value};
  const pause=()=>!!modal;
  const canPlay=()=>game && !pause() && !pendingDialog && game.canBuild;

  function createHUD(){
    keys.forEach((key,i)=>{
      const tower=Game.towers[key];
      const btn=document.createElement('button');
      cards[key]=btn;
      btn.className='card';
      btn.style.setProperty('--aura',auras[key]);
      btn.setAttribute('aria-label',tower.name+'，'+tower.cost+' 金币，'+tower.desc);
      btn.innerHTML='<kbd>'+(i+1)+'</kbd><span class="card-art" data-sprite="'+key+'"></span><strong>'+tower.name+'</strong>'+price(tower.cost);
      $('#deck').append(btn);
      pickable(btn,key,false);
    });
    skills.forEach((key,i)=>{
      const def=Game.skills[key];
      const btn=document.createElement('button');
      spells[key]=btn;
      btn.className='skill';
      btn.style.setProperty('--aura',auras[key]);
      btn.setAttribute('aria-label',def.name+'，'+def.desc);
      btn.innerHTML='<span class="orb"><span data-sprite="'+key+'"></span><span class="cooldown" hidden></span></span><kbd>'+['Q','E'][i]+'</kbd><strong>'+def.name+'</strong>';
      $('#skills').append(btn);
      pickable(btn,key,true);
    });
  }
  function placeButtons(){
    $('#places').replaceChildren();
    game.pads.forEach(({x,y},i)=>{
      const btn=document.createElement('button');
      btn.dataset.index=i;btn.style.left=x/15.86+'%';btn.style.top=y/9.92+'%';
      $('#places').append(btn);
      btn.addEventListener('focus',()=>{if(btn.matches(':focus-visible'))ui.hover=i});
      btn.addEventListener('blur',()=>ui.hover=-1);
    });
  }
  function drawTrack(){
    const {endless,campaignLength,waves}=game;
    $('#track').innerHTML=endless?'<i></i>'.repeat(5):waves.map(w=>w.includes('boss')?'<i class="chief"></i>':'<i></i>').join('');
    label($('.wave > span'),endless?'无尽':'波次');
    label($('.limit'),endless?'∞':campaignLength);
    previewWave=0;
  }
  const finalBoss=wave=>wave>=game.campaignLength;
  const portrait=(key,wave)=>key==='boss'&&finalBoss(wave)?game.bossSprite:key;
  const enemyName=(key,wave)=>key==='boss'&&finalBoss(wave)?game.bossName:Game.types[key].name;
  function paintIcons(root){
    root.querySelectorAll('[data-icon]').forEach(el=>Renderer.icon(el,el.dataset.icon));
  }
  function updateIntel(fighting){
    const wave=fighting&&game.waves[game.wave]?game.wave+1:game.wave;
    const el=$('#intel'),name=wave===game.wave?'本波':'下波';
    if(wave===previewWave && el.firstElementChild.textContent===name)return;
    previewWave=wave;
    const enemies=enemyOrder.filter(key=>game.waves[wave-1].includes(key));
    label(el.firstElementChild,name);
    el.querySelector('.portraits').innerHTML=enemies.slice(0,3).map(key=>'<i data-icon="'+portrait(key,wave)+'"></i>').join('');
    el.title='查看'+name+'敌人，'+enemies.map(key=>enemyName(key,wave)).join('、');
    el.setAttribute('aria-label',el.title);
    el.classList.toggle('danger',enemies.includes('boss'));
    paintIcons(el);
  }
  function pickable(btn,key,magic) {
    let skipClick=false;
    const data=magic?Game.skills[key]:Game.towers[key];
    const activate=()=>magic?pickSkill(key):pickTower(key);
    btn.addEventListener('pointerenter',event=>{
      if(event.pointerType==='touch' || drag || !canPlay())return;
      if(!magic)ui.preview=key;
      clearTimeout(tipTimer);
      tipTimer=setTimeout(()=>{
        const extra=magic?'冷却 '+game.skillCooldown(key)+' 秒':'伤害 '+data.damage+'　射程 '+data.range+'　间隔 '+data.interval+' 秒';
        showTip(btn,'<b>'+data.name+'</b> · '+data.desc+'<small>'+extra+'</small>');
      },320);
    });
    btn.addEventListener('pointerleave',hideTip);
    btn.addEventListener('pointerdown',e=>{
      if(e.button!==0 || !canPlay())return;
      skipClick=false;
      drag={key,magic,x:e.clientX,y:e.clientY,id:e.pointerId,dragging:false,btn};
    });
    btn.addEventListener('click',()=>{
      if(!skipClick)activate();
      skipClick=false;
    });
    btn.addEventListener('lostpointercapture',()=>{if(drag?.btn===btn)drag=null});
    btn.addEventListener('dragstart',e=>e.preventDefault());
    btn.cancelNextClick=()=>{skipClick=true};
  }
  function toggleSound(){
    sound.setEnabled(!sound.enabled);
    $('#sound').classList.toggle('muted',!sound.enabled);
    $('#sound').setAttribute('aria-label',sound.enabled?'关闭声音':'开启声音');
    $('#sound').setAttribute('aria-pressed',sound.enabled);
    try{localStorage.setItem('starwatch-mute',sound.enabled?'0':'1')}catch{}
    sound.play('click');
  }
  function changeSpeed(){
    speed=speed===1?2:speed===2?3:1;
    $('#speed strong').textContent=speed+'×';
    $('#speed').classList.toggle('fast',speed>1);
    sound.play('click');
  }
  function start(){
    if(!canPlay())return;
    if(game.phase==='battle'){
      if(game.rushGold){clearSelection();game.rush();updateHUD()}
      return;
    }
    if(game.phase!=='ready')return;
    clearSelection();
    game.start();
    updateHUD();
  }
  function notice(message,ms=1550){
    clearTimeout(noticeTimer);
    const n=$('#notice');
    n.innerHTML=message;n.hidden=false;
    noticeTimer=setTimeout(()=>n.hidden=true,ms);
  }
  function hideTip(){clearTimeout(tipTimer);ui.preview=null;float.hidden=true}
  function showTip(el,html){
    if(pause()||drag?.dragging)return;
    const rect=el.getBoundingClientRect();
    float.innerHTML=html;float.hidden=false;
    float.style.left=Math.min(innerWidth-float.offsetWidth/2-8,Math.max(float.offsetWidth/2+8,rect.left+rect.width/2))+'px';
    float.style.top=rect.top-float.offsetHeight-14+'px';
  }
  function tell(msg){
    sound.play('error');notice(msg,1450);
  }
  function clearSelection(){
    ui.selected=-1;ui.build=ui.skill=null;
    ui.placement=null;ui.moving=-1;
    field.classList.remove('placing');
    hint.classList.remove('blocked');
    info.hidden=true;infoKey='';hint.hidden=true;
    field.classList.remove('targeting');
    $('#deck').classList.remove('choosing');
    $$('.chosen').forEach(el=>el.classList.remove('chosen'));
    hideTip();
  }
  function hintText(text){
    $('#hint span').textContent=text;hint.hidden=false;
  }
  function pickTower(key,force=false){
    if(!canPlay())return;
    hideTip();
    const cost=Game.towers[key].cost;
    if(game.gold<cost){tell('还差 '+(cost-game.gold)+' 金币');return}
    if(!force && ui.placement && !ui.placement.type){
      const {x,y}=ui.placement;
      if(game.buildAt(x,y,key)){clearSelection();updateHUD()}
      else tell('此处无法建造');
      return;
    }
    if(!force && ui.selected!==-1 && !game.pads[ui.selected].tower){
      game.build(ui.selected,key);clearSelection();updateHUD();return;
    }
    const same=ui.build===key;
    clearSelection();
    if(same&&!force)return;
    ui.build=key;cards[key].classList.add('chosen');
    field.classList.add('placing');
    planSite(null);
    sound.play('select');
  }
  function pickSkill(key,force=false){
    if(!canPlay())return;
    hideTip();
    if(game.phase!=='battle'){tell('战斗开始后可释放法术');return}
    if(game.cooldowns[key]>0){tell('法术冷却中，还需 '+Math.ceil(game.cooldowns[key])+' 秒');return}
    const same=ui.skill===key;
    clearSelection();
    if(same&&!force)return;
    ui.skill=key;spells[key].classList.add('chosen');
    field.classList.add('targeting');
    hintText(Game.skills[key].name+' · 点击战场选择落点');
    sound.play('select');
  }
  function atPoint(x,y){
    const rect=field.getBoundingClientRect();
    const p={x:(x-rect.left)/rect.width*1586,y:(y-rect.top)/rect.height*992};
    return p.x>=0 && p.x<=1586 && p.y>=0 && p.y<=992?p:null;
  }
  function whichPad(p) {
    if(!p)return -1;
    return game.pads.findIndex(({x,y,tower},i)=>{
      if(!game.padVisible(i))return false;
      const height=tower?92:60;
      return ((p.x-x)/75)**2+((p.y-y+(tower?44:0))/height)**2<=1;
    });
  }
  function siteAt(p){
    const x=Math.round(p.x),y=Math.round(p.y);
    const exact=game.placement(x,y,ui.moving);
    // A small magnetic centre keeps the suggested '+' targets easy to use.
    // Everywhere else the footprint follows the pointer, without a build grid.
    for(let i=0;i<game.recommendations;i++){
      const pad=game.pads[i];
      if(pad.tower||(pad.x-x)**2+(pad.y-y)**2>26**2)continue;
      const snap=game.placement(pad.x,pad.y,ui.moving);
      if(snap.valid)return snap;
    }
    // Assist near the edge of a narrow road shoulder, especially on touch screens.
    // Never jump across a road, snap out of an occupied spot or alter legal coordinates.
    if(exact.reason==='道路上不能建塔'&&(ui.build||ui.moving>=0)){
      for(const step of [8,16,24])for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){
        const near=game.placement(x+dx*step,y+dy*step,ui.moving);
        if(near.valid)return near;
      }
    }
    return exact;
  }
  function planSite(p){
    const moving=ui.moving, tower=game.pads[moving]?.tower;
    const type=tower?.type||ui.build;
    if(!type)return;
    const spot=p?siteAt(p):null;
    const def=Game.towers[type];
    ui.placement=spot&&{...spot,type,level:tower?.level||1,range:tower?.range||def.range,moving};
    hint.classList.toggle('blocked',!!spot&&!spot.valid);
    const action=moving>=0?'移至空地':'自由建造';
    const tip=spot?.reason||(!spot?'在道路两侧选址':'亮线为覆盖路段');
    label($('#hint span'),action+' · '+def.name+'　'+tip);
    hint.hidden=false;
  }
  function dropAt(p){
    if(!canPlay()||!p)return;
    planSite(p);
    const site=ui.placement;
    if(!site?.valid){sound.play('error');return}
    const {x,y}=site;
    const ok=ui.moving>=0?game.move(ui.moving,x,y):game.buildAt(x,y,ui.build);
    if(ok){clearSelection();ui.hover=-1;updateHUD()}
    else tell('暂时无法放置');
  }
  function beginMove(index){
    if(game.phase!=='ready'||!game.pads[index]?.tower)return;
    clearSelection();
    ui.moving=index;
    field.classList.add('placing');
    planSite(null);
    sound.play('select');
  }
  function onField(index,p){
    if(!canPlay())return;
    if(ui.skill && p){
      if(game.cast(ui.skill,p.x,p.y))clearSelection();
      return;
    }
    if(ui.build||ui.moving>=0){dropAt(p);return}
    if(p && !ui.build && index<0 && game.phase==='battle'){
      const enemy=Renderer.enemyAt(game.enemies,p);
      if(enemy && game.focusEnemy(enemy)){
        clearSelection();
        sound.play('select');
        notice(game.focus?'优先集火 · '+enemy.name:'已取消集火',900);
        return;
      }
    }
    if(index<0){
      const selecting=ui.selected>=0||ui.placement;
      clearSelection();
      if(p&&!selecting){
        const spot=siteAt(p);
        if(!spot.valid)return;
        ui.placement=spot;
        sound.play('select');
        hintText('已选空地 · 选择下方防御塔建造');
        $('#deck').classList.add('choosing');
      }
      return;
    }
    const pad=game.pads[index];
    const toggle=ui.selected===index;
    clearSelection();
    if(toggle)return;
    ui.selected=index;sound.play('select');
    if(pad.tower)showInfo();
    else{
      hintText('选择下方防御塔建造');
      $('#deck').classList.add('choosing');
    }
  }
  function showInfo(){
    const pad=game.pads[ui.selected],tower=pad.tower;
    const {type,damage,level,range,upgradeCost,sellValue,interval}=tower;
    const def=Game.towers[type];
    const next=level<3?Game.towerStats(type,level+1):null;
    const nextKey=[ui.selected,level].join('-');
    if(infoKey===nextKey){
      $('#upgrade').classList.toggle('poor',game.gold<upgradeCost);
      return;
    }
    infoKey=nextKey;
    const delta=n=>next?'<em> → '+n+'</em>':'';
    const power=n=>Math.round(n*(1+.12*game.attunements));
    const form=n=>'<div class="form"><span data-tier="'+n+'"></span><strong>'+n+' 级 · '+TowerFX.names[type][n-1]+'</strong></div>';
    info.style.setProperty('--aura',auras[type]);
    info.innerHTML='<button class="close" aria-label="关闭">×</button><h3>'+def.name+' <span>'+def.desc+'</span></h3>'+
      '<div class="tower-actions"><button id="try" aria-haspopup="dialog">试射对比</button>'+
      (game.phase==='ready'?'<button id="move" title="准备时可直接拖动防御塔" aria-label="移动防御塔">移动</button>':'')+'</div>'+
      '<div class="comparison">'+form(level)+(next?'<span class="evolve">➜</span>'+form(level+1):'')+'</div>'+
      '<div class="attrs">伤害 <b>'+power(damage)+'</b>'+delta(next&&power(next.damage))+'　射程 <b>'+range+'</b>'+delta(next?.range)+'</div>'+
      '<p>攻击间隔 '+interval.toFixed(2)+delta(next?.interval.toFixed(2))+' 秒</p>'+
      '<p class="special'+(level===3?' unlocked':'')+'"><b>★★★</b> '+def.special+'</p>'+
      '<div class="options"><button id="upgrade" class="secondary up'+(game.gold<upgradeCost?' poor':'')+'" '+(!next?'disabled':'')+'>'+(next?'升级 '+price(upgradeCost):'已满级')+'</button>'+
      '<button id="sell" class="secondary">出售 '+price(sellValue)+'</button></div>';
    info.querySelectorAll('[data-tier]').forEach(el=>Renderer.icon(el,type,Number(el.dataset.tier)));
    info.hidden=false;
    repositionInfo();
  }
  function repositionInfo(){
    if(info.hidden)return;
    const pad=game.pads[ui.selected],map=field.getBoundingClientRect();
    const x=map.left+pad.x*map.width/1586,y=map.top+(pad.y-45)*map.height/992;
    const w=info.offsetWidth,h=info.offsetHeight;
    const gap=map.width*.082;
    const left=x<innerWidth/2?x+gap:x-w-gap;
    const floor=$('#deck').getBoundingClientRect().top;
    info.style.left=Math.max(6,Math.min(innerWidth-w-6,left))+'px';
    const narrow=Math.max(x,innerWidth-x)<w+gap;
    const top=narrow?(y+h+gap*1.6<floor?y+gap*1.6:y-h-gap*1.6):y-h*.5;
    info.style.top=Math.max(6,Math.min(floor-h-6,top))+'px';
  }
  function upgrade(){
    const tower=game.pads[ui.selected]?.tower;
    if(!tower || tower.level>=3)return;
    if(game.upgrade(ui.selected)){showInfo();updateHUD()}
    else tell('升级还差 '+(tower.upgradeCost-game.gold)+' 金币');
  }
  function showCombo(count){
    const el=$('#combo');
    label(el.firstElementChild,count);
    label(el.lastElementChild,count>=100?'连杀 · 无双':'连杀');
    el.className=count>=100?'legend':count>=50?'blaze':count>=30?'streak':'';
    el.hidden=false;
    for(const node of [el,$('#stage')]){
      node.classList.remove('flash');
      if(node===el||count>=30){void node.offsetWidth;node.classList.add('flash')}
    }
    clearTimeout(comboTimer);
    comboTimer=setTimeout(()=>{el.hidden=true;$('#stage').classList.remove('flash')},1800);
    sound.play('combo',count);
  }
  function lockField(locked){
    for(const el of [field,$('#hud'),$('#tools')])el.inert=locked;
  }
  function finishAfterEffects(dialog){
    if(!slowRemaining){showResult(dialog);return}
    lockField(true);
    pendingDialog=dialog;
    $('#notice').hidden=true;
  }
  function showResult(dialog){
    pendingDialog='';
    if(dialog!=='choice')sound.play(dialog==='won'?'victory':'defeat');
    openModal(dialog);
  }
  function gameEvent(e){
    renderer.effect(e);
    if(['build','sell','upgrade','start','move'].includes(e.type))started=true;
    switch(e.type){
      case 'shot': sound.play(e.tower,e.level);break;
      case 'upgrade': sound.play('upgrade',e.tower.level);break;
      case 'impact': sound.play('hit');break;
      case 'cast':sound.play(e.skill);break;
      case 'shatter':sound.play('shatter');break;
      case 'combo':showCombo(e.count);break;
      case 'leak':
        if(e.enemy.type==='boss')sound.setIntensity(0);
        if(e.enemy.type==='chest')break;
        $('#hurt').classList.remove('hurt');
        void $('#hurt').offsetWidth;
        $('#hurt').classList.add('hurt');sound.play('leak');break;
      case 'spawn':
        if(e.enemy.type==='boss'){
          sound.setIntensity(1);sound.play('boss');
          notice(e.enemy.name+'现身',1500);
        }
        break;
      case 'phase':
        sound.setIntensity(e.enemy.stage);sound.play('phase',e.enemy.stage);
        notice(e.enemy.name+(!e.enemy.final?' · 召唤护卫':e.enemy.stage===2?' · 破甲变身':' · 狂暴！'),1300);
        break;
      case 'start':
        sound.setBattle(true); sound.play('start');
        notice('第 '+e.wave+' 波'+(e.wave===game.campaignLength?' · 决战':game.waves[e.wave-1].includes('boss')?' · 首领来袭':e.wave===9?' · 点击宝箱怪集火':''),e.wave===9?2700:1250);break;
      case 'rush':
        sound.play('rush');
        notice('提前迎战第 '+e.wave+' 波　额外 '+price('+'+e.gold),1350);
        break;
      case 'settled':saveRecord(e.wave);break;
      case 'clear':
        saveRecord(e.wave);
        clearSelection(); sound.setBattle(false); sound.play('clear');
        notice('第 '+e.wave+' 波守住了　'+price('+'+e.gold),2350);break;
      case 'choice':finishAfterEffects('choice');break;
      case 'won':case 'lost':
        if(e.type==='won')saveRecord(e.wave);
        clearSelection(); sound.setBattle(false);
        finishAfterEffects(e.type);break;
      case 'kill':
        if(e.enemy.type==='boss'){
          sound.setIntensity(0);
          if(e.enemy.final){
            slowRemaining=1.4;
            sound.play('bossFall');
            break;
          }
        }
        sound.play('kill');break;
      case 'move':sound.play('build');break;
      case 'build':case 'sell':sound.play(e.type);break;
    }
  }
  function updateHUD(){
    const fighting=game.phase==='battle';
    const left=game.total-game.spawned+game.enemies.length;
    for(const [el,value] of [[$('#gold'),game.gold],[$('#hp'),game.hp]]){
      if(el.textContent===String(value))continue;
      label(el,value);
      el.classList.remove('pulse');void el.offsetWidth;el.classList.add('pulse');
    }
    label($('#count'),game.wave);
    const current=game.endless?(game.wave-game.campaignLength-1)%5:game.wave-1;
    $$('#track i').forEach((el,i)=>{
      el.classList.toggle('active',i===current && game.phase!=='won');
      el.classList.toggle('filled',i<current || game.phase==='won');
    });
    updateIntel(fighting);
    for(const key of keys) cards[key].classList.toggle('poor',game.gold<Game.towers[key].cost);
    for(const key of skills){
      const cd=game.cooldowns[key],badge=spells[key].querySelector('.cooldown');
      badge.hidden=cd<=0;
      if(cd>0){
        label(badge,Math.ceil(cd));
        badge.style.setProperty('--progress',(cd/game.skillCooldown(key))*100+'%');
      }
    }
    const boss=game.enemies.find(e=>e.type==='boss'&&e.hp>0);
    $('#boss').hidden=!boss;
    if(boss){
      $('#boss i').style.width=100*boss.hp/boss.maxHp+'%';
      $('#boss').classList.toggle('final',boss.final);
      $('#boss').classList.toggle('rage',boss.stage===3);
      label($('#boss strong'),boss.name+(boss.final?' · '+['','Ⅰ','Ⅱ','Ⅲ'][boss.stage]:''));
      label($('#boss b'),Math.ceil(boss.hp)+(boss.shield?' + '+boss.shield+' 盾':''));
    }
    const reward=fighting?game.rushGold:0;
    const remaining='剩余 '+left+' 个敌人';
    $('#start').classList.toggle('battling',fighting);
    $('#start').classList.toggle('rush',reward>0);
    $('#start').disabled=game.phase!=='ready'&&!reward;
    $('#start small').hidden=!reward;
    if(reward)label($('#start small'),remaining);
    label($('#start strong'),reward?'提前开波 +'+reward+' 金':fighting?remaining:game.phase==='won'?'守卫成功':game.wave===1?'开始战斗':'下一波');
    if($('#places').childElementCount!==game.pads.length)placeButtons();
    $$('#places button').forEach((btn,i)=>{
      btn.hidden=!game.padVisible(i);
      if(btn.hidden)return;
      const tower=game.pads[i].tower;
      const name=tower?Game.towers[tower.type].name+' '+tower.level+' 级':'可建造空地';
      const pos=game.pads[i].x+','+game.pads[i].y;
      if(btn.dataset.pos===pos&&btn.getAttribute('aria-label')===name+' '+(i+1))return;
      btn.dataset.pos=pos;
      btn.style.left=game.pads[i].x/15.86+'%';
      btn.setAttribute('aria-label',name+' '+(i+1));
      btn.style.width='9.4%';btn.style.height=tower?'18%':'12%';
      btn.style.top=(game.pads[i].y-(tower?44:0))/9.92+'%';
    });
    if(!info.hidden)showInfo();
  }
  const option=(id,name,accent=false)=>'<button data-do="'+id+'" class="secondary'+(accent?' up':'')+'">'+name+'</button>';
  function mapChoices(){
    const choices=maps.map((map,i)=>{
      const {cleared,hp,stars,endless}=records[i];
      const complete=cleared===Game.lengthFor(map);
      const best=complete?'★'.repeat(Math.min(3,stars))+(endless?' · 无尽 '+endless+' 波':' · '+hp+' 生命'):cleared?'最佳 · 守住 '+cleared+' 波':'';
      const here=map===game.map;
      return '<button class="map-card" data-map="'+map.id+'" '+(here?'aria-current="true"':'')+'>'+
        '<span class="scene"><img alt="" draggable="false">'+(here?'<span class="here">当前地图</span>':'')+
        '<span class="length">'+Game.lengthFor(map)+' 波</span>'+
        '<strong>'+map.name+'</strong>'+(best?'<span class="best'+(complete?' won':'')+'">'+best+'</span>':'')+'</span>'+
        '<span class="map-desc">'+map.desc+'</span></button>';
    });
    return '<div class="map-grid">'+choices.join('')+'</div>';
  }
  function chooseMap(map){
    if(map===game.map && game.canBuild){closeModal();return}
    if(started && game.canBuild){
      pendingMap=map;
      openModal('switch-confirm');
    }else{
      closeModal();
      init(map);
    }
  }
  function leaveMaps(){
    if(mapOrigin)openModal(mapOrigin);
    else closeModal();
  }
  function compare(type) {
    $$('#window [data-test-tower]').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.testTower===type));
    $('#techniques').innerHTML=TowerFX.names[type].map((name,i)=>
      '<span><small>'+(i+1)+' 级</small>'+name+'</span>').join('');
    demonstration.preview(type,(name,level)=>sound.play(name,level));
    demonstration.previewFrame(0);
  }
  function openIntel(tab){
    if(modal!=='preview')intelOrigin=modal;
    intelTab=tab;
    openModal('preview');
  }
  function leaveIntel(){
    if(intelOrigin)openModal(intelOrigin);
    else closeModal();
  }
  function updateScroll(){
    const list=$('#window .entries');
    if(!list)return;
    const prev=$('[data-scroll="-1"]'),next=$('[data-scroll="1"]');
    const overflow=list.scrollHeight-list.clientHeight;
    prev.hidden=next.hidden=overflow<2;
    prev.disabled=list.scrollTop<1;
    next.disabled=list.scrollTop>=overflow-1;
  }
  function perkItem(id,index,pick=false){
    const perk=Game.perks[id];
    const art='<span class="charm" data-icon="'+perk.icon+'"></span>';
    const style=' style="--aura:'+(auras[perk.icon]||'#efbc56b3')+'"';
    const desc=id==='attune'&&!pick?'已共鸣 '+game.attunements+' 次，所有塔直接伤害提高 '+12*game.attunements+'%':perk.desc;
    const words='<span><strong>'+perk.name+'</strong><small>'+desc+'</small></span>';
    if(!pick)return '<div class="entry"'+style+'>'+art+words+'</div>';
    return '<button class="gift" data-choice="'+id+'"'+style+'>'+art+words+
      '<span class="take"><kbd>'+(index+1)+'</kbd>选择</span></button>';
  }
  function bestiary(){
    const tabs=[['wave','本波']];
    if(game.waves[game.wave])tabs.push(['next','下一波']);
    tabs.push(['all','怪物图鉴'],['perks','强化 · '+game.perks.length]);
    const header='<div class="compare-tabs">'+tabs.map(([tab,name])=>
      '<button class="secondary" data-book="'+tab+'" aria-pressed="'+(tab===intelTab)+'">'+name+'</button>').join('')+'</div>';
    if(intelTab==='perks'){
      return header+(game.perks.length
        ?'<div class="entries">'+game.perks.map((id,i)=>perkItem(id,i)).join('')+'</div>'
        :'<p class="empty-book">守住阶段首领波后，可从三项强化中选取一项。</p>');
    }
    const all=intelTab==='all',wave=game.wave+(intelTab==='next'?1:0);
    const enemies=game.waves[wave-1];
    const entry=(key,count)=>{
      const {name,desc,map}=CreatureStage.entry(key);
      return '<button class="entry'+(key==='boss'||map?' leader':'')+'" data-actor="'+key+'" title="查看'+name+'动作">'+
        '<span class="charm" data-icon="'+key+'"></span><span><strong>'+name+(count?'<b>× '+count+'</b>':'')+
        '</strong><small>'+desc+'</small></span><i aria-hidden="true">▶</i></button>';
    };
    let units='';
    if(all){
      for(const key of roster)units+=entry(key);
    }else{
      for(const key of enemyOrder){
        const count=enemies.filter(t=>t===key).length;
        if(count)units+=entry(portrait(key,wave),count);
      }
    }
    let detail='';
    if(!all&&enemies.includes('boss'))detail=finalBoss(wave)?'首领在 60% 和 30% 生命时变身。抵达水晶将扣除 20 点生命。':'首领抵达水晶将扣除 6 点生命。';
    return header+'<div class="entries">'+units+'</div>'+(detail?'<p>'+detail+'</p>':'');
  }
  function renderActor(dt){
    const canvas=$('#creature');
    if(dt)actor.advance(dt*actorSpeed);
    actor.draw(canvas.getContext('2d'),canvas.width,canvas.height);
  }
  function changeActor(direction){
    const index=(roster.indexOf(actorKey)+direction+roster.length)%roster.length;
    actorKey=roster[index];
    const {name,desc}=CreatureStage.entry(actorKey);
    label($('#title'),name);
    label($('#lore'),desc);
    actor=new CreatureStage(actorKey);
    renderActor(0);
  }
  function actorControl(action){
    if(action==='leave-actor'){
      actor=null;
      openModal('preview');
      $('#window .entries').scrollTop=bookScroll;
      updateScroll();
      $('[data-actor="'+actorOrigin+'"]')?.focus({preventScroll:true});
    }else if(action==='slow-actor'){
      actorSpeed=actorSpeed===1?.5:1;
      label($('[data-do="slow-actor"]'),actorSpeed===1?'0.5× 慢放':'1× 原速');
    }else if(action==='pause-actor'){
      actorPaused=!actorPaused;
      label($('[data-do="pause-actor"]'),actorPaused?'播放':'暂停');
    }else changeActor(action==='prev-actor'?-1:1);
  }
  function choosePerk(id){
    if(modal!=='choice'||!game.choices.includes(id))return;
    game.choose(id);
    if(game.phase==='choice')return;
    closeModal();updateHUD();sound.play('perk');
    notice('获得强化 · '+Game.perks[id].name,1700);
  }
  function openModal(key){
    const box=$('#window'),veil=$('#veil');
    if(!modal)previousFocus=document.activeElement;
    if(key==='maps' && modal!=='switch-confirm')mapOrigin=modal;
    modal=key;
    box.classList.toggle('atlas',key==='maps');
    box.classList.toggle('range-demo',key==='demo');
    box.classList.toggle('library',key==='preview');
    box.classList.toggle('viewer',key==='actor');
    box.classList.toggle('gifts',key==='choice');
    box.classList.toggle('result',key==='won'||key==='lost');
    box.classList.toggle('instructions',key==='guide');
    clearSelection();ui.hover=-1;drag=null;$('#notice').hidden=true;
    hideTip();sound.setPaused(true);
    let title,content='',buttons;
    if(key==='choice'){
      title='选择强化';
      content='<p>第 '+(game.wave-1)+' 波已守住 · 选取一项加入本局</p>'+
        '<div class="gifts-row">'+game.choices.map((id,i)=>perkItem(id,i,true)).join('')+'</div>';
      buttons='';
    }else if(key==='demo'){
      title='试射对比';
      content='<div class="compare-tabs">'+keys.map(type=>'<button data-test-tower="'+type+'" class="secondary">'+Game.towers[type].name+'</button>').join('')+
        '</div><div class="targets"><canvas id="volleys" width="1620" height="597"></canvas><div id="techniques"></div></div>';
      buttons=option('resume','返回战场',true);
    }else if(key==='maps'){
      title='选择地图';
      content=mapChoices();
      buttons=option('back',mapOrigin?'返回':'返回战场');
    }else if(key==='switch-confirm'){
      title='切换至'+pendingMap.name+'？';
      content='<p>当前布阵和本局进度会清空，最佳纪录会保留。<br>新地图从第 1 波开始。</p>';
      buttons=option('maps','取消')+option('switch','切换地图',true);
    }else if(key==='pause'){
      title='游戏暂停';
      content='<p><button class="map-link" data-do="maps">'+game.map.name+'  ▾</button>　·　'+(game.endless?'无尽 ':'第 ')+game.wave+' 波</p>'+
        '<p><button class="map-link" data-book="all">怪物图鉴</button>　·　<button class="map-link" data-book="perks">本局强化 '+game.perks.length+' 项</button></p>';
      buttons=option('guide','玩法说明')+option('confirm','重新开始')+option('resume','继续游戏',true);
    }else if(key==='guide'){
      title='守卫手册';
      content='<div class="manual">'+
        '<p><strong>战役</strong>　'+game.map.name+'共 '+game.campaignLength+' 波。点左上角地图名更换战场。点波次或敌人头像查看图鉴、波次和已选强化。</p>'+
        '<p><strong>自由布防</strong>　把塔拖到道路两侧的空地，或点选空地后选塔。加号是推荐位置。准备时可以免费拖动已有的塔，等级保留。点击塔可移动、试射、升级或出售，三星解锁专属能力。</p>'+
        '<p><strong>集火与法术</strong>　点击敌人，射程内的塔会优先攻击它，再点取消。选法术后点击落点。陨星造成范围伤害，冰封定住普通敌人 3.5 秒、首领 2 秒。冷却只在战斗中计时。</p>'+
        '<p><strong>开波与强化</strong>　右下角出现提前开波时，可让两波敌人同场，额外获得金币。4 秒内继续击杀可延续连杀。守住阶段首领波可三选一强化。</p>'+
        '<p><strong>胜利</strong>　最终首领在 60% 和 30% 生命时变身，抵达水晶即失败。通关时剩余 18 点生命得三星，10 点得二星，其余得一星。胜利后可保留布阵进入无尽模式。</p>'+
        '<p>1–4 选塔　U 升级　Q / E 法术　F 倍速　M 声音<br>空格 开战或暂停　Esc 取消选择或暂停</p></div>';
      buttons=option('pause','返回')+option('resume','继续游戏',true);
    }else if(key==='actor'){
      title=CreatureStage.entry(actorKey).name;
      content='<canvas id="creature" width="1080" height="600" aria-labelledby="title"></canvas><p id="lore"></p>';
      buttons=option('prev-actor','上一只')+option('slow-actor','0.5× 慢放')+option('pause-actor',actorPaused?'播放':'暂停')+
        option('next-actor','下一只')+option('leave-actor','返回',true);
    }else if(key==='preview'){
      title=intelTab==='perks'?'本局强化':intelTab==='all'?'怪物图鉴':'第 '+(game.wave+(intelTab==='next'?1:0))+' 波';
      content=bestiary();
      const scroll=(dir,arrow)=>'<button data-scroll="'+dir+'" class="secondary" hidden>'+arrow+'</button>';
      buttons=scroll(-1,'↑ 上翻')+option('leave-intel',intelOrigin?'返回':'返回战场',true)+scroll(1,'↓ 下翻');
    }else if(key==='confirm'){
      title='重新开始？';
      content='<p>当前进度将清空，从第 1 波重新出发。</p>';
      buttons=option('pause','取消')+option('restart','重新开始',true);
    }else{
      const won=key==='won';
      title=won?'守卫成功':game.endless?'无尽挑战结束':'水晶破碎';
      content=(won?'<div class="stars" aria-label="'+game.stars+' 星通关">'+'★'.repeat(game.stars)+'<span>'+'★'.repeat(3-game.stars)+'</span></div>':'')+
        '<p>'+game.map.name+' · '+(won?'守住了全部 '+game.campaignLength+' 波进攻':'第 '+game.wave+' 波防线失守')+'</p>'+
        '<div class="summary"><span>消灭敌人<b>'+game.kills+'</b></span><span>最高连杀<b>'+game.bestCombo+'</b></span><span>水晶生命<b>'+game.hp+' / 20</b></span></div>'+
        (won?'<p>进入无尽将保留布阵、强化与剩余生命</p>':game.canRetry?'<p>每局限一次，回到上次手动开波前，可重新布阵。</p>':'');
      const hasNext=won && maps.indexOf(game.map)<maps.length-1;
      buttons=option('maps','选择地图')+option('restart','再来一局',!won&&!game.canRetry)+(hasNext?option('next','下一张图'):'')+
        (won?option('endless','进入无尽',true):game.canRetry?option('retry','重试第 '+game.retryWave+' 波',true):'');
    }
    box.innerHTML='<div class="crest"></div><h2 id="title">'+title+'</h2>'+content+(buttons?'<div class="options">'+buttons+'</div>':'');
    // @web-only
    const collection=$('#collection');
    if(collection && (key==='pause'||key==='won'||key==='lost'))box.append(collection.content.cloneNode(true));
    // @end-web-only
    paintIcons(box);
    if(key==='maps'){
      box.querySelectorAll('[data-map]').forEach(btn=>{
        btn.querySelector('img').src=Renderer.asset(btn.dataset.map);
      });
    }else if(key==='actor'){
      changeActor(0);
    }else if(key==='demo'){
      demonstration=new Renderer(null,$('#volleys'));
      compare(game.pads[inspectSlot].tower.type);
    }
    veil.hidden=false;
    if(key==='preview'){
      box.querySelector('.entries')?.addEventListener('scroll',updateScroll);
      updateScroll();
    }
    lockField(true);
    const focus=key==='maps'?'[data-do="back"]':key==='switch-confirm'?'[data-do="maps"]':key==='choice'?'[data-choice]':key==='preview'?'[aria-pressed=true]':'button.up';
    box.querySelector(focus)?.focus({preventScroll:true});
  }
  function closeModal(){
    $('#veil').hidden=true;modal='';sound.setPaused(false);lastTime=performance.now();
    lockField(false);
    previousFocus?.focus({preventScroll:true});
    if(demonstration){
      demonstration=null;
      ui.selected=inspectSlot;
      showInfo();
      $('#try').focus({preventScroll:true});
    }
  }
  function init(map=game?.map||maps[0]){
    game=new Game(map,gameEvent);
    clearTimeout(comboTimer);clearTimeout(noticeTimer);
    $('#notice').hidden=true;$('#combo').hidden=true;$('#stage').classList.remove('flash');
    slowRemaining=0;pendingDialog='';
    started=false;
    document.title='星渊守卫 · '+map.name;
    $('#maps span').textContent=map.name;
    $('#maps').setAttribute('aria-label','切换地图，当前为'+map.name);
    $('#stage').style.setProperty('--map-bg','url("'+Renderer.asset(map.id)+'")');
    placeButtons();drawTrack();
    renderer.reset();clearSelection();ui.hover=-1;ui.pointer=null;
    sound.setBattle(false);sound.setIntensity(0);
    speed=1;$('#speed strong').textContent='1×';$('#speed').classList.remove('fast');
    renderer.size(game);updateHUD();
  }
  function wire(){
    let moved=false;
    document.addEventListener('pointerdown',()=>{sound.unlock();moved=false},{capture:true});
    field.addEventListener('pointerdown',e=>{
      if(e.button!==0||!canPlay()||game.phase!=='ready'||ui.build||ui.skill||ui.moving>=0)return;
      const btn=e.target.closest('[data-index]');
      const from=btn?Number(btn.dataset.index):-1;
      if(!game.pads[from]?.tower)return;
      drag={from,x:e.clientX,y:e.clientY,id:e.pointerId,dragging:false,btn:field};
    });
    document.addEventListener('contextmenu',e=>{ e.preventDefault();if(!modal)clearSelection() });
    document.addEventListener('pointermove',e=>{
      if(!canPlay())return;
      const p=atPoint(e.clientX,e.clientY);
      ui.pointer=p;
      if(drag && drag.id===e.pointerId){
        if(!drag.dragging && Math.hypot(drag.x-e.clientX,drag.y-e.clientY)>9){
          drag.dragging=true;
          drag.btn.setPointerCapture(e.pointerId);
          if(drag.from!=null)beginMove(drag.from);
          else if(drag.magic)pickSkill(drag.key,true);
          else pickTower(drag.key,true);
        }
      }
      if(ui.build||ui.moving>=0){
        const under=drag?.dragging?document.elementFromPoint(e.clientX,e.clientY):e.target;
        planSite(field.contains(under)?p:null);
      }
      ui.hover=(drag?.dragging||field.contains(e.target))?whichPad(p):-1;
    });
    document.addEventListener('pointerup',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      if(drag.dragging){
        const p=atPoint(e.clientX,e.clientY),i=whichPad(p);
        moved=drag.from!=null;
        drag.btn.cancelNextClick?.();
        const over=p&&field.contains(document.elementFromPoint(e.clientX,e.clientY));
        if(over&&ui.skill)onField(i,p);
        else if(over&&(ui.build||ui.moving>=0))dropAt(p);
        else clearSelection();
      }
      drag=null;
      if(e.pointerType==='touch'){ui.hover=-1;ui.pointer=null}
    });
    document.addEventListener('pointercancel',()=>{drag=null;clearSelection()});
    document.documentElement.addEventListener('pointerleave',()=>{ui.pointer=null;ui.hover=-1;planSite(null)});
    field.addEventListener('click',e=>{
      if(moved&&e.detail){moved=false;return}
      const btn=e.target.closest('button');
      const p=atPoint(e.clientX,e.clientY);
      const index=btn?Number(btn.dataset.index):whichPad(p);
      onField(index,e.detail===0&&btn?game.pads[index]:p);
    });
    $('#start').addEventListener('click',start);
    $('#sound').addEventListener('click',toggleSound);
    $('#speed').addEventListener('click',changeSpeed);
    $('#pause').addEventListener('click',()=>openModal('pause'));
    $('#maps').addEventListener('click',()=>openModal('maps'));
    $('#banner').addEventListener('click',()=>openIntel('wave'));
    $('#intel').addEventListener('click',()=>openIntel(previewWave===game.wave?'wave':'next'));
    $('#hint button').addEventListener('click',clearSelection);
    info.addEventListener('click',e=>{
      const btn=e.target.closest('button');
      if(!btn)return;
      if(btn.id==='try'){
        inspectSlot=ui.selected;
        openModal('demo');
      }else if(btn.id==='upgrade')upgrade();
      else if(btn.id==='move')beginMove(ui.selected);
      else{
        if(btn.id==='sell')game.sell(ui.selected);
        clearSelection();updateHUD();
      }
    });
    $('#veil').addEventListener('click',e=>{
      const btn=e.target.closest('button');
      if(!btn)return;
      if(btn.dataset.choice){choosePerk(btn.dataset.choice);return}
      sound.play('click');
      if(btn.dataset.scroll){
        const list=$('#window .entries');
        list.scrollTop+=Number(btn.dataset.scroll)*list.clientHeight*.88;
        updateScroll();
        return;
      }
      if(btn.dataset.book){openIntel(btn.dataset.book);return}
      if(btn.dataset.actor){
        actorKey=actorOrigin=btn.dataset.actor;
        actorSpeed=1;actorPaused=renderer.reduced;
        bookScroll=$('#window .entries').scrollTop;
        openModal('actor');
        return;
      }
      if(btn.dataset.testTower){compare(btn.dataset.testTower);return}
      if(btn.dataset.map){
        chooseMap(maps.find(map=>map.id===btn.dataset.map));
        return;
      }
      const action=btn.dataset.do;
      if(modal==='actor'){actorControl(action);return}
      if(action==='restart'){closeModal();init()}
      else if(action==='retry'){
        if(!game.retry())return;
        closeModal();clearSelection();renderer.reset();sound.setBattle(false);sound.setIntensity(0);
        $('#hurt').classList.remove('hurt');$('#combo').hidden=true;
        ui.hover=-1;ui.pointer=null;drawTrack();updateHUD();
        notice('已回到第 '+game.wave+' 波 · 可重新布阵',1800);
      }
      else if(action==='switch'){closeModal();init(pendingMap)}
      else if(action==='back')leaveMaps();
      else if(action==='leave-intel')leaveIntel();
      else if(action==='endless'){
        game.continueEndless();
        closeModal();drawTrack();updateHUD();
        notice('无尽模式 · 从第 '+game.wave+' 波继续',2100);
      }
      else if(action==='next'){closeModal();init(maps[maps.indexOf(game.map)+1])}
      else if(action==='resume')closeModal();
      else openModal(action);
    });
    window.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||pendingDialog)return;
      sound.unlock();
      const k=e.key.toLowerCase();
      if(k==='m'){toggleSound();return}
      if(modal){
        if(k==='tab'){
          const buttons=$$('#window button:not(:disabled):not([hidden])');
          // @web-only
          buttons.push(...$$('#window a[href]'));
          // @end-web-only
          const next=buttons.indexOf(document.activeElement)+(e.shiftKey?-1:1);
          buttons[(next+buttons.length)%buttons.length].focus();e.preventDefault();return;
        }
        if(modal==='maps'||modal==='switch-confirm'){
          if(k==='escape')modal==='maps'?leaveMaps():openModal('maps');
          return;
        }
        if(modal==='choice'){
          if(/^[1-3]$/.test(k))choosePerk(game.choices[Number(k)-1]);
          return;
        }
        if(modal==='actor'){
          const action={escape:'leave-actor',' ':'pause-actor',arrowleft:'prev-actor',arrowright:'next-actor'}[k];
          if(action){e.preventDefault();actorControl(action)}
          return;
        }
        if(!game.canBuild)return;
        if(k==='escape'||k===' '){
          e.preventDefault();
          if(modal==='confirm'||modal==='guide')openModal('pause');
          else if(modal==='preview')leaveIntel();
          else closeModal();
        }
        return;
      }
      if(k===' '){e.preventDefault();if(game.phase==='ready')start();else openModal('pause')}
      else if(k==='escape'){
        if(ui.skill||ui.build||ui.selected>=0||ui.placement||ui.moving>=0)clearSelection();
        else openModal('pause');
      }else if(/^[1-4]$/.test(k))pickTower(keys[Number(k)-1]);
      else if(k==='q'||k==='e')pickSkill(k==='q'?'meteor':'freeze');
      else if(k==='f')changeSpeed();
      else if(k==='u')upgrade();
    });
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden && game.phase==='battle' && !modal)openModal('pause');
    });
    window.addEventListener('resize',()=>{
      renderer.size(game);hideTip();repositionInfo();updateScroll();renderer.frame(game,ui,0);
    });
  }
  let lastHUD=0;
  function frame(now){
    const elapsed=lastTime?Math.max(0,(now-lastTime)*.001):0;
    const delta=Math.min(.075,elapsed);
    lastTime=now;
    if(actor){if(!actorPaused)renderActor(delta)}
    else if(demonstration)demonstration.previewFrame(delta*.76);
    else if(!pause()){
      // The final fall plays for the same duration at any battle speed.
      const slow=slowRemaining>0;
      const dt=slow?Math.min(slowRemaining,elapsed)*.65:game.phase==='battle'?speed*delta:delta;
      game.update(dt);
      if(now-lastHUD>70 || modal){updateHUD();lastHUD=now}
      renderer.frame(game,ui,!slow&&slowRemaining?0:dt);
      if(slow){
        slowRemaining=Math.max(0,slowRemaining-elapsed);
        if(!slowRemaining&&pendingDialog)showResult(pendingDialog);
      }
    }
    requestAnimationFrame(frame);
  }
  async function boot(){
    createHUD();
    await Renderer.load();
    renderer=new Renderer($('#ground'),$('#action'));
    init();wire();
    try{if(localStorage.getItem('starwatch-mute')==='1')toggleSound()}catch{}
    renderer.frame(game,ui,0);
    $('#loading').hidden=true;
    requestAnimationFrame(frame);
  }
  boot().catch(e=>{console.error(e);$('#loading span').textContent='加载失败，请刷新重试'});
})();
