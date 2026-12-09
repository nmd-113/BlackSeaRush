(() => {
  const { track, clamp, smooth } = BSR;
  const { nitroPickups } = track;
  const MARKS = 192, PUFFS = 108, SPARKS = 56, FLECKS = 64;
  const RUBBER = [.12,.10,.10], SMOKE = [.88,.90,.93], DUST = [.72,.60,.47], SPARK = [1,.71,.32];
  const CHIPS = [.64,.49,.33], EMBERS = [.43,.76,1];
  const EXHAUST = [.16,.60,1], HOT_EXHAUST = [.44,.86,1], FLAME_CORE = [.91,.98,1];
  const NITRO_CANISTER = (() => {
    const blue=[.06,.53,.87], cap=[.11,.24,.31], label=[.74,.94,1], brass=[1,.72,.28];
    const rings=[
      [-.76,0,cap],[-.76,.29,cap],[-.66,.35,blue],[-.14,.35,blue],
      [-.14,.355,label],[.18,.355,label],[.18,.35,blue],[.46,.35,blue],
      [.63,.25,blue],[.70,.12,cap],[.78,.11,brass],[.88,.16,brass],[.88,0,brass]
    ];
    const mesh=[], sides=8;
    for(let i=0;i<rings.length-1;i++){
      const base=rings[i], top=rings[i+1];
      for(let j=0;j<sides;j++){
        const shade=.70+.30*Math.cos((j+.5)*Math.PI*2/sides-.9)**2;
        const vertex=(ring,face)=>{
          const [y,r,color]=ring, angle=face*Math.PI*2/sides;
          mesh.push(r*Math.cos(angle),y,r*Math.sin(angle),color[0]*shade,color[1]*shade,color[2]*shade);
        };
        if(base[1]>0){vertex(base,j);vertex(base,j+1);vertex(top,j+1);}
        if(top[1]>0){vertex(base,j);vertex(top,j+1);vertex(top,j);}
      }
    }
    return new Float32Array(mesh);
  })();
  const MAX_VISIBLE_NITRO = Math.max(...[nitroPickups,BSR.makeMamaiaCourse(2).nitroPickups].flatMap(picks=>
    picks.map(([s])=>picks.filter(([other])=>other>=s&&other<=s+238).length)));
  const PUFF_QUAD = [-1,-1,1,-1,1,1,-1,-1,1,1,-1,1];
  const pool = (count,make) => Array.from({length:count},make);
  const WIND_BASE = 16, WIND_COUNT = 2*WIND_BASE;
  const WIND_COLOR = [.87,.95,1];
  const RAIN_LINES=138, RAIN_COLOR=[.78,.87,.96], MIST=[.66,.77,.84];
  const BOOST_SAMPLES=24, BOOST_LIFETIME=.28;
  const BOOST_EDGE=[.12,.52,1], BOOST_CENTER=[.68,.91,1];
  const SCREEN_MATRIX = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  const windStreams = pool(WIND_COUNT,(_,i)=>({
    side:i%2===0 ? -1 : 1,
    radius:.91+(i*17%29)*.025,
    height:-.83+(i*13%31)*.054,
    spacing:25+(i*7%21),
    phase:(i*.618034)%1,
    width:.0031+(i*5%7)*.00034
  }));
  function rainRandom(i,seed) {
    let bits=Math.imul(i+1,0x45d9f3b)^Math.imul(seed+31,0x119de1f3);
    bits=Math.imul(bits^(bits>>>16),0x45d9f3b);
    return ((bits^(bits>>>16))>>>0)/4294967296;
  }
  const rainStreams=pool(RAIN_LINES,(_,i)=>({
    rate:.47+rainRandom(i,11)*1.31, phase:rainRandom(i,14)*15
  }));

  function writeVertex(data,index,x,y,z,color,alpha) {
    data[index]=x;
    data[index+1]=y;
    data[index+2]=z;
    data[index+3]=color[0];
    data[index+4]=color[1];
    data[index+5]=color[2];
    data[index+6]=alpha;
    return index+7;
  }

  function smokeMaterial(gl) {
    const vertex = 'attribute vec3 aPosition; attribute vec4 aColor; attribute vec2 aUV; uniform mat4 uMatrix; varying vec4 vColor; varying vec2 vUV; void main(){gl_Position=uMatrix*vec4(aPosition,1.0); vColor=aColor; vUV=aUV;}';
    const fragment = 'precision mediump float; uniform sampler2D uMap; varying vec4 vColor; varying vec2 vUV; void main(){vec4 mask=texture2D(uMap,vUV); gl_FragColor=vec4(vColor.rgb*mask.r,mask.a*vColor.a);}';
    const p = gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p,shader);
      gl.deleteShader(shader);
    }
    const attributes = ['Position','Color','UV'];
    attributes.forEach((name,i)=>gl.bindAttribLocation(p,i,'a'+name));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const texture = gl.createTexture();
    const size = 64, pixels = new Uint8Array(size*size*4);
    const lobes = [[0,-.16,.60,1],[-.44,.02,.37,.83],[.39,.15,.41,.81],[-.24,.43,.36,.83],[.18,.37,.46,.74]];
    for (let i=0;i<size*size;i++) {
      const x = (i%size+.5)*2/size-1, y = (Math.floor(i/size)+.5)*2/size-1;
      let density = 0;
      for (const [cx,cy,r,weight] of lobes) {
        const d = clamp(1-Math.hypot(x-cx,y-cy)/r,0,1);
        density = Math.max(density,weight*Math.pow(d,.73));
      }
      const folds = .86+.10*Math.sin(x*22+y*9)+.04*Math.sin(x*61-y*45);
      const shade = Math.round(255*clamp(.76+.17*y+.14*density,.55,1));
      pixels.set([shade,shade,shade,Math.round(255*density*folds)],i*4);
    }
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
    return {p,attributes,texture,matrix:gl.getUniformLocation(p,'uMatrix'),map:gl.getUniformLocation(p,'uMap')};
  }

  class Effects {
    constructor(gl) {
      this.gl=gl;
      this.buffer=gl.createBuffer();
      this.data=new Float32Array(7*(MARKS*12+SPARKS*3+FLECKS*3+11*24+
        (BOOST_SAMPLES-1)*24+MAX_VISIBLE_NITRO*NITRO_CANISTER.length/6));
      gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER,this.data.byteLength,gl.DYNAMIC_DRAW);
      this.smokeBuffer=gl.createBuffer();
      this.smokeData=new Float32Array(9*PUFFS*6);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.smokeBuffer);
      gl.bufferData(gl.ARRAY_BUFFER,this.smokeData.byteLength,gl.DYNAMIC_DRAW);
      this.windBuffer=gl.createBuffer();
      this.windData=new Float32Array(WIND_COUNT*6*7);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.windBuffer);
      gl.bufferData(gl.ARRAY_BUFFER,this.windData.byteLength,gl.DYNAMIC_DRAW);
      this.rainBuffer=gl.createBuffer();
      this.rainData=new Float32Array(RAIN_LINES*3*7);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.rainBuffer);
      gl.bufferData(gl.ARRAY_BUFFER,this.rainData.byteLength,gl.DYNAMIC_DRAW);
      this.smokeMaterial=smokeMaterial(gl);
      this.marks=pool(MARKS,()=>({start:-99,points:new Float32Array(12)}));
      this.puffs=pool(PUFFS,()=>({start:-99}));
      this.sparks=pool(SPARKS,()=>({start:-99}));
      this.flecks=pool(FLECKS,()=>({start:-99}));
      this.visiblePuffs=[];
      this.tires=pool(11,()=>({active:false,anchor:new Float32Array(6),sample:new Float32Array(6),landing:0,serial:0,crashes:0,propTimer:0}));
      this.boostPath=pool(BOOST_SAMPLES,()=>({time:-1,generation:0,outlets:new Float32Array(8),count:0}));
      this.reset();
    }
    reset() {
      this.markIndex=this.puffIndex=this.sparkIndex=this.fleckIndex=this.tick=0;
      this.seed=80322;
      this.course=track;
      this.clearTrail();
      this.trailRace=null;
      this.visiblePuffs.length=0;
      for (const list of [this.marks,this.puffs,this.sparks,this.flecks]) for (const item of list) item.start=-99;
      for(const tires of this.tires){tires.active=false;tires.landing=0;tires.serial=0;tires.crashes=0;tires.propTimer=0;}
    }
    noise() {
      this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
      return this.seed/4294967296;
    }
    clearTrail() {
      this.boostCursor=this.boostCount=this.boostGeneration=0;
      this.boostLast=-1;
      this.boostHeld=false;
    }
    puffsFrom(c,tires,time,landing,intensity) {
      const {sample}=tires;
      const v=this.course.at(c.s,c.d), driftAzimuth=v.h+c.slip-(c.velocitySlip||0);
      const cs=Math.cos(driftAzimuth), sn=Math.sin(driftAzimuth);
      for(let i=0;i<2;i++){
        const k=i*3, p=this.puffs[this.puffIndex++%PUFFS], r=this.noise();
        const side=i?1:-1;
        const spread = landing ? side*1.8 : side*(2.5+intensity*1.65)+(r-.5)*1.40;
        const tireWake=landing?0:side*.25;
        p.start=time; p.s=c.s; p.x=sample[k]+cs*tireWake; p.y=sample[k+1]+(landing?.08:.31); p.z=sample[k+2]-sn*tireWake;
        p.vx=cs*spread-sn*(landing?1.8:2.1);
        p.vz=-sn*spread-cs*(landing?1.8:2.1);
        // The tire carries the fresh plume forward briefly before the wake falls behind.
        const carry=landing?0:c.speed*.074;
        p.wakeX=sn*carry;
        p.wakeZ=cs*carry;
        p.life=landing?.68:c.gravel?.76+r*.18:.59+r*.24;
        p.size=landing?.49+r*.23:.55+r*.20+intensity*.20;
        p.alpha=landing?.56*c.landImpact:c.gravel?.42+intensity*.36:.53+intensity*.37;
        p.spin=(this.noise()-.5)*2.1;
        p.twist=(this.noise()-.5)*1.25;
        p.rise=landing?.36+r*.31:c.gravel?.79+r*.58:1.55+r*.60;
        p.dust=landing||c.gravel;
        p.mist=false;
        p.hero=!c.id;
      }
    }
    contactSparks(c,time,side,strength,count,forward,crash=false) {
      const q=this.course.at(c.s,c.d), h=q.h+c.slip, cs=Math.cos(h), sn=Math.sin(h);
      const burst=forward!==undefined, offset=forward??-.54;
      const x=q.x+cs*side*1.04+sn*offset, z=q.z-sn*side*1.04+cs*offset;
      for(let i=0;i<count;i++){
        const spark=this.sparks[this.sparkIndex++%SPARKS], r=this.noise();
        const along=(offset>0?.66:-1)*(2.8+r*(crash?17:10));
        const spread=(burst?side:-side)*(1.9+r*3.1)+(this.noise()-.5)*(crash?16:6);
        spark.start=time; spark.s=c.s; spark.x=x; spark.y=q.y+c.altitude+.33; spark.z=z;
        spark.vx=cs*spread+sn*along; spark.vz=-sn*spread+cs*along;
        spark.vy=1.5+r*(crash?4.7:1.8); spark.life=.16+r*(crash?.36:.28); spark.alpha=strength;
      }
    }
    crashDust(c,time,side,forward,strength) {
      const q=this.course.at(c.s,c.d), h=q.h+c.slip, cs=Math.cos(h), sn=Math.sin(h);
      for(let i=0;i<5;i++) {
        const p=this.puffs[this.puffIndex++%PUFFS], r=this.noise();
        const x=side*.82+(this.noise()-.5)*1.6, z=forward*.68+(this.noise()-.5)*2.1;
        p.start=time; p.s=c.s; p.x=q.x+cs*x+sn*z; p.y=q.y+c.altitude+.22+r*.33; p.z=q.z-sn*x+cs*z;
        const sideways=x*2.7, backwards=1.3+r*2.6;
        p.vx=cs*sideways-sn*backwards; p.vz=-sn*sideways-cs*backwards;
        p.wakeX=p.wakeZ=0;
        p.life=.53+r*.54;
        p.size=.51+r*.42;
        p.alpha=(.48+r*.32)*strength;
        p.spin=(this.noise()-.5)*2.1;
        p.twist=(this.noise()-.5)*1.8;
        p.rise=.72+r*1.06;
        p.dust=true;
        p.mist=false;
        p.hero=!c.id;
      }
    }
    debris(c,time,impact,strength,count) {
      const q=this.course.at(c.s-(impact?1.13:2.13),c.d), yaw=q.h+c.slip;
      const cs=Math.cos(yaw), sn=Math.sin(yaw);
      for(let i=0;i<count;i++){
        const p=this.flecks[this.fleckIndex++%FLECKS], r=this.noise();
        const side=(i%2?1:-1)*(.76+this.noise()*.14);
        const back=1.6+r*(impact?7.3:12.0);
        const spread=(this.noise()-.5)*(impact?7:2.5);
        p.start=time; p.s=c.s; p.x=q.x+cs*side; p.z=q.z-sn*side;
        p.y=q.y+(impact?.09:c.altitude+.25);
        p.vx=cs*spread-sn*back; p.vz=-sn*spread-cs*back;
        p.vy=impact?1.1+r*2.7:(r-.30)*1.18;
        p.life=impact?.22+r*.33:.13+r*.20;
        p.alpha=strength;
        p.ember=!impact;
        p.width=impact?.027+r*.023:.019+r*.015;
      }
    }
    spray(c,time) {
      const {at,surfaceHeight}=this.course;
      const q=at(c.s,c.d), angle=q.h+(c.slip||0), cs=Math.cos(angle), sn=Math.sin(angle);
      const wet=smooth((c.speed-9)/45);
      const length=c.length||4.4, width=c.width||2.05;
      const logan=c.model?.id==='logan-2005'?BSR.loganSpec:null;
      const rear=logan?.rearWheelZ??(c.kind==='truck'?-length*.36:c.kind==='bus'?-length*.24:-length*.29);
      const halfTrack=logan?.rearWheelX??width*.40;
      const offsets=c.kind==='motorcycle'?[0]:[-halfTrack,halfTrack];
      for(const side of offsets){
        const p=this.puffs[this.puffIndex++%PUFFS], r=this.noise();
        const lateral=Math.sign(side)*(.9+r*1.6);
        const back=c.speed*(.09+.085*r);
        p.start=time; p.s=c.s; p.x=q.x+cs*side+sn*rear; p.z=q.z-sn*side+cs*rear;
        p.y=surfaceHeight(c.s+rear,c.d+side)+.17;
        p.vx=cs*lateral-sn*back; p.vz=-sn*lateral-cs*back;
        p.wakeX=p.wakeZ=0;
        p.life=.36+r*.18;
        p.size=.27+wet*.31;
        p.alpha=wet*(c.id ? .38 : .27)*(c.gravel?.52:1);
        p.spin=(r-.5)*.8; p.twist=.35; p.rise=.72+wet*.48;
        p.dust=false; p.mist=true; p.hero=!c.id;
      }
    }
    step(race,quality=true,smokeEnabled=true) {
      this.course=race.course||track;
      const {at,surfaceHeight}=this.course;
      const time=race.time, tick=this.tick++;
      const wet=race.event.weather==='storm';
      for (const c of race.cars) {
        if(c.eliminated)continue;
        const tires=this.tires[c.id];
        const serial=c.impactSerial||0, crashes=c.crashes||0;
        const impact=serial!==tires.serial, crash=crashes>tires.crashes;
        tires.serial=serial;
        tires.crashes=crashes;
        const landing=c.landing>tires.landing+.065;
        tires.landing=c.landing;
        const propHit=c.propTimer>tires.propTimer;
        tires.propTimer=c.propTimer;
        const gap=this.course.stationGap?.(c.s,race.player.s) ?? c.s-race.player.s;
        if(Math.abs(gap)>145) { tires.active=false; continue; }
        if(propHit)this.debris(c,time,true,.41,quality?8:4);
        const gripLoss=Math.abs(c.velocitySlip??c.slip);
        const intensity=clamp((gripLoss-.14)*1.9,0,1);
        const grounded=c.speed>23 && !c.airborne && !c.hurt && !c.route && !c.done;
        const skid=grounded && intensity>.13;
        const smokeInterval=c.id?(quality?9:15):c.gravel?5:quality?2:3;
        const smokeTick=smokeEnabled && !wet && grounded && (c.slide || skid || c.gravel) && tick%smokeInterval===0;
        const landingDust=smokeEnabled && landing;
        const markTick=skid && tick%3===0;
        if (smokeTick || markTick || landingDust) {
          const q=at(c.s,c.d), h=q.h+c.slip, cs=Math.cos(h), sn=Math.sin(h);
          const {sample,anchor}=tires;
          const slipCos=Math.cos(c.slip), slipSin=Math.sin(c.slip);
          const logan=c.model?.id==='logan-2005'?BSR.loganSpec:null;
          const rear=logan?.rearWheelZ??-1.241, halfTrack=logan?.rearWheelX??.865;
          for(let i=0;i<2;i++) {
            const lateral=(i?1:-1)*halfTrack, k=i*3;
            const ds=rear*slipCos-lateral*slipSin;
            const dd=lateral*slipCos+rear*slipSin;
            sample[k]=q.x+cs*lateral+sn*rear;
            sample[k+1]=surfaceHeight(c.s+ds,c.d+dd)+.040;
            sample[k+2]=q.z-sn*lateral+cs*rear;
          }
          if(markTick){
            if(tires.active){
              const mark=this.marks[this.markIndex++%MARKS];
              mark.start=time; mark.s=c.s; mark.h=h; mark.alpha=.27+intensity*.51;
              mark.points.set(anchor); mark.points.set(sample,6);
            }
            anchor.set(sample);
            tires.active=true;
          }
          if(landingDust||smokeTick)this.puffsFrom(c,tires,time,landing,intensity);
        }
        if(landing)this.debris(c,time,true,c.landImpact,9);
        if(!skid)tires.active=false;
        if(impact||crash){
          const strength=clamp(c.impact||0,.20,1), side=c.impactSide||0;
          const forward=(c.impactForward||0)*2.14;
          this.contactSparks(c,time,side,strength,crash?16:3+Math.floor(strength*5),forward,crash);
          if(crash){
            if(smokeEnabled)this.crashDust(c,time,side,forward,strength);
            this.debris(c,time,true,strength,12);
          }
        }else if(c.scrape>.33&&c.speed>17&&tick%3===0){
          this.contactSparks(c,time,c.scrapeSide,c.scrape,c.scrape>.65?5:3);
        }
        if(c.boostThrust>.24 && tick%(c.id?13:5)===0)this.debris(c,time,false,clamp(c.boostThrust,0,1),2);
      }
      if(wet&&smokeEnabled) {
        for(const car of race.cars.concat(race.traffic)){
          if(car.eliminated||car.airborne||car.done||car.speed<10||Math.abs(car.s-race.player.s)>92)continue;
          const interval=quality||car===race.player?7:14;
          if((tick+car.id)%interval===0)this.spray(car,time);
        }
      }
    }
    vertex(x,y,z,color,a) {
      this.used=writeVertex(this.data,this.used,x,y,z,color,a);
    }
    smoke(p,age,camera,quality) {
      const t=age/p.life;
      const {drawX,drawY,drawZ,depth}=p;
      const r=p.size+t*(p.mist?.67:p.dust?1.44:1.48), color=p.mist?MIST:p.dust?DUST:SMOKE;
      const opacity=p.alpha*clamp(depth-1.1,0,1)*clamp(t*(p.dust?18:42)+.45,0,1)*(1-t)**1.4*(quality?1:.88);
      const angle=p.spin+p.twist*age, cs=Math.cos(angle), sn=Math.sin(angle);
      const {right,up}=camera;
      const data=this.smokeData;
      for(let i=0;i<PUFF_QUAD.length;i+=2){
        const a=PUFF_QUAD[i], b=PUFF_QUAD[i+1];
        const u=(a*cs-b*sn)*r, v=(a*sn+b*cs)*r*.77;
        const j=this.smokeUsed;
        data[j]=drawX+right[0]*u+up[0]*v;
        data[j+1]=drawY+right[1]*u+up[1]*v;
        data[j+2]=drawZ+right[2]*u+up[2]*v;
        data[j+3]=color[0];data[j+4]=color[1];data[j+5]=color[2];data[j+6]=opacity;
        data[j+7]=(a+1)*.5;data[j+8]=(b+1)*.5;
        this.smokeUsed+=9;
      }
    }
    trail(m,alpha) {
      const dx=Math.cos(m.h)*.105, dz=-Math.sin(m.h)*.105, p=m.points;
      const v=(i,side)=>this.vertex(p[i]+side*dx,p[i+1],p[i+2]+side*dz,RUBBER,alpha);
      for(const i of [0,3]) {
        v(i,-1);v(i,1);v(i+6,1);
        v(i,-1);v(i+6,1);v(i+6,-1);
      }
    }
    spark(s,age,camera) {
      const fraction=age/s.life, t=Math.max(0,age-.045);
      const gravity=s.ember?.72:4.1;
      const x=s.x+s.vx*age,y=s.y+s.vy*age-gravity*age*age,z=s.z+s.vz*age;
      const bx=s.x+s.vx*t,by=s.y+s.vy*t-gravity*t*t,bz=s.z+s.vz*t;
      const a=s.alpha*(1-fraction), w=s.width||.024;
      const color=s.ember?EMBERS:s.width?CHIPS:SPARK;
      this.vertex(x-camera.right[0]*w,y,z-camera.right[2]*w,color,a);
      this.vertex(x+camera.right[0]*w,y,z+camera.right[2]*w,color,a);
      this.vertex(bx,by,bz,color,0);
    }
    flame(view,time,camera) {
      const {car,nozzles,forward}=view;
      const flicker=.85+.15*Math.cos(time*110+car.id);
      const power=clamp(car.boostThrust??car.boost*7,0,1.3);
      const length=(.46+flicker*.52)*power+(car.boostPulse||0)*.62;
      const tint=car.boostClean?HOT_EXHAUST:EXHAUST;
      for(const base of nozzles){
        const radius=base[3]*(1+.4*power);
        const v=(column,dist,color,a)=>{
          const basis=column<2?camera.right:camera.up;
          const side=column%2?1:-1;
          this.vertex(base[0]+basis[0]*radius*side-forward[0]*dist,
            base[1]+basis[1]*radius*side-forward[1]*dist,
            base[2]+basis[2]*radius*side-forward[2]*dist,color,a*power);
        };
        v(0,0,tint,.86);v(1,0,tint,.86);v(1,length,tint,.01);
        v(0,0,tint,.86);v(1,length,tint,.01);v(0,length,tint,.01);
        v(2,0,FLAME_CORE,.75);v(3,0,FLAME_CORE,.75);v(3,length*.64,tint,.015);
        v(2,0,FLAME_CORE,.75);v(3,length*.64,tint,.015);v(2,length*.64,tint,.015);
      }
    }
    boostTrail(view,time,camera,race) {
      if(this.trailRace!==race){
        this.clearTrail();
        this.trailRace=race;
      }
      const {car,nozzles}=view;
      if(car.crashTimer>0||Math.abs(car.s-car.previousS)>14){
        this.clearTrail();
        return;
      }
      const active=nozzles&&car.boostThrust>.06&&car.speed>15;
      if(active){
        if(!this.boostHeld)this.boostGeneration++;
        if(time>this.boostLast+.00001){
          const sample=this.boostPath[this.boostCursor];
          sample.count=nozzles.length;
          sample.time=time;
          sample.generation=this.boostGeneration;
          sample.power=Math.min(1,car.boostThrust*.74+car.boostPulse*.28);
          nozzles.forEach((point,i)=>sample.outlets.set(point,4*i));
          this.boostCursor=(this.boostCursor+1)%BOOST_SAMPLES;
          this.boostCount=Math.min(BOOST_SAMPLES,this.boostCount+1);
          this.boostLast=time;
        }
      }
      this.boostHeld=!!active;
      const segment=(a,b,nozzle)=>{
        const i=nozzle*4;
        const x=b.outlets[i]-a.outlets[i],y=b.outlets[i+1]-a.outlets[i+1],z=b.outlets[i+2]-a.outlets[i+2];
        const view=camera.look;
        const ux=y*view[2]-z*view[1], uy=z*view[0]-x*view[2], uz=x*view[1]-y*view[0];
        const length=Math.hypot(ux,uy,uz);
        const side=length>.001?[ux/length,uy/length,uz/length]:camera.right;
        const point=(sample,edge)=>{
          const freshness=clamp(1-(time-sample.time)/BOOST_LIFETIME,0,1);
          const width=(sample.outlets[i+3]*1.18+.09*sample.power)*Math.sqrt(freshness)*edge;
          this.vertex(sample.outlets[i]+side[0]*width,sample.outlets[i+1]+side[1]*width,
            sample.outlets[i+2]+side[2]*width,edge?BOOST_EDGE:BOOST_CENTER,
            edge?0:sample.power*freshness*freshness*.66);
        };
        for(const edge of [-1,1]){
          point(a,edge);point(a,0);point(b,0);
          point(a,edge);point(b,0);point(b,edge);
        }
      };
      for(let offset=this.boostCount-1;offset>0;offset--){
        const index=(this.boostCursor+BOOST_SAMPLES-1-offset)%BOOST_SAMPLES;
        const a=this.boostPath[index], b=this.boostPath[(index+1)%BOOST_SAMPLES];
        if(b.generation!==a.generation||time-b.time>=BOOST_LIFETIME)continue;
        for(let nozzle=0;nozzle<a.count;nozzle++)segment(a,b,nozzle);
      }
    }
    drawWind(renderer,camera,speed,nitro,windy=false) {
      const airflow=smooth((speed-8)/55);
      if(airflow<=0)return;
      const surge=smooth(nitro);
      const reduced=renderer.effectsQuality===false;
      const horizon=2*clamp(.5-camera.look[1]/(2*camera.tan),.38,.70)-1;
      const data=this.windData;
      let used=0;
      for(let i=0;i<WIND_COUNT;i++){
        // Reduced keeps every other pair so both sides stay balanced.
        if(reduced && i%4>=2)continue;
        const weight=i<WIND_BASE ? 1 : Math.max(surge,windy?.45:0);
        if(weight<=0)continue;
        const {side,radius,height,spacing,phase,width}=windStreams[i];
        const progress=camera.s/spacing+phase;
        const age=progress-Math.floor(progress);
        const fade=smooth(age/.19)*smooth((1-age)/.23);
        const head=.55+.65*age;
        const tail=Math.max(.54/radius,head-(.060+.150*airflow+.235*surge+(windy?.045:0)));
        if(tail>=head)continue;
        const opacity=airflow*weight*fade*(.36+.32*surge+(windy?.07:0));
        const x=side*radius, y=height;
        const headX=x*head, headY=horizon+y*head;
        const tailX=x*tail, tailY=horizon+y*tail;
        // Two triangles share the brighter spine and fade towards their sides and tail.
        const streakWidth=width*(.72+.58*airflow+.65*surge);
        const acrossX=-y*streakWidth*.56, acrossY=x*streakWidth;
        used=writeVertex(data,used,tailX,tailY,0,WIND_COLOR,0);
        used=writeVertex(data,used,headX+acrossX,headY+acrossY,0,WIND_COLOR,0);
        used=writeVertex(data,used,headX,headY,0,WIND_COLOR,opacity);
        used=writeVertex(data,used,tailX,tailY,0,WIND_COLOR,0);
        used=writeVertex(data,used,headX,headY,0,WIND_COLOR,opacity);
        used=writeVertex(data,used,headX-acrossX,headY-acrossY,0,WIND_COLOR,0);
      }
      if(!used)return;
      const gl=this.gl, simple=renderer.simple;
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      renderer.use(simple);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.windBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,data.subarray(0,used));
      gl.uniformMatrix4fv(simple.Matrix,false,SCREEN_MATRIX);
      renderer.batch({b:this.windBuffer,count:used/7},[[3,0],[4,3]],7,gl.TRIANGLES);
      gl.disable(gl.BLEND);
    }
    drawRain(renderer,camera,time,speed) {
      const {gl}=this, data=this.rainData, simple=renderer.simple;
      const dense=renderer.effectsQuality!==false, breeze=clamp(speed/85,0,1.15);
      let used=0;
      for(let i=0;i<(dense?RAIN_LINES:84);i++){
        const {rate,phase}=rainStreams[i];
        const cycle=time*rate*1.12+phase, epoch=Math.floor(cycle), age=cycle-epoch;
        // A drop keeps its seed until it fades out. Each birth has an independent
        // height, depth and lifetime, with the same crosswind across all layers.
        const seed=epoch*13;
        const x0=rainRandom(i,seed)*2.45-1.225;
        const y0=rainRandom(i,seed+1)*1.88-.62;
        const distance=.24+.76*rainRandom(i,seed+2);
        const depth=1-distance;
        const fall=.35+depth*1.52+rainRandom(i,seed+4)*.43;
        const y=y0-fall*age;
        const sideways=.12+camera.right[0]*.05+camera.right[1]*.24;
        const x=x0+(sideways+x0*.49*breeze)*age*(.32+depth*.7);
        if(Math.abs(x)>1.16||y<-1.22||y>1.13)continue;
        const tail=(.027+depth*.10+breeze*.085*depth)*(.64+.78*rainRandom(i,seed+3));
        const strength=(.10+depth*.22)*smooth(age/.17)*smooth((1-age)/.21);
        const sway=tail*(sideways*.76+x0*breeze*.36);
        const width=.0009+depth*.0015;
        used=writeVertex(data,used,x-sway,y+tail,0,RAIN_COLOR,0);
        used=writeVertex(data,used,x-width,y,0,RAIN_COLOR,strength);
        used=writeVertex(data,used,x+width,y-.006,0,RAIN_COLOR,strength*.57);
      }
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      renderer.use(simple);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.rainBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,data.subarray(0,used));
      gl.uniformMatrix4fv(simple.Matrix,false,SCREEN_MATRIX);
      renderer.batch({b:this.rainBuffer,count:used/7},[[3,0],[4,3]],7,gl.TRIANGLES);
      gl.disable(gl.BLEND);
    }
    pickup(q,s,time,opacity) {
      const angle=time*1.45+s*.13, cs=Math.cos(angle), sn=Math.sin(angle);
      const y=q.y+1.55+.18*Math.sin(time*3.4+s);
      const mesh=NITRO_CANISTER, data=this.data;
      for(let i=0;i<mesh.length;i+=6){
        const x=mesh[i]*.97+mesh[i+1]*.24, z=mesh[i+2];
        const p=this.used;
        data[p]=q.x+cs*x+sn*z;
        data[p+1]=y+mesh[i+1]*.97-mesh[i]*.24;
        data[p+2]=q.z-sn*x+cs*z;
        data[p+3]=mesh[i+3];
        data[p+4]=mesh[i+4];
        data[p+5]=mesh[i+5];
        data[p+6]=opacity;
        this.used+=7;
      }
    }
    prepareSmoke(camera,eye,station,time,quality) {
      const puffs=this.visiblePuffs;
      puffs.length=0;
      const [lookX,lookY,lookZ]=camera.look;
      for(const p of this.puffs){
        const age=time-p.start;
        if(!(age>=0&&age<p.life) || p.s<station-23 || p.s>station+120 || !(quality||p.dust||p.hero||p.mist))continue;
        const wake=1-Math.exp(-age*10);
        p.drawX=p.x+p.vx*age+p.wakeX*wake;
        p.drawY=p.y+p.rise*age;
        p.drawZ=p.z+p.vz*age+p.wakeZ*wake;
        p.depth=(p.drawX-eye.x)*lookX+(p.drawY-eye.y)*lookY+(p.drawZ-eye.z)*lookZ;
        if(p.depth>1.1)puffs.push(p);
      }
      puffs.sort((a,b)=>b.depth-a.depth);
      for(const p of puffs)this.smoke(p,time-p.start,camera,quality);
    }
    draw(renderer,camera,cars,time,race) {
      this.used=this.smokeUsed=0;
      const course=race?.course||track, {at}=course;
      const nitroPickups=race?.nitroPickups||course.nitroPickups;
      const station=camera.s;
      const quality=renderer.effectsQuality!==false;
      if(race?.collected) for(let i=0;i<nitroPickups.length;i++){
        const [s,d]=nitroPickups[i], gap=s-station;
        if(gap>220)break;
        if(gap < -18 || race.collected[i])continue;
        this.pickup(at(s,d),s,time,1-smooth((gap-150)/70));
      }
      const pickupVertices=this.used/7;
      for(const m of this.marks){
        const age=time-m.start;
        if(age<7 && m.s>station-27 && m.s<station+135)this.trail(m,m.alpha*(1-age/7));
      }
      for(const s of this.sparks){
        const age=time-s.start;
        if(age<s.life && s.s>station-15 && s.s<station+95)this.spark(s,age,camera);
      }
      if(quality)for(const p of this.flecks){
        const age=time-p.start;
        if(age<p.life && p.s>station-15 && p.s<station+66)this.spark(p,age,camera);
      }
      for(const car of cars)if(car.nozzles && car.car.boostThrust>.02)this.flame(car,time,camera);
      const playerView=cars.find(view=>view.car===race.player);
      if(playerView)this.boostTrail(playerView,time,camera,race);
      if(!renderer.performanceMode)this.prepareSmoke(camera,renderer.eye,station,time,quality);
      if(!this.used&&!this.smokeUsed)return;
      const gl=this.gl, simple=renderer.simple;
      gl.enable(gl.BLEND);
      if(this.used){
        renderer.use(simple);
        gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,this.data.subarray(0,this.used));
        gl.uniformMatrix4fv(simple.Matrix,false,renderer.viewProject);
        const layout=[[3,0],[4,3]];
        if(pickupVertices){
          gl.depthMask(true);
          renderer.batch({b:this.buffer,count:pickupVertices},layout,7,gl.TRIANGLES);
        }
        gl.depthMask(false);
        const remaining=this.used/7-pickupVertices;
        if(remaining)renderer.batch({b:this.buffer,count:remaining},layout,7,gl.TRIANGLES,pickupVertices);
      }
      if(this.smokeUsed){
        gl.depthMask(false);
        const material=this.smokeMaterial;
        renderer.use(material);
        gl.activeTexture(gl.TEXTURE7);
        gl.bindTexture(gl.TEXTURE_2D,material.texture);
        gl.uniform1i(material.map,7);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindBuffer(gl.ARRAY_BUFFER,this.smokeBuffer);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,this.smokeData.subarray(0,this.smokeUsed));
        gl.uniformMatrix4fv(material.matrix,false,renderer.viewProject);
        renderer.batch({b:this.smokeBuffer,count:this.smokeUsed/9},[[3,0],[4,3],[2,7]],9,gl.TRIANGLES);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }
  BSR.Effects=Effects;
})();
