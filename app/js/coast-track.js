(() => {
  const {track,clamp,smooth,mix}=BSR;
  const STEP=2, TAU=2*Math.PI;
  const TARMAC={id:'asphalt',grip:1,traction:1,speedLoss:0};
  const SERVICE={id:'asphalt',grip:.96,traction:1,speedLoss:1.6};
  const inactive={start:Infinity,launch:Infinity,land:Infinity,merge:Infinity,end:Infinity,contains:()=>false};
  const {CAR_HALF_W,CAR_HALF_L,CAR_HEIGHT,overlap}=track;
  const wrap=(s,len)=>s-Math.floor(s/len)*len;
  const turnDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  const window=(s,a,b,ease)=>smooth((s-a)/ease)*smooth((b-s)/ease);

  function spline(anchors,length,loop) {
    const dense=[], n=anchors.length;
    const anchor=i=>anchors[loop?wrap(i,n):clamp(i,0,n-1)];
    const cubic=(a,b,c,d,t)=>.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);
    let distance=0;
    for(let i=0;i<(loop?n:n-1);i++){
      const a=anchor(i-1),b=anchor(i),c=anchor(i+1),d=anchor(i+2);
      for(let j=0;j<128;j++){
        const point=[0,1,2].map(axis=>cubic(a[axis],b[axis],c[axis],d[axis],j/128));
        const last=dense[dense.length-1];
        if(last)distance+=Math.hypot(point[0]-last[0],point[1]-last[1]);
        dense.push([...point,distance]);
      }
    }
    const end=anchor(loop?0:n-1), last=dense[dense.length-1];
    distance+=Math.hypot(end[0]-last[0],end[1]-last[1]);
    dense.push([...end,distance]);
    const scale=length/distance, count=length/STEP, points=[];
    let cursor=0;
    for(let i=0;i<=count;i++){
      const station=i*STEP/scale;
      while(cursor<dense.length-2&&dense[cursor+1][3]<station)cursor++;
      const a=dense[cursor],b=dense[cursor+1], t=clamp((station-a[3])/(b[3]-a[3]),0,1);
      points.push({x:scale*mix(a[0],b[0],t),z:scale*mix(a[1],b[1],t),y:mix(a[2],b[2],t)});
    }
    let heading=0;
    for(let i=0;i<=count;i++){
      const a=points[i>0?i-1:loop?count-1:0], b=points[i<count?i+1:loop?1:count];
      heading+=turnDelta(Math.atan2(b.x-a.x,b.z-a.z),heading);
      points[i].h=heading;
    }
    for(let i=0;i<=count;i++){
      const a=points[i>0?i-1:loop?count-1:0], b=points[i<count?i+1:loop?1:count];
      points[i].k=turnDelta(b.h,a.h)/(loop||i>0&&i<count?2*STEP:STEP);
    }
    const winding=loop?Math.round((points[count].h-points[0].h)/TAU)*TAU:0;
    return s=>{
      const u=loop?wrap(s,length):clamp(s,0,length);
      const i=Math.min(count-1,Math.floor(u/STEP)), t=u/STEP-i;
      const a=points[i],b=points[i+1];
      const h=mix(a.h,b.h,t)+(loop?Math.floor(s/length)*winding:0);
      const extra=s<0?s:s-length;
      if(!loop&&u!==s){
        const p=points[s<0?0:count], neighbor=points[s<0?1:count-1];
        const rise=(s<0?neighbor.y-p.y:p.y-neighbor.y)/STEP;
        return {x:p.x+Math.sin(h)*extra,y:p.y+rise*extra,z:p.z+Math.cos(h)*extra,h,k:0};
      }
      return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t),h,k:mix(a.k,b.k,t)};
    };
  }

  const definitions={
    tuzla:{
      length:4800, loop:false,
      anchors:[[0,0,24],[-58,240,30],[-72,470,48],[20,705,56],[88,941,44],
        [30,1170,37],[-138,1340,31],[-190,1530,29],[-73,1710,25],[84,1905,22],
        [46,2116,22],[-54,2288,24],[-38,2520,23],[99,2705,21],[239,2850,19],
        [260,3045,17],[199,3280,14],[162,3525,10],[203,3755,6],
        [326,3954,4],[508,4092,3],[595,4305,3],[566,4550,3]],
      sectors:[[1200,'COASTAL RIDGE'],[2600,'WHITE CLIFFS'],[3600,'LIGHTHOUSE CUT'],[4800,'COVE DESCENT']],
      pickups:[[495,-5.7],[1120,5.7],[1780,-5.6],[2390,5.8],[3170,-5.8],[3850,5.9],[4520,-5.4]]
    },
    mangalia:{
      length:4000, loop:true,
      anchors:[[-406,-480,2.1],[-407,-252,2.1],[-412,31,2.3],[-409,254,2.35],[-343,412,2.4],
        [-200,484,2.35],[-35,482,2.1],[108,428,2.05],[246,451,2.05],[390,445,2.0],
        [481,343,2.0],[501,159,1.94],[508,-61,1.89],[473,-243,1.90],[389,-393,1.98],
        [251,-499,2.02],[84,-550,2.06],[-95,-591,2.10],[-211,-613,2.12],[-311,-608,2.1],[-378,-564,2.1]],
      sectors:[[1100,'HOTEL BOULEVARD'],[2000,'MARINA PROMENADE'],[3000,'SEAFRONT SPLIT'],[4000,'QUAYSIDE FINISH']],
      pickups:[[212,-7.42],[730,6.6],[1300,-6.5],[1800,6.5],[2375,-6.85],[2825,-6.3],[3470,7.2]]
    }
  };

  function basicBranch(start,full,merge,end,offset,width,side=1) {
    return {start,full,merge,end,width,side,
      center:s=>side*(8+offset*smooth((s-start)/(full-start))*smooth((end-s)/(end-merge)))};
  }
  const jumpBranch=basicBranch(2820,2950,3190,3430,8.0,3.8,-1);
  const jump={
    ...jumpBranch, launch:2972,land:2984,half:3.8,
    slope(s){return (this.center(s+.5)-this.center(s-.5));},
    halfAt(){return this.half;},
    deck(s,approach=s<=this.launch){
      return approach?.88*clamp((s-this.launch+22)/22,0,1)**2:0;
    },
    deckAt(s,_d,approach){return this.deck(s,approach);},
    contains(s,d,clearance=0){
      return s>=this.start&&s<=this.end&&Math.abs(d-this.center(s))<=this.half-clearance;
    }
  };
  definitions.tuzla.branch=jump;
  const underpass={
    ...basicBranch(2350,2505,2915,3115,10.8,4.0),
    portal:2590,exit:2900,
    dividerStart:2545,dividerEnd:2945,divider:13.9,
    floor:u=>6.10*window(u,2465,3040,125),
    ceiling:4.22
  };
  definitions.mangalia.branch=underpass;
  // The concrete island belongs to both the road mesh and the collision queries.
  Object.assign(jump,{dividerStart:2945,dividerEnd:3195,divider:-10.98});

  const cache=new Map();
  function makeCourse(id,laps=1,reverse=false){
    const key=[id,laps,reverse].join('/');
    if(cache.has(key))return cache.get(key);
    const def=definitions[id], {length,loop,branch}=def;
    const splineAt=def.splineAt ||= spline(def.anchors,length,loop);
    const START=-95, FINISH=length*laps, END=FINISH+100;
    const worldStation=s=>loop?wrap(reverse?-s:s,length):reverse?length-s:s;
    const reverseStations=items=>items.slice().reverse().map(([s,d])=>[length-s,-d]);
    const repeat=items=>Array.from({length:laps},(_,i)=>items.map(([s,...rest])=>[s+i*length,...rest])).flat();
    const sectors=reverse?def.sectors.map(([,label],i)=>[length-(def.sectors[def.sectors.length-2-i]?.[0]??0),def.sectors[def.sectors.length-1-i][1]]):def.sectors;
    const regularHalf=s=>id==='tuzla'?8.55:9.25+1.3*window(worldStation(s),3230,3930,170);
    // A branch narrows into the approach. Its shoulder returns flush to the main road.
    const extraRoom=u=>(Math.abs(branch.center(u))+branch.width-(id==='tuzla'?8.55:9.25)+.35)*window(u,branch.start,branch.end,43);
    const halfAt=regularHalf;
    const edge=(s,side)=>{
      const u=worldStation(s), authoredSide=reverse?-side:side;
      return side*(regularHalf(s)+(authoredSide===branch.side&&!reverse?extraRoom(u):0));
    };
    function authoredElevation(p,u,d){
      const bank=clamp(p.k*(id==='tuzla'?12:7),-.12,.12);
      const base=p.y-d*bank;
      if(id==='tuzla'){
        const across=smooth((-d-10.8)/2.0);
        const drain=window(u,jump.launch,jump.land,4);
        return base-1.6*across*drain;
      }
      return base-underpass.floor(u)*smooth((d-10.0)/4.3);
    }
    function at(s,d=0){
      const u=worldStation(s), lateral=reverse?-d:d;
      const p=splineAt(loop?(reverse?-s:s):u);
      const h=p.h+(reverse?Math.PI:0);
      return {x:p.x+Math.cos(p.h)*lateral,z:p.z-Math.sin(p.h)*lateral,
        y:authoredElevation(p,u,lateral),h,k:reverse?-p.k:p.k};
    }
    const curvatureAt=s=>splineAt(worldStation(s)).k*(reverse?-1:1);
    const rampAt=s=>id==='tuzla'&&!reverse&&s>=jump.start&&s<=jump.end ? jump : inactive;
    const surfaceHeight=(s,d)=>{
      const ramp=rampAt(s);
      return at(s,d).y+(ramp.contains(s,d)?ramp.deck(s):0);
    };
    const surfaceAt=(s,d)=>{
      const u=worldStation(s);
      return !reverse&&u>=branch.start&&u<branch.end&&d*branch.side>regularHalf(s)?SERVICE:TARMAC;
    };
    function carPose(s,d,slip,altitude=0){
      const p=at(s,d),yaw=p.h+slip;
      return {s,d,x:p.x,y:p.y+altitude,z:p.z,yaw,sin:Math.sin(yaw),cos:Math.cos(yaw),
        w:CAR_HALF_W*2,l:CAR_HALF_L*2,height:CAR_HEIGHT};
    }
    function contact(s,d,slip,altitude){
      const side=d<0?-1:1, delta=side*(edge(s,side)-d);
      const u=worldStation(s), divider=branch?.divider;
      if(!reverse&&divider&&u>=branch.dividerStart&&u<=branch.dividerEnd&&Math.abs(d-divider)<3.15&&altitude<1.6){
        const q=at(s,divider);
        const island={...q,y:q.y-4,s,d:divider,w:.92,l:6.4,height:7.7,type:'island',
          yaw:q.h,cos:Math.cos(q.h),sin:Math.sin(q.h)};
        const hit=overlap(carPose(s,d,slip,altitude),island);
        if(hit)return {...hit,object:island};
      }
      if(altitude>.83||delta>3.1)return null;
      const loc=edge(s,side)+side*.22, p=at(s,loc);
      const object={...p,s,d:loc,w:.44,l:6.4,height:.87,type:'barrier',side,
        yaw:p.h,cos:Math.cos(p.h),sin:Math.sin(p.h)};
      const hit=overlap(carPose(s,d,slip,altitude),object);
      return hit?{...hit,object}:null;
    }
    const tunnelHeight=(s,d)=>{
      const u=worldStation(s);
      if(id!=='mangalia'||u<underpass.portal-1||u>underpass.exit+1||(reverse?-d:d)<14.6)return Infinity;
      return at(s,d).y+underpass.ceiling;
    };
    const course={id,reverse,length,laps,lapLength:loop?length:0,START,FINISH,END,at,curvatureAt,halfAt,edge,
      CAR_HALF_W,CAR_HALF_L,CAR_HEIGHT,overlap,carPose,contact,surfaceHeight,surfaceAt,
      barrier:()=>true,wallHeight:()=>.83,solidsNear:()=>[],gravelSections:[],gravelWidth:()=>0,isGravel:()=>false,
      startBarrier:{s:START},worldStation,sectors,tunnelHeight,
      checkpoints:repeat(sectors).map(([s])=>s),
      nitroPickups:repeat(reverse?reverseStations(def.pickups):def.pickups),
      stationGap:loop?(a,b)=>wrap(a-b+length*.5,length)-length*.5:undefined,
      ramps:id==='tuzla'&&!reverse?[jump]:[],ramp:id==='tuzla'&&!reverse?jump:inactive,rampAt,branch:reverse?null:branch};
    cache.set(key,course);
    return course;
  }
  Object.assign(BSR,{makeCoastCourse:makeCourse});
})();
