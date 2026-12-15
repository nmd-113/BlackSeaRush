(() => {
  const { track, reverseTrack, clamp, smooth } = BSR;
  const FIXED = 1 / 60;
  const BOOST_COST = .20, BOOST_TIME = 2.26, AIR_GRAVITY = 14.6;
  const NITRO_PER_SECOND = BOOST_COST / BOOST_TIME;
  const DRIFT_RELEASE = 1.08;
  const PICKUP_CHARGE = .24, DRAFT_CHARGE = .05;
  const NITRO_PICKUP_ELEVATION = 1.55;
  const PICKUP_HALF_LENGTH = 2.82, PICKUP_HALF_WIDTH = 2.04, PICKUP_HALF_HEIGHT = 1.05;
  const DRIFT_CHARGE_START = .36, DRIFT_CHARGE_CONTROLLED = .12, DRIFT_CHARGE_ASSISTED = .06;
  const DRIFT_SLIP_MIN = .055, DRIFT_SLIP_FULL = .225, DRIFT_CHARGE_MIN_MULTIPLIER = .5;
  const AIRTIME_CHARGE_RATE = .04, AIRTIME_CHARGE_MAX = .08;
  const CLEAN_LANDING_CHARGE = .06, BARREL_ROLL_CHARGE = .10;
  const WET_GRIP = .83;
  const TOP_SPEED = 74.4, BOOST_SPEED = 17.8;
  const RIVAL_PROFILES = {
    opening: {pace:.970, corner:.39, acceleration:.98, vision:.86, inside:280, boostReserve:.21, risk:0},
    sprint: {pace:.989, corner:.53, acceleration:1, vision:1.10, inside:360, boostReserve:.18, risk:0},
    storm: {pace:.995, corner:.62, acceleration:1.008, vision:1.17, inside:345, boostReserve:.22, risk:1},
    mamaia: {pace:.999, corner:.65, acceleration:1.010, vision:1.17, inside:365, boostReserve:.17, risk:0},
    mamaiaPoints: {pace:1.005, corner:.70, acceleration:1.016, vision:1.22, inside:380, boostReserve:.15, risk:0},
    mamaiaNight: {pace:1.012, corner:.74, acceleration:1.020, vision:1.24, inside:355, boostReserve:.16, risk:1},
    ridge: {pace:1.014, corner:.76, acceleration:1.022, vision:1.19, inside:345, boostReserve:.17, risk:0},
    climb: {pace:1.020, corner:.80, acceleration:1.028, vision:1.23, inside:355, boostReserve:.16, risk:0},
    cliffs: {pace:1.026, corner:.84, acceleration:1.034, vision:1.25, inside:363, boostReserve:.16, risk:0},
    boulevard: {pace:1.028, corner:.86, acceleration:1.036, vision:1.22, inside:345, boostReserve:.17, risk:0},
    marina: {pace:1.034, corner:.89, acceleration:1.041, vision:1.25, inside:359, boostReserve:.16, risk:0},
    quayside: {pace:1.040, corner:.92, acceleration:1.046, vision:1.28, inside:374, boostReserve:.15, risk:1}
  };
  // Tuzla's ridge, climb and cliffs are the reference for competitive pace.
  // Correct the earlier tracks for their easier lines while retaining event variation.
  const TRACK_RIVAL_OFFSETS = {
    waterfront: {pace:.026, corner:.18},
    mamaia: {pace:.018, corner:.10},
    tuzla: {pace:0, corner:0},
    mangalia: {pace:0, corner:0}
  };
  const podiumPlaces = [3,2,1];
  const sprintGoals = ['Finish in the top 3','Finish in the top 2','Win the race'];
  const FULL_ROLL = Math.PI * 2;
  const mamaiaEvents = [
    { id:'mamaia-classic',name:'Surf Circuit',weather:'sunny',opponents:7,laps:2,difficulty:'mamaia' },
    { id:'mamaia-trial',name:'Sunset Time Attack',weather:'sunset',trial:true,opponents:0,laps:2,targets:[112.5,124,145],
      starGoals:['Finish in 2:25.00 or faster','Finish in 2:04.00 or faster','Finish in 1:52.50 or faster'] },
    { id:'mamaia-points',name:'Beach Club Points Race',weather:'overcast',points:true,opponents:7,laps:2,difficulty:'mamaiaPoints',
      starGoals:['Place 3rd or better on points','Place 2nd or better on points','Win on points'] },
    { id:'mamaia-elimination',name:'Siutghiol After Dark',weather:'night',night:true,elimination:true,
      opponents:7,laps:4,cutInterval:20,difficulty:'mamaiaNight',
      starGoals:['Survive to 3rd place or better','Survive to 2nd place or better','Become the sole survivor'] }
  ].map(event=>({surfaceTrack:'mamaia',difficulty:'sprint',starGoals:sprintGoals,...event}));
  const tuzlaEvents=[
    {id:'tuzla-ridge',name:'Ridge Run',weather:'sunny',opponents:7,difficulty:'ridge'},
    {id:'tuzla-light',name:'Last Light',weather:'sunset',trial:true,opponents:0,targets:[64.5,70,78],
      starGoals:['Finish in 1:18.00','Finish in 1:10.00','Finish in 1:04.50']},
    {id:'tuzla-climb',name:'Climb Back',weather:'overcast',reverse:true,opponents:7,difficulty:'climb'},
    {id:'tuzla-showdown',name:'Cliffside Showdown',weather:'storm',opponents:7,difficulty:'cliffs'}
  ].map(event=>({surfaceTrack:'tuzla',starGoals:sprintGoals,...event}));
  const mangaliaEvents=[
    {id:'mangalia-brawl',name:'Boulevard Brawl',weather:'sunset',opponents:7,laps:2,difficulty:'boulevard'},
    {id:'mangalia-attack',name:'Underpass Attack',weather:'night',night:true,trial:true,opponents:0,laps:2,targets:[103,113,127],
      starGoals:['Finish in 2:07.00','Finish in 1:53.00','Finish in 1:43.00']},
    {id:'mangalia-reverse',name:'Marina Reverse',weather:'storm',night:true,reverse:true,opponents:7,laps:2,difficulty:'marina'},
    {id:'mangalia-last-car',name:'Last Car Under the Lights',weather:'night',night:true,elimination:true,
      opponents:10,laps:5,firstCut:32,cutInterval:18,difficulty:'quayside',
      starGoals:['Survive to 3rd place or better','Survive to 2nd place or better','Become the sole survivor']}
  ].map(event=>({surfaceTrack:'mangalia',starGoals:sprintGoals,...event}));
  const events = [
    { id:'harbour-race', name:'Harbour Run', reverse:false, weather:'sunset', night:false, trial:false,
      elimination:false, opponents:3, difficulty:'opening', starGoals:sprintGoals },
    { id:'midnight-trial', name:'Midnight Run', reverse:false, weather:'night', night:true, trial:true,
      elimination:false, opponents:0, targets:[121,130,148], starGoals:['Finish in 2:28.00','Finish in 2:10.00','Finish in 2:01.00'] },
    { id:'reverse-sunny', name:'Reverse Sunny Sprint', reverse:true, weather:'sunny', night:false, trial:false,
      elimination:false, opponents:5, difficulty:'sprint', starGoals:sprintGoals },
    { id:'reverse-storm', name:'Reverse Storm Elimination', reverse:true, weather:'storm', night:false, trial:false,
      elimination:true, opponents:10, difficulty:'storm', starGoals:['Survive to 3rd place or better','Survive to 2nd place or better','Become the sole survivor'] },
    ...mamaiaEvents,...tuzlaEvents,...mangaliaEvents
  ];
  function starsFor(event,time,place) {
    if (!(time>0)) return 0;
    if (event.trial) return event.targets.filter(target=>Math.round(time*100)<=Math.round(target*100)).length;
    return place>0 ? podiumPlaces.filter(target=>place<=target).length : 0;
  }
  const approach = (value, target, amount) => value + clamp(target - value, -amount, amount);
  const GRACE = 12, CUT_INTERVAL = 7.25;
  const standardHandling = { acceleration:1, topSpeed:1, grip:1, drift:1 };
  function eventForCar(event,model) {
    event=events.find(item=>item.id===event?.id) || event;
    if(!event?.targets)return event;
    const topSpeed=Number.isFinite(model?.topSpeed) ? clamp(model.topSpeed,.82,1.35) : 1;
    const acceleration=Number.isFinite(model?.acceleration) ? clamp(model.acceleration,.82,1.35) : 1;
    const targetScale=1+clamp((topSpeed-1)*.34+(acceleration-1)*.14,-.02,.08);
    const targets=event.targets.map(target=>Math.round(target/targetScale*100)/100);
    const starGoals=targets.slice().reverse().map(target=>{
      const minutes=Math.floor(target/60),seconds=(target-minutes*60).toFixed(2).padStart(5,'0');
      return `Finish in ${minutes}:${seconds} or faster`;
    });
    return {...event,targets,starGoals};
  }
  const wheelRadii = { 'harbour-gt':.322, 'vesper-r':.344, 'tomis-rs':.314 };
  const gridWheelRadii=[wheelRadii['harbour-gt'],wheelRadii['vesper-r'],wheelRadii['tomis-rs']];
  const rivals = [
    {lane:-3.8,pace:.008,brake:62,corner:.10,reserve:.03,nerve:1.26,color:'#fbb552'},
    {lane:3.2,pace:.013,brake:79,corner:-.07,reserve:.11,nerve:1.42,color:'#5ad2bb'},
    {lane:-2.0,pace:-.004,brake:54,corner:.13,reserve:-.01,nerve:1.31,color:'#a1bafc'},
    {lane:5.7,pace:-.012,brake:72,corner:.03,reserve:.02,nerve:1.12,color:'#d685bb'},
    {lane:.3,pace:-.003,brake:65,corner:-.03,reserve:.04,nerve:1.55,color:'#e8e0cb'},
    {lane:-5.2,pace:-.014,brake:64,corner:.06,reserve:-.02,nerve:1.13,color:'#75c2ed'},
    {lane:4.7,pace:-.011,brake:76,corner:.08,reserve:.06,nerve:1.38,color:'#df9855'},
    {lane:-1.7,pace:-.016,brake:56,corner:-.02,reserve:0,nerve:1.32,color:'#ea777b'},
    {lane:2.9,pace:.002,brake:70,corner:-.04,reserve:.04,nerve:1.27,color:'#94cf82'},
    {lane:-4.9,pace:-.017,brake:82,corner:.09,reserve:.08,nerve:1.16,color:'#c3a2e8'}
  ];
  const civilianTypes = [
    {kind:'bus',width:2.55,length:12,height:3.10,cruise:20.8,radius:.49,color:'#d4d7cb'},
    {kind:'car',width:1.84,length:4.85,height:1.45,cruise:26.8,radius:.34,color:'#87a2b3'},
    {kind:'truck',width:2.55,length:16.61,height:4,cruise:20.0,radius:.52,color:'#d9ddd9'},
    {kind:'motorcycle',width:.80,length:2.10,height:1.50,cruise:30.3,radius:.30,color:'#b75545'}
  ];
  const waterfrontTraffic=[565,840,1140,1390,1760,2140,2530,2990,3730,4100,4340,4770,
    5010,5320,5660,6000,6360,6680,7030,7370,7690,8180];
  const coastTraffic={
    mamaia:[900,1350,1800,2400,2850,3300],
    tuzla:[520,1080,1640,2180,2620,3610,4150,4660],
    mangalia:[500,1050,1580,2140,2700,3350]
  };
  function trafficPlan(event,course) {
    if(!event.surfaceTrack){
      if(event.elimination)return [750,1450,2150,2850,3700,4450,5150,5850,6550,7250,7850]
        .map((s,type)=>({s,type}));
      const base=waterfrontTraffic.map((s,type)=>({s,type}));
      if(!event.trial)base.push({s:3410,type:1});
      return base.sort((a,b)=>a.s-b.s);
    }
    const stations=coastTraffic[event.surfaceTrack];
    const result=[];
    for(let lap=0;lap<course.laps;lap++){
      const offset=lap*course.lapLength;
      const local=event.reverse?stations.slice().reverse().map(s=>(course.lapLength||course.FINISH)-s):stations;
      for(const [index,s] of local.entries()){
        if(event.elimination&&lap===0&&s<1400)continue;
        result.push({s:s+offset,type:(index+lap+1)%civilianTypes.length});
      }
    }
    return result;
  }
  function car(id,s,d,color) {
    return { id,s,d,color,speed:0,lateral:0,steer:0,slip:0,roll:0,pitch:0,
      nitro:.18,boost:0,boostThrust:0,boostRunoff:0,boostClean:false,
      boostPulse:0,boostAge:0,throttle:true,exitWindow:0,slide:0,driftRelease:0,driftBlend:0,driftQualified:false,chain:0,driftChargeTime:0,velocitySlip:0,
      wheelRadius:gridWheelRadii[id%gridWheelRadii.length],wheelPhase:0,
      brake:0,hurt:0,scrapeSide:0,scrape:0,
      impact:0,impactSerial:0,impactCooldown:0,impactSide:0,impactForward:0,crashTimer:0,crashYaw:0,crashes:0,
      altitude:0,airborne:false,climb:0,airX:0,airZ:0,airY:0,route:false,rampIntent:false,shortcut:false,
      airTime:0,rollDuration:0,rollDirection:0,rollStart:0,stuntRoll:0,stuntContact:false,stuntCount:0,stuntResult:'',
      jumpLine:null,
      landing:0,landImpact:0,done:0,eliminated:false,splits:[],wallTime:0,
      previousS:s,previousD:d,previousHeight:0,previousSlip:0,previousStuntRoll:0,
      lane:d,passLane:null,passTarget:null,passTime:0,packRecovery:0,
      gravel:false,pickupTimer:0,pickupCount:0,drafting:false,engineLoad:0 };
  }
  function basis(course,s,d) {
    const p = course.at(s,d);
    return { h:p.h,cos:Math.cos(p.h),sin:Math.sin(p.h),ratio:clamp(1-p.k*d,.62,1.3) };
  }
  function deck(ramp,s,d,approach) {
    return ramp.deckAt ? ramp.deckAt(s,d,approach) : ramp.deck(s,approach);
  }
  function charge(c,amount) { c.nitro=Math.min(1,c.nitro+amount); }
  function pickupEntry(course,c,s,d) {
    if (s<Math.min(c.previousS,c.s)-PICKUP_HALF_LENGTH ||
        s>Math.max(c.previousS,c.s)+PICKUP_HALF_LENGTH ||
        d<Math.min(c.previousD,c.d)-PICKUP_HALF_WIDTH ||
        d>Math.max(c.previousD,c.d)+PICKUP_HALF_WIDTH) return Infinity;

    // Sweep the chassis through the trigger in the same step on all three axes.
    // Use world height so road slopes and airborne altitude share a reference.
    const pickupY=course.at(s,d).y+NITRO_PICKUP_ELEVATION;
    const chassisHalfHeight=course.CAR_HEIGHT*.5;
    const previousY=course.at(c.previousS,c.previousD).y+c.previousHeight+chassisHalfHeight;
    const currentY=course.at(c.s,c.d).y+c.altitude+chassisHalfHeight;
    let enter=0, exit=1;
    for (const [from,to,center,extent] of [
      [c.previousS,c.s,s,PICKUP_HALF_LENGTH],
      [c.previousD,c.d,d,PICKUP_HALF_WIDTH],
      [previousY,currentY,pickupY,PICKUP_HALF_HEIGHT+chassisHalfHeight]
    ]) {
      const delta=to-from;
      if (delta===0) {
        if (Math.abs(from-center)>extent) return Infinity;
        continue;
      }
      const a=(center-extent-from)/delta, b=(center+extent-from)/delta;
      enter=Math.max(enter,Math.min(a,b));
      exit=Math.min(exit,Math.max(a,b));
      if (enter>exit) return Infinity;
    }
    return enter;
  }
  const OFF_ROAD = {id:'gravel',grip:1,traction:1,speedLoss:1.8};
  const TARMAC = {id:'asphalt',grip:1,traction:1,speedLoss:0};
  function surfaceFor(course,car) {
    return car.airborne ? TARMAC : course.surfaceAt?.(car.s,car.d) ?? (car.gravel ? OFF_ROAD : TARMAC);
  }
  const raceGap=(course,a,b)=>course.stationGap?.(a,b) ?? a-b;
  const CIRCUIT_LOOKAHEAD=[0,24,52,84,120];
  function circuitSpeed(course,car,grip){
    let limit=Infinity;
    for(const lead of CIRCUIT_LOOKAHEAD){
      const k=course.curvatureAt(car.s+lead);
      const curvature=Math.abs(k)/clamp(1-k*car.d,.70,1.3);
      const turnSpeed=.70*grip/Math.max(.001,curvature);
      limit=Math.min(limit,Math.sqrt(turnSpeed*turnSpeed+2*13*grip*lead));
    }
    return limit;
  }
  function canStartDrift(c,direction=0) {
    const ready=c.speed>23 && !c.airborne && !c.hurt && !c.crashTimer && !c.done;
    if(!ready)return false;
    if(!c.slide)return true;
    return direction===-c.slide && c.driftBlend<.20;
  }
  function jumpHeading(course,ramp,s,d,offset) {
    const left=ramp.side===-1?course.edge(s,-1)+2.4:-course.halfAt(s)+2.4;
    const lane=clamp(ramp.center(s)+offset,left,course.edge(s,1)-2.4);
    const ratio=clamp(1-course.at(s,d).k*d,.62,1.3);
    return Math.atan(ramp.slope(s)/ratio)+clamp((lane-d)*.083,-.28,.28);
  }
  function driftCharge(c,controlled,inside,dt) {
    const slip=Math.abs(c.velocitySlip);
    const eligible=c.slide && !c.hurt && !c.route && inside;
    if (eligible && slip>DRIFT_SLIP_FULL) {
      c.chain += dt;
      if (c.chain>=.43) c.driftQualified=true;
    } else c.chain=0;
    if(eligible && slip>DRIFT_SLIP_MIN) {
      c.driftChargeTime+=dt;
      if (c.driftChargeTime>=DRIFT_CHARGE_START) {
        const intensity=smooth((slip-DRIFT_SLIP_MIN)/(DRIFT_SLIP_FULL-DRIFT_SLIP_MIN));
        const multiplier=BSR.mix(DRIFT_CHARGE_MIN_MULTIPLIER,1,intensity);
        charge(c,dt*(controlled?DRIFT_CHARGE_CONTROLLED:DRIFT_CHARGE_ASSISTED)*multiplier);
      }
    } else c.driftChargeTime=0;
  }
  function cornerLoss(curve,technique,grip) {
    return (19.8-11.2*technique)*curve/grip;
  }
  function recordImpact(course,c,x,z,closing,hard) {
    const wreck = hard && c.crashTimer <= 0;
    if (!wreck && (closing < 1.6 || c.impactCooldown > 0)) return;
    const yaw = course.at(c.s).h+c.slip;
    const side = z*Math.sin(yaw)-x*Math.cos(yaw);
    const end = -x*Math.sin(yaw)-z*Math.cos(yaw);
    c.impactSide = Math.abs(side)>.32 ? Math.sign(side) : 0;
    c.impactForward = Math.abs(end)>.42 ? Math.sign(end) : 0;
    c.impact = Math.max(c.impact,clamp(.19+closing*.026,0,1));
    c.impactSerial++;
    c.impactCooldown = .25;
    if (!wreck) return;
    c.crashes++;
    c.crashTimer = clamp(.68+closing*.014,.95,1.36);
    c.crashYaw = c.impactSide*(c.impactForward || 1)*.34;
    c.speed *= .70;
    c.airX *= .70;
    c.airZ *= .70;
    stopBoost(c);
    c.exitWindow = 0;
    c.driftQualified = false;
    c.slide = c.chain = c.driftBlend = c.driftChargeTime = 0;
    if (c.airborne) c.stuntContact = true;
  }
  function velocity(c,frame) {
    if (c.airborne) return [c.airX,c.airZ];
    const h = frame.h+c.slip-c.velocitySlip;
    return [Math.sin(h)*c.speed,Math.cos(h)*c.speed];
  }
  function applyBump(course,c,frame,vx,vz) {
    const headingChange = frame.h-course.at(c.s).h;
    const side = vx*frame.cos-vz*frame.sin;
    const forward = Math.max(0,vx*frame.sin+vz*frame.cos);
    c.speed = Math.hypot(forward,side);
    c.slip += headingChange;
    c.velocitySlip = c.slip-(Math.atan2(side,Math.max(.05,forward))+headingChange);
    c.lateral = side;
    if (c.airborne) {
      c.airX = vx;
      c.airZ = vz;
      c.stuntContact = true;
    }
    c.packRecovery = .40;
    c.passTime = 0;
  }
  function separateCar(course,c,frame,x,z,distance) {
    const {edge,contact}=course;
    const s = c.s+distance*(x*frame.sin+z*frame.cos)/frame.ratio;
    const d = c.d+distance*(x*frame.cos-z*frame.sin);
    if (d<=edge(s,-1) || d>=edge(s,1) || contact(s,d,c.slip,c.altitude)) return false;
    c.s = s;
    c.d = d;
    return true;
  }
  function stopBoost(c,keepMomentum=false) {
    c.boostRunoff = keepMomentum ? c.boostThrust : 0;
    c.boost = c.boostAge = c.boostThrust = c.boostPulse = 0;
    c.boostClean = false;
  }
  function boostEnvelope(c) {
    const age = c.boostAge;
    const envelope = .61+.39*smooth(age/.17);
    const exitBonus = c.boostClean ? .23*smooth((BOOST_TIME-age)/.31) : 0;
    c.boostThrust = envelope*(1+exitBonus);
  }
  function boostTimers(c,dt) {
    c.exitWindow = Math.max(0,c.exitWindow-dt);
    c.boostPulse = Math.max(0,c.boostPulse-2.8*dt);
  }
  function updateBoost(c,toggle,dt) {
    boostTimers(c,dt);
    if (toggle) {
      if (c.boost > 0) { stopBoost(c,true); return; }
      if (c.crashTimer > 0 || c.nitro <= 0) return;
      c.boostRunoff = 0;
      c.boost = c.nitro/NITRO_PER_SECOND;
      c.boostClean = c.exitWindow > 0 && !c.hurt && !c.airborne;
      c.boostPulse = 1;
    }
    if (c.boost <= 0) return;
    const burning = Math.min(dt,c.nitro/NITRO_PER_SECOND);
    c.nitro = Math.max(0,c.nitro-NITRO_PER_SECOND*burning);
    if (c.nitro<1e-8) c.nitro=0;
    if (c.nitro===0) {
      stopBoost(c,true);
      return;
    }
    c.boost = c.nitro/NITRO_PER_SECOND;
    c.boostAge += dt;
    if (c.boostAge >= BOOST_TIME) c.boostClean = false;
    boostEnvelope(c);
  }
  function rollOut(c,dt,END) {
    const distance=Math.min(c.speed*dt,END-c.s);
    c.s+=distance;
    c.speed=c.s<END ? Math.max(0,c.speed-dt*48) : 0;
    c.wheelPhase=(c.wheelPhase+distance/c.wheelRadius)%FULL_ROLL;
    c.slip=approach(c.slip,0,2.4*dt);
    c.roll=approach(c.roll,0,1.8*dt);
    c.pitch=approach(c.pitch,0,1.4*dt);
    c.impact=Math.max(0,c.impact-dt*2.9);
    c.crashTimer=Math.max(0,c.crashTimer-dt);
    c.landing=Math.max(0,c.landing-dt*2.7);
    c.throttle=false;
    c.engineLoad=0;
    c.brake=c.speed>0 ? .8 : 0;
  }
  function gridSlot(index) {
    return [-3-7.5*Math.floor(index/3),[-5.7,0,5.7][index%3]];
  }
  const openingGrid=[[-13,3.2],[-3,-3.2],[-3,3.2],[-13,-3.2]];
  function civilianLane(course,s) {
    if(course.curvatureAt){
      const u=course.worldStation(s), half=course.halfAt(s);
      // Civilian vehicles stay on the boulevard during any route split or merge.
      if(course.id==='tuzla')return 4.9;
      if(course.id==='mangalia')return course.reverse?4.7:-4.7;
      return Math.min(4.4,half-2.6)-.54*smooth((u-1740)/135)*smooth((2790-u)/135);
    }
    if (course.reverse) return 4.8;
    const {start,end}=course.ramp;
    // Leave the stunt landing and its merge clear. Both transitions start on
    // the approaches so civilian vehicles do not cross the apron.
    const clear=smooth((s-start+185)/104)*smooth((end+185-s)/104);
    return BSR.mix(4.8,-6.6,clear);
  }
  function vehiclePerformance(model) {
    const score=carModel=>(carModel?.topSpeed??1)*.68+(carModel?.acceleration??1)*.32;
    const catalog=BSR.carsCatalog||[];
    const scores=catalog.map(score);
    const minimum=scores.length?Math.min(...scores):score(model);
    const maximum=scores.length?Math.max(...scores):score(model);
    return clamp((score(model)-minimum)/(maximum-minimum||1),0,1);
  }
  function spacedPickups(candidates,targetCount,minimumGap,routeStart,routeEnd,loopLength=0) {
    let best=[],bestVariance=Infinity;
    const selected=[];
    function evaluate() {
      if(!selected.length)return;
      const gaps=[];
      if(loopLength){
        for(let i=0;i<selected.length;i++){
          const next=selected[(i+1)%selected.length][0]+(i===selected.length-1?loopLength:0);
          gaps.push(next-selected[i][0]);
        }
      }else{
        if(selected.length===1)gaps.push(routeEnd-routeStart);
        else for(let i=1;i<selected.length;i++)gaps.push(selected[i][0]-selected[i-1][0]);
      }
      if(gaps.some(gap=>gap+1e-6<minimumGap))return;
      const balancedGaps=loopLength?gaps:[selected[0][0]-routeStart,...gaps,routeEnd-selected[selected.length-1][0]];
      const mean=balancedGaps.reduce((sum,gap)=>sum+gap,0)/balancedGaps.length;
      const variance=balancedGaps.reduce((sum,gap)=>sum+(gap-mean)**2,0);
      if(selected.length>best.length || selected.length===best.length&&variance<bestVariance){
        best=selected.map(pickup=>pickup.slice());
        bestVariance=variance;
      }
    }
    function search(index){
      if(selected.length>targetCount||selected.length+candidates.length-index<best.length)return;
      if(index===candidates.length){evaluate();return;}
      search(index+1);
      selected.push(candidates[index]);
      search(index+1);
      selected.pop();
    }
    search(0);
    return best.length?best:[candidates[0].slice()];
  }
  function nitroPickupLayout(course,performance) {
    const authored=course.nitroPickups;
    if(!authored?.length)return [];
    const density=BSR.mix(.84,.62,performance);
    // Keep collectibles on authored lines, with an extra slow-car opportunity on Mamaia's short lap.
    const minimumGap=BSR.mix(course.id==='mamaia'?500:540,850,performance);
    if(course.lapLength){
      const laps=course.laps||1;
      const firstLap=authored.filter(([station])=>station>=0&&station<course.lapLength);
      const targetPerLap=Math.max(1,Math.floor(Math.round(authored.length*density)/laps));
      const pattern=spacedPickups(firstLap,targetPerLap,minimumGap,0,course.lapLength,course.lapLength);
      return Array.from({length:laps},(_,lap)=>pattern.map(([station,lane])=>[station+lap*course.lapLength,lane])).flat();
    }
    const targetCount=Math.max(1,Math.round(authored.length*density));
    return spacedPickups(authored,targetCount,minimumGap,course.START,course.FINISH);
  }
  class Race {
    constructor(event = events[0],{model=BSR.carsCatalog?.[0],color='#137ab8'} = {}) {
      event=events.find(item=>item.id===event.id) || event;
      this.course = event.surfaceTrack==='mamaia' ? BSR.makeMamaiaCourse(event.laps)
        : event.surfaceTrack ? BSR.makeCoastCourse(event.surfaceTrack,event.laps,event.reverse)
        : event.reverse ? reverseTrack : track;
      this.rivalSpecs=event.trial ? [] : rivals.slice(0,event.opponents);
      if(event.difficulty==='opening'&&this.rivalSpecs.length>0) {
        const tail=this.rivalSpecs[this.rivalSpecs.length-1];
        this.rivalSpecs[this.rivalSpecs.length-1]={...tail,pace:tail.pace-.022,reserve:tail.reserve+.06};
      }
      const legacyGrid=!event.reverse && !event.trial && event.opponents===3;
      const playerGrid=legacyGrid ? openingGrid[0] : gridSlot(event.trial ? 1 : this.rivalSpecs.length);
      this.cars=[car(0,...playerGrid,color),...this.rivalSpecs.map((rival,i)=>{
        const position=legacyGrid ? openingGrid[i+1] : gridSlot(i);
        return car(i+1,...position,rival.color);
      })];
      this.player = this.cars[0];
      this.player.model = model;
      this.carPerformance=vehiclePerformance(model);
      this.nitroPickups=nitroPickupLayout(this.course,this.carPerformance);
      this.player.wheelRadius = (model?.id==='logan-2005' ? BSR.loganSpec.wheelRadius : wheelRadii[model?.id]) ??
        this.player.wheelRadius;
      this.handling = Object.fromEntries(Object.entries(standardHandling).map(([key,fallback])=>
        [key,Number.isFinite(model?.[key]) ? clamp(model[key],.82,1.35) : fallback]));
      // Set the field's response to the selected car at the grid. Race position
      // and the size of the gap do not change these multipliers during the run.
      const {topSpeed,acceleration,grip}=this.handling;
      const profile=RIVAL_PROFILES[event.difficulty] || RIVAL_PROFILES.opening;
      const trackOffset=TRACK_RIVAL_OFFSETS[event.surfaceTrack || 'waterfront'] || TRACK_RIVAL_OFFSETS.waterfront;
      const paceAdjustment=clamp((topSpeed-1)*.56+(acceleration-1)*.12,-.025,.08);
      this.difficulty={...profile,pace:clamp(profile.pace+trackOffset.pace+paceAdjustment,.925,1.14),
        acceleration:profile.acceleration*clamp(1+(acceleration-1)*.21,.99,1.055),
        corner:clamp(profile.corner+trackOffset.corner+(grip-1)*.22,0,1)};
      const circuitGripCorrection=this.course.id==='mamaia' ? .20+.15*this.carPerformance : 0;
      this.rivalCircuitGrip=BSR.mix(.97,grip,circuitGripCorrection);
      this.rivalTuning=Object.freeze({track:event.surfaceTrack || 'waterfront',
        reference:'tuzla',vehiclePerformance:this.carPerformance,paceAdjustment,
        circuitGripCorrection,circuitGrip:this.rivalCircuitGrip,
        trackOffset:Object.freeze({...trackOffset}),profile:Object.freeze({...this.difficulty})});
      this.event=eventForCar(event,model);
      this.wet = event.weather==='storm';
      this.time = 0;
      this.order = [];
      this.result = null;
      this.nextCut = event.elimination ? (event.firstCut ?? event.cutInterval ?? GRACE) : Infinity;
      this.lastCut = null;
      this.collected = new Uint8Array(this.nitroPickups.length);
      this.gateRanks=event.points ? new Uint8Array(this.course.checkpoints.length) : null;
      if(event.points)for(const car of this.cars)car.points=0;
      this.traffic = [];
      this.obstacles = [];
      this.crossed = [];
      this.crossedGates = [];
      this.trafficIndex = 0;
      this.trafficSpawns = trafficPlan(event,this.course);
    }
    get activeCount() {
      return this.cars.filter(c=>!c.eliminated).length;
    }
    place() {
      const { player } = this;
      if (this.result) return this.result.place;
      if (this.gateRanks) return this.pointsPlace();
      return 1 + this.cars.filter(c => c !== player && !c.eliminated && (c.done || c.s > player.s + .01 ||
        (Math.abs(c.s-player.s) <= .01 && player.s < 0))).length;
    }
    step(input,dt = FIXED) {
      const { FINISH, END, checkpoints, isGravel } = this.course;
      if (this.event.elimination && this.result) return;
      this.updateTraffic(dt);
      const obstacles = this.obstacles;
      obstacles.length = 0;
      for (const car of this.cars) if (!car.eliminated) obstacles.push(car);
      for (const car of this.traffic) obstacles.push(car);
      const crossed = this.crossed;
      crossed.length = 0;
      const gates = this.gateRanks ? this.crossedGates : null;
      if (gates) gates.length = 0;
      for (const c of this.cars) {
        if (c.eliminated) continue;
        c.previousS = c.s;
        c.previousD = c.d;
        c.previousHeight = c.altitude;
        c.previousSlip = c.slip;
        c.previousStuntRoll = c.stuntRoll;
        if (c.done) {
          rollOut(c,dt,END);
          continue;
        }
        c.hurt = Math.max(0,c.hurt-dt);
        c.scrape = Math.max(0,c.scrape-3.8*dt);
        c.impact = Math.max(0,c.impact-2.9*dt);
        c.impactCooldown = Math.max(0,c.impactCooldown-dt);
        c.crashTimer = Math.max(0,c.crashTimer-dt);
        c.landing = Math.max(0,c.landing-2.7*dt);
        c.packRecovery = Math.max(0,c.packRecovery-dt);
        c.pickupTimer = Math.max(0,c.pickupTimer-dt);
        c.gravel = !c.airborne && isGravel(c.s,c.d);
        if (!c.id) this.drive(c,input,dt);
        else this.rival(c,this.rivalSpecs[c.id-1],dt,obstacles);
        const travel = c.airborne ? c.speed*dt*(1-.35*smooth(c.airTime/.83)) :
          Math.hypot((c.s-c.previousS)*basis(this.course,c.s,c.d).ratio,c.d-c.previousD);
        c.wheelPhase = (c.wheelPhase+travel/c.wheelRadius)%FULL_ROLL;
        while (c.splits.length < checkpoints.length && c.s >= checkpoints[c.splits.length]) {
          const fraction = clamp((checkpoints[c.splits.length]-c.previousS)/(c.s-c.previousS || 1),0,1);
          if(gates)gates.push({car:c,gate:c.splits.length,fraction});
          c.splits.push(this.time + dt * fraction);
        }
        if (c.s >= FINISH) {
          c.s = FINISH;
          stopBoost(c);
          if (this.event.elimination) c.speed = 0;
          else {
            c.done = c.splits[checkpoints.length - 1];
            crossed.push(c);
          }
        }
      }
      this.collectNitro();
      this.bump(dt);
      this.bumpTraffic(dt);
      this.chargeFromDraft(dt);
      this.time += dt;
      crossed.sort((a,b) => a.done-b.done || a.id-b.id);
      this.order.push(...crossed);
      if(gates){
        gates.sort((a,b)=>a.fraction-b.fraction || a.car.id-b.car.id);
        for(const {car,gate} of gates)car.points+=this.cars.length-this.gateRanks[gate]++;
      }
      if (this.event.elimination) {
        if (this.time+1e-8 >= this.nextCut) this.cutLast();
      } else if (this.player.done && !this.result) {
        if(!gates || this.order.length===this.cars.length || this.time>=this.player.done+24){
          const place=gates ? this.pointsPlace() : this.order.indexOf(this.player)+1;
          this.result={place,time:this.player.done,reason:'finished'};
        }
      }
    }
    pointsPlace() {
      const p=this.player;
      return 1+this.cars.filter(c=>c!==p &&
        (c.points>p.points || (c.points===p.points && (p.done && c.done ? c.done<p.done : c.s>p.s)))).length;
    }
    cutLast() {
      const racers=this.cars.filter(c=>!c.eliminated);
      const standings=racers.sort((a,b)=>b.s-a.s || b.speed-a.speed || b.id-a.id);
      const last=standings.pop();
      const place=standings.length+1;
      last.eliminated=true;
      stopBoost(last);
      this.lastCut={car:last,time:this.time,place};
      this.nextCut+=this.event.cutInterval ?? CUT_INTERVAL;
      if (last!==this.player && place>2) return;
      const survived=last!==this.player;
      this.player.done=this.time;
      this.result={place:survived ? 1 : place,time:this.time,reason:survived ? 'survived' : 'eliminated'};
      this.nextCut=Infinity;
    }
    updateTraffic(dt) {
      const {course,player}=this;
      while (this.trafficIndex<this.trafficSpawns.length) {
        const index=this.trafficIndex, {s,type:typeIndex}=this.trafficSpawns[index];
        if (s>player.s+530) break;
        this.trafficIndex++;
        if (s<player.s+405) continue;
        const type=civilianTypes[typeIndex%civilianTypes.length],d=civilianLane(course,s);
        if(this.traffic.length>=3)continue;
        const cruise=type.cruise*(course.curvatureAt?1.12:1)*(this.wet?.97:1);
        this.traffic.push({...car(1000+index,s,d,type.color),...type,traffic:true,cruise,speed:cruise,throttle:false});
      }
      for (let i=this.traffic.length-1;i>=0;i--) {
        const c=this.traffic[i];
        if (c.s<player.s-355 || c.s>player.s+890) {
          this.traffic.splice(i,1);
          continue;
        }
        c.previousS=c.s;
        c.previousD=c.d;
        c.previousSlip=c.slip;
        const limit=course.END-c.length*.5-2;
        let goal=Math.min(c.cruise,Math.sqrt(Math.max(0,8*(limit-c.s))));
        for (const other of this.traffic) {
          const gap=other.s-c.s-(other.length+c.length)*.5;
          if (other.s>c.s && gap<44) goal=Math.min(goal,other.speed+clamp((gap-10)*.6,-7,14));
        }
        const nextSpeed=approach(c.speed,Math.max(0,goal),dt*(goal<c.speed ? 5 : 2.2));
        c.brake=nextSpeed<c.speed-.001 ? .6 : 0;
        c.speed=nextSpeed;
        const travel=c.speed*dt;
        const frame=basis(course,c.s,c.d);
        c.s=Math.min(limit,c.s+travel/frame.ratio);
        c.d=civilianLane(course,c.s);
        const lateral=(c.d-c.previousD)/dt;
        c.slip=Math.atan2(lateral,Math.max(1,c.speed));
        c.wheelPhase=(c.wheelPhase+Math.hypot(travel,lateral*dt)/c.radius)%FULL_ROLL;
      }
    }
    collectNitro() {
      const {nitroPickups}=this;
      for (let i=0;i<nitroPickups.length;i++) {
        if (this.collected[i]) continue;
        const [s,d] = nitroPickups[i];
        let recipient=null, earliest=Infinity, closest=Infinity;
        for(const c of this.cars){
          if (c.nitro>=.998 || c.eliminated || c.done) continue;
          const enter=pickupEntry(this.course,c,s,d);
          if (!Number.isFinite(enter) || enter>earliest) continue;
          const across=Math.abs(BSR.mix(c.previousD,c.d,enter)-d);
          if (enter===earliest && across>=closest) continue;
          recipient=c;
          earliest=enter;
          closest=across;
        }
        if(!recipient)continue;
        this.collected[i]=1;
        recipient.pickupTimer=.85;
        recipient.pickupCount++;
        charge(recipient,PICKUP_CHARGE);
      }
    }
    chargeFromDraft(dt) {
      const car=this.player;
      car.drafting=false;
      if (car.speed<24 || car.airborne || car.done || car.crashTimer>0 || car.hurt>0 ||
        Math.abs(car.velocitySlip)>.28) return;
      let strength=0;
      for (const rival of this.cars) {
        const gap=raceGap(this.course,rival.s,car.s);
        if (gap<5 || gap>18 || rival.eliminated || rival.done || rival.airborne ||
          rival.crashTimer>0 || rival.speed<20) continue;
        const alignment=1-smooth(Math.abs(rival.d-car.d)/1.8);
        const distance=smooth((gap-5)/2)*(1-smooth((gap-11)/7));
        strength=Math.max(strength,alignment*distance);
      }
      if (strength<=0) return;
      car.drafting=true;
      charge(car,DRAFT_CHARGE*strength*dt);
    }
    drive(c,input,dt) {
      const {at,edge,halfAt}=this.course;
      const ramp=this.course.rampAt?.(c.s) ?? this.course.ramp;
      const {topSpeed,acceleration,grip,drift}=this.handling;
      const surface=surfaceFor(this.course,c);
      const wetGrip=(this.wet ? WET_GRIP : 1)*surface.grip;
      const road = at(c.s), k = road.k;
      const steer = input.steer || 0;
      const rampEntryEnd = ramp.launch-46;
      if (c.s >= ramp.start-165 && c.s < rampEntryEnd) {
        const side = ramp.side || 1;
        if (steer*side > .15 && c.d*side > 4.5) c.rampIntent = true;
        else if (c.d*side < 3.6) c.rampIntent = false;
      }
      const driftRequest=input.drift && input.drift===Math.sign(steer);
      if (driftRequest && canStartDrift(c,input.drift)) {
        c.driftQualified = false;
        c.chain = c.driftChargeTime = 0;
        c.slide = input.drift;
        c.driftRelease = DRIFT_RELEASE;
      }
      const steeringWithSlide = steer*c.slide;
      if (c.slide) {
        if (steeringWithSlide > .16) c.driftRelease = DRIFT_RELEASE;
        else c.driftRelease -= dt*(steeringWithSlide < -.15 ? 1.2 : .62);
        if (c.airborne || c.hurt > 0 || c.speed < 20 || (c.driftRelease <= 0 && c.driftBlend < .025)) {
          if (c.driftQualified && !c.hurt && !c.airborne) c.exitWindow = .92;
          c.slide = 0;
        }
      }
      const recovery = smooth(c.crashTimer/.78);
      updateBoost(c,input.boost,dt);
      c.boostRunoff = Math.max(0,c.boostRunoff-.28*dt);
      c.throttle = input.throttle !== false || c.boost > 0;
      c.engineLoad=c.throttle ? 1 : 0;
      const stepIn = Math.abs(steer)>Math.abs(c.steer) && steer*c.steer>=0;
      const rate=stepIn ? BSR.mix(4.0,2.95,smooth((c.speed-26)/55)) : 5.6;
      const driftTarget=c.slide ? smooth(c.driftRelease/DRIFT_RELEASE) : 0;
      c.driftBlend=approach(c.driftBlend,driftTarget,dt*4.5);
      c.steer=approach(c.steer,steer,rate*(c.slide ? .78 : 1)*dt);
      if (c.airborne) { this.fly(c,dt); return; }
      const ahead = at(c.s + c.speed*.39).k;
      const curve = clamp(Math.max(Math.abs(k),Math.abs(ahead)) * 91,0,1);
      const controlled = !!(c.slide && c.slide === Math.sign(k) && !c.hurt);
      const slideLoad=c.driftBlend;
      const verge = (c.d<edge(c.s,-1)+.15 || c.d>edge(c.s,1)-.15) && !c.route;
      const line = Math.max(0,-Math.sign(k)*c.d-2) * curve;
      const boost = c.boostThrust;
      const top = TOP_SPEED*topSpeed - cornerLoss(curve,Number(controlled)*slideLoad,grip*wetGrip) - line*.62 -
        (verge ? 10 : 0) - surface.speedLoss + (boost+c.boostRunoff)*BOOST_SPEED;
      const targetSpeed = Math.min(top,this.course.curvatureAt ? circuitSpeed(this.course,c,grip*wetGrip) : Infinity)*
        (1-.64*recovery);
      const desiredAcceleration = c.throttle
        ? clamp((targetSpeed-c.speed)*1.62,-17.5*wetGrip,(13.4*acceleration*surface.traction+boost*12)*(1-.84*recovery))
        : -(1.2+c.speed*.036+(c.gravel?1.7:0));
      c.brake = c.throttle ? clamp(-desiredAcceleration/17.5,0,1) : 0;
      c.engineLoad=c.throttle ? clamp(.34+.36*(c.speed/(TOP_SPEED*topSpeed))**2+
        Math.max(0,desiredAcceleration)*.048-c.brake*.60,0,1) : 0;
      const steeringDrag=Math.abs(c.steer)*1.18;
      const driveDrag=BSR.mix(steeringDrag,1.35,slideLoad);
      c.speed = Math.max(0,c.speed+(desiredAcceleration-driveDrag)*dt);
      const response = smooth(c.speed/22) * (.93-.34*smooth((c.speed-42)/48)) * grip * wetGrip;
      const steering = c.steer*(.59+.41*Math.abs(c.steer));
      const turn = steering * response * (1+.06*slideLoad) * (surface===OFF_ROAD ? .88 : 1) * (1-.70*recovery) * dt;
      // The chassis can point into a slide while travelling on a different heading.
      let travel = clamp(c.slip-c.velocitySlip+turn,-1.47,1.47);
      if (c.jumpLine!==null) {
        if (c.hurt || c.slide || !Number.isFinite(ramp.end) || c.s>=ramp.end-17 || Math.abs(c.steer)>.72) c.jumpLine=null;
        else {
          // Hand the car back to the driver's line after the apron merges.
          const support=1-smooth((c.s-ramp.merge-26)/(ramp.end-ramp.merge-43));
          const heading=jumpHeading(this.course,ramp,c.s,c.d,c.jumpLine)+c.steer*.27;
          travel=BSR.mix(travel,heading,(1-Math.exp(-7.5*dt))*support);
        }
      }
      let slipTarget = c.steer*.035;
      if (c.slide) {
        slipTarget = c.slide*clamp((.18+c.steer*c.slide*.09)*drift,.05,.34)*slideLoad;
      }
      if (recovery) slipTarget = c.crashYaw*recovery;
      if (c.gravel) slipTarget += c.steer*.055;
      const correction=c.slide ? (steeringWithSlide<-.15 ? 1.19 : .91) : .68;
      const sideslip = approach(c.velocitySlip,slipTarget,correction*dt);
      c.slip = travel+sideslip;
      this.groundMove(c,dt,travel,road.h,ramp);
      driftCharge(c,controlled,Math.abs(c.d)<halfAt(c.s)-1.65,dt);
    }
    groundMove(c,dt,travel,heading,ramp=this.course.rampAt?.(c.s) ?? this.course.ramp) {
      const {at}=this.course;
      const manual = travel !== undefined;
      const pace = c.speed*(1-.10*Math.min(1,Math.abs(c.velocitySlip)));
      const lateral = manual ? Math.sin(travel)*pace : clamp(c.lateral,-c.speed*.55,c.speed*.55);
      const along = manual ? Math.cos(travel)*pace : Math.sqrt(Math.max(0,c.speed*c.speed-lateral*lateral)) *
        (1 - .10*Math.abs(c.velocitySlip));
      const wallTime = c.wallTime;
      if (manual) c.lateral = lateral;
      const resolvedAlong = this.move(c,along,lateral,dt);
      const hit = c.wallTime > wallTime;
      if (manual) {
        // The road basis rotates under the car. Keep its travel direction in world space.
        const headingChange = at(c.s).h-heading;
        const direction = (hit ? Math.atan2(c.lateral,Math.max(1,resolvedAlong)) : travel)-headingChange;
        c.slip -= headingChange;
        if (hit) c.slip = approach(c.slip,direction,3.8*dt);
        c.velocitySlip = c.slip-direction;
      } else c.velocitySlip = c.slip-Math.atan2(c.lateral,Math.max(1,along));
      if (!c.id && c.rampIntent && !c.route && c.s >= ramp.start && c.s < ramp.launch-46 &&
          (c.d-ramp.center(c.s))*(ramp.side || 1) >= .24 && ramp.contains(c.s,c.d,.23)) c.route = true;
      if (c.previousS < ramp.launch && c.s >= ramp.launch &&
          ramp.contains(c.previousS,c.previousD,.22) && ramp.contains(ramp.launch,c.d,.22)) {
        const b = basis(this.course,c.s,c.d);
        c.airborne = true;
        c.airRamp=ramp;
        c.route = true;
        const direction = c.slip-c.velocitySlip;
        const offset=c.d-ramp.center(ramp.launch);
        c.jumpLine=(manual||ramp.side) && !hit && Math.abs(direction)<.31 && Math.abs(offset)<ramp.halfAt(ramp.launch)-.75
          ? clamp(offset,-1.85,1.85) : null;
        const launchPace = hit ? Math.min(pace,c.speed) : pace;
        const flightAlong = manual ? Math.cos(direction)*launchPace : along;
        const flightSide = manual ? Math.sin(direction)*launchPace : c.lateral;
        c.airX = flightAlong*b.sin + flightSide*b.cos;
        c.airZ = flightAlong*b.cos - flightSide*b.sin;
        c.altitude = deck(ramp,ramp.launch,c.d,true);
        c.airY = at(c.s,c.d).y + c.altitude;
        const slope = (c.altitude-deck(ramp,ramp.launch-2,c.d,true))/2;
        c.climb = clamp(flightAlong * slope,.75,12.2);
        c.airTime = 0;
        c.stuntContact = c.hurt > 0;
        c.stuntResult = '';
        const bank = ramp.bank ? ramp.bank(ramp.launch,c.d) : 0;
        const movingFast = flightAlong >= 42;
        c.rollDirection = movingFast && Math.abs(bank) >= .105 ? Math.sign(bank) : 0;
        c.rollStart = c.rollDirection ? bank*.52 : 0;
        c.stuntRoll = c.rollStart;
        c.previousStuntRoll = c.stuntRoll;
        c.roll = bank-c.stuntRoll;
        const landingY = at(ramp.land,ramp.center(ramp.land)).y+deck(ramp,ramp.land,ramp.center(ramp.land),false);
        const height = Math.max(.15,c.airY-landingY);
        const expectedTime = (c.climb+Math.sqrt(c.climb*c.climb+2*AIR_GRAVITY*height))/AIR_GRAVITY;
        c.rollDuration = clamp(expectedTime*.91,.72,1.32);
      } else {
        const onDeck = ramp.contains(c.s,c.d,.12) &&
          (c.s < ramp.launch || c.s >= ramp.land);
        c.altitude = onDeck ? deck(ramp,c.s,c.d) : approach(c.altitude,0,4.2*dt);
        if (!onDeck || c.s >= ramp.end) c.route = false;
        const pitch = onDeck ? Math.atan2(deck(ramp,c.s+1,c.d,c.s < ramp.launch)-deck(ramp,c.s-1,c.d,c.s < ramp.launch),2) : 0;
        c.pitch = approach(c.pitch,pitch,dt*.7);
        if (!c.id) {
          const bank = onDeck && ramp.bank ? ramp.bank(c.s,c.d) : 0;
          const impactLean = c.crashTimer ? c.impactSide*Math.min(.12,c.crashTimer*.11) : 0;
          c.roll = approach(c.roll,bank-.087*c.steer-.005*c.lateral+impactLean,dt*(Math.abs(c.roll)>.5 ? 7.5 : 1.9));
        }
      }
    }
    fly(c,dt) {
      const {at,contact}=this.course;
      const ramp=c.airRamp ?? this.course.ramp;
      const b = basis(this.course,c.s,c.d);
      c.airTime += dt;
      if (c.jumpLine!==null && (c.hurt || c.crashTimer)) c.jumpLine=null;
      c.airX += (b.cos*c.steer*3.4+b.sin*c.boostThrust*2.7)*dt;
      c.airZ += (-b.sin*c.steer*3.4+b.cos*c.boostThrust*2.7)*dt;
      c.speed = Math.hypot(c.airX,c.airZ);
      if (c.jumpLine!==null) {
        const heading=b.h+jumpHeading(this.course,ramp,c.s,c.d,c.jumpLine)+c.steer*.16;
        const direction=Math.atan2(c.airX,c.airZ);
        const delta=Math.atan2(Math.sin(heading-direction),Math.cos(heading-direction));
        const corrected=direction+delta*(1-Math.exp(-5.8*dt));
        c.airX=Math.sin(corrected)*c.speed;
        c.airZ=Math.cos(corrected)*c.speed;
      }
      const along = Math.max(0,c.airX*b.sin + c.airZ*b.cos);
      const lateral = c.airX*b.cos - c.airZ*b.sin;
      const direction = Math.atan2(lateral,Math.max(1,along));
      c.slip = approach(c.slip,direction+c.steer*.092,dt*2.7);
      c.velocitySlip = c.slip-direction;
      c.lateral = lateral;
      c.brake = 0;
      c.airY += (c.climb-AIR_GRAVITY*dt*.5)*dt;
      c.climb -= AIR_GRAVITY*dt;
      this.move(c,along,lateral,dt,c.airY);
      if (c.hurt) {
        const next = basis(this.course,c.s,c.d);
        const magnitude = Math.hypot(along,c.lateral);
        const retained = magnitude > 0 ? Math.min(1,c.speed/magnitude) : 0;
        c.airX = (along*next.sin + c.lateral*next.cos)*retained;
        c.airZ = (along*next.cos - c.lateral*next.sin)*retained;
      }
      const roadY = at(c.s,c.d).y;
      c.altitude = c.airY - roadY;
      c.pitch = approach(c.pitch,clamp(Math.atan2(c.climb,c.speed),-.22,.19),1.2*dt);
      c.roll = approach(c.roll,-c.steer*.11,dt*1.22);
      if (c.rollDirection) {
        const progress = clamp(c.airTime/c.rollDuration,0,1);
        const turn = (1-Math.cos(progress*Math.PI))*.5;
        const desired = c.rollStart*(1-turn)+c.rollDirection*FULL_ROLL*turn;
        c.stuntRoll = approach(c.stuntRoll,desired,dt*14.8);
      }
      const landingDeck = c.s >= ramp.land && c.s < ramp.end && ramp.contains(c.s,c.d,.36);
      const lift = landingDeck ? deck(ramp,c.s,c.d,false) : 0;
      if (c.climb <= 0 && c.altitude <= lift) {
        const slope = ramp.slope(c.s);
        const residualRoll = c.stuntRoll - Math.round(c.stuntRoll/FULL_ROLL)*FULL_ROLL;
        const clean = landingDeck && Math.abs(lateral-along*slope/b.ratio) < 14 && !c.stuntContact &&
          Math.abs(residualRoll) < .57;
        const rolled = clean && Math.abs(c.stuntRoll)>5.5;
        c.airborne = false;
        c.airRamp=null;
        c.shortcut = clean;
        c.route = landingDeck;
        c.stuntResult = rolled ? 'roll' : clean ? 'land' : 'rough';
        c.stuntFeedbackEnd=ramp.land+123;
        c.stuntCount += Number(rolled);
        // Keep the remaining roll in the regular suspension angle and reset
        // the accumulated revolution so successive flights start at zero.
        c.roll += residualRoll;
        c.stuntRoll = c.previousStuntRoll = 0;
        c.landImpact = clamp(Math.abs(c.climb)*.075+(clean ? .05 : .38),.32,1);
        c.landing = c.landImpact;
        c.altitude = lift;
        c.speed = Math.max(14,Math.hypot(c.airX,c.airZ)*(clean ? .996 : .69));
        c.brake = clean ? .24 : .96;
        c.lateral = clamp(lateral,-7,7);
        const touchdown = basis(this.course,c.s,c.d);
        c.slip -= touchdown.h-b.h;
        const direction = Math.atan2(c.airX*touchdown.cos-c.airZ*touchdown.sin,
          Math.max(1,c.airX*touchdown.sin+c.airZ*touchdown.cos));
        // On a clean landing, the loaded front tires redirect some momentum in the steered direction.
        const grip = clean ? clamp((c.slip-direction+c.steer*.16)*.82,-.24,.24) : 0;
        c.velocitySlip = c.slip-direction-grip;
        if (!c.id && c.airTime > .30) charge(c,Math.min(c.airTime*AIRTIME_CHARGE_RATE,AIRTIME_CHARGE_MAX)+
          (rolled ? BARREL_ROLL_CHARGE : clean ? CLEAN_LANDING_CHARGE : 0));
      }
      if (contact(c.s,c.d,c.slip,c.altitude)) this.move(c,0,0,dt);
    }
    move(c,along,lateral,dt,airY) {
      const {at,edge,contact,CAR_HALF_W,CAR_HALF_L}=this.course;
      const span = Math.hypot(along,lateral)*dt + 2.5*Math.abs(c.slip-c.previousSlip);
      const increments = clamp(Math.ceil(span/.51),1,8);
      let stepForward = along*dt/increments, stepSide = lateral*dt/increments, severity = 0;
      let normalSpeed = 0, normalX = 0, normalZ = 0;
      for (let i=1;i<=increments;i++) {
        const b = basis(this.course,c.s,c.d);
        c.s += stepForward/b.ratio;
        c.d += stepSide;
        const slip = c.previousSlip + (c.slip-c.previousSlip)*i/increments;
        const left = edge(c.s,-1), right = edge(c.s,1);
        if (c.d <= left || c.d >= right) {
          // Keep the car on the inside of a retaining rail even if it entered
          // a rapidly narrowing section during a bad jump.
          const side = c.d > right ? 1 : -1;
          const footprint = CAR_HALF_W*Math.abs(Math.cos(slip))+CAR_HALF_L*Math.abs(Math.sin(slip));
          c.d = clamp(c.d,left+footprint+.08,right-footprint-.08);
          severity = Math.max(severity,Math.abs(stepSide)*increments/dt,6);
          const closing = side*stepSide*increments/dt;
          if (closing>normalSpeed) {
            normalSpeed = closing;
            normalX = -side*b.cos;
            normalZ = side*b.sin;
          }
          if (stepSide*side>0) stepSide = 0;
          c.scrapeSide = side;
        }
        for (let j=0;j<4;j++) {
          const altitude = airY === undefined ? c.altitude :
            airY-at(c.s,c.d).y;
          const hit = contact(c.s,c.d,slip,altitude);
          if (!hit) break;
          let inward = hit.x*b.cos - hit.z*b.sin;
          const ahead = hit.x*b.sin + hit.z*b.cos;
          const push = hit.depth + .005;
          if (hit.object.type === 'barrier' && inward*hit.object.side>0) inward = -inward;
          c.s += ahead*push/b.ratio;
          c.d += inward*push;
          const blocked = Math.max(0,-(stepForward*ahead + stepSide*inward));
          stepForward = Math.max(0,stepForward + ahead*blocked);
          stepSide += inward*blocked;
          const closing = blocked*increments/dt;
          if (closing>normalSpeed) {
            normalSpeed = closing;
            normalX = ahead*b.sin+inward*b.cos;
            normalZ = ahead*b.cos-inward*b.sin;
          }
          severity = Math.max(severity,closing,hit.depth*14,.8);
          c.scrapeSide = hit.object.side || (inward < 0 ? 1 : -1);
        }
      }
      if (!severity) return along;
      const hard = normalSpeed>=24 && c.speed>31;
      if (c.hurt <= 0) {
        c.speed *= 1-clamp(.045+severity*.011,.045,.30);
      }
      c.speed = Math.max(3,c.speed-(8.4+severity*.96)*dt);
      c.hurt = .145;
      if (c.airborne) c.stuntContact = true;
      c.scrape = clamp(.28+severity*.052,.28,1);
      c.wallTime += dt;
      c.slide = 0;
      c.lateral = stepSide*increments/dt;
      recordImpact(this.course,c,normalX,normalZ,normalSpeed,hard);
      return stepForward*increments/dt;
    }
    rival(c,spec,dt,obstacles) {
      const {at,halfAt,CAR_HALF_W,CAR_HALF_L}=this.course;
      const ramp=this.course.rampAt?.(c.s) ?? this.course.ramp;
      const surface=surfaceFor(this.course,c);
      const profile=this.difficulty, wetGrip=(this.wet ? WET_GRIP : 1)*surface.grip;
      const k = at(c.s).k;
      const preview = at(c.s+c.speed*.61).k;
      const limit = halfAt(c.s)-2.15;
      const player=this.player;
      const landingAhead=(player.jumpLine!==null ||
        player.route && player.s>=ramp.launch-43) &&
        !ramp.side && player.s<ramp.merge+30 && c.s>=ramp.land-76 && c.s<ramp.merge+38 &&
        Math.abs(player.s-c.s)<95;
      // Rivals keep the marked landing and merge lane clear when the player commits.
      const rightLimit=landingAhead
        ? clamp(ramp.center(c.s+18)+(player.jumpLine||0)-4.5,-limit,limit)
        : limit;
      const gridSpacing=smooth(c.s/155);
      let target = clamp(BSR.mix(c.previousD,spec.lane,gridSpacing)+preview*profile.inside,-limit,rightLimit);
      const laneClear=(candidate,except,ahead,behind)=>!obstacles.some(other=>{
        if(other===c || other===except || other.done || (other.route && !(other===player&&landingAhead)))return false;
        const width=(other.width||CAR_HALF_W*2)*.5;
        if(Math.abs(other.d-candidate)>=width+CAR_HALF_W+.48)return false;
        const gap=raceGap(this.course,other.s,c.s);
        const halfLength=other.traffic ? other.length*.5 : CAR_HALF_L;
        return gap>-(behind+halfLength) && gap<ahead+halfLength;
      });
      let leader = null, leaderGap=Infinity, carsBehind=0;
      for (const other of obstacles) {
        if(other===c)continue;
        const gap=raceGap(this.course,other.s,c.s);
        if(profile.risk && !other.traffic && other!==c && other.s<c.s)carsBehind++;
        const closing=Math.max(0,c.speed-other.speed);
        const distance = profile.vision*(other.traffic ? 52+closing*1.35 : 22*spec.nerve+closing*.94);
        const clearance = other.traffic ? other.width*.5+CAR_HALF_W+.68 : 2.8;
        if (other !== c && (!other.route || other===player&&landingAhead&&other.altitude<1.6) &&
          !other.done && gap > 0 && gap < distance &&
          Math.abs(other.d-c.d)<clearance && gap<leaderGap) {
          leader=other;
          leaderGap=gap;
        }
      }
      const pressured=profile.risk && this.nextCut-this.time<5 && carsBehind<2;
      c.passTime = Math.max(0,c.passTime-dt);
      const passing=c.passTarget;
      const margin=passing?.traffic ? passing.length*.5+CAR_HALF_L+5 : 8;
      const passingGap=passing ? raceGap(this.course,passing.s,c.s) : 0;
      const cleared=passing && passingGap< -margin;
      const unavailable=passing && (passing.done || passing.eliminated || !obstacles.includes(passing));
      const blocked=passing && passingGap>26 && !laneClear(c.passLane,passing,14,9);
      if (c.passTime===0 || cleared || unavailable || blocked || landingAhead&&c.passLane>rightLimit){
        c.passLane=null;
        c.passTarget=null;
        c.passTime=0;
      }
      if (leader && leader.speed < c.speed+(pressured?5:3.3) && c.passLane===null && c.hurt<=0) {
        let score = Infinity;
        for (const side of [-1,1]) {
          const clearance = leader.traffic ? leader.width*.5+CAR_HALF_W+1.15 : 3.35;
          const candidate = leader.d+side*clearance;
          const clearDistance=leader.traffic ? Math.min(90,leaderGap+34) : 26;
          if (candidate< -limit || candidate>rightLimit || !laneClear(candidate,leader,clearDistance,12)) continue;
          const cost = Math.abs(candidate-c.d)+Math.abs(target-candidate)*.49-Math.sign(preview)*candidate*.14;
          if (cost < score) {
            score = cost;
            c.passLane = candidate;
            c.passTarget = leader;
            // Hold the chosen line until the vehicle's nose and our tail are clear.
            c.passTime = leader.traffic ? 6 : 3.2;
          }
        }
      }
      if (c.passLane !== null) target = clamp(c.passLane,-limit,rightLimit);
      else if(!leader && c.nitro<.62 && c.s>155){
        const pickup=this.nitroPickups.findIndex(([s,d],i)=>
          !this.collected[i] && s>c.s && s<c.s+85 && d> -limit && d<rightLimit && Math.abs(d-target)<5.4);
        if(pickup>=0){
          const [station,lane]=this.nitroPickups[pickup];
          if(laneClear(lane,null,station-c.s+8,12))
            target=BSR.mix(target,lane,smooth((85-station+c.s)/38));
        }
      }
      if (!ramp.side && c.s > ramp.start-75 && c.s < ramp.start+116) target = Math.min(target,3);
      const branch=this.course.branch, station=this.course.worldStation(c.s);
      let branchApproach=false;
      if(branch && station>=branch.start-(branch.portal?190:32) && station<branch.end){
        const lap=this.course.lapLength?Math.floor(c.s/this.course.lapLength):0;
        if(c.branchLap!==lap) {
          c.branchLap=lap;
          c.branchChoice=c.id%3===0 || c.id%4===0&&c.nitro<.26;
        }
        if(branch.portal&&station>=branch.dividerStart-14&&station<branch.dividerStart+10&&c.d<branch.divider+1.5)
          c.branchChoice=false;
        const previewDistance=branch.portal?Math.min(42,c.speed*.58):Math.min(18,c.speed*.30);
        const center=branch.center(station+previewDistance);
        if(c.branchChoice){
          const entry=smooth((station-branch.start+32)/90);
          const exit=smooth((branch.end-station)/85);
          const entryLane=branch.portal ? BSR.mix(target,6.45,smooth((station-branch.start+190)/109)) : target;
          const desired=BSR.mix(entryLane,center+(branch.portal&&c.id%2?.72:0),entry);
          const clear=laneClear(desired,null,21,8);
          const committed=station>=branch.dividerStart-29 || Math.abs(c.d)>limit;
          if(clear||committed)target=BSR.mix(target,desired,exit);
          branchApproach=!!branch.portal&&station>branch.start-92&&station<branch.portal+20;
        }else target=clamp(target,-limit,limit);
      }
      c.lane = approach(c.lane,target,(5.5+spec.nerve+Number(c.passLane!==null))*wetGrip*dt);
      const recovery = smooth(c.crashTimer/.78);
      const laneRate = c.packRecovery>0 ? 5.4 : 7.7;
      c.lateral = approach(c.lateral,clamp((c.lane-c.d)*3.35,-laneRate,laneRate)*(1-recovery)*wetGrip,(20+spec.nerve*3)*wetGrip*dt);
      const technique=clamp(profile.corner+spec.corner,0,1);
      const controlled=Math.abs(k)>.0038 && (c.slide!==0 || canStartDrift(c)) && c.speed>42 && !c.hurt &&
        (!c.gravel || !!this.course.lapLength) &&
        (!leader || c.passLane!==null);
      if(!controlled && c.slide && c.driftQualified && !c.hurt) c.exitWindow=.92;
      if(!controlled || !c.slide) c.driftQualified=false;
      c.slide=controlled ? Math.sign(k) : 0;
      const yaw=Math.atan2(c.lateral,Math.max(1,c.speed))+clamp(k*11+(controlled ? Math.sign(k)*(.165+technique*.08) : 0),-.35,.35);
      c.slip = approach(c.slip,yaw+c.crashYaw*recovery,(controlled?.95:.76)*dt);
      c.roll = approach(c.roll,-clamp(c.lateral*.011+k*3.2,-.09,.09),.8*dt);
      const braking = at(c.s+spec.brake).k;
      const severity = clamp(Math.max(Math.abs(k),Math.abs(braking)*.91) * 91,0,1);
      const boostPreview=Math.max(Math.abs(preview),Math.abs(at(c.s+c.speed*(1.15+spec.reserve*7)).k));
      const openLane=!leader || c.passLane!==null && Math.abs(c.d-leader.d)>(leader.width||2.1)*.5+CAR_HALF_W+.7;
      const reserve=pressured ? .065 : clamp(profile.boostReserve+spec.reserve,.12,.27);
      const safeBoost=(c.exitWindow>0 || boostPreview<(pressured?.0040:.0023)) &&
        severity<(pressured?.43:.26) && !c.hurt && !c.crashTimer && openLane && (!c.gravel || !!this.course.lapLength);
      const toggle=c.boost>0 ? severity>.57 || branchApproach || (!openLane && leaderGap<21) :
        c.speed>(pressured?47:54) && c.nitro>=reserve && safeBoost && !branchApproach;
      updateBoost(c,toggle,dt);
      c.boostRunoff=Math.max(0,c.boostRunoff-.28*dt);
      const line=Math.max(0,-Math.sign(k)*c.d-2)*severity;
      const surfacePace=1;
      const pace=clamp(profile.pace+spec.pace,.925,1.14)*surfacePace;
      let goal = TOP_SPEED*pace-cornerLoss(severity,controlled ? technique : technique*.50,wetGrip)-line*.62-
        surface.speedLoss+(c.boostThrust+c.boostRunoff)*BOOST_SPEED;
      if(this.course.curvatureAt)goal=Math.min(goal,circuitSpeed(this.course,c,wetGrip*this.rivalCircuitGrip));
      if (leader) {
        const xGap=Math.abs(leader.d-c.d);
        const stationGap=leaderGap;
        if (leader.traffic && xGap<leader.width*.5+CAR_HALF_W+.2) {
          const gap=stationGap-leader.length*.5-CAR_HALF_L;
          const closingMargin=Math.sign(gap-7)*Math.sqrt(Math.abs(gap-7)*18*wetGrip);
          goal=Math.min(goal,leader.speed+closingMargin);
        } else if (!leader.traffic && xGap<2.05 && stationGap<11) {
          goal=Math.min(goal,leader.speed+clamp((stationGap-4.6)*2.1,-7,11));
        }
      }
      if (c.hurt>0 || c.packRecovery>0) goal -= c.hurt>0 ? 9 : 3.2;
      const acceleration = clamp((goal*(1-.64*recovery)-c.speed)*1.62,-17.5*wetGrip,
        (13.4*profile.acceleration*surface.traction+12*c.boostThrust)*(1-.84*recovery));
      c.brake = clamp(-acceleration/17.5,0,1);
      c.throttle=acceleration>-.85;
      c.engineLoad=c.throttle ? clamp(.34+.36*(c.speed/(TOP_SPEED*pace))**2+
        Math.max(0,acceleration)*.048-c.brake*.60,0,1) : 0;
      c.speed = Math.max(0,c.speed+(acceleration-(controlled?1.35:0))*dt);
      if(c.airborne)this.fly(c,dt);
      else this.groundMove(c,dt,undefined,undefined,ramp);
      driftCharge(c,controlled,Math.abs(c.d)<halfAt(c.s)-1.65,dt);
    }
    bump(dt) {
      const course=this.course, {at,carPose,overlap}=course;
      for (let i=0;i<this.cars.length;i++) {
        const a = this.cars[i];
        for (let j=i+1;j<this.cars.length;j++) {
          const b = this.cars[j];
          if (a.done || b.done || a.eliminated || b.eliminated || Math.abs(raceGap(course,a.s,b.s))>7.5 ||
            Math.abs(a.d-b.d)>5.2) continue;
          const hit = overlap(carPose(a.s,a.d,a.slip,a.altitude),carPose(b.s,b.d,b.slip,b.altitude));
          if (!hit) continue;
          const {x,z,depth} = hit;
          const af = basis(course,a.s,a.d), bf = basis(course,b.s,b.d);
          const [ax,az] = velocity(a,af), [bx,bz] = velocity(b,bf);
          const closing = (bx-ax)*x+(bz-az)*z;
          const push = Math.min(depth+.016,66*dt)*.5;
          const aMoved = separateCar(course,a,af,x,z,push);
          const bMoved = separateCar(course,b,bf,-x,-z,aMoved?push:push*2);
          if (aMoved && !bMoved) separateCar(course,a,af,x,z,push);
          if (closing <= .16) {
            a.slip += af.h-at(a.s).h;
            b.slip += bf.h-at(b.s).h;
            continue;
          }
          // Both cars share the impulse along the contact normal and keep their tangential speed.
          const impulse = closing*.55;
          applyBump(course,a,af,ax+x*impulse,az+z*impulse);
          applyBump(course,b,bf,bx-x*impulse,bz-z*impulse);
          const hard = closing>=25;
          recordImpact(course,a,x,z,closing,hard);
          recordImpact(course,b,-x,-z,closing,hard);
        }
      }
    }
    bumpTraffic(dt) {
      const course=this.course, {at,carPose,overlap,CAR_HALF_L}=course;
      for (const other of this.traffic) {
        const body=carPose(other.s,other.d,other.slip);
        body.w=other.width;
        body.l=other.length;
        body.height=other.height;
        const [vx,vz]=velocity(other,basis(course,other.s,other.d));
        for (const c of this.cars) {
          if (c.done || c.eliminated || Math.abs(raceGap(course,c.s,other.s))>other.length*.85+CAR_HALF_L+3 ||
              Math.abs(c.d-other.d)>other.width*.5+5) continue;
          const hit=overlap(carPose(c.s,c.d,c.slip,c.altitude),body);
          if (!hit) continue;
          const {x,z,depth}=hit, frame=basis(course,c.s,c.d);
          const [cx,cz]=velocity(c,frame);
          const closing=(vx-cx)*x+(vz-cz)*z;
          separateCar(course,c,frame,x,z,Math.min(depth+.025,dt*96));
          if (closing<=.16) {
            c.slip+=frame.h-at(c.s).h;
            continue;
          }
          const impulse=closing*(other.kind==='motorcycle' ? .74 : 1.04);
          applyBump(course,c,frame,cx+x*impulse,cz+z*impulse);
          recordImpact(course,c,x,z,closing,closing>=22);
        }
      }
    }
  }
  Object.assign(BSR,{ Race,FIXED,TOP_SPEED,NITRO_PICKUP_ELEVATION,DRIFT_CHARGE_START,events,starsFor,canStartDrift,eventForCar });
})();
