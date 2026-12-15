(() => {
  const {mix,smooth,clamp,rgb,sceneArt}=BSR;
  const {Mesh,colors,terrainKinds,local,hotel,roof,broadleaf,grassTuft,rock,bakeStreetLight,sign}=sceneArt;
  const {plain,metal,concrete,facade,glass,paint,water}=colors;
  const CHUNK=100, STEP=5, WATER=-.86;

  function point(course,s,d,lift=0){
    const p=course.at(s,d);
    return [p.x,p.y+lift,p.z];
  }
  function strip(m,course,a,b,left,right,lift,texture,tint,kind=0){
    m.quad(point(course,a,left(a),lift),point(course,a,right(a),lift),
      point(course,b,right(b),lift),point(course,b,left(b),lift),texture,tint,undefined,kind);
  }
  const lane=d=>()=>d;
  const edge=(course,side,offset=0)=>s=>course.edge(s,side)+side*offset;

  function road(m,c,a,b){
    const branch=c.branch;
    const boundaries=s=>{
      const half=c.halfAt(s), outer=c.edge(s,branch.side);
      const inner=branch.side*half, room=Math.abs(outer-inner);
      if(branch.portal){
        return [-half,-half*.5,0,half*.5,half,
          ...[10,11,12,13,14.3,18.8].map(lane=>clamp(lane,half,outer)),outer];
      }
      const additional=[inner+(outer-inner)*.32,inner+(outer-inner)*.66,outer];
      const values=[-half,-half*.5,0,half*.5,half];
      if(room>.001) return branch.side<0?[...additional.reverse(),...values]:[...values,...additional];
      return branch.side<0?[inner,inner,inner,...values]:[...values,inner,inner,inner];
    };
    for(let s=a;s<b;s+=STEP){
      const e=Math.min(s+STEP,b), xs=boundaries(s), ys=boundaries(e);
      for(let j=1;j<xs.length;j++){
        if(xs[j]-xs[j-1]<.001&&ys[j]-ys[j-1]<.001)continue;
        const service=Math.abs((xs[j]+xs[j-1]+ys[j]+ys[j-1])/4)>c.halfAt(s)+.05;
        const corners=[point(c,s,xs[j-1]),point(c,s,xs[j]),point(c,e,ys[j]),point(c,e,ys[j-1])];
        // At the split tip a taper can collapse one edge to a point.
        if(xs[j]-xs[j-1]<.001)corners.splice(1,1);
        else if(ys[j]-ys[j-1]<.001)corners.pop();
        m.surface(corners,corners.map(()=>rgb(service?'#aab0b1':'#c3c4c0')),3);
      }
      for(const side of [-1,1]){
        const d=side*(c.halfAt(s)-.32), d2=c.edge(s,side);
        strip(m,c,s,e,lane(d-.082),lane(d+.082),.038,plain,'#e5e6db',6);
        if(Math.abs(d2)-c.halfAt(s)>.7){
          strip(m,c,s,e,edge(c,side,-.26),edge(c,side,-.10),.046,plain,'#e2af6e',6);
        }
      }
      if(Math.floor(s/STEP)%4<2)strip(m,c,s,e,lane(-.072),lane(.072),.038,plain,'#c4c6bf',6);
    }
  }
  function rail(m,c,a,b,side,border=edge(c,side)){
    const height=.81, radius=.18;
    for(let s=a;s<b;s+=STEP){
      const e=Math.min(s+STEP,b), da=border(s),db=border(e);
      const p=(s,d,y)=>point(c,s,d,y);
      const low=.19,k=side*radius;
      m.quad(p(s,da,low),p(e,db,low),p(e,db,height),p(s,da,height),metal,'#a6afb1');
      m.quad(p(s,da,height),p(e,db,height),p(e,db+k,height),p(s,da+k,height),metal,'#bfc9c8');
      m.quad(p(e,db+k,low),p(s,da+k,low),p(s,da+k,height),p(e,db+k,height),metal,'#798488');
      if(Math.round(s/STEP)%4===0){
        const q=c.at(s,da+side*.12);
        m.box(q,.22,.93,.24,metal,'#73868a');
        m.box({...q,y:q.y+.91},.24,.08,.28,plain,side===1?'#8ccad6':'#f5c082',plain,undefined,8);
      }
    }
  }
  function outerRails(m,c,a,b){
    rail(m,c,a,b,-1);
    if(!c.branch.portal)rail(m,c,a,b,1);
    else {
      if(a<c.branch.dividerStart)rail(m,c,a,Math.min(b,c.branch.dividerStart),1);
      if(b>c.branch.dividerEnd)rail(m,c,Math.max(a,c.branch.dividerEnd),b,1);
    }
  }
  function gate(m,c,s,front,rear){
    const q=c.at(s), w=c.halfAt(s)+.6;
    for(const d of [-w,w]){
      const foot=c.at(s,d);
      m.box(foot,.46,7.40,.53,metal,'#627b84');
    }
    m.box(local(q,0,6.82,0),2*w+.42,.44,.47,metal,'#546c78');
    sign(m,q,5.08,front,11.1,1.63,rear);
    for(let i=0;i<16;i++){
      const left=-c.halfAt(s)+i*c.halfAt(s)/8;
      strip(m,c,s-.7,s+.7,lane(left),lane(left+c.halfAt(s)/8),.062,plain,i%2?'#e7e7d4':'#343941',6);
    }
  }
  function board(m,c,s,d,label,reverse=false){
    const q=c.at(s,d);
    if(reverse)q.h+=Math.PI;
    m.box(local(q,0,-.08,.22),.27,3.8,.29,metal,'#6d7f84');
    sign(m,q,2.24,label,7.25,1.31);
  }
  function cutoff(m,c,s,d,width,turn){
    const q=c.at(s,d);
    if(turn)q.h+=Math.PI;
    m.box({...q,y:q.y-.1},width,.95,.71,concrete,'#9b795a');
    for(let x=-width*.5+.32;x<width*.5-.1;x+=.74)
      m.box(local(q,x,.53,-.37),.35,.27,.055,plain,'#f2ce88', plain,undefined,8);
    sign(m,q,1.22,'closed',6.9,1.09);
  }
  function prism(m,q,r1,r2,z0,z1,tint,sides=12,cap=true){
    const vertex=(i,r,h)=>[q.x+r*Math.cos(i*2*Math.PI/sides),q.y+h,q.z+r*Math.sin(i*2*Math.PI/sides)];
    for(let i=0;i<sides;i++){
      const a=vertex(i,r1,z0),b=vertex(i+1,r1,z0),c=vertex(i+1,r2,z1),d=vertex(i,r2,z1);
      if(r2>0)m.quad(a,b,c,d,concrete,tint);
      else m.face([a,b,c],concrete,tint);
      if(r2>0&&cap)m.face([d,c,[q.x,q.y+z1,q.z]],concrete,tint);
    }
  }

  function lighthouse(m,s,clearBuilding){
    const q=clearBuilding(s,26,34,17);
    if(!q)return;
    const base={...q,y:q.y-12};
    prism(m,{...q,y:WATER-2},6.9,6.8,0,base.y-WATER+2.03,'#a39680');
    prism(m,base,6.8,5.9,0,2.2,'#ac9a7f');
    prism(m,base,3.2,2.66,2.2,10.4,'#fff0d0',12,false);
    prism(m,base,2.66,2.48,10.4,13.3,'#b95a48',12,false);
    prism(m,base,2.48,2.15,13.3,19.5,'#fff0d0');
    prism(m,base,3.1,3.1,19.5,20.2,'#53525a');
    prism(m,base,2.25,2.25,20.2,23.5,'#6c939d');
    prism(m,base,3.0,0,23.5,27.2,'#983c35');
    m.box(local(base,0,21.2,0),3.49,.74,3.49,plain,'#fff19b',plain,undefined,8);
    const annex=local(base,9,.5,2);
    m.box({...annex,y:WATER-2},8.1,annex.y-WATER+2.03,11.1,concrete,'#a39680');
    m.box(local(base,9,.5,2),8,3.4,11,facade,'#e2d0b1');
    roof(m,local(base,9,3.9,2),8.2,11.3,1.2,'#714335');
  }
  function cliffs(m,c,a,b){
    const chalk=[rgb('#9c9884'),rgb('#cbbea6'),rgb('#e4d7bb'),rgb('#b5a68e')];
    const grass=rgb('#858964'), turf=rgb('#787c56'), stone=rgb('#a48e75'), sand=rgb('#b8a690');
    function coast(s,side,f){
      const edge=c.edge(s,side), wiggle=3.0*Math.sin(s*.023)+2.4*Math.cos(s*.066);
      const top=c.at(s,edge+side*(1.9+f*10)), base=c.at(s,edge);
      const y=side===1?mix(base.y-.14,Math.max(WATER-.65,base.y*.11-2.20),f):
        base.y-.12+f*(7.1+wiggle+6.6*smooth((s-1080)/325)*(1-smooth((s-2530)/320)));
      const span=side===1?f*(12+wiggle):f*(6+wiggle*.55)+f*f*10;
      const q=local(top,side*span,0,0);
      return [q.x,y,q.z];
    }
    for(let s=a;s<b;s+=10){
      const e=Math.min(s+10,b);
      for(const side of [-1,1]){
        const shoulder=[point(c,s,c.edge(s,side),-.035),coast(s,side,0),coast(e,side,0),point(c,e,c.edge(e,side),-.035)];
        if(side<0)shoulder.reverse();
        m.surface(shoulder,[grass,turf,turf,grass],terrainKinds.grass);
        const rows=[0,.18,.52,.76,1];
        for(let i=1;i<rows.length;i++){
          const f=rows[i-1],g=rows[i];
          const points=[coast(s,side,f),coast(s,side,g),coast(e,side,g),coast(e,side,f)];
          if(side<0)points.reverse();
          const palette=side>0?[grass,turf,chalk[2],chalk[1],stone]:[grass,chalk[2],chalk[1],chalk[0],turf];
          m.surface(points,[palette[i-1],palette[i],palette[i],palette[i-1]]);
        }
        const q=coast(s,side,1),p=coast(e,side,1);
        const outer=(t,v)=>{
          const at=c.at(t);
          return [v[0]+Math.cos(at.h)*side*(side>0?14:44),
            side>0?WATER-.9:v[1]+4.2,
            v[2]-Math.sin(at.h)*side*(side>0?14:44)];
        };
        const apron=[q,outer(s,q),outer(e,p),p];
        if(side<0)apron.reverse();
        m.surface(apron,[side>0?sand:turf,side>0?sand:turf,side>0?sand:turf,side>0?sand:turf],side>0?terrainKinds.sand:terrainKinds.grass);
      }
    }
    for(let s=Math.ceil((a-21)/47)*47+21;s<b;s+=47){
      const row=Math.floor(s/47),side=row%4===0?1:-1, v=coast(s,side,side>0?.14:.94);
      const q={x:v[0],y:v[1],z:v[2],h:c.at(s).h};
      if(side<0&&row%3!==0)broadleaf(m,{...q,y:q.y-.24},row+491,row%5===1?2:1,.60+(row%4)*.06);
      else rock(m,q,1.65+(row%3),.82,1.9,'#b5a789');
      if(side<0&&s>1000&&s<3000){
        const face=coast(s,side,.5);
        const ledge={x:face[0],y:face[1]-1.9,z:face[2],h:q.h+.14*(row%3-1)};
        rock(m,ledge,3.8+row%3,2.4,6.1,'#d7c6a7');
      }
    }
    for(let s=Math.ceil((a-5)/12)*12+5;s<b;s+=12){
      const row=Math.floor(s/12), side=row%5===0?1:-1;
      // Short clumps along the natural shoulder, clear of the road and the exposed chalk face.
      const [x,y,z]=coast(s,side,.025+(row%3)*.035);
      m.addDetails(()=>grassTuft(m,{x,y:y-.08,z},row+183,.62+(row%4)*.16));
    }
  }
  function lowerRoad(m,c,a,b){
    const from=Math.max(a,840),to=Math.min(b,1370);
    function foot(s,offset,level){
      const oceanRoad=101+19*Math.sin((s-840)*.005);
      const p=c.at(s,oceanRoad+offset);
      return [p.x,level+(.8*Math.sin((s-840)*.006)),p.z];
    }
    for(let s=from;s<to;s+=10){
      const e=Math.min(s+10,to);
      const height=t=>mix(21,5,smooth((t-985)/385));
      const past=height(s), next=height(e);
      m.quad(foot(s,-4.6,past),foot(s,4.6,past),foot(e,4.6,next),foot(e,-4.6,next),metal,'#858d8b');
      m.quad(foot(s,4.6,-1.7),foot(e,4.6,-1.7),foot(e,4.6,next),foot(s,4.6,past),concrete,'#9b9480');
      m.quad(foot(e,-4.6,-1.7),foot(s,-4.6,-1.7),foot(s,-4.6,past),foot(e,-4.6,next),concrete,'#8e8875');
      if(Math.floor(s/10)%3===0)m.quad(foot(s,-.08,past+.05),foot(s,.08,past+.05),
        foot(e,.08,next+.05),foot(e,-.08,next+.05),plain,'#cdcabb');
    }
  }
  function waterPlane(x0,x1,z0,z1){
    const tile=new Mesh();
    tile.quad([x0,WATER,z0],[x1,WATER,z0],[x1,WATER,z1],[x0,WATER,z1],water,'#f4faf8',undefined,1);
    return tile;
  }
  function jumpDeck(m,c,a,b){
    const r=c.branch;
    const first=r.launch-22;
    const deckPoint=(s,d)=>point(c,s,d,r.deck(s,true)+.026);
    if(a<=r.launch&&b>first){
      for(let s=Math.max(first,a);s<Math.min(b,r.launch);s+=2){
        const e=Math.min(s+2,b,r.launch),d=r.center(s),q=r.center(e);
        const w=r.width-.18;
        m.quad(deckPoint(s,d-w),deckPoint(s,d+w),deckPoint(e,q+w),deckPoint(e,q-w),metal,'#979798');
      }
    }
    for(const s of [r.launch-24,r.launch-3,r.land+3,r.land+17]){
      if(s<a||s>=b)continue;
      for(const side of [-1,1]){
        const d=r.center(s)+side*(r.width-.08);
        const q=c.at(s,d);
        m.box({...q,y:q.y+(s<r.launch?r.deck(s):0)},.24,.38,.28,plain,
          s<r.launch?'#ffca75':'#7ae1d9',plain,undefined,8);
      }
    }
    if(a<=r.launch&&b>r.launch){
      const s=r.launch,d=r.center(s),w=r.width-.18;
      m.quad(point(c,s,d-w),point(c,s,d+w),deckPoint(s,d+w),deckPoint(s,d-w),metal,'#645f50');
    }
  }
  function* tuzlaMeshes(){
    const c=BSR.makeCoastCourse('tuzla'),clearBuilding=roadClearance(c);
    for(let a=c.START-5;a<c.END;a+=CHUNK){
      const b=Math.min(a+CHUNK,c.END),m=new Mesh();
      road(m,c,a,b);
      cliffs(m,c,a,b);
      lowerRoad(m,c,a,b);
      outerRails(m,c,a,b);
      jumpDeck(m,c,a,b);
      const {dividerStart,dividerEnd,divider}=c.branch;
      if(a<dividerEnd&&b>dividerStart){
        const from=Math.max(a,dividerStart),to=Math.min(b,dividerEnd);
        rail(m,c,from,to,-1,lane(divider+.46));
        rail(m,c,from,to,1,lane(divider-.46));
      }
      for(const [s,name,rear] of [[0,'tuzlaStart','finish'],[4800,'finish','tuzlaReverse']])
        if(s>=a&&s<b)gate(m,c,s,name,rear);
      for(const [s,d,label,reverse] of [[1110,11.8,'cliffs'],[2765,-12,'lighthouse'],
        [3460,11.8,'cove'],[3690,11.8,'cove',true],[2205,11.8,'cliffs',true]])
        if(s>=a&&s<b)board(m,c,s,d,label,reverse);
      if(2780>=a&&2780<b)lighthouse(m,2780,clearBuilding);
      if(4720>=a&&4720<b){
        const q=clearBuilding(4720,17,12.2,21.2);
        if(q){
          m.box({...q,y:WATER-1.2},12.2,q.y-WATER+1.23,21.2,concrete,'#a39680');
          m.box({...q,y:q.y-.6},12,4.0,21,facade,'#f0d7b6');
          roof(m,local(q,0,3.4,0),12.2,21.2,2,'#9c5e40');
          sign(m,local(q,0,0,-10.65),1.71,'pier',8.4,1.26);
        }
      }
      yield {mesh:m};
    }
    // Low water tile tops sit below the cliff and cove geometry.
    for(let z=-330;z<5030;z+=330)for(let x=-260;x<1280;x+=330)
      yield {mesh:waterPlane(x,x+330,z,z+330)};
    for(const reverse of [false,true]){
      const q=BSR.makeCoastCourse('tuzla',1,reverse),m=new Mesh();
      const p=q.at(q.START-1.6);
      m.box({...p,y:p.y-.14},q.halfAt(0)*2,.92,2.5,concrete,'#a9a28d');
      if(reverse){
        for(let a=2820;a<3430;a+=100){
          const overlay=new Mesh();
          rail(overlay,c,a,Math.min(a+100,3430),-1,s=>-c.halfAt(s));
          // The main-road closure follows the same collision edge used by the reverse race.
          yield {mesh:overlay,reverseOnly:true};
        }
        cutoff(m,c,3312,-12.95,6.25,true);
        board(m,c,3467,-12.4,'closed',true);
      }
      yield {mesh:m,reverseOnly:reverse,forwardOnly:!reverse};
    }
  }

  function lamp(m,q,lights,cool=false){
    m.box({...q,y:q.y-.12},.19,5.62,.21,metal,'#556673');
    m.box(local(q,.7,5.30,0),1.52,.11,.21,metal,'#657985');
    const light=local(q,1.42,5.20,0);
    m.box(light,.43,.20,.43,plain,cool?'#83dced':'#ffce87',plain,undefined,8);
    lights.push({...light,radiusSquared:560,power:cool?.85:1.04});
  }
  function boat(m,q,index){
    const tint=['#ccd2c0','#a0bac2','#d5d5c9','#8b9faf'][index%4];
    const p=(x,y,z)=>{const a=local(q,x,y,z);return [a.x,a.y,a.z];};
    const hull=[[-1.42,-4.7],[1.42,-4.7],[1.53,1.8],[.91,4.0],[0,5.35],[-.91,4.0],[-1.53,1.8]];
    for(let i=0;i<hull.length;i++){
      const [x,z]=hull[i], [a,b]=hull[(i+1)%hull.length];
      m.quad(p(x*.85,-.35,z),p(a*.85,-.35,b),p(a,.82,b),p(x,.82,z),plain,tint);
      m.face([p(x,.82,z),p(a,.82,b),p(0,.82,0)],plain,'#777c78');
    }
    m.box(local(q,0,.82,-.67),2.15,1.12,3.38,glass,'#a4bfc9',plain);
    m.box(local(q,0,1.94,-.67),2.35,.17,3.58,plain,tint);
    m.addDetails(()=>{
      m.box(local(q,0,2.11,-.67),.081,1.3,.085,metal,'#8b989e');
      m.box(local(q,0,3.39,-.67),.21,.12,.19,plain,'#88cde4',plain,undefined,8);
    });
  }
  function marinaFront(m,q,s,index){
    const w=12+2*(index%3),l=18+3*(index%3),h=10+(index%4)*2;
    // The promenade narrows beside the water. Support the seaward corners
    // with a footing extending below the waterline.
    const depth=Math.max(3.2,q.y-WATER+1.2);
    m.box(local(q,0,-depth,0),w+.22,depth+.03,l+.22,concrete,'#8e928a');
    if(index%6===0){
      hotel(m,q,{type:'hotel',w,l,h,style:index%3,s});
      sign(m,local(q,w*.5+.2,0,0,-Math.PI/2),2.90,'hotel',7.9,1.3);
    }else{
      const tint=index%2?'#bcb6a5':'#d7c6ae', half=l*.5;
      const p=(x,y,z)=>{const a=local(q,x,y,z);return [a.x,a.y,a.z];};
      const panel=(z0,z1,y0,y1,material,color,kind=0)=>{
        if(z1-z0<.001||y1-y0<.001)return;
        const x=w*.5, uv=material===facade?[(z0+half)/l,y0/h,(z1+half)/l,y1/h]:undefined;
        m.quad(p(x,y0,z0),p(x,y0,z1),p(x,y1,z1),p(x,y1,z0),material,color,uv,kind);
      };
      for(const end of [-1,1]){
        const z=end*half, a=p(-w*.5,0,z),b=p(w*.5,0,z),c=p(w*.5,h,z),d=p(-w*.5,h,z);
        m.quad(...(end>0?[b,a,d,c]:[a,b,c,d]),facade,tint);
      }
      m.quad(p(-w*.5,0,half),p(-w*.5,0,-half),p(-w*.5,h,-half),p(-w*.5,h,half),facade,tint);
      m.box(local(q,0,h,0),w+.18,.43,l+.23,concrete,'#9b9d96');

      // Fill the street-facing facade with disjoint masonry and window strips.
      // Lit rooms are part of the strip, so they cannot fight the glass depth.
      function frame(edge,y0,y1){
        panel(-half,-edge,y0,y1,facade,tint);
        panel(edge,half,y0,y1,facade,tint);
      }
      const shop=l*.445, glassTint='#a5aeb3';
      panel(-half,half,0,.13,facade,tint);
      frame(shop,.13,2.55);
      panel(-shop,shop,.13,2.55,glass,'#a1bcc2');
      let y=2.55;
      for(let floor=3.45;floor<h-1.6;floor+=2.43){
        const edge=l*.425, top=floor+.92;
        panel(-half,half,y,floor,facade,tint);
        frame(edge,floor,top);
        panel(-edge,edge,floor,floor+.09,glass,glassTint);
        panel(-edge,edge,floor+.78,top,glass,glassTint);
        let left=-edge;
        for(let z=-l*.37;z<edge;z+=2.75){
          const color=(Math.round(z+floor*2+s)%5+5)%5;
          if(color>2)continue;
          const start=Math.max(-edge,z-.57), end=Math.min(edge,z+.57);
          panel(left,start,floor+.09,floor+.78,glass,glassTint);
          panel(start,end,floor+.09,floor+.78,plain,color===2?'#89bacc':'#dcab77',8);
          left=end;
        }
        panel(left,edge,floor+.09,floor+.78,glass,glassTint);
        y=top;
      }
      panel(-half,half,y,h,facade,tint);
      m.box(local(q,w*.50+.64,2.53,0),1.37,.22,l*.94,plain,index%2?'#665148':'#3e6776');
      if(index%3===0)sign(m,local(q,w*.5+.53,0,0,-Math.PI/2),2.87,'shops',8.4,1.17);
    }
  }
  function underpassMesh(m,c,a,b,lights){
    const r=c.branch;
    const left=s=>Math.min(c.edge(s,1)-.15,r.divider+.45);
    const right=edge(c,1);
    const p=(s,d,y)=>point(c,s,d,y);
    for(let s=Math.max(a,r.dividerStart);s<Math.min(b,r.dividerEnd);s+=STEP){
      const e=Math.min(s+STEP,b,r.dividerEnd),la=left(s),lb=left(e),ra=right(s),rb=right(e);
      const coverStart=Math.max(s,r.portal), coverEnd=Math.min(e,r.exit);
      const top=(s,d)=>Math.max(c.at(s,d).y+r.ceiling+.36,c.at(s,8.5).y+.45);
      for(const [d,f] of [[la,lb],[ra,rb]]){
        const x=p(s,d,-.1),y=p(e,f,-.1), v=[y[0],top(e,f),y[2]],w=[x[0],top(s,d),x[2]];
        m.quad(x,y,v,w,concrete,'#96938b');
        const inset=d===la?.034:-.034;
        const inner=(station,lane,lift)=>{
          const [x,y,z]=p(station,lane,lift), heading=c.at(station).h;
          return [x+Math.cos(heading)*inset,y,z-Math.sin(heading)*inset];
        };
        m.quad(inner(s,d,.65),inner(e,f,.65),inner(e,f,.82),inner(s,d,.82),plain,'#72b0bc',undefined,8);
      }
      if(coverStart<coverEnd){
        strip(m,c,coverStart,coverEnd,left,right,r.ceiling,concrete,'#697078');
        strip(m,c,coverStart,coverEnd,left,right,r.ceiling+.33,concrete,'#9d9687');
      }
    }
    for(const s of [r.portal,r.exit]){
      if(s<a||s>=b)continue;
      const q=c.at(s,r.center(s));
      m.box(local(q,0,r.ceiling,-.04),right(s)-left(s),.52,1.14,concrete,'#a1a198');
      if(s===r.portal)sign(m,q,r.ceiling+.56,'underpass',7.3,1.08);
    }
    for(let s=Math.ceil((a-5)/16)*16+5;s<b;s+=16){
      if(s<r.portal+2||s>r.exit-2)continue;
      const light=local(c.at(s,r.center(s)),0,r.ceiling-.18,0);
      m.box(light,3.2,.14,.21,plain,'#8fe7fa',plain,undefined,8);
      strip(m,c,s-.14,s+.14,lane(r.center(s)-2.5),lane(r.center(s)+2.5),r.ceiling-.22,plain,'#a2efff',8);
      for(const d of [left(s)+.13,right(s)-.13]){
        const p=local(c.at(s,d),0,2.4,0);
        m.box(p,.18,.27,1.08,plain,'#99ecff',plain,undefined,8);
      }
      lights.push({...light,radiusSquared:185,power:1.0});
    }
  }
  const MANGALIA_CENTER=[44,-40];
  const mangaliaQuay=(c,s)=>c.edge(s,-1)-mix(26,11.5,smooth((s-1020)/90)*smooth((2550-s)/90));
  const MANGALIA_APRON_WIDTH=38, MANGALIA_APRON_HEIGHT=1.22;
  const mangaliaApronEdge=(c,s)=>c.edge(s,1)+.1;
  const mangaliaApronEdgeY=(c,s)=>Math.max(c.at(s,mangaliaApronEdge(c,s)).y-.15,c.at(s).y-.82);
  function mangaliaGround(c,s,d){
    if(d<0)return c.at(s,d).y-.15;
    const edge=mangaliaApronEdge(c,s);
    return mix(mangaliaApronEdgeY(c,s),MANGALIA_APRON_HEIGHT,clamp((d-edge)/(MANGALIA_APRON_WIDTH-edge),0,1));
  }

  function roadClearance(c){
    const clearsRoadFootprint=BSR.roadClearanceCheck(c,{end:c.length});
    return (s,d,w,l)=>{
      const side=d<0?-1:1;
      for(let i=0;i<=30;i++){
        const offset=d+side*i*1.5, p=c.at(s,offset);
        if(clearsRoadFootprint(p,w,l)){
          // The underpass floor is lower than the promenade apron.
          if(c.id==='mangalia')p.y=mangaliaGround(c,s,offset);
          return p;
        }
      }
      return null;
    };
  }

  function* mangaliaWater(c){
    // The quay encloses the island. Water starts beneath its outer lip and
    // expands away from it, leaving the depressed road and tunnel on dry land.
    const [cx,cz]=MANGALIA_CENTER;
    const shore=[];
    for(let s=0;s<c.length;s+=10){
      const {x,z}=c.at(s,mangaliaQuay(c,s));
      const dx=x-cx,dz=z-cz, radius=Math.hypot(dx,dz);
      shore.push([-0.2,280,700].map(depth=>[x+dx/radius*depth,WATER,z+dz/radius*depth]));
    }
    shore.push(shore[0]);
    for(let start=0;start<shore.length-1;start+=40){
      for(let band=0;band<2;band++){
        const mesh=new Mesh();
        for(let i=start;i<Math.min(start+40,shore.length-1);i++){
          const a=shore[i], b=shore[i+1];
          mesh.quad(a[band],b[band],b[band+1],a[band+1],water,'#f4faf8',undefined,1);
        }
        yield {mesh};
      }
    }
  }

  function promenade(m,c,a,b,lights,clearBuilding){
    const waterside=s=>s>=1110&&s<2470;
    const quay=t=>mangaliaQuay(c,t);
    for(let s=a;s<b;s+=10){
      const e=Math.min(s+10,b);
      const outside=edge(c,-1);
      strip(m,c,s,e,quay,outside,-.15,concrete,'#a6aeb0');
      const island=t=>{
        const p=c.at(t,mangaliaApronEdge(c,t));
        return [p.x,mangaliaApronEdgeY(c,t),p.z];
      };
      const back=t=>{
        const p=c.at(t,MANGALIA_APRON_WIDTH);
        return [p.x,MANGALIA_APRON_HEIGHT,p.z];
      };
      const apronStart=island(s), apronEnd=island(e);
      m.quad(apronStart,back(s),back(e),apronEnd,concrete,'#a3a39d');
      // Connect the apron to the outer shoulder along the sunken approaches.
      if(c.branch.floor(s)>0||c.branch.floor(e)>0){
        const low=t=>point(c,t,mangaliaApronEdge(c,t),-.28);
        m.quad(low(s),low(e),apronEnd,apronStart,concrete,'#8e8d86');
      }
      m.face([back(s),[MANGALIA_CENTER[0],1.17,MANGALIA_CENTER[1]],back(e)],concrete,'#7c8583');
      if(waterside((s+e)*.5)){
        const high=[point(c,s,quay(s),-.15),point(c,e,quay(e),-.15)];
        const low=high.map(([x,,z])=>[x,WATER-.22,z]);
        m.quad(low[0],low[1],high[1],high[0],concrete,'#727f83');
      }
    }
    for(let s=Math.ceil((a-16)/34)*34+16;s<b;s+=34){
      const index=Math.floor(s/34),water=waterside(s),side=water?-1:index%2===0?-1:1;
      const d=c.edge(s,side)+side*1.95;
      const q=c.at(s,d);
      q.y=mangaliaGround(c,s,d);
      if(side>0)q.h+=Math.PI;
      lamp(m,q,lights,water&&index%3===0);
      if(water&&index%2===0){
        const anchor=c.at(s,-28);
        const p={...anchor,y:WATER-.05,h:anchor.h+.10*(index%3-1)};
        boat(m,p,index);
        const dock=c.at(s+8,-21);
        m.box({...dock,y:WATER+.41},9.5,.36,1.25,concrete,'#a49d83');
        for(const x of [-3.6,3.6])m.box({...local(dock,x,0,0),y:WATER-.9},.36,1.36,.40,concrete,'#8e928a');
      }
    }
    for(let s=Math.ceil((a-42)/43)*43+42;s<b;s+=43){
      const index=Math.floor(s/43);
      if(s>2310&&s<3160){
        const w=12+2*(index%3),l=18+3*(index%3);
        const q=clearBuilding(s,c.edge(s,-1)-13,w+3,l+1);
        if(q)marinaFront(m,q,s,index);
        if(index%2===0){
          const tall=clearBuilding(s,34+(index%4)*2,12.2,19.2);
          if(tall){
            m.box({...tall,y:WATER-1.2},12.1,Math.max(2.2,tall.y-WATER+1.2),19.1,concrete,'#93958b');
            m.box(tall,12,8+index%4*3,19,facade,index%3?'#989890':'#c6b6a2');
            m.box({...tall,y:tall.y+2.83},12.1,.42,19.1,plain,'#72b2c2',plain,undefined,8);
          }
        }
        continue;
      }
      let side=1;
      if(!waterside(s)&&index%3!==0)side=-1;
      const q=clearBuilding(s,c.edge(s,side)+side*(11.1+index%4*1.26),15+2*(index%3),19+3*(index%3));
      if(!q)continue;
      if(side>0)q.h+=Math.PI;
      marinaFront(m,q,s,index);
      if(index%3===0){
        const w=14+index%4*4, p=clearBuilding(s+4,c.edge(s,side)+side*(32+index%4*4),w,23);
        if(p){
          const depth=Math.max(3.2,p.y-WATER+1.2);
          m.box(local(p,0,-depth,0),w+.1,depth+.025,23.1,concrete,'#8e928a');
          m.box({...p,y:p.y+.02},w,11+index%5*5,23,facade,'#8c979e');
        }
      }
    }
  }
  function* mangaliaMeshes(){
    const c=BSR.makeCoastCourse('mangalia'), chunks=[],lights=[],clearBuilding=roadClearance(c);
    for(let a=0;a<c.length;a+=CHUNK){
      const b=Math.min(a+CHUNK,c.length),m=new Mesh();
      road(m,c,a,b);
      outerRails(m,c,a,b);
      promenade(m,c,a,b,lights,clearBuilding);
      underpassMesh(m,c,a,b,lights);
      for(const [s,name,rear] of [[0,'mangaliaStart','mangaliaReverse'],[3250,'pier','promenade']])
        if(s>=a&&s<b)gate(m,c,s,name,rear);
      for(const [s,d,label,reverse] of [[1058,-13.6,'promenade'],[2205,13,'split'],[2360,14.6,'underpass'],
        [3128,-13.4,'pier'],[2100,-12.9,'promenade',true]])
        if(s>=a&&s<b)board(m,c,s,d,label,reverse);
      chunks.push({m,a,b});
    }
    for(const {m,a,b} of chunks){
      const q=c.at((a+b)*.5);
      bakeStreetLight(m,lights.filter(p=>Math.hypot(p.x-q.x,p.z-q.z)<102));
      yield {mesh:m};
    }
    yield* mangaliaWater(c);
    for(let a=c.branch.start;a<c.branch.end;a+=100){
      const overlay=new Mesh();
      rail(overlay,c,a,Math.min(a+100,c.branch.end),1,s=>c.halfAt(s));
      yield {mesh:overlay,reverseOnly:true};
    }
    const closed=new Mesh();
    cutoff(closed,c,2990,c.branch.center(2990),6.4,true);
    board(closed,c,3150,13.2,'closed',true);
    yield {mesh:closed,reverseOnly:true};
  }

  BSR.coastMeshes={tuzla:tuzlaMeshes,mangalia:mangaliaMeshes};
})();
