(() => {
  const { Race, Renderer, Sound, FIXED, DRIFT_CHARGE_START, track, clamp, mix, starsFor, eventForCar, RESOLUTIONS, resolutionWidth,
    Career, carsCatalog, paints, chapters } = BSR;
  const { PORT, PORT_APEX, YARD, BLUFF, UPLANDS, OVERLOOK, ramp } = track;
  const $ = id => document.getElementById(id);
  const elements = {};
  for (const id of ['view','loading','loading-status','title','chapters','events','garage','hud','pause','settings','finish','problem','problem-title','problem-detail',
    'count','place','position-label','position-total','clock','progress-value','progress-percent','map-sector','map-view',
    'map-arrow','map-instruction','map-distance','mirror-view','perf','warning','warning-main',
    'warning-sub','speed','nitro-label','nitro-key','nitro-value','nitro-status','resolution-setting',
    'performance-setting','effects-setting','frame-rate-setting','antialias-setting','motion-blur-setting',
    'performance-mode-setting','performance-mode-detail',
    'auto-accelerate-setting','touch-controls-setting','sounds-setting','music-setting','manual-controls','elimination','cut-label','cut-timer',
    'chapter-mode','chapter-title','event-mode','event-chapter','event-title','event-description','event-lock','event-type',
    'garage-mode','garage-car','garage-description','garage-event','garage-event-targets','garage-lock','paint-name',
    'finish-title','finish-time','finish-event','finish-stars','finish-best','finish-stats','finish-perf','finish-car','finish-unlock',
    'finish-continue','finish-continue-label','pause-event']) elements[id] = $(id);
  const menus = ['title','chapters','events','garage','pause','settings','finish'];
  const show = (id, value) => {
    const hidden = !value;
    if (elements[id].hidden !== hidden) elements[id].hidden = hidden;
  };
  const write = (id, value) => {
    if (elements[id].textContent !== value) elements[id].textContent = value;
  };
  const width = (id, fraction) => { elements[id].style.width = `${Math.round(fraction * 1000) / 10}%`; };
  const timeString = (seconds) => {
    const time = Math.round(seconds * 100);
    return `${Math.floor(time / 6000)}:${String(Math.floor(time / 100) % 60).padStart(2,'0')}.${String(time % 100).padStart(2,'0')}`;
  };
  function get(key) {
    try { return localStorage.getItem('bsr-' + key); } catch (_) { return null; }
  }
  function save(key, value) {
    try { localStorage.setItem('bsr-' + key, String(value)); } catch (_) {}
  }
  const career=new Career(get,save);
  const resolutionName = h => `${resolutionWidth(h)}×${h}`;
  function updateProgressMarkers(race) {
    const meter=elements['progress-value'].parentElement;
    for (const marker of meter.querySelectorAll('i')) marker.remove();
    const {course}=race;
    const cuts=race.cars.length-1;
    const fractions=race.event.elimination
      ? Array.from({length:cuts-1},(_,i)=>(i+1)/cuts)
      : course.checkpoints.slice(0,-1).map(station=>station/course.FINISH);
    for (const fraction of fractions) {
      const marker=document.createElement('i');
      marker.style.left=`${100*fraction}%`;
      meter.appendChild(marker);
    }
  }
  const sectors = [[630,'WATERFRONT'],[PORT,'OLD TOWN'],[YARD,'PORT GATE'],
    [BLUFF,'CONTAINER YARD'],[UPLANDS,'BLUFF ROAD'],[OVERLOOK,'UPLANDS'],[Infinity,'OVERLOOK']];
  const mapCanvas = elements['map-view'];
  const mapContext = mapCanvas.getContext('2d');
  const mirrorCanvas = elements['mirror-view'];
  const dash = elements.speed.closest('.dash');
  // Geometry is sampled once, while the map camera only draws a short window of the course.
  const mapStep = 8, mapScale = .72;
  const mapCenterX = mapCanvas.width*.5, mapCenterY = mapCanvas.height*.64;
  const playerMarkerRadius = 19;
  const mapPaths=new WeakMap(), mapBuildings=[];
  function mapPath(course) {
    if (mapPaths.has(course)) return mapPaths.get(course);
    const samples=[], bends=[];
    let bend=null;
    for (let s=course.START;s<=course.END;s+=mapStep) {
      const point=course.at(s);
      samples.push(point);
      const turn=Math.abs(point.k)>=.0021 ? Math.sign(point.k) : 0;
      if (bend && turn!==bend.turn) {
        if (s-bend.start>=mapStep*3) bends.push(bend);
        bend=null;
      }
      if (!bend && turn) bend={start:s,turn};
    }
    const path={samples,bends};
    mapPaths.set(course,path);
    return path;
  }
  const buildingTypes=new Set(['hotel','pavilion','marina','tidehouse','city','dock','warehouse']);
  for (const {type,s,d,w,l,angle=0} of BSR.courseLayout) {
    if (!buildingTypes.has(type)) continue;
    const {x,z,h}=track.at(s,d), cos=Math.cos(h+angle), sin=Math.sin(h+angle);
    const corners=[[-w/2,-l/2],[w/2,-l/2],[w/2,l/2],[-w/2,l/2]].map(([side,along])=>({
      x:x+cos*side+sin*along, z:z-sin*side+cos*along
    }));
    mapBuildings.push({s,corners});
  }
  function navigationCue(course,s,elimination) {
    const {bends}=mapPath(course);
    const {FINISH,lapLength}=course;
    const nextBend=bends.find(b=>b.start>=s-22);
    const toFinish=FINISH-s;
    if(course.branch){
      const offset=course.worldStation(s), toBranch=course.branch.start-offset;
      if(toBranch>=-22&&toBranch<215)return {icon:course.branch.side<0?'↖':'↗',
        label:course.branch.portal?'UNDERPASS SPLIT':'LIGHTHOUSE CUT',distance:toBranch>0?mapDistance(toBranch):'NOW'};
    }
    if (toFinish<=0 && !elimination) return {icon:'⚑',label:'FINISHED',distance:''};
    if(lapLength && s>0 && s<FINISH && !elimination){
      const lapLine=Math.ceil(s/lapLength)*lapLength;
      if(lapLine<FINISH && lapLine-s<120) return {icon:'⚑',label:'LAP LINE',distance:mapDistance(lapLine-s)};
    }
    if (toFinish<340 && (!nextBend || FINISH<nextBend.start)) {
      return {icon:'⚑',label:'FINISH',distance:mapDistance(toFinish)};
    }
    if (nextBend && nextBend.start-s<400) {
      const right=nextBend.turn>0;
      const distance=nextBend.start-s;
      return {icon:right?'↱':'↰',label:right?'RIGHT BEND':'LEFT BEND',
        distance:distance<=12?'NOW':mapDistance(distance)};
    }
    return {icon:'↑',label:'CONTINUE',distance:mapDistance((nextBend?.start??FINISH)-s)};
  }
  function mapDistance(metres) {
    return metres>=1000 ? (metres/1000).toFixed(1)+' KM' : Math.ceil(metres/10)*10+' M';
  }
  function drawNavigation(race,alpha) {
    const ctx=mapContext, w=mapCanvas.width, h=mapCanvas.height;
    const c=race.player, s=mix(c.previousS,c.s,alpha);
    const course=race.course;
    const {FINISH,checkpoints,lapLength,startBarrier}=course;
    const {samples}=mapPath(course);
    const origin=course.at(s,mix(c.previousD,c.d,alpha));
    const sin=Math.sin(origin.h), cos=Math.cos(origin.h);
    const first=Math.max(startBarrier.s,s-130), last=Math.min(course.END,s+515);
    const authoredFirst=course.worldStation(first), authoredLast=course.worldStation(last);
    const lower=Math.min(authoredFirst,authoredLast), upper=Math.max(authoredFirst,authoredLast);
    const project=p => {
      const x=p.x-origin.x,z=p.z-origin.z;
      return [mapCenterX+(x*cos-z*sin)*mapScale,mapCenterY-(x*sin+z*cos)*mapScale];
    };
    const append=(p,move=false) => {
      const dx=p.x-origin.x, dz=p.z-origin.z;
      const x=mapCenterX+(dx*cos-dz*sin)*mapScale;
      const y=mapCenterY-(dx*sin+dz*cos)*mapScale;
      if (move) ctx.moveTo(x,y);
      else ctx.lineTo(x,y);
    };
    const stroke=(color,width) => {
      ctx.strokeStyle=color;
      ctx.lineWidth=width;
      ctx.stroke();
    };
    function route(from,to) {
      ctx.beginPath();
      append(course.at(from),true);
      for (let i=Math.floor((from-course.START)/mapStep)+1;
        course.START+i*mapStep<to;i++) append(samples[i]);
      append(course.at(to));
    }
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle='rgba(25,36,47,.57)';
    ctx.fillRect(0,0,w,h);
    const coastFirst=Math.max(track.START,lower-50), coastLast=course.curvatureAt?coastFirst:Math.min(upper+50,PORT);
    if (coastFirst<coastLast) {
      // The waterfront skirts the left edge of the road before the port.
      ctx.beginPath();
      append(track.at(coastFirst,-26),true);
      for (let i=coastFirst+20;i<coastLast;i+=20) append(track.at(i,-26));
      append(track.at(coastLast,-26));
      for (let i=coastLast;i>coastFirst;i-=20) append(track.at(i,-285));
      append(track.at(coastFirst,-285));
      ctx.closePath();
      ctx.fillStyle='rgba(17,46,67,.63)';
      ctx.fill();
    }
    ctx.beginPath();
    for (const {s:station,corners} of course.curvatureAt?[]:mapBuildings) {
      if (station<lower-25 || station>upper+25) continue;
      corners.forEach((point,i)=>append(point,i===0));
      ctx.closePath();
    }
    ctx.fillStyle='#2d3b49';
    ctx.fill();
    ctx.lineCap='round';
    ctx.lineJoin='round';
    route(first,last);
    stroke('#0e1821',25);
    stroke('#536374',17);
    const guidedEnd=Math.min(last,FINISH);
    if (s<guidedEnd) {
      route(s,guidedEnd);
      stroke('#0d536e',21);
      stroke('#52dcff',12);
    }
    const ramps=course.branch?.portal
      ? [Math.floor(first/lapLength),Math.floor(first/lapLength)+1].map(lap=>({
        start:course.branch.start+lap*lapLength,end:course.branch.end+lap*lapLength,
        center:t=>course.branch.center(t-lap*lapLength)
      }))
      : lapLength
      ? course.ramps.flatMap(ramp=>[course.rampAt(ramp.launch+Math.floor(first/lapLength)*lapLength),
        course.rampAt(ramp.launch+(Math.floor(first/lapLength)+1)*lapLength)])
      : [course.ramp];
    for(const ramp of ramps) {
      const rampStart=Math.max(first,ramp.start), rampEnd=Math.min(last,ramp.end);
      if(rampStart>=rampEnd)continue;
      ctx.beginPath();
      append(course.at(rampStart,ramp.center(rampStart)),true);
      for (let i=rampStart+8;i<rampEnd;i+=8) append(course.at(i,ramp.center(i)));
      append(course.at(rampEnd,ramp.center(rampEnd)));
      ctx.setLineDash([6,7]);
      stroke('#ffac7b',4);
      ctx.setLineDash([]);
    }
    for (const station of checkpoints) {
      if (station<first || station>last) continue;
      const [x,y]=project(course.at(station));
      ctx.fillStyle='#edf9ff';
      if (station===FINISH || lapLength && station%lapLength===0) {
        ctx.fillRect(x-8,y-8,16,16);
        ctx.fillStyle='#19242f';
        ctx.fillRect(x-8,y-8,8,8);
        ctx.fillRect(x,y,8,8);
      } else {
        ctx.beginPath();
        ctx.arc(x,y,5,0,Math.PI*2);
        ctx.fill();
      }
    }
    for (const traffic of race.traffic) {
      const station=mix(traffic.previousS,traffic.s,alpha);
      if (station<first || station>last) continue;
      const [x,y]=project(course.at(station,mix(traffic.previousD,traffic.d,alpha)));
      ctx.fillStyle='#19242f';
      ctx.fillRect(x-5,y-7,10,14);
      ctx.fillStyle='#d3e1e9';
      ctx.fillRect(x-3,y-5,6,10);
    }
    for (const rival of race.cars) {
      if (!rival.id || rival.eliminated) continue;
      const position=mix(rival.previousS,rival.s,alpha);
      const station=lapLength?s+course.stationGap(position,s):position;
      if (station<first || station>last) continue;
      const [x,y]=project(course.at(station,mix(rival.previousD,rival.d,alpha)));
      const dx=x-mapCenterX, dy=y-mapCenterY;
      const distance=Math.hypot(dx,dy);
      // Keep rivals in a close pack visible around the player marker.
      const offset=distance>0 ? Math.max(1,(playerMarkerRadius+7)/distance) : 1;
      ctx.beginPath();
      ctx.arc(mapCenterX+dx*offset,mapCenterY+dy*offset,6,0,Math.PI*2);
      ctx.fillStyle=rival.color;
      ctx.fill();
      stroke('#111c27',3);
    }
    ctx.beginPath();
    ctx.arc(mapCenterX,mapCenterY,playerMarkerRadius,0,Math.PI*2);
    ctx.fillStyle='#123649';
    ctx.fill();
    stroke('#54deff',2.4);
    ctx.beginPath();
    ctx.moveTo(mapCenterX,mapCenterY-14);
    ctx.lineTo(mapCenterX+9,mapCenterY+10);
    ctx.lineTo(mapCenterX,mapCenterY+6);
    ctx.lineTo(mapCenterX-9,mapCenterY+10);
    ctx.closePath();
    ctx.fillStyle='#e8faff';
    ctx.fill();
  }
  const FRAME_WINDOW = 120, INTERVAL_BUCKETS = 2001;
  const metrics = {
    sets:new Map(), last:null,
    reset() { this.sets.clear(); this.last = null; },
    frame(now,key,work) {
      if (this.last !== null) {
        if (!this.sets.has(key)) this.sets.set(key, {
          recent:new Float64Array(FRAME_WINDOW), buckets:new Uint32Array(INTERVAL_BUCKETS),
          frames:0, total:0, slow:0, calls:0, triangles:0
        });
        const stats = this.sets.get(key);
        const elapsed = now - this.last;
        stats.recent[stats.frames%FRAME_WINDOW]=elapsed;
        stats.buckets[Math.min(INTERVAL_BUCKETS-1,Math.max(0,Math.round(elapsed*10)))]++;
        stats.frames++;
        stats.total+=elapsed;
        if (elapsed > 50) stats.slow++;
        stats.calls = Math.max(stats.calls,work.calls);
        stats.triangles = Math.max(stats.triangles,work.triangles);
      }
      this.last = now;
    },
    line(key, rolling) {
      const sample = this.sets.get(key);
      const [fast,h,target,aa,blur,quality,mirrorWidth,mirrorHeight,mirrorRate] = key.split('/').map(Number);
      const heading = `${resolutionName(h)} · ${target} FPS target\nPerformance Mode ${fast?'On':'Off'}`;
      if (!sample || !sample.frames) return `${heading}\nMeasuring…`;
      let fps=1000*sample.frames/sample.total, p95;
      if(rolling) {
        const sorted=sample.recent.slice(0,Math.min(sample.frames,FRAME_WINDOW)).sort();
        fps=1000*sorted.length/sorted.reduce((a,b)=>a+b,0);
        p95=sorted[Math.ceil(sorted.length*.95)-1].toFixed(1);
      } else {
        let remaining=Math.ceil(sample.frames*.95), bin=0;
        while(bin<INTERVAL_BUCKETS-1 && remaining>sample.buckets[bin]) remaining-=sample.buckets[bin++];
        p95=bin===INTERVAL_BUCKETS-1 ? '≥200' : (bin/10).toFixed(1);
      }
      const work = rolling ? renderer.count : sample;
      const mirror=mirrorWidth?`Mirror ${mirrorWidth}×${mirrorHeight} · up to ${mirrorRate} Hz`:'Mirror unavailable';
      const effects=(quality?'Full FX':'Reduced FX')+(fast?' · Smoke off':'');
      return `${heading}\n${fps.toFixed(1)} FPS · p95 ${p95} ms · ${sample.slow} over 50 ms total\n${aa?'FXAA':'No AA'} · Blur ${blur?'on':'off'} · ${effects}\n${mirror}\n${rolling ? '' : 'Peak · '}${work.calls} draws · ${(work.triangles / 1000).toFixed(1)}k submitted tris`;
    }
  };

  const sound = new Sound(get('sounds')!=='off');
  const music = new BSR.Music(get('music')!=='off');
  let lastCutWarning=0;
  const tv = /Tizen|SMART-TV/i.test(navigator.userAgent) || !!window.tizen;
  const STEER_PULSE_MS = tv ? 66 : 42;
  const REMOTE_REPEAT_MS = 190;
  const REMOTE_HOLD_CONFIRM_MS = 620;
  const STICK_PRESS=.64, STICK_RELEASE=.27;
  const driftInput = new BSR.DriftInput();
  const physical = new Map();
  const steering = new Map();
  const touchPointers = new Map();
  let touchDriftPointer = null;
  const throttleKeys = new Map();
  const REMOTE_THROTTLE_MS = 650;
  let drift = 0, boost = false, aim = 0;
  let padDirection=0, padSource='';
  let remoteSendsKeyup = false;
  let padSteer = 0, padButtons = [], padGuards = [], padNeedsNeutral = false;
  let padThrottle = false, padThrottleNeedsRelease = false;
  let lastBack = -Infinity;
  function clearInput() {
    steering.clear();
    touchPointers.clear();
    touchDriftPointer = null;
    throttleKeys.clear();
    aim = 0;
    padNeedsNeutral ||= Math.abs(padSteer) > 0;
    padSteer = 0;
    padThrottleNeedsRelease ||= padThrottle;
    padThrottle = false;
    padDirection = 0;
    padSource = '';
    padGuards = padButtons.slice();
    boost = false;
    drift = 0;
    driftInput.reset();
  }
  const savedHeight = Number(get('height'));
  const savedPerformanceMode = get('performance-mode');
  // Older builds stored the renderer optimization bit as part of the preset.
  let performanceMode = savedPerformanceMode === null
    ? get('graphics-mode') === 'performance' : savedPerformanceMode === 'on';
  let resolution = RESOLUTIONS.includes(savedHeight) ? savedHeight : 720;
  const frameRates = [30,60,120], savedFrameRate=Number(get('frame-rate'));
  let frameRate = frameRates.includes(savedFrameRate) ? savedFrameRate : frameRates[0];
  let antialias = get('antialias') !== 'off';
  let motionBlur = get('motion-blur') !== 'off';
  let graphicsKey = '';
  let telemetry = get('perf') === 'true';
  let highEffects = get('effects') !== 'reduced';
  let autoAccelerate = get('auto-accelerate') !== 'off';
  let touchControls = get('touch-controls') === null
    ? navigator.maxTouchPoints > 0 : get('touch-controls') === 'on';
  const prompts={
    remote:{steer:'← →',drift:'← / →',confirm:'OK',back:'↩',throttle:'↑'},
    keyboard:{steer:'← →',drift:'← / →',confirm:'Enter',back:'Esc',throttle:'↑'},
    gamepad:{steer:'Stick / D-pad',drift:'Stick / D-pad',confirm:'A',back:'B',throttle:'RT / ↑'}
  };
  let inputMode=tv?'remote':'keyboard';
  function refreshPrompts() {
    for (const label of document.querySelectorAll('[data-prompt]')) {
      label.textContent=prompts[inputMode][label.dataset.prompt];
    }
  }
  function noteInput(input) {
    if (input===inputMode) return;
    inputMode=input;
    nextHud=0;
    refreshPrompts();
  }
  const starString = stars => '★'.repeat(stars) + '☆'.repeat(3-stars);
  function card(container,action,name,detail,record) {
    const button=document.createElement('button');
    button.type='button';
    button.className='event-card';
    button.dataset.act=action;
    const group=document.createElement('span');
    group.className='event-name';
    group.textContent=name;
    const subtitle=document.createElement('span');
    subtitle.className='event-detail';
    subtitle.textContent=detail;
    subtitle.hidden=!detail;
    group.append(subtitle);
    const badge=document.createElement('span');
    badge.className='event-record';
    badge.textContent=record;
    badge.hidden=!record;
    button.append(group,badge);
    container.appendChild(button);
    return button;
  }
  function showGoals(container,event,earned=0) {
    container.replaceChildren();
    event.starGoals.forEach((text,i)=>{
      const item=document.createElement('li');
      const rating=document.createElement('b');
      rating.textContent='★'.repeat(i+1);
      rating.className='goal-stars';
      rating.setAttribute('aria-label',(i+1)+(i===0?' star':' stars'));
      item.classList.toggle('earned',i<earned);
      item.append(rating,document.createTextNode(text));
      container.appendChild(item);
    });
  }
  let playMode='campaign', chapterIndex=0, eventIndex=0;
  const lastCar={campaign:0,quick:0};
  const chapter=()=>chapters[chapterIndex];
  const chosenEvent=()=>chapter().events[eventIndex];
  const chosenCar=()=>carsCatalog[lastCar[playMode]];
  const modeName=()=>playMode==='campaign'?'Campaign':'Quick Race';
  const weatherName={sunset:'Sunset',night:'Night',sunny:'Sunny',storm:'Heavy rain',overcast:'Overcast / Windy'};
  const ruleName=event=>event.elimination?'Elimination':event.trial?'Time Trial':event.points?'Points Race':
    event.surfaceTrack?'Classic Circuit':'Sprint';
  function eventMeta(event) {
    const distance=event.laps ? (event.elimination?'Closed loop':event.laps+' laps') : event.reverse?'Reverse':'Forward';
    return distance+' · '+weatherName[event.weather];
  }
  const rivalsLabel=event=>event.opponents===0?'Solo':(event.opponents+1)+' cars';
  const lockedEvent=(index)=>playMode==='campaign' && !career.eventOpen(chapter(),index);
  const firstPendingEvent=()=>Math.max(0,chapter().events.findIndex((event,index)=>
    !lockedEvent(index) && career.record(event,playMode).stars===0));
  function renderChapters() {
    const choices=$('chapter-choices');
    choices.replaceChildren();
    write('chapter-mode',modeName().toUpperCase());
    write('chapter-title',playMode==='campaign'?'Chapters':'Choose track');
    chapters.forEach((item,index)=>{
      const unlocked=playMode==='quick' || career.chapterOpen(index);
      const distance=(item.distance/1000).toFixed(2)+' km';
      const length=distance+(item.id==='mamaia'||item.lap?' / lap':'');
      const completed=item.events.filter(event=>career.record(event,'campaign').stars>0).length;
      const detail=playMode==='campaign'
        ? length+' · '+(unlocked ? completed+'/'+item.events.length+' events qualified' : 'Complete '+chapters[index-1].name)
        : length+' · '+item.events.length+' events';
      const badge=playMode==='campaign'
        ? (unlocked?career.chapterStars(item)+'/'+item.events.length*3+' ★':'Locked') : '›';
      const button=card(choices,'chapter-'+index,item.name,detail,badge);
      button.dataset.course=item.id;
      button.setAttribute('aria-disabled',String(!unlocked));
    });
  }
  function showEvent(index) {
    const event=chapter().events[index];
    if (!event) return;
    const previewEvent=eventForCar(event,chosenCar());
    eventIndex=index;
    write('event-title',event.name);
    write('event-type',ruleName(event)+'  /  '+rivalsLabel(event));
    const ends=event.elimination?(event.firstCut?'First cut at '+event.firstCut+' seconds, then every '+event.cutInterval+' seconds.':
      event.cutInterval?'Last place is cut every '+event.cutInterval+' seconds.':'First cut at 12 seconds, then every 7.25 seconds.'):
      event.trial?'Beat the target times to earn stars.':event.points?'Each gate awards 8 points for first down to 1 for eighth.':'Earn stars by finishing on the podium.';
    write('event-description',ends+(event.trial?' Targets are tuned to '+chosenCar().name+' and retune when you select a different car.':''));
    const saved=career.record(event,playMode);
    showGoals($('event-goals'),previewEvent,saved.stars);
    const previous=chapter().events.slice(0,index).find(item=>career.record(item,'campaign').stars===0);
    const message=lockedEvent(index) && previous ? 'Earn a star in '+previous.name+' to unlock' :
      event.points ? (saved.points!==null ? 'Best score · '+saved.points+' pts' : '') :
      saved.time ? (event.elimination?'Best survival · ':'Personal best · ')+timeString(saved.time):'';
    write('event-lock',message);
  }
  function renderEvents() {
    const choices=$('event-choices');
    choices.replaceChildren();
    write('event-mode',modeName().toUpperCase()+(playMode==='campaign'?'  /  CHAPTER '+(chapterIndex+1):''));
    write('event-chapter',chapter().name);
    $('event-preview').dataset.course=chapter().id;
    chapter().events.forEach((event,index)=>{
      const record=career.record(event,playMode);
      const locked=lockedEvent(index);
      const button=card(choices,'event-'+index,event.name,ruleName(event)+' · '+eventMeta(event),locked?'Locked':starString(record.stars));
      button.setAttribute('aria-disabled',String(locked));
    });
    showEvent(eventIndex);
  }
  function openEvents(index,event) {
    chapterIndex=index;
    eventIndex=event;
    renderEvents();
    race=new Race(chosenEvent());
    renderer.reset();
    rebase();
    switchMode('events',true,eventIndex);
  }
  function renderGarage() {
    const choices=$('garage-choices'), colors=$('paint-choices');
    choices.replaceChildren();
    colors.replaceChildren();
    write('garage-mode',modeName().toUpperCase());
    write('garage-event',chosenEvent().name.toUpperCase());
    carsCatalog.forEach((car,index)=>{
      const unlocked=career.carOpen(car,playMode);
      const label=unlocked ? (index===0 ? 'Starter car' : '') : car.unlock;
      card(choices,'car-'+index,car.name,label,unlocked?'':'Locked');
    });
    paints.forEach((paint,index)=>{
      const button=document.createElement('button');
      button.type='button';
      button.dataset.act='paint-'+index;
      button.setAttribute('aria-label',paint.name);
      button.title=paint.name;
      button.style.setProperty('--paint-color',paint.color);
      colors.appendChild(button);
    });
    refreshGarage();
  }
  function refreshGarage() {
    const model=chosenCar(), paint=career.paintFor(model);
    const unlocked=career.carOpen(model,playMode);
    race=new Race(chosenEvent(),{model,color:paint.color});
    Array.from($('garage-choices').children).forEach((button,index)=>{
      button.setAttribute('aria-pressed',String(index===lastCar[playMode]));
    });
    Array.from($('paint-choices').children).forEach((button,index)=>{
      button.setAttribute('aria-pressed',String(paints[index]===paint));
      button.setAttribute('aria-disabled',String(!unlocked));
    });
    elements.garage.querySelector('[data-act="launch"]').setAttribute('aria-disabled',String(!unlocked));
    write('garage-lock',unlocked?'':model.unlock);
    write('paint-name','Paint · '+paint.name);
    write('garage-car',model.name);
    write('garage-description',model.description);
    write('garage-event-targets',race.event.trial ? 'Targets for '+model.name+': '+race.event.targets.slice().reverse()
      .map((target,index)=>(index+1)+'★ '+timeString(target)).join(' · ') : '');
    const stats=$('garage-stats');
    stats.replaceChildren();
    for (const [label,multiplier] of [['Acceleration',model.acceleration],['Top speed',model.topSpeed],['Grip',model.grip],['Drift',model.drift]]) {
      const field=document.createElement('div'), title=document.createElement('dt'), value=document.createElement('dd');
      title.textContent=label;
      const percent=Math.round((multiplier-1)*100);
      value.textContent=percent===0?'Balanced':(percent>0?'+':'−')+Math.abs(percent)+'%';
      field.append(title,value);
      stats.appendChild(field);
    }
    renderer.reset();
    rebase();
    invalidate();
  }
  let mode = 'loading', resumeMode = 'running', race = new Race(), menuIndex = 0;
  let renderer, lost = false, fatal = false, frameRequested = false, dirty = true;
  let images, debug = new URLSearchParams(location.search).get('debug') === 'collision';
  let previous, accumulator = 0, nextDraw, previousDraw, nextMap=0;
  let countdown = 3, previousCount, go = 0, nextHud = 0, nextPerf = 0, finishDelay = 0;
  const menuButtons = () => Array.from(elements[mode].querySelectorAll('button')).filter(button => !button.disabled && !button.closest('[hidden]'));
  function focus(index) {
    if (!menus.includes(mode)) return;
    const buttons = menuButtons();
    if (!buttons.length) return;
    menuIndex = (index + buttons.length) % buttons.length;
    buttons[menuIndex].focus();
  }
  function moveSettingsFocus(key) {
    if (key!=='Left' && key!=='Right') return false;
    const buttons=menuButtons();
    const columns=Array.from(elements.settings.querySelectorAll('.choice-column'));
    const active=buttons[menuIndex];
    const from=active?.closest('.choice-column');
    if (!from) return false;
    const to=columns[columns.indexOf(from)+(key==='Right'?1:-1)];
    if (to) {
      const row=Array.from(from.querySelectorAll('button')).indexOf(active);
      const targets=to.querySelectorAll('button');
      focus(buttons.indexOf(targets[Math.min(row,targets.length-1)]));
    }
    return true;
  }
  function moveChapterFocus(key) {
    if(key!=='Up'&&key!=='Down')return false;
    const last=chapters.length;
    const next=menuIndex===last ? (key==='Up'?last-2:0) :
      key==='Up' ? (menuIndex<2?last:menuIndex-2) : Math.min(last,menuIndex+2);
    focus(next);
    return true;
  }
  function invalidate() {
    dirty = true;
    schedule();
  }
  function rebase() {
    previous = nextDraw = previousDraw = undefined;
    accumulator = 0;
    metrics.last = null;
    nextHud = nextPerf = nextMap = 0;
  }
  function displaySettings() {
    const post = !!renderer.target;
    const mirror=renderer.mirrorTarget;
    const mirrorRate=Math.min(renderer.mirrorSettings.rate,frameRate);
    graphicsKey = [Number(performanceMode),resolution,frameRate,Number(antialias&&post),Number(motionBlur&&post),Number(highEffects),
      mirror?.width||0,mirror?.height||0,mirrorRate].join('/');
    const sample = metrics.sets.get(graphicsKey);
    if (sample) {
      metrics.sets.delete(graphicsKey);
      metrics.sets.set(graphicsKey,sample);
    }
    write('performance-mode-setting',performanceMode?'On':'Off');
    elements['performance-mode-setting'].parentElement.setAttribute('aria-pressed',String(performanceMode));
    write('resolution-setting',resolutionName(resolution));
    const scenery=performanceMode?'Shorter view distance, reduced distant detail, lighter post effects, and smoke and spray off. ':'Standard view distance and detail. ';
    const mirrorDetail=mirror?`Rearview ${mirror.width}×${mirror.height} at up to ${mirrorRate} Hz.`:'Rearview unavailable.';
    write('performance-mode-detail',scenery+mirrorDetail);
    write('frame-rate-setting',frameRate+' FPS');
    write('antialias-setting',antialias ? (post?'FXAA':'Unavailable') : 'Off');
    write('motion-blur-setting',motionBlur ? (post?'On':'Unavailable') : 'Off');
    write('effects-setting',highEffects ? 'Full' : 'Reduced');
    write('auto-accelerate-setting',autoAccelerate ? 'On' : 'Off');
    elements['auto-accelerate-setting'].parentElement.setAttribute('aria-pressed',String(autoAccelerate));
    write('touch-controls-setting',touchControls ? 'On' : 'Off');
    elements['touch-controls-setting'].parentElement.setAttribute('aria-pressed',String(touchControls));
    write('sounds-setting',sound.enabled?'On':'Off');
    elements['sounds-setting'].parentElement.setAttribute('aria-pressed',String(sound.enabled));
    write('music-setting',music.enabled?'On':'Off');
    elements['music-setting'].parentElement.setAttribute('aria-pressed',String(music.enabled));
    show('manual-controls',!autoAccelerate);
    metrics.last = null;
    nextPerf = 0;
  }
  function refreshGraphics() {
    displaySettings();
    rebase();
    invalidate();
  }
  function switchMode(next, refocus = true, focusIndex = 0) {
    if (mode!==next) {
      driftInput.reset();
      drift=0;
    }
    mode = next;
    if (next === 'settings') lastBack = -Infinity;
    for (const id of menus) show(id,next === id);
    const hud=active() || next==='pause' || next==='finish';
    show('hud',hud);
    show('perf',telemetry && hud && next!=='finish');
    if (next !== 'countdown') show('count',false);
    if (menus.includes(next)) {
      clearInput();
      sound.mute();
      if (refocus) focus(focusIndex);
    } else if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
      document.activeElement.blur();
    }
    write('performance-setting',telemetry ? 'On' : 'Off');
    invalidate();
  }
  function start(event) {
    const model=chosenCar(), paint=career.paintFor(model);
    race = new Race(event,{model,color:paint.color});
    mapPath(race.course);
    updateProgressMarkers(race);
    renderer.reset();
    metrics.reset();
    clearInput();
    rebase();
    countdown = 3;
    lastCutWarning=0;
    music.duck(false);
    previousCount = undefined;
    go = finishDelay = 0;
    sound.reset();
    sound.wake(race);
    switchMode('countdown');
    updateCount();
  }
  function pause() {
    if (!active()) return;
    resumeMode = mode;
    rebase();
    write('pause-event',race.event.name.toUpperCase());
    switchMode('pause');
  }
  function resume() {
    if (lost || fatal || document.hidden) return;
    rebase();
    sound.wake(race);
    switchMode(resumeMode);
    if (resumeMode === 'countdown') updateCount(false);
  }
  function ordinal(place) {
    const endings=['th','st','nd','rd'];
    const ending=place%100>=11 && place%100<=13?'th':endings[place%10]||'th';
    return String(place)+ending;
  }
  function finish() {
    const {event,player:c}=race;
    const {time,place,reason}=race.result ?? {time:c.done,place:race.place(),reason:'finished'};
    const stars=starsFor(event,time,place);
    const nextWasLocked=eventIndex+1<chapter().events.length && lockedEvent(eventIndex+1);
    const nextChapter=chapters[chapterIndex+1];
    const chapterWasLocked=playMode==='campaign' && nextChapter && !career.chapterOpen(chapterIndex+1);
    const wasComplete=career.chapterComplete(chapter());
    const {record,best,unlocked}=career.complete(event,playMode,time,stars,c.points);
    write('finish-event',(modeName()+'  /  '+event.name).toUpperCase());
    write('finish-stars',starString(stars));
    elements['finish-stars'].setAttribute('aria-label',stars+' out of 3 stars');
    const title=reason==='eliminated'?'Eliminated · '+ordinal(place):
      reason==='survived'?'Last survivor':event.trial?'Time Trial complete':ordinal(place)+' place';
    write('finish-title',title);
    write('finish-time',timeString(time));
    const bestLabel=event.points?'BEST SCORE':event.elimination?'BEST SURVIVAL':'PERSONAL BEST';
    const bestValue=event.points?best.points+' pts':timeString(best.time);
    write('finish-best',(record?'NEW ':'')+bestLabel+'  '+bestValue);
    const model=chosenCar(), paint=career.paintFor(model);
    write('finish-car',model.name+' · '+paint.name);
    $('finish-paint').style.backgroundColor=paint.color;
    showGoals($('finish-goals'),event,stars);
    const rewards=unlocked.map(car=>car.name);
    if(nextWasLocked && !lockedEvent(eventIndex+1)) {
      rewards.push(chapter().events[eventIndex+1].name);
    }
    if(chapterWasLocked && career.chapterOpen(chapterIndex+1)) rewards.push(nextChapter.name);
    const cleared=playMode==='campaign' && !wasComplete && career.chapterComplete(chapter()) && !nextChapter;
    const unlockNote=cleared ? 'Campaign complete · All events qualified' : rewards.length ? rewards.join(' and ')+' unlocked':'';
    const next=nextEvent();
    show('finish-continue',!!next);
    write('finish-continue-label',next && next[0]!==chapterIndex ? 'Next chapter' : 'Next event');
    show('finish-unlock',!!unlockNote);
    write('finish-unlock',unlockNote);
    const split=c.splits.map((time,i)=>timeString(time-(c.splits[i-1]||0)));
    const route = c.stuntCount ? 'BARREL ROLL LANDED' : c.shortcut ? 'STUNT ROUTE CLEARED' : 'MAIN ROUTE FINISH';
    const crashes = c.crashes ? `  ·  ${c.crashes === 1 ? '1 CRASH' : c.crashes+' CRASHES'}` : '';
    const splitLines = [split.slice(0,3),split.slice(3)].filter(line => line.length);
    const raceNote=event.elimination?ordinal(place)+' of '+race.cars.length+' starters':event.points?c.points+' GATE POINTS':route;
    const splits=event.elimination?[]:splitLines.map(line=>line.join('  ·  '));
    write('finish-stats',[...splits,raceNote+crashes].join('\n'));
    show('finish-perf',telemetry);
    if (telemetry) {
      const profiles = metrics.sets.size ? Array.from(metrics.sets.keys()).slice(-3) : [graphicsKey];
      write('finish-perf',profiles.map(key => metrics.line(key,false)).join('\n'));
    }
    metrics.last = null;
    switchMode('finish');
    if (event.elimination) sound.menuCue(reason==='eliminated'?230:740,.28);
  }
  function nextEvent() {
    if (eventIndex+1<chapter().events.length) return lockedEvent(eventIndex+1)?null:[chapterIndex,eventIndex+1];
    const index=chapterIndex+1;
    return chapters[index] && (playMode==='quick' || career.chapterOpen(index)) ? [index,0] : null;
  }
  function act(action) {
    if (!renderer || lost || fatal) return;
    if (mode==='title' && (action==='campaign' || action==='quick')) {
      playMode=action;
      if (playMode==='campaign') chapterIndex=chapters.reduce((last,_,i)=>career.chapterOpen(i)?i:last,0);
      eventIndex=0;
      renderChapters();
      switchMode('chapters',true,chapterIndex);
    }
    if (mode==='chapters' && action.startsWith('chapter-')) {
      const index=Number(action.slice(8));
      if (chapters[index] && (playMode==='quick' || career.chapterOpen(index))) {
        const keepSelection=chapterIndex===index && eventIndex>0;
        chapterIndex=index;
        openEvents(index,keepSelection && !lockedEvent(eventIndex) ? eventIndex : playMode==='campaign'?firstPendingEvent():0);
      }
    }
    if (mode==='chapters' && action==='chapters-back') switchMode('title',true,playMode==='campaign'?0:1);
    if (mode==='events' && action==='events-back') {
      renderChapters();
      switchMode('chapters',true,chapterIndex);
    }
    if (mode==='finish' && action==='events') {
      openEvents(chapterIndex,eventIndex);
    }
    if (mode==='finish' && action==='continue') {
      const next=nextEvent();
      if(next)openEvents(...next);
    }
    if (mode==='events' && action.startsWith('event-')) {
      const index=Number(action.slice(6));
      if (chapter().events[index] && !lockedEvent(index)) {
        eventIndex=index;
        if (!career.carOpen(chosenCar(),playMode)) lastCar[playMode]=0;
        renderGarage();
        switchMode('garage',true,lastCar[playMode]);
      }
    }
    if (mode==='garage' && action.startsWith('car-')) {
      const index=Number(action.slice(4));
      if (carsCatalog[index]) {
        lastCar[playMode]=index;
        refreshGarage();
      }
    }
    if (mode==='garage' && action.startsWith('paint-')) {
      const paint=paints[Number(action.slice(6))];
      if (paint && career.carOpen(chosenCar(),playMode)) {
        career.setPaint(chosenCar(),paint);
        refreshGarage();
      }
    }
    if (mode==='garage' && action==='launch' && career.carOpen(chosenCar(),playMode)) start(chosenEvent());
    if (mode==='garage' && action==='garage-back') {
      race=new Race(chosenEvent());
      renderer.reset();
      rebase();
      renderEvents();
      switchMode('events',true,eventIndex);
    }
    if (action === 'restart') start(race.event);
    if (action === 'settings' && (mode === 'title' || mode === 'pause')) {
      settingsReturn = mode;
      settingsReturnIndex = menuButtons().findIndex(button=>button.dataset.act==='settings');
      menuIndex = 0;
      displaySettings();
      switchMode('settings');
    }
    if (action === 'settings-back' && mode === 'settings') {
      menuIndex = settingsReturnIndex;
      switchMode(settingsReturn,true,settingsReturnIndex);
    }
    if (action === 'resume') resume();
    if (action === 'performance-mode' && mode === 'settings') {
      performanceMode=!performanceMode;
      renderer.setPerformance(performanceMode);
      save('performance-mode',performanceMode?'on':'off');
      refreshGraphics();
    }
    if (mode === 'settings' && ['resolution','frame-rate','antialias','motion-blur','effects'].includes(action)) {
      if(action==='resolution'){
        const choices=renderer.resolutions, current=choices.indexOf(resolution);
        const next=choices[(current+1)%choices.length]||720;
        if(next!==resolution)resolution=renderer.resize(next);
        save('height',resolution);
      }else if(action==='frame-rate'){
        frameRate=frameRates[(frameRates.indexOf(frameRate)+1)%frameRates.length];
        save('frame-rate',frameRate);
      }else if(action==='effects'){
        highEffects=!highEffects;
        renderer.effectsQuality=highEffects;
        save('effects',highEffects?'full':'reduced');
      }else {
        if(action==='antialias'){
          antialias=!antialias;
          save('antialias',antialias?'on':'off');
        }else{
          motionBlur=!motionBlur;
          save('motion-blur',motionBlur?'on':'off');
        }
        renderer.setPost(antialias,motionBlur);
      }
      refreshGraphics();
    }
    if (action === 'performance') {
      telemetry = !telemetry;
      save('perf',telemetry);
      write('performance-setting',telemetry ? 'On' : 'Off');
      show('perf',telemetry);
      write('perf',metrics.line(graphicsKey,true));
      invalidate();
    }
    if (action === 'auto-accelerate') {
      autoAccelerate = !autoAccelerate;
      save('auto-accelerate',autoAccelerate ? 'on' : 'off');
      displaySettings();
      invalidate();
    }
    if (action === 'touch-controls' && mode === 'settings') {
      touchControls = !touchControls;
      save('touch-controls',touchControls ? 'on' : 'off');
      clearInput();
      displaySettings();
      invalidate();
    }
    if (action==='sounds' && mode==='settings') {
      sound.setEnabled(!sound.enabled);
      save('sounds',sound.enabled?'on':'off');
      displaySettings();
    }
    if (action==='music' && mode==='settings') {
      music.setEnabled(!music.enabled);
      save('music',music.enabled?'on':'off');
      displaySettings();
    }
    if (action === 'title') {
      race = new Race();
      renderer.reset();
      rebase();
      switchMode('title');
    }
  }
  let settingsReturn = 'title';
  let settingsReturnIndex = 0;
  function back() {
    if (performance.now() - lastBack < 175) return;
    lastBack = performance.now();
    if (fatal || lost || mode === 'loading' || mode === 'title') {
      if (window.tizen?.application) {
        try { tizen.application.getCurrentApplication().exit(); } catch (_) {}
      }
      return;
    }
    if (mode === 'settings') {
      menuIndex = settingsReturnIndex;
      switchMode(settingsReturn,true,settingsReturnIndex);
    }
    else if (mode === 'pause') resume();
    else if (mode === 'finish') act('events');
    else if (mode === 'garage') act('garage-back');
    else if (mode === 'events') act('events-back');
    else if (mode === 'chapters') act('chapters-back');
    else pause();
  }
  function steerPressed(direction,source,now) {
    if (mode !== 'running') return;
    if (drift !== direction) drift = 0;
    driftInput.press(source,direction,now);
  }
  function steerReleased(direction,source,now) {
    if (mode!=='running') return;
    if (driftInput.held?.source===source && driftInput.held.direction===direction) {
      drift ||= driftInput.advance(now,BSR.canStartDrift(race.player,direction));
    }
    driftInput.release(source,direction,now);
  }
  function discrete(key) {
    if (key === 'Back') { back(); return; }
    if (mode === 'running') {
      if (key === 'Enter') boost = !boost;
    } else if (menus.includes(mode)) {
      if (key === 'Down' || key === 'Right' || key === 'Up' || key === 'Left') {
        if (mode==='settings' && moveSettingsFocus(key) || mode==='chapters' && moveChapterFocus(key)) return;
        focus(menuIndex+(key==='Down'||key==='Right'?1:-1));
        sound.menuCue?.(430,.065);
      }
      if (key === 'Enter') activateButton(menuButtons()[menuIndex]);
    }
  }
  function activateButton(button) {
    if (!button || button.disabled) return;
    const locked=button.getAttribute('aria-disabled')==='true';
    act(button.dataset.act);
    if (menus.includes(mode)) sound.menuCue?.(locked?230:570,locked?.15:.095);
  }
  const keyNames = {ArrowLeft:'Left',ArrowRight:'Right',ArrowDown:'Down',ArrowUp:'Up',
    a:'Left',d:'Right',s:'Down',w:'Up',Enter:'Enter',' ':'Enter',
    Escape:'Back',Backspace:'Back',GoBack:'Back',BrowserBack:'Back'};
  const keyCodes = {37:'Left',38:'Up',39:'Right',40:'Down',13:'Enter',27:'Back',10009:'Back'};
  const keyName = event => keyNames[event.key] || keyNames[String(event.key).toLowerCase()] || keyCodes[event.keyCode];
  window.addEventListener('keydown',event => {
    if (event.key === 'F2' && !event.repeat && renderer) {
      event.preventDefault();
      debug = renderer.debug = !debug;
      invalidate();
      return;
    }
    const key = keyName(event);
    if (!key) return;
    event.preventDefault();
    if (mode === 'loading' || fatal || lost) {
      if (key === 'Back' && !event.repeat) back();
      return;
    }
    if (!event.repeat) music.interact();
    noteInput(tv?'remote':'keyboard');
    const now = performance.now();
    const code = event.code && event.code !== 'Unidentified' ? event.code : key;
    const last = physical.get(code);
    const remoteWithoutRelease=tv&&!remoteSendsKeyup;
    // Some remotes report a fresh press without the preceding keyup.
    const first = !event.repeat && (last===undefined || (tv&&now-last>=(remoteWithoutRelease?80:225)));
    physical.set(code,now);
    if ((mode === 'running' || mode === 'countdown') && (key === 'Left' || key === 'Right')) {
      const direction = key === 'Left' ? -1 : 1;
      const held = steering.get(code);
      if (first) {
        if (last!==undefined) {
          if (remoteWithoutRelease && held && !held.repeated) {
            driftInput.release('key',direction,Math.min(now,held.time+STEER_PULSE_MS));
          } else if (driftInput.held?.source==='key') driftInput.cancel('key');
        }
        steerPressed(direction,'key',now);
      } else if (event.repeat && remoteWithoutRelease &&
          !(driftInput.held?.source==='key' && driftInput.held.second &&
            driftInput.held.direction===direction)) {
        driftInput.cancel('key');
      }
      if (first || held || (tv && event.repeat && last !== undefined)) steering.set(code,{
        direction, source:'key',
        tap:first ? now + STEER_PULSE_MS : (held?.tap ?? now),
        until:tv ? now + (remoteSendsKeyup ? 720 : REMOTE_REPEAT_MS) : Infinity,
        time:first ? now : (held?.time ?? now),
        repeated:!first && (event.repeat || held?.repeated)
      });
    } else if ((mode === 'running' || mode === 'countdown') && key === 'Up') {
      if (first || throttleKeys.has(code)) throttleKeys.set(code,tv ? now+REMOTE_THROTTLE_MS : Infinity);
    } else if (first) discrete(key);
  });
  window.addEventListener('keyup',event => {
    const key = keyName(event);
    if (!key) return;
    event.preventDefault();
    const code = event.code && event.code !== 'Unidentified' ? event.code : key;
    physical.delete(code);
    throttleKeys.delete(code);
    const held = steering.get(code);
    if (key === 'Left' || key === 'Right') {
      remoteSendsKeyup = tv;
      steerReleased(key==='Left'?-1:1,'key',performance.now());
      if (held) held.until = Math.min(held.until,held.tap);
    }
  });
  elements.view.addEventListener('pointerdown',event=>{
    if(!touchControls||event.pointerType!=='touch'||mode!=='running'||fatal||lost)return;
    event.preventDefault();
    const rect=elements.view.getBoundingClientRect();
    const direction=event.clientX<rect.left+rect.width*.5?-1:1;
    const steeringKey='touch:'+event.pointerId;
    const now=performance.now();
    touchPointers.set(event.pointerId,{steeringKey,direction,startX:event.clientX,startY:event.clientY,swiped:false});
    steering.set(steeringKey,{direction,source:'touch',time:now,until:Infinity});
    if (touchDriftPointer!==null) driftInput.cancel('touch');
    touchDriftPointer=event.pointerId;
    steerPressed(direction,'touch',now);
    try { elements.view.setPointerCapture(event.pointerId); } catch (_) {}
  });
  elements.view.addEventListener('pointermove',event=>{
    const touch=touchPointers.get(event.pointerId);
    if(!touch||touch.swiped)return;
    const dx=event.clientX-touch.startX, dy=event.clientY-touch.startY;
    if(dy>-48||Math.abs(dy)<Math.abs(dx)*1.15)return;
    event.preventDefault();
    touch.swiped=true;
    steering.delete(touch.steeringKey);
    if (touchDriftPointer===event.pointerId) {
      touchDriftPointer=null;
      driftInput.cancel('touch');
    }
    boost=true;
  });
  function releaseTouch(event,cancelled=false) {
    const touch=touchPointers.get(event.pointerId);
    if(!touch)return;
    touchPointers.delete(event.pointerId);
    const now=performance.now(), held=steering.get(touch.steeringKey);
    if (held && !cancelled && now<held.time+STEER_PULSE_MS) held.until=held.time+STEER_PULSE_MS;
    else steering.delete(touch.steeringKey);
    if(touchDriftPointer!==event.pointerId)return;
    touchDriftPointer=null;
    if(cancelled||touch.swiped)driftInput.cancel('touch');
    else steerReleased(touch.direction,'touch',now);
  }
  elements.view.addEventListener('pointerup',event=>releaseTouch(event));
  elements.view.addEventListener('pointercancel',event=>releaseTouch(event,true));
  elements.view.addEventListener('lostpointercapture',event=>releaseTouch(event,true));
  window.addEventListener('tizenhwkey',event => {
    if (event.keyName === 'back') {
      if (event.preventDefault) event.preventDefault();
      back();
    }
  });
  document.addEventListener('click',event=>{
    if (mode === 'loading' || fatal || lost) return;
    if (event.target.closest?.('[data-act="music"]')===null) music.interact();
    activateButton(event.target.closest?.('button[data-act]'));
  });
  document.addEventListener('focusin',event=>{
    const button=event.target.closest('button[data-act]');
    if (!button || !menus.includes(mode)) return;
    const index=menuButtons().indexOf(button);
    if (index<0) return;
    menuIndex=index;
    if (mode==='events' && button.dataset.act.startsWith('event-')) showEvent(Number(button.dataset.act.slice(6)));
  });
  function pad(now) {
    const connected = (navigator.getGamepads && navigator.getGamepads()) || [];
    const controller = Array.from(connected).find(p => p && p.connected && p.axes.length);
    padSteer = 0;
    if (!controller) {
      padButtons = padGuards = [];
      padNeedsNeutral = false;
      padThrottle = padThrottleNeedsRelease = false;
      padDirection=0;
      padSource='';
      driftInput.cancel('stick');
      driftInput.cancel('dpad');
      return;
    }
    const raw = clamp(controller.axes[0] || 0,-1,1);
    if (Math.abs(raw) > .18) padSteer = Math.sign(raw) * (Math.abs(raw) - .18) / .82;
    const pressed = index => !!(controller.buttons[index] && controller.buttons[index].pressed);
    const throttleHeld = pressed(12) || pressed(7) || (controller.buttons[7]?.value || 0) > .25;
    if (!throttleHeld) padThrottleNeedsRelease = false;
    padThrottle = throttleHeld && !padThrottleNeedsRelease;
    const pressedButtons = [pressed(0),pressed(1) || pressed(9),pressed(13) || pressed(2),
      pressed(12),pressed(14) || raw < -.64,pressed(15) || raw > .64];
    if (Math.abs(raw)>.25 || throttleHeld || pressedButtons.some(Boolean)) noteInput('gamepad');
    const actions = ['Enter','Back','Down','Up','Left','Right'];
    const oldMode = mode;
    pressedButtons.forEach((value,i) => {
      if (!value) padGuards[i] = false;
      if (value && !padButtons[i] && !padGuards[i] && (oldMode !== 'running' || i < 3)) {
        music.interact();
        discrete(actions[i]);
      }
    });
    const dpad=Number(pressed(15))-Number(pressed(14));
    if (dpad) padSteer = dpad;
    if (padNeedsNeutral) {
      if (padSteer === 0) padNeedsNeutral = false;
      padSteer = 0;
    }
    const stick = Math.abs(raw)>=STICK_PRESS ? Math.sign(raw) :
      padSource==='stick' && raw*padDirection>STICK_RELEASE ? padDirection : 0;
    const direction=padNeedsNeutral ? 0 : dpad||stick;
    const source=direction ? dpad?'dpad':'stick' : '';
    if (direction!==padDirection || source!==padSource) {
      if (padDirection) {
        if (direction) driftInput.cancel(padSource);
        else steerReleased(padDirection,padSource,now);
      }
      if (direction) steerPressed(direction,source,now);
      padDirection=direction;
      padSource=source;
    }
    padButtons = pressedButtons;
  }
  function readSteer(now) {
    let active = null;
    for (const [code,held] of steering) {
      if (now >= held.until) {
        steering.delete(code);
        const gesture=driftInput.held;
        if (held.source==='key' && gesture?.source==='key' && gesture.direction===held.direction) {
          if (tv&&!remoteSendsKeyup&&!held.repeated) {
            if (!gesture.second) driftInput.release('key',held.direction,held.time+STEER_PULSE_MS);
          } else driftInput.cancel('key');
        }
      }
      else if (!active || held.time > active.time) active = held;
    }
    aim = active ? active.direction : padSteer;
    if (drift && aim*drift < -.20) drift = 0;
    if (mode==='running') {
      const gesture=driftInput.held;
      const waitingForRepeat=tv&&!remoteSendsKeyup&&gesture?.source==='key'&&!active?.repeated;
      if (waitingForRepeat) {
        if (now-gesture.started>REMOTE_HOLD_CONFIRM_MS) driftInput.cancel('key');
      } else {
        const direction=gesture?.direction||0;
        drift ||= driftInput.advance(now,aim*direction>.25&&BSR.canStartDrift(race.player,direction));
      }
    }
  }
  function updateCount(play = true) {
    const value = Math.max(1,Math.ceil(countdown));
    if (play && value !== previousCount) sound.cue(375);
    previousCount = value;
    write('count',String(value));
    show('count',true);
  }
  function dashboard(now) {
    if (now < nextHud && !dirty) return;
    nextHud = now + 72;
    const c = race.player, s = c.s;
    const course=race.course, worldS=course.worldStation(s);
    const {trial,elimination,reverse,points}=race.event;
    const lap=course.lapLength ? Math.min(course.laps,Math.max(1,Math.floor(s/course.lapLength)+1)) : 0;
    elements.place.parentElement.classList.toggle('trial',!!trial);
    write('position-label',trial ? '3★' : 'POS');
    const field=elimination && !race.result ? race.activeCount : race.cars.length;
    write('position-total',trial ? '' : ' / '+field);
    write('place',trial ? timeString(race.event.targets[0]) : String(race.place()));
    write('clock',timeString(race.result?.time ?? (c.done || race.time)));
    write('speed',String(Math.round(c.speed * 3.6)));
    const sectorList=course.sectors||sectors;
    const sectorDistance=course.reverse&&course.curvatureAt?(course.lapLength ? s-Math.floor(s/course.lapLength)*course.lapLength : s):worldS;
    const sector=(sectorList.find(([end])=>sectorDistance<end) || sectorList[sectorList.length-1])[1];
    write('map-sector',sector);
    const cue=navigationCue(course,s,elimination);
    write('map-arrow',cue.icon);
    write('map-instruction',cue.label);
    write('map-distance',cue.distance);
    dash.classList.toggle('boosting',c.boost>0);
    write('nitro-label',c.boost > 0 ? (c.boostClean ? 'EXIT BOOST' : 'BOOST') :
      c.driftChargeTime >= DRIFT_CHARGE_START ? 'DRIFT' : 'NITRO');
    write('nitro-status',c.pickupTimer>0 ? 'NITRO PICKUP' : c.airborne ? 'AIRTIME CHARGE' :
      c.exitWindow>0 ? 'BOOST ON EXIT' : c.drafting&&c.nitro<1 ? 'DRAFTING' : '');
    const nitroKey=prompts[inputMode].confirm.toUpperCase();
    write('nitro-key',c.done || c.crashTimer > 0 ? '' : c.boost > 0 ? nitroKey+' STOP' : c.nitro > 0 ? nitroKey : '');
    width('nitro-value',c.nitro);
    const progress=elimination?(race.cars.length-race.activeCount)/(race.cars.length-1):clamp(s/course.FINISH,0,1);
    width('progress-value',progress);
    write('progress-percent',elimination?race.activeCount+' LEFT':points?c.points+' PTS · LAP '+lap+'/'+course.laps:
      lap?'LAP '+lap+'/'+course.laps:Math.floor(progress*100)+'%');
    show('elimination',elimination && !race.result);
    if (elimination && !race.result) {
      const last=race.place()===race.activeCount;
      elements.elimination.classList.toggle('danger',last);
      write('cut-label',last?'LAST PLACE · CUT IN':race.lastCut?'NEXT CUT IN':'FIRST CUT IN');
      write('cut-timer',Math.max(0,Math.ceil(race.nextCut-race.time))+' s');
    }
    let warning = '', detail = '';
    if (mode==='finishing') {
      warning='FINISH';
      detail=points&&!race.result ? 'SCORING · WAITING FOR THE FIELD' : timeString(c.done);
    }
    else if (c.crashTimer > 0) { warning = 'CRASH'; detail = 'RECOVERING'; }
    else if (!lap && c.gravel && !c.done) { warning='DIRT SHORTCUT'; detail='LOWER GRIP'; }
    else if (elimination && race.lastCut && race.time-race.lastCut.time<1.6) {
      warning='RIVAL ELIMINATED'; detail=race.activeCount+' RACERS REMAIN';
    }
    else if (!race.event.surfaceTrack && !reverse && s >= PORT_APEX - 300 && s < PORT_APEX - 48 && !c.slide) { warning = 'PORT ROUNDABOUT  ›'; detail = 'TAP TWICE AND HOLD THE SECOND PRESS TO DRIFT'; }
    else if (!race.event.surfaceTrack && !reverse && s >= ramp.start - 163 && s <= ramp.start + 22) { warning = 'ROUTE SPLIT'; detail = 'STUNT RIGHT  ·  MAIN ROAD AHEAD'; }
    else if (c.airborne) { warning = Math.abs(c.stuntRoll||0)>.35?'BARREL ROLL':'AIRBORNE'; detail = 'AIM FOR THE MARKED LANDING'; }
    else if (c.stuntResult==='roll' && s<c.stuntFeedbackEnd) { warning = 'BARREL ROLL LANDED'; detail = 'NITRO EARNED'; }
    show('warning',!!warning);
    if (warning) { write('warning-main',warning); write('warning-sub',detail); }
    if (telemetry && now >= nextPerf) {
      nextPerf = now + 360;
      write('perf',metrics.line(graphicsKey,true));
    }
  }
  function active() { return mode === 'countdown' || mode === 'running' || mode === 'finishing'; }
  function loop(now) {
    frameRequested = false;
    if (document.hidden || lost || fatal) return;
    pad(now);
    const elapsed = previous === undefined ? 0 : (now - previous) / 1000;
    previous = now;
    if (active()) {
      // Discard long stalls beyond six fixed updates. Visibility changes reset the clock entirely.
      accumulator = Math.min(accumulator + Math.min(elapsed,.10),6 * FIXED);
      readSteer(now);
      while (accumulator + .000001 >= FIXED) {
        accumulator -= FIXED;
        if (mode === 'countdown') {
          countdown -= FIXED;
          if (countdown > .000001) updateCount();
          else {
            switchMode('running');
            go = .8;
            sound.cue(730,.25);
          }
        } else if (mode==='finishing') {
          race.step({throttle:false});
          if (renderer.fx) renderer.fx.step(race,highEffects,!performanceMode);
          if(race.result)finishDelay-=FIXED;
          if(finishDelay<=0) { finish(); break; }
        } else {
          const steer = drift && aim*drift < .35 ? drift : aim;
          for (const [code,until] of throttleKeys) if (now >= until) throttleKeys.delete(code);
          const throttle = autoAccelerate || padThrottle || throttleKeys.size>0;
          const pickups=race.player.pickupCount, lastCut=race.lastCut;
          race.step({ steer, drift, boost, throttle });
          if(race.player.pickupCount>pickups)sound.cue(930,.19);
          if(race.lastCut!==lastCut && !race.result) sound.cue(620,.26);
          if(race.event.elimination && !race.result) {
            const remaining=Math.ceil(race.nextCut-race.time);
            const danger=remaining<=3 && race.place()===race.activeCount;
            if (danger && remaining>0 && remaining!==lastCutWarning) sound.cue(remaining===1?1010:810,.125);
            lastCutWarning=danger?remaining:0;
          }
          if (renderer.fx) renderer.fx.step(race,highEffects,!performanceMode);
          boost = false;
          drift = 0;
          if (go > 0) go = Math.max(0,go - FIXED);
          if (race.result && race.event.elimination) { finish(); break; }
          if (race.player.done) { finishDelay=.84; switchMode('finishing'); }
        }
      }
      if (mode === 'running') {
        if (go > 0) write('count','GO');
        show('count',go > 0);
      }
    }
    if (dirty || (active() && (nextDraw === undefined || now >= nextDraw - 1.65))) {
      const frame = 1000/frameRate;
      const delta = previousDraw === undefined ? 1/frameRate : Math.min(.09,(now - previousDraw) / 1000);
      const alpha = active() ? clamp(accumulator / FIXED,0,1) : 1;
      renderer.render(race,alpha,mode,delta,elements.hud.hidden?undefined:mirrorCanvas);
      if (!elements.hud.hidden && (dirty || !performanceMode || now>=nextMap-.75)) {
        drawNavigation(race,alpha);
        nextMap=nextMap && now-nextMap<1000/30 ? nextMap+1000/30 : now+1000/30;
      }
      if (mode === 'running') metrics.frame(now,graphicsKey,renderer.count);
      if (!elements.hud.hidden) dashboard(now);
      if (active()) sound.update(race.player,race);
      music.duck(mode==='running' && (lastCutWarning>0 || Math.abs(race.player.velocitySlip)>.20),delta);
      previousDraw = now;
      if (nextDraw === undefined || now - nextDraw > frame) nextDraw = now + frame;
      else nextDraw += frame;
      dirty = false;
    }
    schedule();
  }
  function schedule() {
    // Sample gamepad input at rAF frequency on menus too, while keeping the scene static.
    if (!frameRequested && renderer && !document.hidden && !lost && !fatal) {
      frameRequested = true;
      requestAnimationFrame(loop);
    }
  }
  function inactive() {
    physical.clear();
    clearInput();
    if (active()) pause();
    rebase();
    sound.mute();
  }
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) {
      music.suspend();
      inactive();
    } else {
      music.resume();
      invalidate();
    }
  });
  window.addEventListener('blur',inactive);
  window.addEventListener('focus',() => invalidate());
  function problem(title,detail) {
    write('problem-title',title);
    write('problem-detail',detail);
    show('loading',false);
    show('problem',true);
  }
  elements.view.addEventListener('webglcontextlost',event => {
    event.preventDefault();
    lost = true;
    inactive();
    if (mode === 'loading') {
      write('loading-status','Restoring graphics…');
      show('loading',true);
    } else {
      problem('Graphics interrupted','The race is paused. Resume when the graphics return.');
    }
  });
  elements.view.addEventListener('webglcontextrestored',() => {
    lost = false;
    // Rebuild at a safer size for this session and keep the saved resolution for the next launch.
    if (resolution > 720) resolution = 720;
    init(true);
  });
  async function init(restoring = false) {
    const startup = mode === 'loading';
    let loadingAssets = true;
    try {
      if (!images) images = await BSR.loadImages();
      loadingAssets = false;
      if (startup) {
        write('loading-status','Preparing track and cars…');
        // Let the loading screen paint before synchronous shader and mesh setup.
        if (!document.hidden) await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      }
      renderer = new Renderer(elements.view,resolution,images,performanceMode);
      if (renderer.gl.isContextLost()) return;
      if (!renderer.height || !renderer.gl.drawingBufferWidth) throw new Error('Empty WebGL drawing buffer.');
      resolution = renderer.height;
      renderer.effectsQuality = highEffects;
      renderer.setPost(antialias,motionBlur);
      displaySettings();
      renderer.debug = debug;
      const next = startup ? 'title' : mode;
      renderer.render(race,1,next,1 / 30);
      if (renderer.gl.isContextLost()) return;
      fatal = false;
      rebase();
      show('problem',false);
      $('start-button').disabled = false;
      $('quick-button').disabled = false;
      refreshPrompts();
      show('loading',false);
      switchMode(next,!restoring || !document.hidden);
    } catch (error) {
      fatal = true;
      console.error(error);
      if (loadingAssets) {
        problem('Course assets unavailable',tv
          ? 'The local graphics files could not be loaded. Reinstall the updated game package.'
          : 'The local graphics files could not be loaded. Run node tools/build.cjs from the project folder and reopen the game.');
      } else if (error.code === 'WEBGL_UNAVAILABLE') {
        problem('WebGL unavailable',tv
          ? 'The TV could not start WebGL. Close and reopen the installed game.'
          : 'Open the game in Chrome or Edge with graphics acceleration enabled.');
      } else {
        problem('Graphics setup failed','The game could not initialize its renderer. The browser console has the error details.');
      }
    }
  }
  init();
})();
