(() => {
  const {track,clamp,mix,smooth}=BSR;
  const LAP=3500, START=-100, STEP=2, TAU=2*Math.PI;
  // Metres in a fictionalized strip between the Black Sea (+X) and Siutghiol (-X).
  const anchors=[
    [147,-500],[149,-234],[151,80],[153,330],[148,465],
    [109,579],[40,630],[-25,633],[-98,675],[-153,681],[-206,625],
    [-211,534],[-168,427],[-156,243],[-168,36],[-158,-137],
    [-127,-296],[-133,-455],[-101,-570],[-45,-661],[42,-689],[122,-635],[147,-564]
  ];
  const sectors=[[930,'SURF STRAIGHT'],[1740,'BEACH CLUB CHICANE'],
    [2790,'LAKE SIUTGHIOL DIRT BANK'],[LAP,'DUNE HAIRPIN']];
  const wrap=s=>s-Math.floor(s/LAP)*LAP;
  const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

  function component(a,b,c,d,t){
    const t2=t*t;
    return .5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t2+(3*b-a-3*c+d)*t2*t);
  }

  // Flatten the periodic Catmull–Rom spline to a dense arc-length table once.
  const dense=[];
  let length=0;
  const anchor=i=>anchors[(i+anchors.length)%anchors.length];
  for(let i=0;i<anchors.length;i++){
    const a=anchor(i-1),b=anchor(i),c=anchor(i+1),d=anchor(i+2);
    for(let n=0;n<128;n++){
      const t=n/128;
      const x=component(a[0],b[0],c[0],d[0],t);
      const z=component(a[1],b[1],c[1],d[1],t);
      const previous=dense[dense.length-1];
      if(previous)length+=Math.hypot(x-previous.x,z-previous.z);
      dense.push({x,z,length});
    }
  }
  length+=Math.hypot(dense[0].x-dense.at(-1).x,dense[0].z-dense.at(-1).z);
  dense.push({...dense[0],length});
  const scale=LAP/length, count=LAP/STEP, samples=[];
  let segment=0;
  for(let i=0;i<count;i++){
    const station=i*STEP/scale;
    while(dense[segment+1].length<station)segment++;
    const a=dense[segment],b=dense[segment+1];
    const t=(station-a.length)/(b.length-a.length);
    samples.push({x:scale*mix(a.x,b.x,t),z:scale*mix(a.z,b.z,t)});
  }
  let heading=0;
  for(let i=0;i<count;i++){
    const previous=samples[(i+count-1)%count], next=samples[(i+1)%count];
    const angle=Math.atan2(next.x-previous.x,next.z-previous.z);
    heading+=angleDelta(angle,heading);
    samples[i].h=heading;
  }
  const winding=Math.round((heading-samples[0].h)/TAU)*TAU;
  for(let i=0;i<count;i++){
    const previous=samples[(i+count-1)%count], next=samples[(i+1)%count];
    samples[i].k=angleDelta(next.h,previous.h)/(2*STEP);
  }
  samples.push({...samples[0],h:samples[0].h+winding});

  const window=(s,first,last,ease)=>smooth((s-first)/ease)*smooth((last-s)/ease);
  function halfAt(s){
    s=wrap(s);
    return 12.6-2.55*window(s,880,1810,150)-4.5*window(s,1720,2800,160)
      +1.70*window(s,2790,3440,135);
  }
  function curvatureAt(s){
    const sample=wrap(s)/STEP, i=Math.floor(sample);
    return mix(samples[i].k,samples[i+1].k,sample-i);
  }
  function at(s,d=0){
    const u=wrap(s), sample=u/STEP, i=Math.floor(sample);
    const a=samples[i], b=samples[i+1], t=sample-i;
    const h=mix(a.h,b.h,t)+Math.floor(s/LAP)*winding;
    const k=mix(a.k,b.k,t);
    const bank=window(u,2800,3440,150)*clamp(k/.013,-1,1)*.177;
    const dune=window(u,2790,3490,155)*(1.26+.54*Math.sin((u-2810)/71));
    const rise=2.12+.18*Math.sin(TAU*u/LAP)+.085*Math.sin(3*TAU*u/LAP)+dune;
    return {x:mix(a.x,b.x,t)+Math.cos(h)*d,y:rise-bank*clamp(d,-18,18)-.005*Math.abs(d),
      z:mix(a.z,b.z,t)-Math.sin(h)*d,h,k};
  }

  const inactiveRamp={start:Infinity,launch:Infinity,land:Infinity,merge:Infinity,end:Infinity,contains:()=>false};
  function boardwalk(start,launch,land,merge,end,offset,height,approachLength,half,bankAngle=0){
    return {
      start,launch,land,merge,end,half,
      center(s){
        const outerLane=Math.min(offset,halfAt(s)-this.halfAt(s)-.15);
        return mix(outerLane,offset+1.60,window(s,start,end,35));
      },
      slope(s){return this.center(s+.5)-this.center(s-.5);},
      halfAt(s){return half+.72*window(s,land,end,20);},
      deck(s,approach=s<=launch){
        return approach?height*clamp((s-launch+approachLength)/approachLength,0,1)**2:0;
      },
      bank(s,d){
        if(s>launch||!this.contains(s,d))return 0;
        const angle=bankAngle*smooth((s-launch+approachLength)/approachLength);
        return Math.min(angle,Math.atan2(this.deck(s,true)*.9,this.halfAt(s)));
      },
      deckAt(s,d,approach=s<=launch){
        return this.deck(s,approach)+(approach?Math.tan(this.bank(s,d))*(d-this.center(s)):0);
      },
      contains(s,d,clearance=0){
        return s>=start&&s<=end&&Math.abs(d-this.center(s))<=this.halfAt(s)-clearance+1e-8;
      }
    };
  }
  const ramps=[
    boardwalk(143,190,204,256,282,9.3,.82,21,2.95),
    boardwalk(369,416,431,481,507,9.8,.89,22,3.05),
    boardwalk(615,662,678,730,756,9.2,.95,23,3.10),
    boardwalk(2110,2174,2193,2260,2302,10.6,1.10,25,3.65,.115)
  ];
  function rampAt(s){
    const offset=Math.floor(s/LAP)*LAP;
    const lap=wrap(s);
    const authored=ramps.find(ramp=>lap>=ramp.start&&lap<=ramp.end);
    if(!authored||!offset)return authored||inactiveRamp;
    let byOffset=rampOffsets.get(offset);
    if(!byOffset){byOffset=new Map();rampOffsets.set(offset,byOffset);}
    if(byOffset.has(authored))return byOffset.get(authored);
    const shifted={
      start:authored.start+offset,launch:authored.launch+offset,land:authored.land+offset,
      merge:authored.merge+offset,end:authored.end+offset,half:authored.half,
      center:s=>authored.center(s-offset),slope:s=>authored.slope(s-offset),halfAt:s=>authored.halfAt(s-offset),
      deck:(s,approach)=>authored.deck(s-offset,approach),bank:(s,d)=>authored.bank(s-offset,d),
      deckAt:(s,d,approach)=>authored.deckAt(s-offset,d,approach),contains:(s,d,clearance)=>authored.contains(s-offset,d,clearance)
    };
    byOffset.set(authored,shifted);
    return shifted;
  }
  const rampOffsets=new Map();
  function edge(s,side){
    const half=halfAt(s);
    if(side<0)return -half-1.10;
    const ramp=rampAt(s);
    const shoulder=ramp.center?ramp.center(s)+ramp.halfAt(s)+1.70:0;
    return Math.max(half+1.10,shoulder);
  }
  function surfaceHeight(s,d){
    const ramp=rampAt(s);
    const deck=ramp.contains(s,d)&&(s<=ramp.launch||s>=ramp.land)?ramp.deckAt(s,d):0;
    return at(s,d).y+deck;
  }

  const materials={
    'wet-sand':{id:'wet-sand',grip:.96,traction:.96,speedLoss:2.5},
    'loose-sand':{id:'loose-sand',grip:.87,traction:.88,speedLoss:6.5},
    gravel:{id:'gravel',grip:.91,traction:.93,speedLoss:4.5},
    dirt:{id:'dirt',grip:.90,traction:.92,speedLoss:5.8},
    wood:{id:'wood',grip:.97,traction:.99,speedLoss:1.0}
  };
  function surfaceAt(s,d=0){
    const ramp=rampAt(s);
    if(ramp.contains(s,d)&&(s<=ramp.launch||s>=ramp.land))return materials.wood;
    const u=wrap(s);
    if(u<930&&d>-.7)return materials['wet-sand'];
    if(u>=1740&&u<1860)return materials.gravel;
    if(u>=1860&&u<2790)return materials.dirt;
    return materials['loose-sand'];
  }
  // Existing effects can treat the dry sand and lake bank as loose surfaces.
  function isGravel(s,d){
    const surface=surfaceAt(s,d).id;
    return surface==='loose-sand'||surface==='dirt'||surface==='gravel';
  }
  const picks=[[256,9.7],[720,10.2],[1325,-6.8],[1890,-5.7],[2400,5.8],[3025,-10.3]];
  // Beach furniture belongs on the beach, beyond the road barrier.
  const beachProps=[
    {s:1048,side:-1,type:'sunbed'}, {s:1120,side:1,type:'umbrella'},
    {s:1275,side:1,type:'sunbed'}, {s:1470,side:-1,type:'umbrella'},
    {s:1680,side:1,type:'sunbed'}
  ];
  const {CAR_HALF_W,CAR_HALF_L,CAR_HEIGHT,overlap}=track;
  const clearsRoadFootprint=BSR.roadClearanceCheck({at,edge},{end:LAP});
  function sceneryPosition(s,d,angle,w,l){
    const side=d<0?-1:1;
    for(let step=0;step<=45;step++){
      const offset=d+side*step*1.5, p=at(s,offset);
      if(clearsRoadFootprint(p,w,l,p.h+angle))
        return {s,d:offset};
    }
    return null;
  }
  const WALL_THICKNESS=.48, WALL_HEIGHT=.64;
  const barrier=(_s,side)=>side===-1||side===1;
  const wallHeight=()=>WALL_HEIGHT;
  function carPose(s,d,slip,altitude=0){
    const p=at(s,d),yaw=p.h+slip;
    return {s,d,w:2*CAR_HALF_W,l:2*CAR_HALF_L,height:CAR_HEIGHT,
      x:p.x,y:p.y+altitude,z:p.z,yaw,sin:Math.sin(yaw),cos:Math.cos(yaw)};
  }
  function wall(s,side){
    const d=edge(s,side)+side*WALL_THICKNESS*.5;
    const p=at(s,d);
    return {s,d,x:p.x,y:p.y-.08,z:p.z,yaw:p.h,sin:Math.sin(p.h),cos:Math.cos(p.h),
      w:WALL_THICKNESS,l:6.4,height:WALL_HEIGHT+.08,type:'barrier',side};
  }
  function contact(s,d,slip,altitude){
    if(altitude>WALL_HEIGHT||Math.min(d-edge(s,-1),edge(s,1)-d)>3.2)return null;
    const side=d<0?-1:1, object=wall(s,side);
    const hit=overlap(carPose(s,d,slip,altitude),object);
    return hit?{...hit,object}:null;
  }
  const noSolids=()=>[];

  const cachedCourses=new Map();
  function makeMamaiaCourse(laps=1){
    if(cachedCourses.has(laps))return cachedCourses.get(laps);
    const stations=items=>Array.from({length:laps},(_,lap)=>items.map(([s,...rest])=>[s+lap*LAP,...rest])).flat();
    const course={
      id:'mamaia',laps,lapLength:LAP,START,END:laps*LAP+110,FINISH:laps*LAP,
      at,curvatureAt,halfAt,edge,barrier,wallHeight,surfaceHeight,surfaceAt,isGravel,carPose,overlap,contact,
      WALL_THICKNESS,CAR_HALF_W,CAR_HALF_L,CAR_HEIGHT,worldStation:wrap,
      checkpoints:stations(sectors).map(([s])=>s),sectors,nitroPickups:stations(picks),
      startBarrier:{s:START},gravelSections:[],gravelWidth:()=>0,solidsNear:noSolids,
      stationGap:(a,b)=>wrap(a-b+LAP*.5)-LAP*.5,
      ramps,ramp:inactiveRamp,rampAt,
      beachProps,sceneryPosition
    };
    cachedCourses.set(laps,course);
    return course;
  }
  BSR.makeMamaiaCourse=makeMamaiaCourse;
  BSR.mamaiaTrack=makeMamaiaCourse();
})();
