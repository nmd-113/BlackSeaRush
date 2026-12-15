(() => {
  const { track, reverseTrack, clamp } = BSR;
  const { at, START, END, FINISH, PORT, YARD, BLUFF, UPLANDS, OVERLOOK, HALF, ramp, gravelWidth } = track;
  const colorCache = new Map();
  const colors = {
    plain:0, asphalt:1, concrete:2, facade:3, metal:4, glass:5, paint:6,
    reverseStart:7, water:8, closure:8, start:9, port:10, yard:11, turn:12, ramp:13, finish:14, marina:15
  };
  const terrainKinds={grass:9,sand:10,dirt:11};
  const labels = {
    start:['CONSTANȚA', 'HARBOUR RUN'], port:['PORT GATE', 'ROUNDABOUT'], yard:['TERMINAL 04', 'CONTAINER YARD'],
    turn:['CURB APEX  ↱', 'DRIFT ZONE'], ramp:['STUNT  ↗', 'MAIN ROAD  ↑'], finish:['FINISH', 'BLACK SEA RUSH'],
    marina:['PORTUL VECHI', 'WATERFRONT'], reverseStart:['CONSTANȚA', 'REVERSE START'],
    closure:['STUNT CLOSED', 'FOLLOW MAIN ROAD']
  };
  const coastalLabels={
    tuzlaStart:['TUZLA CLIFF RUN','COASTAL RIDGE'], tuzlaReverse:['TUZLA CLIFF RUN','CLIMB BACK'],
    cliffs:['WHITE CLIFFS','LINKED BENDS'], lighthouse:['LIGHTHOUSE CUT','SERVICE JUMP  ←'], cove:['COVE DESCENT','SLOW FOR FINAL BEND'],
    mangaliaStart:['MANGALIA','HOTEL BOULEVARD'], mangaliaReverse:['MANGALIA','MARINA REVERSE'],
    promenade:['MARINA PROMENADE','QUAYSIDE'], split:['SEAFRONT SPLIT','BOULEVARD  ↑   UNDERPASS  →'],
    underpass:['SERVICE UNDERPASS','TIGHT ENTRY'], pier:['QUAYSIDE','FINISH'], closed:['SERVICE ROAD CLOSED','FOLLOW MAIN ROAD'],
    hotel:['HOTEL CALLATIS','SEAFRONT'], shops:['MARINA ARCADE','QUAY SHOPS']
  };
  Object.keys(coastalLabels).forEach((name,index)=>colors[name]=16+index);
  function rgb(color) {
    if (Array.isArray(color)) return color;
    if (!colorCache.has(color)) {
      const n = parseInt(color.slice(1),16);
      colorCache.set(color,[(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]);
    }
    return colorCache.get(color);
  }
  function atlas(images) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const g = canvas.getContext('2d');
    function tile(id, draw) {
      const x = id % 4 * 256, y = Math.floor(id / 4) * 256;
      g.save();
      g.translate(x,y);
      draw(g);
      g.restore();
    }
    const source = (image, fallback) => image ? g.drawImage(image,0,0,256,256) :
      (g.fillStyle = fallback,g.fillRect(0,0,256,256));
    tile(0, () => { g.fillStyle = '#fff'; g.fillRect(0,0,256,256); });
    tile(1, () => source(images.asphalt,'#777777'));
    tile(2, () => source(images.concrete,'#c4bcb0'));
    tile(3, () => source(images.facade,'#c5b9ab'));
    tile(4, () => source(images.metal,'#8f9492'));
    tile(5, () => {
      const gradient = g.createLinearGradient(0,0,0,256);
      gradient.addColorStop(0,'#617c91'); gradient.addColorStop(.38,'#9b95a1');
      gradient.addColorStop(.48,'#3b465b'); gradient.addColorStop(1,'#243348');
      g.fillStyle = gradient; g.fillRect(0,0,256,256);
      g.fillStyle = '#c9bec08c'; g.fillRect(18,19,4,212); g.fillRect(22,112,212,3);
    });
    tile(6, () => {
      source(images.asphalt,'#777777');
      g.fillStyle = 'rgba(255,246,224,.82)'; g.fillRect(0,0,256,256);
    });
    // The procedural water shader uses vertex color, so its atlas tile can carry a sign.
    for (const [name,text] of Object.entries(labels)) {
      tile(colors[name],() => {
        g.fillStyle = name==='closure' ? '#9a522a' : ['turn','ramp'].includes(name) ? '#bc692b' : '#17364c';
        g.fillRect(0,0,256,256);
        g.fillStyle = '#ffc68c'; g.fillRect(10,95,5,62);
        g.textBaseline = 'middle';
        g.fillStyle = '#fff4db'; g.font = 'bold 34px Arial'; g.fillText(text[0],26,116,218);
        g.fillStyle = '#cdd5d3'; g.font = 'bold 15px Arial'; g.fillText(text[1],28,145,204);
      });
    }
    Object.values(coastalLabels).forEach((text,i)=>{
      const {x,y}=coastalTile(i+16);
      g.fillStyle=i===11?'#95482c':'#17384c'; g.fillRect(x,y,256,77);
      g.fillStyle='#ffae73'; g.fillRect(x+10,y+15,4,44);
      g.fillStyle='#fff4db'; g.font='bold 28px Arial'; g.fillText(text[0],x+24,y+34,218);
      g.fillStyle='#cbe9eb'; g.font='bold 16px Arial'; g.fillText(text[1],x+24,y+57,218);
    });
    return canvas;
  }
  function coastalTile(tile) {
    const index=tile-16, slot=7+Math.floor(index/2);
    return {x:slot%4*256,y:Math.floor(slot/4)*256+(index%2?179:0)};
  }
  function packUV(tile,u,v) {
    if(tile>=16) {
      const {x,y}=coastalTile(tile);
      return [(x+7+u*242)/1024,(y+4+v*69)/1024];
    }
    // Keep the useful pixels inside the tile during small mip transitions.
    return [(tile % 4 * 256 + 7 + u * 242) / 1024,(Math.floor(tile / 4) * 256 + 7 + v * 242) / 1024];
  }
  class Mesh {
    constructor() {
      this.data = [];
      this.indices = [];
      this.details = [];
      this.faces = this.indices;
    }
    addDetails(draw) {
      this.faces = this.details;
      draw();
      this.faces = this.indices;
    }
    quad(a,b,c,d,texture = colors.plain,tint = '#ffffff',uv = [0,0,1,1],kind = 0) {
      this.face([a,b,c,d],texture,tint,uv,kind);
    }
    face(points,texture,tint,uv = [0,0,1,1],kind = 0,vertexTints,blend) {
      const [a,b,c] = points;
      const ux = c[0]-a[0], uy = c[1]-a[1], uz = c[2]-a[2];
      const vx = b[0]-a[0], vy = b[1]-a[1], vz = b[2]-a[2];
      const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
      const length = Math.hypot(nx,ny,nz) || 1;
      const color = vertexTints ? null : rgb(tint);
      const base = this.data.length / 12;
      const uvPoints = kind<3
        ? [packUV(texture,uv[0],uv[3]),packUV(texture,uv[2],uv[3]),
           packUV(texture,uv[2],uv[1]),packUV(texture,uv[0],uv[1])]
        : null;
      for (let index=0;index<points.length;index++) {
        const p = points[index];
        const c = vertexTints ? vertexTints[index] : color;
        const u = uvPoints ? uvPoints[index][0] : blend?.[index] ?? 0;
        const v = uvPoints ? uvPoints[index][1] : 0;
        this.data.push(p[0],p[1],p[2],nx/length,ny/length,nz/length,u,v,c[0],c[1],c[2],kind);
      }
      this.faces.push(base,base+1,base+2);
      if (points.length===4) this.faces.push(base,base+2,base+3);
    }
    surface(points,tints,kind=6,blend) {
      this.face(points,colors.plain,'#ffffff',undefined,kind,tints,blend);
    }
    box(q,w,h,l,texture,tint,roof = texture,uv = undefined,kind = 0) {
      const points = [];
      const sin = Math.sin(q.h), cos = Math.cos(q.h);
      for (const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
        points.push([q.x+cos*a*w/2+sin*b*l/2,q.y,q.z-sin*a*w/2+cos*b*l/2]);
      }
      const top = points.map(p => [p[0],p[1]+h,p[2]]);
      for (let i=0;i<4;i++) {
        const j=(i+1)%4;
        this.quad(points[i],points[j],top[j],top[i],texture,tint,uv,kind);
      }
      this.quad(top[0],top[1],top[2],top[3],roof,tint,undefined,kind);
    }
  }
  function point(s,d,lift = 0) {
    const q = at(s,d);
    return [q.x,q.y+lift,q.z];
  }
  function local(q,x,y,z,angle = 0) {
    return {x:q.x+Math.cos(q.h)*x+Math.sin(q.h)*z,y:q.y+y,z:q.z-Math.sin(q.h)*x+Math.cos(q.h)*z,h:q.h+angle};
  }
  function strip(m,a,b,al,ar,bl,br,texture,tint,y = 0,uv,kind = 0) {
    m.quad(point(a,al,y),point(a,ar,y),point(b,br,y),point(b,bl,y),texture,tint,uv,kind);
  }
  function roadsideBox(m,s,d,lift,w,h,l,mat,tint) {
    m.box(local(at(s,d),0,lift,0),w,h,l,mat,tint);
  }
  function model(m,asset,q,scale,tint) {
    const data=asset.vertices, cs=Math.cos(q.h), sn=Math.sin(q.h);
    const color=rgb(tint);
    const remap=new Int32Array(data.length/10*(asset.faceKind?2:1)).fill(-1);
    for (let j=0;j<asset.indices.length;j++) {
      const index=asset.indices[j];
      const kind=asset.faceKind?.[Math.floor(j/3)] ?? 0;
      const slot=kind ? index+data.length/10 : index;
      if(remap[slot]>=0) {
        m.faces.push(remap[slot]);
        continue;
      }
      const vertex=m.data.length/12;
      remap[slot]=vertex;
      m.faces.push(vertex);
      const i=index*10, x=data[i], z=data[i+2], nx=data[i+3], nz=data[i+5];
      m.data.push(q.x+(cs*x+sn*z)*scale,q.y+data[i+1]*scale,q.z+(-sn*x+cs*z)*scale,
        cs*nx+sn*nz,data[i+4],-sn*nx+cs*nz, .06,.06,
        data[i+6]*color[0],data[i+7]*color[1],data[i+8]*color[2],kind);
    }
  }
  function decodeAsset(asset) {
    const bytes = Uint8Array.from(atob(asset.vertices),c=>c.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const vertices = new Float32Array(bytes.length / 12 * 10);
    for(let i=0,j=0;i<bytes.length;i+=12,j+=10) {
      for(let k=0;k<3;k++){
        vertices[j+k]=view.getInt16(i+k*2,true)/2048;
        vertices[j+3+k]=view.getInt8(i+6+k)/127;
        vertices[j+6+k]=bytes[i+9+k]/255;
      }
    }
    const indices = Uint8Array.from(atob(asset.indices),c=>c.charCodeAt(0));
    return {vertices,indices:new Uint16Array(indices.buffer)};
  }
  const art = BSR.courseArt;
  const lamps = decodeAsset(art.streetLamp), serviceTruck = decodeAsset(art.serviceTruck);
  lamps.faceKind=new Uint8Array(lamps.indices.length/3);
  for(let i=0;i<lamps.indices.length;i+=3){
    // The glazing sits between the metal hood and the rim of the lantern.
    const glass=[0,1,2].every(j=>{
      const k=lamps.indices[i+j]*10, y=lamps.vertices[k+1];
      return y>=3.2 && y<=3.56 && Math.abs(lamps.vertices[k+4])<.52;
    });
    if(glass)lamps.faceKind[i/3]=7;
  }
  const rampMarkers = decodeAsset(art.rampMarkers);
  const light = Uint8Array.from(atob(art.light),c=>c.charCodeAt(0));
  function roadShade(s,channel) {
    const last=light.length/3-1;
    const sample=Math.max(0,(s-art.lightStart)/art.lightStep);
    if(sample<=last) {
      const i=Math.floor(sample), end=Math.min(last,i+1);
      return BSR.mix(light[i*3+channel],light[end*3+channel],sample-i)/255;
    }
    // Let the final baked value fade into open sunlight on the extension.
    return BSR.mix(light[last*3+channel]/255,1,BSR.smooth((sample-last)*art.lightStep/60));
  }
  const widthAt = s => track.halfAt ? track.halfAt(s) : HALF;
  const hasWall = (s,side) => track.barrier ? track.barrier(s,side) :
    !(side > 0 && s >= ramp.start - 4 && s < ramp.end);
  const rng = seed => {
    let value = seed;
    return () => { value = (Math.imul(value,1664525)+1013904223)>>>0; return value / 4294967296; };
  };
  function wall(m,a,b,side,isPort) {
    if (!hasWall((a+b)*.5,side)) return;
    const d = track.edge(a,side), e = track.edge(b,side);
    const outer = side * track.WALL_THICKNESS;
    const ay = track.wallHeight(a,side), by = track.wallHeight(b,side);
    const stripe = Math.floor(a/5)%2;
    const concrete = isPort ? (stripe ? '#8b4540' : '#e5c4a4') : '#b7aca0';
    const f0=point(a,d,.00), f1=point(b,e,.00), f2=point(b,e,by), f3=point(a,d,ay);
    m.quad(...(side<0?[f1,f0,f3,f2]:[f0,f1,f2,f3]),colors.concrete,concrete);
    const top = [f3,point(a,d+outer,ay+.025),point(b,e+outer,by+.025),f2];
    m.quad(...(side<0?top.reverse():top),colors.concrete,concrete,[0,.25,1,.42]);
    if (!isPort) {
      const sideInset = side*.014;
      const rail0 = point(a,d-sideInset,.47), rail1 = point(b,e-sideInset,.47);
      const rail2 = point(b,e-sideInset,.54), rail3 = point(a,d-sideInset,.54);
      m.quad(...(side<0?[rail1,rail0,rail3,rail2]:[rail0,rail1,rail2,rail3]),colors.metal,'#b4bebe',[.1,.2,.9,.42]);
    }
    const curb = isPort ? (stripe ? '#bb3930' : '#faf1d8') : '#aea298';
    strip(m,a,b,Math.min(d-side*.48,d),Math.max(d-side*.48,d),Math.min(e-side*.48,e),Math.max(e-side*.48,e),colors.concrete,curb,.057);
  }
  function roadTint(s,channel) {
    const shade=.83*(roadShade(s,1)*.52+roadShade(s,channel)*.48);
    return [shade,shade*.985,shade*.98];
  }
  function gravelShoulder(m,s,e,d,f,side) {
    const w=gravelWidth(s,side), v=gravelWidth(e,side);
    if(w===0&&v===0)return;
    const first=[side*d,side*(d+Math.min(w,.7)),side*(d+w)];
    const last=[side*f,side*(f+Math.min(v,.7)),side*(f+v)];
    const channel=side<0 ? 0 : 2;
    const tint=roadTint(s,channel), nextTint=roadTint(e,channel);
    for(let i=0;i<2;i++){
      const startCollapsed=first[i]===first[i+1], endCollapsed=last[i]===last[i+1];
      if(startCollapsed && endCollapsed)continue;
      const lo=side>0?i:i+1, hi=side>0?i+1:i;
      const points=[point(s,first[lo]),point(s,first[hi]),point(e,last[hi]),point(e,last[lo])];
      const tints=[tint,tint,nextTint,nextTint];
      const blend=startCollapsed?[0,0,hi,lo]:endCollapsed?[lo,hi,0,0]:[lo,hi,hi,lo];
      // Use one triangle wherever the strip pinches out instead of emitting a zero normal.
      const corners=startCollapsed?[0,2,3]:endCollapsed?[0,1,2]:[0,1,2,3];
      m.surface(corners.map(k=>points[k]),corners.map(k=>tints[k]),i===0?5:4,corners.map(k=>blend[k]));
    }
  }
  function road(m,a,b) {
    for (let s=a;s<b;s+=5) {
      const e=Math.min(s+5,b), d=widthAt(s), f=widthAt(e);
      const first=[point(s,-d),point(s,0),point(s,d)], last=[point(e,-f),point(e,0),point(e,f)];
      const ribbons=[[first[0],first[1],last[1],last[0]],[first[1],first[2],last[2],last[1]]];
      for(let lane=0;lane<2;lane++){
        const tints=[roadTint(s,lane),roadTint(s,lane+1),roadTint(e,lane+1),roadTint(e,lane)];
        m.surface(ribbons[lane],tints,3);
      }
      const right=track.edge(s,1), nextRight=track.edge(e,1);
      if(e>ramp.start && s<ramp.end && (right>d+.001 || nextRight>f+.001)) {
        strip(m,s,e,d,right,f,nextRight,colors.asphalt,'#959386',.002,undefined,3);
      }
      const gate=s<.9&&e>-.9 ? 0 : s<FINISH+.9&&e>FINISH-.9 ? FINISH : null;
      function paint(start,end,lane,left,right,half,tint) {
        if(end<=start)return;
        const [p,q,r,t]=ribbons[Number(lane>0)];
        function vertex(station,u0,side) {
          const v=(station-s)/(e-s), roadWidth=BSR.mix(d,f,v);
          const u=clamp(u0+side*half/roadWidth,0,1);
          // Use the same two triangles as the road beneath the paint.
          const w0=1-Math.max(u,v), w1=Math.max(0,u-v), w2=Math.min(u,v), w3=Math.max(0,v-u);
          return [p[0]*w0+q[0]*w1+r[0]*w2+t[0]*w3,
            p[1]*w0+q[1]*w1+r[1]*w2+t[1]*w3+.036,
            p[2]*w0+q[2]*w1+r[2]*w2+t[2]*w3];
        }
        m.quad(vertex(start,left,-1),vertex(start,right,1),vertex(end,right,1),vertex(end,left,-1),colors.paint,tint);
      }
      function marking(start,end,lane,offset,half,tint) {
        const u=offset+Number(lane<0);
        if(gate===null)paint(start,end,lane,u,u,half,tint);
        else{
          paint(start,Math.min(end,gate-.9),lane,u,u,half,tint);
          paint(Math.max(start,gate+.9),end,lane,u,u,half,tint);
        }
      }
      for (const side of [-1,1]) {
        gravelShoulder(m,s,e,d,f,side);
        marking(s,e,side,side*.93,.066,'#efebce');
        const dash=Math.floor(s/13)*13;
        for(const origin of [dash,dash+13]) {
          const start=Math.max(s,origin), end=Math.min(e,origin+4.4);
          if(end>start)marking(start,end,side,side*.32,.082,'#e1ddc8');
        }
        // Small road-edge inserts give the chase camera a close, regular motion reference.
        const reflector=Math.floor(s/9)*9;
        for(const origin of [reflector,reflector+9]) {
          const start=Math.max(s,origin), end=Math.min(e,origin+.53);
          if(end>start)marking(start,end,side,side*.86,.14,'#c6bda8');
        }
        if(gate!==null) {
          for(let row=0;row<2;row++)for(let column=0;column<9;column++) {
            const first=gate-.9+row*.9, slot=column+9*Number(side>0);
            paint(Math.max(s,first),Math.min(e,first+.9),side,column/9,(column+1)/9,0,
              (row+slot)%2?'#e7e1cf':'#4c484a');
          }
        }
        wall(m,s,e,side,s>PORT+110&&s<YARD-230);
      }
    }
  }
  const SEA_LEVEL = -.14;
  const GROUND_STEP = 10;
  const seabed = (s,d,height = SEA_LEVEL) => {
    const p = at(s,d);
    return [p.x,height,p.z];
  };
  function rock(m,q,sx,sy,sz,tint) {
    const shade=rgb(tint);
    const points = [[-1,-.28,-.85],[.67,-.29,-1],[1,-.20,.53],[-.65,-.18,.88],
      [-.68,.37,-.69],[.40,.61,-.58],[.72,.38,.28],[-.49,.33,.62]]
      .map(([x,y,z])=> {
        const p=local(q,x*sx,y*sy,z*sz);
        return [p.x,p.y,p.z];
      });
    for(let i=0;i<4;i++){
      const next=(i+1)%4;
      m.surface([points[i],points[next],points[4+next],points[4+i]],[shade,shade,shade,shade]);
    }
    m.surface(points.slice(4),[shade,shade,shade,shade]);
  }
  const landStep=4;
  const landStations=[];
  const landLimits=[];
  const landCells=new Map(), landCellSize=340, landReachSquared=landCellSize**2;
  const landKey=(x,z)=>`${x}/${z}`;
  for(let s=START;s<=END;s+=landStep){
    const station={s,...at(s),radius:Math.max(-track.edge(s,-1),track.edge(s,1))+8};
    landStations.push(station);
    const key=landKey(Math.floor(station.x/landCellSize),Math.floor(station.z/landCellSize));
    if(!landCells.has(key))landCells.set(key,[]);
    landCells.get(key).push(station);
  }
  for(const origin of landStations){
    const limits=[170,170];
    const xAxis=Math.cos(origin.h), zAxis=Math.sin(origin.h);
    const cellX=Math.floor(origin.x/landCellSize), cellZ=Math.floor(origin.z/landCellSize);
    if(origin.k)limits[Number(origin.k>0)]=Math.min(170,.91/Math.abs(origin.k));
    for(let x=cellX-1;x<=cellX+1;x++)for(let z=cellZ-1;z<=cellZ+1;z++){
      const lanes=landCells.get(landKey(x,z));
      if(!lanes)continue;
      for(const lane of lanes){
        if(Math.abs(origin.s-lane.s)<125)continue;
        const dx=lane.x-origin.x,dz=lane.z-origin.z;
        const gapSquared=dx*dx+dz*dz;
        if(gapSquared>landReachSquared)continue;
        const along=dx*zAxis+dz*xAxis;
        const side=dx*xAxis-dz*zAxis;
        const index=Number(side>0);
        if(Math.abs(side)>.001)limits[index]=Math.min(limits[index],gapSquared/(2*Math.abs(side)));
        // Also clear the far road's shoulder where the two roads converge.
        if(Math.abs(along)<lane.radius && Math.abs(side)>lane.radius)
          limits[index]=Math.min(limits[index],Math.abs(side)-Math.sqrt(lane.radius*lane.radius-along*along));
      }
    }
    landLimits.push(limits);
  }
  function landEdge(s,side,distance){
    const station=clamp((s-START)/landStep,0,landLimits.length-1);
    const index=Math.floor(station), next=Math.min(landLimits.length-1,index+1);
    const key=Number(side>0);
    // Keep the decorative ground clear of a different arm of the race.
    return Math.max(Math.abs(track.edge(s,side))+.1,Math.min(distance,landLimits[index][key],landLimits[next][key]));
  }
  function terrainHeight(s,d,side,from,to,zone) {
    return BSR.terrainHeight(s,d,side,from,to,zone);
  }
  const groundZones=[
    ['#aba18d','#79805e'], ['#9c9788','#77785f'], ['#9d968e','#797962'],
    ['#aa9b80','#8a7b61'], ['#8e9072','#6e7854'], ['#a09a7d','#7d815e']
  ];
  const grassZones=[
    ['#77854a','#596d41'], ['#788347','#5e7141'], ['#7b8548','#5f7040'],
    ['#758348','#607346'], ['#71814b','#52653e'], ['#79884b','#5b6d41']
  ];
  const groundBorders=[PORT,YARD,BLUFF,UPLANDS,OVERLOOK];
  const mixTint = (a,b,t) => [BSR.mix(a[0],b[0],t),BSR.mix(a[1],b[1],t),BSR.mix(a[2],b[2],t)];
  function groundTint(s,d,kind) {
    const palette=kind===terrainKinds.grass?grassZones:groundZones;
    let zone=0;
    while(zone<groundBorders.length && s>=groundBorders[zone]+55)zone++;
    const [near,far]=palette[zone];
    const outward=BSR.smooth((Math.abs(d)-19)/125);
    const tint=mixTint(rgb(near),rgb(far),outward);
    if(zone===groundBorders.length || s<=groundBorders[zone]-55)return tint;
    const [nextNear,nextFar]=palette[zone+1];
    return mixTint(tint,mixTint(rgb(nextNear),rgb(nextFar),outward),
      BSR.smooth((s-groundBorders[zone]+55)/110));
  }
  function groundStrip(m,s,e,d0,d1,e0,e1,kind) {
    const lift=-.10;
    const points=[point(s,d0,lift),point(s,d1,lift),point(e,e1,lift),point(e,e0,lift)];
    m.surface(points,[groundTint(s,d0,kind),groundTint(s,d1,kind),groundTint(e,e1,kind),groundTint(e,e0,kind)],kind);
  }
  function terrain(m,a,b,side,from,to,zone,kind) {
    const land = [from,from+(to-from)*.23,from+(to-from)*.55,to];
    const height = (s,d) => terrainHeight(s,d,side,from,to,zone);
    for(let s=a;s<b;s+=GROUND_STEP){
      const e=Math.min(b,s+GROUND_STEP);
      for(let i=0;i<land.length-1;i++){
        const [u,v]=side>0?[i,i+1]:[i+1,i];
        const u0=landEdge(s,side,land[u])*side,v0=landEdge(s,side,land[v])*side;
        const u1=landEdge(e,side,land[u])*side,v1=landEdge(e,side,land[v])*side;
        if(Math.abs(u0-v0)<.01&&Math.abs(u1-v1)<.01)continue;
        const p = point(s,u0,height(s,u0)), q = point(s,v0,height(s,v0));
        const r = point(e,v1,height(e,v1)), t = point(e,u1,height(e,u1));
        m.surface([p,q,r,t],[groundTint(s,u0,kind),groundTint(s,v0,kind),groundTint(e,v1,kind),groundTint(e,u1,kind)],kind);
      }
      const d0=landEdge(s,side,to)*side,d1=landEdge(e,side,to)*side;
      if(Math.abs(d0)<to-.1||Math.abs(d1)<to-.1){
        const p=point(s,d0,height(s,d0)),q=point(e,d1,height(e,d1));
        const tintP=groundTint(s,d0,kind), tintQ=groundTint(e,d1,kind);
        m.surface([[p[0],SEA_LEVEL-.25,p[2]],[q[0],SEA_LEVEL-.25,q[2]],q,p],[tintP,tintQ,tintQ,tintP],kind);
      }
    }
  }
  const broadleafSilhouettes=[
    // Broad plane, open locust, and narrow poplar.
    {width:2.55,base:2.1,top:5.7,shades:['#456047','#5d7648','#779053']},
    {width:2.95,base:1.75,top:4.7,shades:['#506740','#657d46','#7d9554']},
    {width:1.16,base:1.4,top:6.25,shades:['#4c6542','#607a47','#7f9656']}
  ];
  function broadleaf(m,q,seed,style,scale){
    const random=rng(seed);
    const {width,base,top,shades}=broadleafSilhouettes[style];
    const tipHeight=top*scale, crownBase=base*scale, trunk=.14*scale;
    const lean=(random()-.5)*scale, angle=random()*Math.PI*2;
    const point=(x,y,z)=>[q.x+x,q.y+y,q.z+z];
    const heart=(crownBase+tipHeight)*.5;
    for(let i=0;i<2;i++){
      const bearing=angle+i*Math.PI*.5, x=Math.cos(bearing)*trunk, z=Math.sin(bearing)*trunk;
      m.quad(point(-x,0,-z),point(x,0,z),point(x+lean*.55,heart,z),point(-x+lean*.55,heart,-z),
        colors.plain,'#655749');
    }
    const sides=6;
    const rings=[.31,.69].map((level,ring)=>Array.from({length:sides},(_,i)=>{
      const bearing=angle+2*Math.PI*i/sides;
      const r=width*scale*(ring?.77:1)*(.84+random()*.28);
      return point(Math.cos(bearing)*r+lean*level,BSR.mix(crownBase,tipHeight,level)+(random()-.5)*scale*.34,
        Math.sin(bearing)*r*.88);
    }));
    const [lower,upper]=rings;
    const foot=point(lean*.24,crownBase,0), tip=point(lean,tipHeight,0);
    for(let i=0;i<sides;i++){
      const next=(i+1)%sides;
      m.face([foot,lower[next],lower[i]],colors.plain,shades[0]);
      m.quad(lower[i],lower[next],upper[next],upper[i],colors.plain,shades[1]);
      m.face([upper[i],upper[next],tip],colors.plain,shades[2]);
    }
  }
  function grassTuft(m,q,seed,scale=1,tints=['#6c7843','#8a9055','#a2a260']){
    const random=rng(seed);
    for(let i=0;i<6;i++){
      const angle=random()*Math.PI*2, x=Math.cos(angle), z=Math.sin(angle);
      const reach=(.22+random()*.23)*scale, rise=(.26+random()*.36)*scale;
      m.face([[q.x-z*.045*scale,q.y,q.z+x*.045*scale],
        [q.x+z*.045*scale,q.y,q.z-x*.045*scale],
        [q.x+x*reach,q.y+rise,q.z+z*reach]],colors.plain,tints[i%tints.length]);
    }
  }
  function distantTrees(m,a,b,zone) {
    const random=rng(a+73217);
    for(let s=a+7;s<b;s+=29)for(const side of [-1,1]){
      if(side<0 && (zone==='coast'||zone==='port'))continue;
      const from=zone==='coast'?63:side<0?71:92;
      const to=zone==='coast'||side<0?157:166;
      const available=landEdge(s,side,to);
      if(available<from+17)continue;
      const count=random()>.42?2:1;
      for(let i=0;i<count;i++){
        const station=Math.min(b-.1,s+random()*11), outer=Math.min(available,landEdge(station,side,to))-4;
        if(outer<from+8)continue;
        const d=side*BSR.mix(from+8,outer,random());
        const p=at(station,d), scale=.73+random()*.91;
        const styleRoll=random(), style=styleRoll<.47?0:styleRoll<.85?1:2;
        const y=p.y+terrainHeight(station,d,side,from,to,zone)-.48;
        broadleaf(m,{...p,y},Math.floor(random()*0x80000000),style,scale);
      }
    }
  }
  const waterfrontSites=BSR.courseLayout.filter(obj=>obj.d< -25 && ['pavilion','marina','tidehouse'].includes(obj.type));
  function promenadeEdge(s) {
    let edge=-25;
    for(const obj of waterfrontSites){
      const distance=Math.abs(s-obj.s)-obj.l*.5-5;
      const blend=1-BSR.smooth(distance/24);
      edge=Math.min(edge,-25+(obj.d-obj.w*.5-5+25)*blend);
    }
    return edge;
  }
  function coastGround(m,a,b) {
    const random=rng(a+9831);
    for (let s=a;s<b;s+=GROUND_STEP) {
      const e=Math.min(s+GROUND_STEP,b), d=widthAt(s), f=widthAt(e);
      const outer=promenadeEdge(s), nextOuter=promenadeEdge(e);
      strip(m,s,e,outer,-22,nextOuter,-22,colors.concrete,'#c8b99f',-.065);
      strip(m,s,e,-22,-17,-22,-17,colors.concrete,'#d5c7aa',-.065);
      strip(m,s,e,-17,-d,-17,-f,colors.concrete,'#c1b399',-.065);
      strip(m,s,e,-22.12,-21.95,-22.12,-21.95,colors.concrete,'#8e8877',-.047);
      strip(m,s,e,-17.05,-16.88,-17.05,-16.88,colors.concrete,'#a3947d',-.045);
      const townEdge=landEdge(s,1,63), nextTownEdge=landEdge(e,1,63);
      const walk=Math.min(d+7,townEdge), nextWalk=Math.min(f+7,nextTownEdge);
      strip(m,s,e,d,walk,f,nextWalk,colors.concrete,'#bdb19a',-.10);
      groundStrip(m,s,e,walk,townEdge,nextWalk,nextTownEdge,terrainKinds.grass);
      const p=point(s,outer,-.065), q=point(e,nextOuter,-.065);
      const pl=[p[0],p[1]-.52,p[2]], ql=[q[0],q[1]-.52,q[2]];
      const skirt=(k,d,fraction)=> {
        const v=point(k,d);
        v[1]=SEA_LEVEL+(v[1]-SEA_LEVEL)*fraction;
        return v;
      };
      const sLedge=skirt(s,outer-1.1,.56),eLedge=skirt(e,nextOuter-1.1,.56);
      const sFoot=seabed(s,outer-3.3,.27),eFoot=seabed(e,nextOuter-3.3,.27);
      m.quad(pl,ql,q,p,colors.concrete,'#c3b4a1');
      m.quad(sLedge,eLedge,ql,pl,colors.facade,'#a39481');
      m.quad(sFoot,eFoot,eLedge,sLedge,colors.facade,'#8c8a83');
      const foam=[.60,.79,.80], water=[1,1,1];
      m.surface([seabed(s,outer-3.5,SEA_LEVEL+.024),seabed(s,outer-11,SEA_LEVEL+.024),
        seabed(e,nextOuter-11,SEA_LEVEL+.024),seabed(e,nextOuter-3.5,SEA_LEVEL+.024)],
        [foam,water,water,foam],1);
      if(random()>.13){
        const k=s+(e-s)*(.18+random()*.64);
        const d0=promenadeEdge(k)-2.7-random()*2.2;
        const t=at(k,d0);
        t.y=SEA_LEVEL+.19+random()*.23;
        t.h+=random()*Math.PI;
        rock(m,t,.95+random()*.65,.47+random()*.45,1.30+random()*.83,
          random()>.5?'#99948c':'#b0a397');
      }
    }
    terrain(m,a,b,1,63,157,'coast',terrainKinds.grass);
  }
  function* oceanChunks() {
    // Axis-aligned tiles stay flat on the inside of coastal bends and fill gaps between
    // the inshore ribbon and the horizon. Each tile uses the regular distance cull.
    for(let x=-820;x<650;x+=280)for(let z=-510;z<1870;z+=280){
      const m=new Mesh();
      m.quad([x,SEA_LEVEL,z],[x+280,SEA_LEVEL,z],[x+280,SEA_LEVEL,z+280],[x,SEA_LEVEL,z+280],
        colors.water,'#ffffff',undefined,1);
      yield {mesh:m};
    }
  }
  function* headlands() {
    for (const [x,z,width,depth,top] of [[-255,449,240,172,26],[-431,696,331,232,41],[-179,1282,144,122,16]]) {
      const m=new Mesh(), random=rng(7695+z);
      const pointAt = (fraction,rise,angle) => [x+Math.cos(angle)*width*fraction,rise,z+Math.sin(angle)*depth*fraction];
      const edge=[],slope=[],crest=[];
      for(let i=0;i<14;i++){
        const angle=i*Math.PI/7, r=.81+random()*.19;
        edge.push(pointAt(r,SEA_LEVEL-.16,angle));
        slope.push(pointAt(r*.79,1.5+top*(.1+random()*.19),angle));
        crest.push(pointAt(r*.43,top*(.48+random()*.45),angle));
      }
      for(let i=0;i<edge.length;i++){
        const j=(i+1)%edge.length;
        m.quad(edge[i],edge[j],slope[j],slope[i],colors.facade,'#8a8b7f');
        m.quad(slope[i],slope[j],crest[j],crest[i],colors.facade,'#7c8372');
        m.face([[x,top,z],crest[i],crest[j]],colors.facade,'#747f70');
      }
      yield {mesh:m};
    }
  }
  function inlandGround(m,a,b,zone) {
    const scenic=zone==='bluff'||zone==='uplands'||zone==='overlook';
    const naturalKind=scenic?terrainKinds.grass:terrainKinds.dirt;
    for(let s=a;s<b;s+=GROUND_STEP) {
      const e=Math.min(s+GROUND_STEP,b);
      for(const side of [-1,1]){
        const extent=side<0?71:92;
        const bounds=t=>{
          const edge=Math.abs(track.edge(t,side)), outer=landEdge(t,side,extent);
          return [edge,Math.min(edge+2.15,outer),Math.min(edge+7.65,outer),Math.min(edge+39,outer),outer];
        };
        const first=bounds(s), next=bounds(e);
        const section=i=>{
          const j=i+1,u=side<0?j:i,v=side<0?i:j;
          if(first[i]===first[j]&&next[i]===next[j])return;
          if(i===1&&!scenic) {
            strip(m,s,e,first[u]*side,first[v]*side,next[u]*side,next[v]*side,
              colors.asphalt,zone==='port'?'#777671':'#837e75',-.10,undefined,3);
          } else groundStrip(m,s,e,first[u]*side,first[v]*side,next[u]*side,next[v]*side,naturalKind);
        };
        for(let i=0;i<4;i++) section(i);
      }
    }
    terrain(m,a,b,-1,71,157,zone,naturalKind);
    terrain(m,a,b,1,92,166,zone,naturalKind);
    if(scenic){
      for(let s=Math.ceil((a-5)/12)*12+5;s<b;s+=12){
        const index=Math.floor(s/12), side=index%3===0?-1:1;
        const d=track.edge(s,side)+side*(2.5+index%4*.8);
        if(Math.abs(d)+.6>landEdge(s,side,18))continue;
        const p=at(s,d);
        m.addDetails(()=>grassTuft(m,{...p,y:p.y-.14},index+647,.73+index%4*.13));
      }
    }
  }
  function roof(m,q,w,l,h,tint) {
    const p=(x,y,z)=> { const v=local(q,x,y,z); return [v.x,v.y,v.z]; };
    const a=p(-w/2,0,-l/2), b=p(w/2,0,-l/2), c=p(w/2,0,l/2), d=p(-w/2,0,l/2);
    const v=p(0,h,-l*.35), u=p(0,h,l*.35);
    m.quad(a,v,u,d,colors.metal,tint);
    m.quad(c,u,v,b,colors.metal,tint);
    m.face([b,v,a],colors.concrete,tint);
    m.face([d,u,c],colors.concrete,tint);
  }
  function hotel(m,q,b) {
    const isCity=b.type==='city';
    const storefront=isCity||(b.d>0&&b.s<1350);
    const tint=(isCity?['#c4c9c4','#dca993','#e9d8b8']:['#ffeed6','#f7c7a6','#f3e4cb'])[b.style%3];
    const h=b.h-1.6, w=b.w, l=b.l;
    const box=(x,y,z,qw,qh,ql,material,color,top,uv)=>m.box(local(q,x,y,z),qw,qh,ql,material,color,top,uv);
    if(b.type==='marina')sign(m,local(q,0,0,-b.l*.5-.065),3.4,'marina',10.7,1.55);
    const depth=b.foundationDepth||2.36;
    box(0,-depth,0,w+.14,depth+.16,l+.14,colors.concrete,'#a69b88');
    roof(m,local(q,0,h,0),w+.05,l+.05,1.52,'#a45137');
    const p=(x,y,z)=> { const v=local(q,x,y,z); return [v.x,v.y,v.z]; };
    // Build each exterior wall around true openings. Glass and masonry occupy
    // disjoint rectangles on the same facade plane, so the depth buffer never
    // has to choose between a window pane and the opaque wall behind it.
    const facadeWall=(axis,side,openings)=>{
      const length=axis==='side'?l:w, half=length/2, bottom=.15;
      const pane=(u0,u1,y0,y1,material,color)=>{
        if(u1-u0<.001||y1-y0<.001)return;
        const range=axis==='side'
          ? [p(side*w/2,y0,u0),p(side*w/2,y0,u1),p(side*w/2,y1,u1),p(side*w/2,y1,u0)]
          : [p(u0,y0,side*l/2),p(u1,y0,side*l/2),p(u1,y1,side*l/2),p(u0,y1,side*l/2)];
        const reverse=axis==='side'?side<0:side>0;
        const uv=[(u0+half)/length,(y0-bottom)/(h-bottom),(u1+half)/length,(y1-bottom)/(h-bottom)];
        m.quad(...(reverse?[range[1],range[0],range[3],range[2]]:range),material,color,
          material===colors.glass?undefined:uv);
      };
      const sorted=openings.slice().sort((a,b)=>a.y-b.y||a.center-b.center);
      let y=bottom;
      for(let i=0;i<sorted.length;){
        const row=sorted[i].y, rowEnd=sorted[i].y+sorted[i].height;
        if(row>y)pane(-half,half,y,row,colors.facade,tint);
        const windows=[];
        while(i<sorted.length&&Math.abs(sorted[i].y-row)<.001){windows.push(sorted[i++]);}
        let u=-half;
        for(const win of windows){
          const left=win.center-win.width/2,right=win.center+win.width/2;
          if(left>u)pane(u,left,row,rowEnd,colors.facade,tint);
          const fx=(win.width-win.glassWidth)/2,fy=(win.height-win.glassHeight)/2;
          if(fx>0){
            pane(left,left+fx,row,rowEnd,colors.concrete,win.frameColor||'#e2ccb3');
            pane(right-fx,right,row,rowEnd,colors.concrete,win.frameColor||'#e2ccb3');
          }
          const glassLeft=left+fx,glassRight=right-fx;
          if(fy>0){
            pane(glassLeft,glassRight,row,row+fy,colors.concrete,win.frameColor||'#e2ccb3');
            pane(glassLeft,glassRight,rowEnd-fy,rowEnd,colors.concrete,win.frameColor||'#e2ccb3');
          }
          pane(glassLeft,glassRight,row+fy,rowEnd-fy,colors.glass,win.glassColor||'#bec9d0');
          u=Math.max(u,right);
        }
        if(u<half)pane(u,half,row,rowEnd,colors.facade,tint);
        y=Math.max(y,rowEnd);
      }
      if(y<h)pane(-half,half,y,h,colors.facade,tint);
    };
    const sideOpenings=(side)=>{
      const windows=[];
      for(let floor=1;floor<h-1.8;floor+=2.72){
        if(storefront&&side===-1&&floor<2.2){
          for(let z=-l/2+2.2,i=0;z<l/2-2;z+=4.2,i++)windows.push({center:z,width:3.18,height:2.29,y:.18,glassWidth:3.18,glassHeight:2.29,glassColor:i%3?'#acaaa5':'#e9bd86'});
          continue;
        }
        for(let z=-l/2+2;z<l/2-1;z+=3.18){
          windows.push({center:z,width:1.58,height:1.74,y:floor+.36,glassWidth:1.20,glassHeight:1.46,glassColor:'#bec9d0'});
        }
      }
      return windows;
    };
    const endOpenings=(end)=>{
      const windows=[];
      for(let floor=1;floor<h-1.8;floor+=2.72)
        for(let x=-w/2+2;x<w/2-1;x+=3.35)
          windows.push({center:x,width:1.58,height:1.72,y:floor+.35,glassWidth:1.24,glassHeight:1.44,glassColor:'#c5c6cf'});
      return windows;
    };
    for(const side of [-1,1])facadeWall('side',side,sideOpenings(side));
    for(const end of [-1,1])facadeWall('end',end,endOpenings(end));
    for (let floor=1;floor<h-1.8;floor+=2.72) {
      for(const side of [-1,1]) {
        const storefrontGround=side===-1&&floor<2.2&&storefront;
        if(!storefrontGround)m.addDetails(()=>box(side*w*.5,floor+.12,0,.24,.14,l+.25,colors.plain,'#e9d8bd'));
        for(let z=-(l/2)+2;z<l/2-1;z+=3.18) {
          if (!storefrontGround&&side===-1 && ((Math.round(z+floor+b.s)%4===0) || b.type==='pavilion')) {
            m.addDetails(()=>{
              box(-w*.5-.35,floor+.22,z,.65,.15,1.86,colors.concrete,'#d9c09f');
              box(-w*.5-.67,floor+.37,z,.09,.43,1.76,colors.metal,'#78898b');
            });
          }
        }
      }
    }
    if (b.type==='pavilion'||b.type==='marina'||b.type==='tidehouse') {
      const center=local(q,0,h+.5,0);
      m.box(center,w*.54,1.9,l*.46,colors.concrete,'#ede1c6');
      roof(m,local(center,0,1.9,0),w*.54,l*.46,2.4,'#598385');
      for (let x=-w/2+3.675;x<w/2-1;x+=3.35) box(x,0,-l*.5+.28,.5,3.8,.5,colors.concrete,'#ede0ca');
    }
    if(storefront){
      const fabric=['#5f7f78','#974d40','#627d8c'][b.style%3];
      for(let z=-l/2+2.2,i=0;z<l/2-2;z+=4.2,i++){
        const x=-w/2;
        box(x-.13,.15,z+1.9,.21,2.75,.13,colors.concrete,'#ccbcab');
        m.quad(p(x-.08,2.83,z-1.68),p(x-.08,2.83,z+1.68),p(x-1.37,2.33,z+1.68),p(x-1.37,2.33,z-1.68),
          colors.plain,i%4===0?'#ead6b0':fabric);
        box(x-.51,.02,z,1.17,.13,3.25,colors.concrete,'#b8a693');
      }
    }
  }
  function cylinder(m,q,r,height,mat,tint,segments=12,taper=1) {
    const p=(angle,y,r0)=>{const a=local(q,Math.cos(angle)*r0,y,Math.sin(angle)*r0);return [a.x,a.y,a.z];};
    for(let i=0;i<segments;i++) {
      const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;
      m.quad(p(b,0,r),p(a,0,r),p(a,height,r*taper),p(b,height,r*taper),mat,tint);
      m.face([[q.x,q.y+height,q.z],p(a,height,r*taper),p(b,height,r*taper)],mat,tint);
    }
  }
  function tower(m,q,obj) {
    m.box(local(q,0,-.55,0),obj.w,1.95,obj.l,colors.concrete,'#c3af98');
    let r=obj.w*.45;
    for(let layer=0;layer<5;layer++) {
      cylinder(m,local(q,0,1.4+layer*4.50,0),r,4.52,colors.concrete,layer%2?'#b84c38':'#f3dbb3',14,.923);
      r*=.923;
    }
    cylinder(m,local(q,0,23.91,0),r*1.65,.70,colors.concrete,'#ead2a7',14);
    cylinder(m,local(q,0,24.61,0),r*1.19,2.50,colors.glass,'#fce5b5',12);
    cylinder(m,local(q,0,27.1,0),r*1.41,1.55,colors.metal,'#9a4935',14,.11);
    cylinder(m,local(q,0,28.6,0),.075,.65,colors.metal,'#98a4a2',7);
  }
  function container(m,q,obj) {
    const paints=['#af4b3b','#587d82','#b3834d','#a46652','#78819a'];
    const {w,l,layers}=obj, tint=paints[obj.style];
    for(let i=0;i<layers;i++) {
      const y=i*2.65;
      m.box(local(q,0,y,0),w,2.63,l,colors.metal,tint);
      m.addDetails(()=>{
        for (const s of [-1,1]) {
          m.box(local(q,s*(w*.5-.06),y+.08,0),.14,.095,l,colors.plain,'#776659');
          m.box(local(q,s*(w*.5-.06),y+2.49,0),.14,.115,l,colors.plain,'#938478');
          for(const z of [-1,1])m.box(local(q,s*(w*.5-.052),y,z*(l*.5-.065)),.14,2.59,.18,colors.metal,tint);
          m.box(local(q,s*.46,y+.25,-l*.5-.021),.065,2.13,.065,colors.plain,'#c4b6a4');
        }
        m.box(local(q,0,y+1.36,-l*.5-.021),.94,.09,.075,colors.plain,'#dfcdb1');
        m.box(local(q,-w*.501,y+1.98,-l*.29),.014,.21,.58,colors.plain,'#ddcbb1');
      });
    }
  }
  function dock(m,q,obj) {
    const paint=['#d6a78b','#b6bbb9','#af9d8a'][obj.style];
    if(obj.terminal)sign(m,local(q,0,0,-obj.l*.5-.065),5.32,'port',9.40,1.86);
    const depth=obj.foundationDepth||3.15;
    m.box(local(q,0,-depth,0),obj.w+.14,depth+.15,obj.l+.14,colors.concrete,'#a49d90');
    const wallBottom=.14,wallTop=obj.h-.8,half=obj.l*.5,openings=[];
    for(let z=-half+4;z<=half-2.65;z+=8.3)openings.push(z);
    const wallSide=side=>{
      const point=(z,y)=>{const a=local(q,side*obj.w/2,y,z);return [a.x,a.y,a.z];};
      const patch=(z0,z1,y0,y1,material=colors.concrete,tint=paint)=>{
        if(z1-z0<.001||y1-y0<.001)return;
        const points=[point(z0,y0),point(z1,y0),point(z1,y1),point(z0,y1)];
        const uv=material===colors.concrete
          ? [(z0+half)/obj.l,(y0-wallBottom)/(wallTop-wallBottom),(z1+half)/obj.l,(y1-wallBottom)/(wallTop-wallBottom)]
          : undefined;
        m.quad(...(side<0?[points[1],points[0],points[3],points[2]]:points),material,tint,uv);
      };
      let y=wallBottom;
      for(const [bottom,top,radius,material,tint] of [
        [wallBottom,4.17,2.4,colors.metal,'#5d6e70'],
        [5.72,6.94,2.6,colors.glass,'#91a7af']
      ]){
        patch(-half,half,y,bottom);
        let z=-half;
        for(const center of openings){
          const left=center-radius,right=center+radius;
          patch(z,left,bottom,top);
          patch(left,right,bottom,top,material,tint);
          z=right;
        }
        patch(z,half,bottom,top);
        y=top;
      }
      patch(-half,half,y,wallTop);
    };
    wallSide(-1);wallSide(1);
    for(const side of [-1,1]){
      const point=(x,y)=>{const a=local(q,x,y,side*obj.l/2);return [a.x,a.y,a.z];};
      const a=point(-obj.w/2,wallBottom),b=point(obj.w/2,wallBottom);
      const c=point(obj.w/2,wallTop),d=point(-obj.w/2,wallTop);
      m.quad(...(side>0?[b,a,d,c]:[a,b,c,d]),colors.concrete,paint);
    }
    m.box(local(q,0,obj.h-.81,0),obj.w+.32,.53,obj.l+.35,colors.metal,'#637471');
    roof(m,local(q,0,obj.h-.3,0),obj.w*.98,obj.l*.99,.70,'#6a7c7b');
    for(const z of openings) {
      for(const side of [-1,1]) {
        m.box(local(q,side*(obj.w/2+.075),4.09,z),.31,.27,5.08,colors.concrete,'#df9f69');
      }
    }
  }
  function sailboat(m,q,b) {
    const p=(x,y,z)=>{const a=local(q,x,y,z);return [a.x,a.y,a.z];};
    const v=p(0,.35,b.l/2),l=p(-b.w*.50,.42,-b.l*.35),r=p(b.w*.50,.42,-b.l*.35);
    m.face([p(0,-.25,1),l,v],colors.plain,'#e3cfb4');
    m.face([p(0,-.25,1),v,r],colors.plain,'#bfa994');
    m.face([p(0,-.25,1),r,l],colors.plain,'#cfbda5');
    m.face([l,r,v],colors.plain,'#e4d7c2');
    m.box(local(q,0,.45,-1.7),2.12,.62,3.8,colors.plain,'#f6ead1');
    m.box(local(q,0,.55,.72),.10,5.4,.10,colors.metal,'#a4a49b');
    m.face([p(0,5.55,.65),p(0,.82,-3.3),p(0,.82,.59)],colors.plain,b.style?'#e6d0b1':'#b8c5c7',undefined,2);
  }
  function workboat(m,q,b) {
    const p=(x,y,z)=> { const a=local(q,x,y,z); return [a.x,a.y,a.z]; };
    const scale=b.w*.5,length=b.l*.5;
    const sections=[[-.99,.70],[-.62,.94],[.30,1],[.73,.64],[1,.035]];
    const hull=b.style?'#58818c':'#385870';
    const deck=b.style?'#e1ccac':'#dfd0b3';
    for (let i=0;i<sections.length-1;i++){
      const [az,aw]=sections[i], [bz,bw]=sections[i+1];
      const a=aw*scale, e=bw*scale, z=az*length, end=bz*length;
      m.quad(p(-a,1.13,z),p(a,1.13,z),p(e,1.13,end),p(-e,1.13,end),colors.concrete,deck);
      for (const side of [-1,1]){
        m.quad(p(side*a*.72,-.34,z),p(side*e*.72,-.34,end),p(side*e,.88,end),p(side*a,.88,z),colors.metal,hull);
        m.quad(p(side*a,.88,z),p(side*e,.88,end),p(side*e,1.13,end),p(side*a,1.13,z),colors.plain,'#e9d8bd');
      }
    }
    const [back,breadth]=sections[0],x=breadth*scale,z=back*length;
    m.quad(p(-x,1.13,z),p(x,1.13,z),p(x*.72,-.34,z),p(-x*.72,-.34,z),colors.metal,hull);
    m.box(local(q,0,1.11,1.7),3.4,2.1,4.3,colors.plain,'#e0d4be');
    m.box(local(q,0,2.43,1.75),3.46,.63,4.34,colors.glass,'#adbdc0');
    m.box(local(q,0,3.15,1.75),3.82,.15,4.63,colors.metal,'#c7c1af');
    m.box(local(q,.60,3.28,1.08),.09,2.85,.10,colors.metal,'#9b9d91');
    for (const side of [-1,1]){
      for(const fixture of [-7,-4,4,6.6])
        m.box(local(q,side*(fixture>4?1.55:2.55),1.08,fixture),.052,.68,.052,colors.metal,'#c3c0ae');
    }
    const accent=b.style?'#c79358':'#c27749';
    for (let i=0;i<3;i++)m.box(local(q,(i-1)*1.13,1.13,-5.9),.94,.52,1.18,colors.metal,accent);
  }
  function jetty(m,q,b) {
    m.box(local(q,0,.62,0),b.w,.32,b.l,colors.concrete,'#c2af97');
    for (const z of [-b.l*.43,-b.l*.14,b.l*.14,b.l*.43]){
      for(const side of [-1,1]){
        m.box(local(q,side*b.w*.43,-.26,z),.18,1.45,.21,colors.metal,'#877f74');
        m.box(local(q,side*b.w*.43,1.18,z),.21,.08,.23,colors.metal,'#a69b83');
      }
    }
  }
  const treeColors = [
    ['#43624a','#536b49','#627b50','#77905e'],
    ['#354f43','#436647','#4c704b','#58794e'],
    ['#486f53','#5d8055','#729057','#88a365']
  ];
  function branch(m,q,a,b,r0,r1) {
    const p=(v,angle,r)=> {
      const p=local(q,v[0]+Math.cos(angle)*r,v[1],v[2]+Math.sin(angle)*r);
      return [p.x,p.y,p.z];
    };
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3,next=(i+1)*Math.PI/3;
      m.quad(p(a,angle,r0),p(a,next,r0),p(b,next,r1),p(b,angle,r1),colors.facade,i%2?'#7b6952':'#675a4b');
    }
  }
  function crown(m,q,random,shape,colorset) {
    const [w,h,l]=shape;
    const rings = [[-.59,.56],[-.17,1],[.26,.94],[.67,.57]];
    const points = rings.map(([height,radius])=>Array.from({length:7},(_,i)=>{
      const angle=i*Math.PI*2/7, jitter=.82+random()*.34;
      const p=local(q,Math.cos(angle)*w*radius*jitter,(height+(random()-.5)*.24)*h,Math.sin(angle)*l*radius*jitter);
      return [p.x,p.y,p.z];
    }));
    for(let row=0;row<points.length-1;row++){
      for(let i=0;i<7;i++){
        const j=(i+1)%7, tint=colorset[Math.min(3,row + (random()>.67?1:0))];
        m.quad(points[row][i],points[row][j],points[row+1][j],points[row+1][i],colors.plain,tint);
      }
    }
    for(let i=0;i<7;i++){
      const j=(i+1)%7;
      m.face([[q.x,q.y+h*.91,q.z],points[3][i],points[3][j]],colors.plain,colorset[3]);
      m.face([[q.x,q.y-h*.73,q.z],points[0][j],points[0][i]],colors.plain,colorset[0]);
    }
  }
  function tree(m,q,seed,style,scale = 1) {
    const random=rng(seed), shades=treeColors[style];
    const offset=(random()-.5)*.65*scale;
    if(style===1){
      branch(m,q,[0,0,0],[offset,2.7*scale,0],.25*scale,.095*scale);
      crown(m,local(q,offset,2.96*scale,0),random,[.77*scale,1.72*scale,.64*scale],shades);
      return;
    }
    const branchY=(style===0?2.36:1.85)*scale;
    branch(m,q,[0,0,0],[offset,branchY,0],.30*scale,.137*scale);
    for(let i=0;i<3;i++){
      const angle=i*2.0944+offset;
      const reach=(.72+random()*.58)*scale;
      const x=Math.cos(angle)*reach+offset, z=Math.sin(angle)*reach;
      const h=branchY+(.62+random()*.41)*scale;
      branch(m,q,[offset,branchY-.53*scale,0],[x,h,z],.105*scale,.051*scale);
      crown(m,local(q,x,h+.19*scale,z),random,
        [(1.13+random()*.28)*scale,(style===0?.8:1.22)*scale,(.91+random()*.29)*scale],shades);
    }
  }
  function sign(m,q,base,name,w,h,reverseName) {
    const p=(x,y,z) => {const a=local(q,x,y,z); return [a.x,a.y,a.z];};
    const half=w*.5, top=base+h;
    const front=[p(-half,base,-.12),p(half,base,-.12),p(half,top,-.12),p(-half,top,-.12)];
    const back=[p(-half,base,.12),p(half,base,.12),p(half,top,.12),p(-half,top,.12)];
    // Draw the printed face first so the depth buffer favors it over its supports.
    const signUV=name=>colors[name]>=16?[0,0,1,1]:[0,.335,1,.683];
    m.quad(...front,colors[name],'#ffffff',signUV(name),2);
    const reverseFace=[back[1],back[0],back[3],back[2]];
    if(reverseName) m.quad(...reverseFace,colors[reverseName],'#ffffff',signUV(reverseName),2);
    else m.quad(...reverseFace,colors.metal,'#54646c');
    for(let i=0;i<4;i++){
      const next=(i+1)%4;
      m.quad(front[i],back[i],back[next],front[next],colors.metal,'#54646c');
    }
  }
  function gantry(m,s,name) {
    const half=widthAt(s)+1.2;
    const reverseName={start:'finish',finish:'reverseStart',port:'port',yard:'yard'}[name];
    sign(m,at(s),5.08,name,10.8,1.61,reverseName);
    for (const side of [-1,1]) roadsideBox(m,s,side*half,-.05,.47,7.23,.53,colors.metal,'#67757b');
    roadsideBox(m,s,0,6.69,half*2.03,.44,.60,colors.metal,'#707a7f');
  }
  function postBoard(m,s,d,name,reverse=false) {
    const q=at(s,d);
    if(reverse)q.h+=Math.PI;
    const reverseName={marina:'marina',turn:'port'}[name];
    sign(m,q,2.76,name,6.0,1.55,reverseName);
    // Move the pole behind the panel so the support cannot share its front plane.
    m.box(local(q,0,-.20,.20),.23,4.45,.24,colors.metal,'#67747c');
  }
  function scenery(m,a,b,zone,props) {
    for (const obj of props) {
      const atObject=at(obj.s,obj.d), q=local(atObject,0,obj.lift || 0,0,obj.angle || 0);
      if (['hotel','pavilion','marina','tidehouse','city'].includes(obj.type)) hotel(m,q,obj);
      else if (obj.type==='planter') {
        m.box(q,obj.w,obj.h,obj.l,colors.concrete,'#ad9b89');
        m.box(local(q,0,obj.h-.02,0),obj.w*.89,.065,obj.l*.91,colors.concrete,'#676b49');
        tree(m,local(q,0,obj.h,0),Math.round(obj.s),Math.floor(Math.abs(obj.s))%3,.88+obj.style*.12);
      } else if (obj.type==='container') container(m,q,obj);
      else if (obj.type==='dock') dock(m,q,obj);
      else if (obj.type==='tower') tower(m,q,obj);
      else if (obj.type==='tank') {
        cylinder(m,local(q,0,-.85,0),obj.w*.51,.98,colors.concrete,'#8e8a7d',15);
        cylinder(m,q,obj.w*.50,obj.h-.45,colors.metal,obj.style?'#b0a7a5':'#b5b3a5',15,.98);
        cylinder(m,local(q,0,obj.h-.45,0),obj.w*.50,.47,colors.metal,'#a09f9e',15,.76);
      } else if (obj.type==='crane') model(m,BSR.crane,q,obj.scale,obj.style?'#f8bc96':'#d0e0e2');
      else if (obj.type==='boat') sailboat(m,q,obj);
      else if (obj.type==='workboat') workboat(m,q,obj);
      else if (obj.type==='jetty') jetty(m,q,obj);
      else if (obj.type==='tree') tree(m,q,Math.round(obj.s*7+obj.d),obj.style,obj.scale);
      else if (obj.type==='outcrop') rock(m,q,obj.w*.50,obj.h/.61,obj.l*.50,
        ['#a29a8a','#8e8477','#b2a08a'][obj.style]);
      else if (obj.type==='promenadeLamp') model(m,lamps,q,1,'#b0b8b2');
      else if (obj.type==='serviceTruck') model(m,serviceTruck,q,1,'#e1ddc6');
      else if (obj.type==='divider') {
        m.box(q,obj.w,obj.h-.08,obj.l,colors.concrete,'#c9b69e');
        m.box(local(q,0,obj.h-.08,0),obj.w,.08,obj.l,colors.paint,'#cd9952');
      }
      else if (obj.type==='light') {
        m.box(q,obj.w,obj.h,obj.l,colors.metal,'#59676a');
        m.box(local(q,.69,5.79,0),1.46,.11,.21,colors.metal,'#798488');
        m.box(local(q,1.34,5.70,0),.47,.12,.32,colors.plain,'#ffc980',undefined,undefined,7);
      }
    }
    const isCoast=zone==='coast';
    if(isCoast) {
      for(let post=Math.floor(a/6)*6;post<b;post+=6) {
        const s=Math.max(post,a), outer=promenadeEdge(s)+.24;
        if(post>=a)roadsideBox(m,post,outer,-.12,.14,1.02,.16,colors.metal,'#566e72');
        const end=Math.min(post+6,b);
        const next=promenadeEdge(end)+.24;
        for(const y of [.40,.88]) {
          strip(m,s,end,outer-.065,outer+.065,next-.065,next+.065,colors.metal,'#869ba2',y);
          m.quad(point(s,outer+.065,y-.085),point(end,next+.065,y-.085),
            point(end,next+.065,y),point(s,outer+.065,y),colors.metal,'#788d94');
        }
      }
    }
    for (const [s,label] of BSR.courseSigns.gates) {
      if (s>=a&&s<b) gantry(m,s,label);
    }
    for(const [s,name,d] of BSR.courseSigns.boards) {
      if(s>=a&&s<b) postBoard(m,s,d,name);
    }
  }
  function shortcut(m,markings,a,b) {
    for (const [start,end] of [[ramp.start,ramp.launch],[ramp.land,ramp.end]]) {
      for(let s=Math.max(a,start);s<Math.min(b,end);s+=3) {
        const e=Math.min(s+3,b,end);
        const raised=end===ramp.launch&&s>=ramp.launch-29;
        const d=(t,side)=>ramp.center(t)+side*ramp.halfAt(t);
        const v=(t,side,dy=0)=>point(t,d(t,side),ramp.deckAt(t,d(t,side),end===ramp.launch)+.038+dy);
        if(raised)m.quad(v(s,-1),v(s,1),v(e,1),v(e,-1),colors.metal,'#bfc9c7');
        for(const side of [-1,1]) {
          const tint=Math.floor(s/3)%2?'#f9b743':'#836a3d';
          m.quad(v(s,side,.017),v(s,side*.900,.017),v(e,side*.900,.017),v(e,side,.017),colors.paint,tint);
          if (raised)
            m.quad(point(s,d(s,side),.005),point(e,d(e,side),.005),v(e,side),v(s,side),colors.metal,'#787271');
        }
      }
      for(let s=Math.ceil(Math.max(a,start)/12)*12;s+3<Math.min(b,end);s+=12) {
        const front=s+3.1, mid=s+1.6;
        const p=(t,x)=>point(t,ramp.center(t)+x,ramp.deckAt(t,ramp.center(t)+x,end===ramp.launch)+.058);
        markings.quad(p(s,-.17),p(s,.17),p(mid,.17),p(mid,-.17),colors.paint,'#ffe7a0');
        markings.face([p(mid,-.79),p(mid,.79),p(front,0)],colors.paint,'#ffe7a0');
      }
    }
    if(ramp.launch>=a&&ramp.launch<b) {
      const {launch:s}=ramp, d=ramp.center(s), w=ramp.halfAt(s);
      m.quad(point(s,d-w,0),point(s,d+w,0),point(s,d+w,ramp.deckAt(s,d+w,true)+.04),point(s,d-w,ramp.deckAt(s,d-w,true)+.04),colors.metal,'#726555');
    }
    for(const s of [ramp.start+31,ramp.land+7,ramp.land+18]){
      if(s>=a&&s<b){
        const center=ramp.center(s);
        // Raised reflectors sit on the outer edge, beside the drivable paint.
        const marker=at(s,Math.max(track.edge(s,1)+.66,center+ramp.halfAt(s)+.85));
        model(markings,rampMarkers,marker,.41,'#ffe8b9');
      }
    }
  }
  function bakeStreetLight(mesh,lights) {
    const data=mesh.data;
    for(let i=0;i<data.length;i+=12){
      const kind=data[i+11];
      if(!((kind>=3&&kind<=6)||(kind>=terrainKinds.grass&&kind<=terrainKinds.dirt)))continue;
      let strength=0;
      for(const light of lights){
        const dx=data[i]-light.x, dz=data[i+2]-light.z, height=light.y-data[i+1];
        const distance=(dx*dx+dz*dz)/light.radiusSquared;
        if(distance>=1 || height<=0)continue;
        const edge=1-distance;
        strength+=light.power*edge*edge*BSR.smooth(height/4);
      }
      data[i+7]=Math.min(1,strength);
    }
  }
  function gridBarrier(m,course) {
    const {s,width,height,depth,panels,stripeLow,stripeHigh}=course.startBarrier;
    const span=Math.max(width,course.halfAt(s)*2+.75);
    const q=course.at(s-depth*.5);
    m.box({...q,y:q.y-.12},span,height+.12,depth,colors.concrete,'#a5a29a');
    const front=course.at(s+.012), panelWidth=span/panels;
    // Keep the stripe just past the concrete face at either end of the course.
    const paint=(offset,lift) => {
      const p=local(front,offset,lift,0);
      return [p.x,p.y,p.z];
    };
    for(let i=0;i<panels;i++) {
      const left=-span*.5+i*panelWidth, right=left+panelWidth;
      m.quad(paint(right,stripeLow),paint(left,stripeLow),paint(left,stripeHigh),paint(right,stripeHigh),
        colors.paint,i%2?'#e7d6b7':'#aa4638');
    }
  }
  function reverseCourseLayer(m,a,b) {
    const {rampClosure,worldStation,startBarrier}=reverseTrack;
    const from=worldStation(rampClosure.end), to=worldStation(rampClosure.start);
    const rear=worldStation(startBarrier.s);
    if(rear>=a && rear<b) gridBarrier(m,reverseTrack);
    for(const s of [to+39,to+113]) {
      if(s>=a && s<b) postBoard(m,s,widthAt(s)+2.75,'closure',true);
    }
    // Taper into the original rail wherever the apron closes back onto the road.
    const d=s=>widthAt(s)+.038;
    const railHeight=s=>.67*BSR.smooth((track.edge(s,1)-widthAt(s)-.12)/.40);
    for(let s=Math.max(a,from);s<Math.min(b,to);s+=3) {
      const e=Math.min(s+3,b,to), hs=railHeight(s), he=railHeight(e);
      if(hs<.005 && he<.005)continue;
      const front=point(s,d(s)), end=point(e,d(e));
      const high=point(s,d(s),hs), endHigh=point(e,d(e),he);
      const shade=Math.floor(s/6)%2 ? '#97604d' : '#d4c4a8';
      m.quad(front,end,endHigh,high,colors.concrete,shade);
      m.quad(high,point(s,d(s)+.23,hs),point(e,d(e)+.23,he),endHigh,colors.concrete,shade);
      m.quad(point(e,d(e)+.23),point(s,d(s)+.23),point(s,d(s)+.23,hs),point(e,d(e)+.23,he),
        colors.concrete,shade);
      if(hs>.35 && he>.35) {
        m.quad(point(s,d(s)-.015,.28),point(e,d(e)-.015,.28),point(e,d(e)-.015,.34),point(s,d(s)-.015,.34),
          colors.paint,'#efd2a1');
      }
    }
  }
  function* trackMeshes() {
    const sections=[[PORT,'coast'],[YARD,'port'],[BLUFF,'yard'],[UPLANDS,'bluff'],
      [OVERLOOK,'uplands'],[END,'overlook']];
    const surfaceBoundaries=track.gravelSections.flatMap(([start,end])=>[start,end]);
    const {s:barrierS}=track.startBarrier;
    const props=BSR.courseLayout.slice().sort((a,b)=>a.s-b.s);
    const streetLights=props.filter(obj=>obj.type==='light'||obj.type==='promenadeLamp')
      .map(({s,d,type,lift=0})=>type==='light'
        ? {s,...local(at(s,d),1.34,5.70,0),radiusSquared:400,power:1}
        : {s,...local(at(s,d),0,3.35+lift,0),radiusSquared:100,power:.57});
    let section=0, prop=0;
    for (let a=START,b;a<END;a=b) {
      if(a===sections[section][0])section++;
      const [end,zone]=sections[section];
      const surfaceBoundary=surfaceBoundaries.find(station=>station>a) ?? Infinity;
      b=Math.min(a+84,end,surfaceBoundary);
      const m=new Mesh();
      if(zone==='coast') coastGround(m,a,b);
      else inlandGround(m,a,b,zone);
      road(m,a,b);
      if(barrierS>=a && barrierS<b) gridBarrier(m,track);
      const first=prop;
      while(prop<props.length && props[prop].s<b)prop++;
      scenery(m,a,b,zone,props.slice(first,prop));
      distantTrees(m,a,b,zone);
      const forwardLayer=new Mesh(), reverseLayer=new Mesh();
      if(b>ramp.start&&a<ramp.end) shortcut(m,forwardLayer,a,b);
      reverseCourseLayer(reverseLayer,a,b);
      bakeStreetLight(m,streetLights.filter(light=>light.s>=a-30 && light.s<=b+30));
      yield {mesh:m};
      if(forwardLayer.data.length) yield {mesh:forwardLayer,forwardOnly:true};
      if(reverseLayer.data.length) yield {mesh:reverseLayer,reverseOnly:true};
    }
    yield* headlands();
    yield* oceanChunks();
  }
  Object.assign(BSR,{ rgb, atlas, trackMeshes, decodeAsset,
    sceneArt:{Mesh,colors,terrainKinds,local,hotel,roof,tree,broadleaf,grassTuft,rock,bakeStreetLight,sign} });
})();
