(() => {
  const {mix, smooth, rgb, sceneArt} = BSR;
  const {Mesh, colors, terrainKinds, local, hotel, roof, tree, grassTuft, rock, bakeStreetLight} = sceneArt;
  const {plain, metal, glass, concrete, facade} = colors;
  const CHUNK = 80, ROAD_STEP = 6, WATER = -.76, LAND = 1.37;
  const fabric = ['#e76945','#3c99a3','#e5b95f','#5782b4'];
  const sand = rgb('#d4bb87'), dune = rgb('#dfc797'), shore = rgb('#a79a79');
  const foam = rgb('#c6d6c6'), sea = rgb('#ffffff'), lake = rgb('#ecf5e1');
  const surfaceColors = {
    'wet-sand':rgb('#b09b78'), 'loose-sand':rgb('#ceb27f'), gravel:rgb('#a4a295'),
    dirt:rgb('#8d735a'), wood:rgb('#b99870')
  };

  function worldPoint(q,x,y,z){
    const p=local(q,x,y,z);
    return [p.x,p.y,p.z];
  }
  function shoreline(z,side){
    const headland=smooth((z-420)/140)*(1-smooth((z-790)/100));
    return side>0 ? 198+3*Math.sin(z*.011)+8*headland
      : -(209+5*Math.sin(z*.009)+60*headland);
  }
  function groundY(x,z){
    const shoreX=shoreline(z,Math.sign(x)||1);
    const depth=Math.abs(shoreX)-Math.abs(x);
    return mix(WATER-.17,LAND,smooth((depth+6)/20));
  }
  function placed(course,s,d,angle=0){
    const q=course.at(s,d);
    return {...q,y:groundY(q.x,q.z)-.04,h:q.h+angle};
  }
  function scenic(course,s,d,angle,w,l,draw){
    const position=course.sceneryPosition(s,d,angle,w,l);
    if(!position)return false;
    const q=placed(course,position.s,position.d,angle);
    // The shoreline slopes into the water. Buildings and furniture need a
    // level patch of sand under their entire base, including after relocation.
    for(const x of [-w*.5,0,w*.5]) for(const z of [-l*.5,0,l*.5]){
      const corner=local(q,x,0,z);
      if(groundY(corner.x,corner.z)<LAND-.035)return false;
    }
    draw(q);
    return true;
  }

  function umbrella(m,q,tint,scale=1){
    const p=(x,y,z)=>worldPoint(q,x*scale,y*scale,z*scale);
    m.box(q,.10*scale,2.2*scale,.10*scale,metal,'#dcd3b3');
    const shades=[tint,'#f3dbb3'];
    const top=p(0,2.46,0);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,b=(i+1)*Math.PI/4;
      const rim=t=>p(1.38*Math.cos(t),2.02,1.38*Math.sin(t));
      const left=rim(a),right=rim(b);
      m.face([top,right,left],plain,shades[i%2]);
      m.quad(left,right,[right[0],right[1]-.12*scale,right[2]],[left[0],left[1]-.12*scale,left[2]],plain,shades[i%2]);
    }
  }
  function sunbed(m,q,tint){
    const p=(x,y,z)=>worldPoint(q,x,y,z);
    m.box(local(q,0,.24,.25),.68,.105,1.44,plain,tint);
    m.quad(p(-.34,.285,-.39),p(.34,.285,-.39),p(.34,.69,-1.03),p(-.34,.69,-1.03),plain,tint);
    for(const z of [-.32,.68])m.box(local(q,0,0,z),.64,.24,.077,metal,'#696965');
  }
  function hut(m,q,tint){
    m.box(local(q,0,0,1.1),8.1,2.7,3.8,facade,'#edd0ab');
    m.box(local(q,0,.77,-1.25),8.5,.18,.77,concrete,'#967758');
    for(const x of [-3.9,3.9])m.box(local(q,x,0,-2.75),.18,3.1,.18,facade,'#8b6b52');
    roof(m,local(q,0,2.78,-.32),9.2,6.6,1.05,tint);
    m.box(local(q,0,2.34,-2.85),5.2,.34,.15,plain,tint);
    m.box(local(q,0,1.15,-.86),5.3,1.3,.10,glass,'#b8c2ad');
  }
  function beachTerrace(m,q,index){
    m.box(q,6.7,.28,14.4,concrete,'#b7926e');
    const accent=fabric[index%4];
    for(const z of [-4.3,4.0]){
      umbrella(m,local(q,-.27,.28,z),accent,1.14);
      sunbed(m,local(q,1.95,.28,z+.54,.31),'#e7d0ac');
    }
    m.box(local(q,2.38,.28,-1.47),.62,1.51,.94,facade,'#886748');
    m.box(local(q,2.38,1.76,-1.47),.64,.18,1.11,plain,accent);
    for(const z of [-6.4,6.2])m.box(local(q,-2.35,.28,z),1.0,.48,1.17,facade,'#af987b');
  }
  function resortSilhouette(m,q,index){
    const width=15+index%3*3, length=26+index%4*4, height=12+index%4*3;
    const tint=index%2?'#e7c2a0':'#e4d9b8', rows=[];
    for(let y=2.8;y<height-1;y+=2.7)rows.push(y);
    const wall=(side)=>{
      const half=length/2, bottom=0, end=length*.91/2;
      const patch=(z0,z1,y0,y1,color)=>{
        if(z1-z0<.001||y1-y0<.001)return;
        const point=(z,y)=>worldPoint(q,side*width*.5,y,z);
        const points=[point(z0,y0),point(z1,y0),point(z1,y1),point(z0,y1)];
        const uv=[(z0+half)/length,y0/height,(z1+half)/length,y1/height];
        m.quad(...(side<0?[points[1],points[0],points[3],points[2]]:points),facade,color,uv);
      };
      let y=bottom;
      for(const row of rows){
        patch(-half,half,y,row,tint);
        patch(-half,-end,row,row+1.08,tint);
        patch(end,half,row,row+1.08,tint);
        // The pane shares the wall plane and fills a real opening; there is no
        // opaque surface behind it to compete for depth at grazing angles.
        const point=(z,y)=>worldPoint(q,side*width*.5,y,z);
        const pane=[point(-end,row),point(end,row),point(end,row+1.08),point(-end,row+1.08)];
        m.quad(...(side<0?[pane[1],pane[0],pane[3],pane[2]]:pane),glass,'#afc2c1');
        y=row+1.08;
      }
      patch(-half,half,y,height,tint);
    };
    wall(-1);wall(1);
    for(const side of [-1,1]){
      const a=worldPoint(q,-width/2,0,side*length/2),b=worldPoint(q,width/2,0,side*length/2);
      const c=worldPoint(q,width/2,height,side*length/2),d=worldPoint(q,-width/2,height,side*length/2);
      m.quad(...(side>0?[b,a,d,c]:[a,b,c,d]),facade,tint);
    }
    roof(m,local(q,0,height,0),width+.3,length+.27,.68,'#955f48');
  }
  function reedClump(m,q,seed){
    for(let i=0;i<8;i++){
      const phase=(seed*2.557+i*2.39996);
      const x=Math.sin(phase)*.72,z=Math.cos(phase)*.58;
      const h=1.0+.51*Math.sin(phase*1.73+i);
      const stem=(a,b,c)=>worldPoint(q,a,b,c);
      const color=i%3===0?'#a69858':i%3===1?'#56684c':'#778051';
      m.face([stem(x-.055,0,z),stem(x+.055,0,z),stem(x+.32,h,z+.19)],plain,color);
      m.face([stem(x,0,z-.045),stem(x,0,z+.045),stem(x+.14,h*.9,z+.29)],plain,color);
    }
  }
  function sandMound(m,q,index){
    const tip=worldPoint(q,1,2.4+index%4*.52,.8);
    for(let i=0;i<8;i++){
      const rim=angle=>worldPoint(q,11.8*Math.cos(angle),0,8.5*Math.sin(angle));
      const a=i*Math.PI/4,b=(i+1)*Math.PI/4;
      m.surface([rim(a),tip,rim(b)],[sand,dune,sand],terrainKinds.sand);
    }
  }

  function lapPoint(course,s,d,lift=0){
    const p=course.at(s,d);
    return [p.x,p.y+lift,p.z];
  }
  function surfaceTint(course,s,d){
    const id=course.surfaceAt(s,d).id;
    const material=surfaceColors[id] || sand;
    const phase=2*Math.PI*course.worldStation(s)/course.lapLength;
    const waviness=.023*Math.sin(phase*45+d*.133)+.015*Math.sin(phase*134-d*.43);
    return material.map(value=>value+waviness);
  }
  function horizontal(m,point,s,e,a,b,c,d,texture,tint,lift=0,kind=0){
    m.quad(point(s,a,lift),point(s,b,lift),point(e,d,lift),point(e,c,lift),texture,tint,undefined,kind);
  }
  function roadRibbon(mesh,course,start,end){
    for(let s=start;s<end;s+=ROAD_STEP){
      const e=Math.min(s+ROAD_STEP,end);
      const lanes=t=>{
        const left=course.edge(t,-1), right=course.edge(t,1);
        return [left-5,left,left*.74,left*.43,0,right*.43,right*.74,right,right+5];
      };
      const a=lanes(s),b=lanes(e);
      const edgePoint=(t,d,i)=>{
        const p=lapPoint(course,t,d);
        if(i===0 || i===a.length-1) p[1]=Math.min(p[1]-.03,groundY(p[0],p[2])-.012);
        return p;
      };
      for(let j=1;j<a.length;j++){
        const colorsAt=(t,ds,index)=>{
          if(index===0||index===ds.length-1)return sand;
          const tint=surfaceTint(course,t,ds[index]);
          return index===1||index===ds.length-2 ? tint.map(value=>value*.93) : tint;
        };
        const midS=(s+e)*.5,midD=(a[j-1]+a[j]+b[j]+b[j-1])*.25;
        const id=course.surfaceAt(midS,midD).id;
        const kind=id==='dirt'?terrainKinds.dirt:id==='gravel'?6:terrainKinds.sand;
        mesh.surface([edgePoint(s,a[j-1],j-1),edgePoint(s,a[j],j),
          edgePoint(e,b[j],j),edgePoint(e,b[j-1],j-1)],
          [colorsAt(s,a,j-1),colorsAt(s,a,j),colorsAt(e,b,j),colorsAt(e,b,j-1)],kind);
      }
    }
  }
  function shoulderMarkers(mesh,course,start,end){
    for(let s=Math.ceil(start/19)*19;s<end;s+=19){
      for(const side of [-1,1]){
        const d=course.edge(s,side)+side*.32;
        const p=course.at(s,d);
        const chicane=s>=930&&s<1740;
        if(chicane){
          mesh.box({...p,y:p.y-.13},.37,.68,.39,plain,'#da7146');
          mesh.box(local(p,0,.33,0),.385,.088,.405,plain,'#ffe0ab');
        } else {
          mesh.box({...p,y:p.y-.09},.125,.82,.162,facade,'#a5815f');
          mesh.box(local(p,0,.68,0),.17,.085,.19,plain,side<0?'#e77e55':'#f3d09d',plain,undefined,7);
        }
      }
    }
    const p=(s,d,lift)=>lapPoint(course,s,d,lift);
    for(const [first,last,interval,dune] of [[1040,1710,6,false],[2875,3425,11,true]]){
      for(let s=Math.ceil(Math.max(start,first)/interval)*interval;s<Math.min(end,last);s+=interval){
        const e=Math.min(s+(dune?5.4:5.7),last);
        for(const side of [-1,1]){
          const a=course.edge(s,side)-side*.68, b=course.edge(e,side)-side*.68;
          const wide=dune?.24:.56, light=Math.round(s/interval)%2===0;
          const tint=dune ? light?'#ffd383':'#af8160' : light?'#f0dfc0':'#c36b4f';
          horizontal(mesh,p,s,e,a-wide,a+wide,b-wide,b+wide,plain,tint,.026,dune&&light?7:0);
        }
      }
    }
    for(let s=Math.ceil(Math.max(start,2800)/38)*38;s<Math.min(end,3440);s+=38){
      const direction=Math.sign(course.at(s).k);
      if(!direction)continue;
      const q=course.at(s,course.edge(s,-direction)-direction*1.35);
      bendMarker(mesh,q,direction);
    }
  }
  function bendMarker(mesh,q,direction){
    mesh.box({...q,y:q.y-.26},.17,1.9,.18,facade,'#826449');
    mesh.box(local(q,0,.74,0),1.22,.67,.11,plain,'#434047');
    const p=(x,y)=>worldPoint(q,direction*x,y,-.066);
    mesh.quad(p(-.28,.84),p(-.28,1.01),p(.16,1.10),p(.41,1.10),plain,'#edc576',undefined,7);
    mesh.quad(p(-.28,1.36),p(-.28,1.19),p(.16,1.10),p(.41,1.10),plain,'#edc576',undefined,7);
  }
  function gantry(mesh,course,s,index) {
    const q=course.at(s), w=course.halfAt(s)*2+2.7, color=['#49deca','#dc8364','#8cb6db','#edcb78'][index];
    for(const side of [-1,1]){
      const pillar=local(q,side*w*.5,-.4,0);
      mesh.box(pillar,.75,6.15,.84,facade,index===0?'#ead9b9':'#8c7863');
      mesh.box(local(pillar,0,.2,0),1.2,.9,1.24,concrete,'#bfa17e');
      mesh.box(local(pillar,0,1.8,-.443),.15,3.34,.074,plain,color,plain,undefined,7);
      mesh.box(local(pillar,0,1.8,.443),.15,3.34,.074,plain,color,plain,undefined,7);
    }
    mesh.box(local(q,0,5.08,0),w+.42,.52,.75,facade,'#c7af86');
    mesh.box(local(q,0,5.22,0),w*.82,.095,.81,plain,color,plain,undefined,7);
    if(index===0){
      const p=(t,d,lift)=>lapPoint(course,t,d,lift);
      for(let row=0;row<2;row++)for(let col=0;col<14;col++){
        const width=w*.919/14, a=-7*width+col*width,b=a+width, t=s+row*.74;
        horizontal(mesh,p,t,t+.74,a,b,a,b,plain,(row+col)%2?'#e8e1ca':'#363d41',.026);
      }
    }
  }
  function lamp(mesh,p,lights){
    mesh.box({...p,y:p.y-.20},.17,5.2,.18,metal,'#626b69');
    mesh.box(local(p,.47,4.82,0),1.07,.10,.19,metal,'#758183');
    const light=local(p,1,4.70,0);
    mesh.box(light,.32,.16,.29,plain,'#ffc980',plain,undefined,7);
    lights.push({...light,radiusSquared:312,power:1});
  }
  function drawRamp(mesh,course,ramp,a,b){
    const p=(s,d,lift)=>lapPoint(course,s,d,ramp.deckAt(s,d,s<=ramp.launch)+lift);
    const wood=['#ad8661','#ba976b','#c4a47b','#aa855f','#b08f69'];
    const board=(s,e,index)=>{
        const d=course.at(s), bank=ramp.bank(s,ramp.center(s));
        const l=ramp.center(s)-ramp.halfAt(s),r=ramp.center(s)+ramp.halfAt(s);
        const nextL=ramp.center(e)-ramp.halfAt(e),nextR=ramp.center(e)+ramp.halfAt(e);
        horizontal(mesh,p,s,e,l,r,nextL,nextR,concrete,wood[index%wood.length],.042);
        for(const [x,y] of [[l,nextL],[r,nextR]]){
          const low=(s,d)=>lapPoint(course,s,d,-.09);
          mesh.quad(low(s,x),low(e,y),p(e,y,.043),p(s,x,.043),facade,'#826449');
        }
        for(const [a0,b0,a1,b1] of [[l,l+.19,nextL,nextL+.19],[r-.19,r,nextR-.19,nextR]]) {
          horizontal(mesh,p,s,e,a0,b0,a1,b1,plain,index%4===0?'#eed39f':'#8a6b55',.057);
        }
        if(index%5===0){
          for(const d0 of [l+.12,r-.12]){
            const q=p(s,d0,.04);
            mesh.box({x:q[0],y:q[1]-.61-Math.abs(bank)*.15,z:q[2],h:d.h},
              .29,.63+Math.abs(bank)*.17,.32,facade,'#886e53');
          }
        }
    };
    for(const [first,last] of [[ramp.start,ramp.launch],[ramp.land,ramp.end]]) {
      const cursor=first+Math.max(0,Math.floor((a-first)/2.5))*2.5;
      for(let s=cursor;s<last&&s<b;s+=2.5){
        if(s<a)continue;
        board(s,Math.min(s+2.5,last),Math.round((s-first)/2.5));
      }
    }
    if(ramp.launch>=a&&ramp.launch<b){
      const s=ramp.launch, l=ramp.center(s)-ramp.halfAt(s),r=ramp.center(s)+ramp.halfAt(s);
      mesh.quad(lapPoint(course,s,l),lapPoint(course,s,r),p(s,r,.042),p(s,l,.042),facade,'#86694d');
    }
  }
  function lakePier(mesh,course,ramp,s){
    const rim=ramp.center(s)+ramp.halfAt(s);
    const span=34, width=3.0, steps=17;
    const anchor=course.at(s,rim);
    // Keep the side pier below the drivable launch so the racing line remains clear.
    const deck=anchor.y-.24;
    const point=(d,z,y)=>worldPoint({...anchor,y:deck},d,y,z+d*.19);
    for(let i=0;i<steps;i++){
      const a=i*span/steps,b=(i+1)*span/steps;
      const tint=i%2?'#b18c66':'#bc9971';
      mesh.quad(point(a,-width*.5,0),point(b,-width*.5,0),
        point(b,width*.5,0),point(a,width*.5,0),concrete,tint);
    }
    for(const z of [-width*.5,width*.5]){
      for(let d=0;d<=span;d+=span/4){
        const [x,y,w]=point(d,z,0);
        const foot=groundY(x,w)-.20;
        mesh.box({x,y:foot,z:w,h:anchor.h},.28,y-foot+1.0,.29,facade,'#826449');
      }
      mesh.quad(point(0,z,.62),point(span,z,.62),point(span,z,.78),point(0,z,.78),facade,'#9b7955');
      mesh.quad(point(0,z,0),point(span,z,0),point(span,z,-.20),point(0,z,-.20),facade,'#826449');
    }
  }

  function decoration(m,course,a,b,lights){
    for(let s=Math.ceil((a-20)/44)*44+20;s<b;s+=44){
      const index=Math.round(s/44);
      if(s<930){
        const d=course.edge(s,1)+7;
        scenic(course,s,d,.22,2.8,2.8,q=>umbrella(m,q,fabric[index%4]));
        scenic(course,s+2.2,d+1.6,.24,.8,2.1,q=>sunbed(m,q,'#e6d3ad'));
        scenic(course,s-1.6,d+2.5,-.32,.8,2.1,q=>sunbed(m,q,'#ede1c5'));
        if(index%3===1)scenic(course,s,course.edge(s,-1)-12,Math.PI*.5,9.3,6.7,q=>hut(m,q,fabric[index%4]));
      }else if(s<1740){
        const d=course.edge(s,1)+11;
        if(index%4===1)scenic(course,s,d+12,0,20,29,q=>hotel(m,q,{type:'hotel',d,s,style:index%3,w:17,l:28,h:13}));
        else if(index%4===3)scenic(course,s,-course.halfAt(s)-22,0,18,21,q=>hotel(m,q,{type:'pavilion',d:-22,s,style:index%3,w:15,l:20,h:6.7}));
        else {
          scenic(course,s,d,Math.PI/2,9.3,6.7,q=>hut(m,q,fabric[index%4]));
          scenic(course,s+11,d-4,.37,2.8,2.8,q=>umbrella(m,q,fabric[(index+1)%4]));
        }
        const side=index%4===3?1:-1;
        if(index%3!==0){
          const station=s+7, dl=course.edge(station,side)+side*7.0;
          scenic(course,station,dl,side>0?Math.PI:0,6.8,14.5,q=>beachTerrace(m,q,index));
        }
      }else if(s<2790){
        const d=course.edge(s,1)+2.5;
        for(let i=0;i<7;i++){
          const station=s+2.25*i;
          if(station>=2790)break;
          scenic(course,station,course.edge(station,1)+2.4+i%3*1.35,.42+i,2,2,q=>reedClump(m,q,index+i));
        }
        m.addDetails(()=>scenic(course,s+8,d-.18,.21,2,2,q=>reedClump(m,q,index+18)));
        if(index%3===0)scenic(course,s,course.edge(s,-1)-16,0,4.5,4.5,q=>tree(m,q,index,1,.69));
      }else {
        for(const side of [-1,1]){
          const d=course.edge(s,side)+side*(7+index%4);
          if(index%3===0)scenic(course,s,d,0,4.8,4.8,q=>tree(m,q,index,1,.78));
          else scenic(course,s,d,0,6,3,q=>{
            rock(m,q,2.42,.90,1.28,'#b9a784');
            grassTuft(m,local(q,2,.02,0),index,1.25,['#7e7849','#9b8a52','#a9935c']);
          });
          if(side<0)scenic(course,s,course.edge(s,side)-22.5,.57,24,17,q=>sandMound(m,q,index));
        }
      }
    }
    // Inland skyline helps orient the player when both water bodies are out of frame.
    for(let s=Math.ceil((a-64)/174)*174+64;s<b;s+=174){
      if(s>=930&&s<1740 || s>=2760)continue;
      const index=Math.round(s/174);
      const d=course.edge(s,-1)-44-(index%3)*7;
      if(s===64)scenic(course,s,d,0,18,27,q=>hotel(m,q,{type:'hotel',d,s,style:0,w:15,l:26,h:12}));
      else scenic(course,s,d,.07*Math.sin(index),15+index%3*3,26+index%4*4,q=>resortSilhouette(m,q,index));
    }
    for(let s=Math.ceil((a-9)/93)*93+9;s<b;s+=93){
      const side=s<930?-1:1;
      const d=course.edge(s,side)+side*1.13;
      lamp(m,placed(course,s,d,side>0?Math.PI:0),lights);
    }
  }

  function* landscape(){
    // Shared coastline vertices ensure the foam, shallows and inland strips meet.
    for(let z=-1420;z<1420;z+=142){
      const end=z+142, mesh=new Mesh();
      for(let s=z;s<end;s+=14.2){
        if(end-s<.001)break;
        const e=Math.min(s+14.2,end);
        const cross=(t)=>{
          const left=shoreline(t,-1),right=shoreline(t,1);
          return [left-8,left+7,left+18,-115,0,115,right-18,right-7,right+8];
        };
        const a=cross(s),b=cross(e), p=(x,t)=>[x,groundY(x,t),t];
        const colorsAt=[shore,shore,sand,dune,sand,dune,sand,shore,shore];
        for(let i=1;i<a.length;i++){
          mesh.surface([p(a[i-1],s),p(a[i],s),p(b[i],e),p(b[i-1],e)],
            [colorsAt[i-1],colorsAt[i],colorsAt[i],colorsAt[i-1]],terrainKinds.sand);
        }
        for(const side of [-1,1]){
          const p=(s,offset)=>[shoreline(s,side)+side*offset,WATER,s];
          const open=side>0?sea:lake;
          const inner=[p(s,-8),p(s,14),p(e,14),p(e,-8)];
          const outer=[p(s,14),p(s,165),p(e,165),p(e,14)];
          if(side<0){inner.reverse();outer.reverse();}
          mesh.surface(inner,[foam,open,open,foam],1);
          mesh.surface(outer,[open,open,open,open],1);
        }
      }
      yield {mesh};
    }
    for(const side of [-1,1])for(let z=-1700;z<1700;z+=340)
      for(let distance=330;distance<990;distance+=330){
        const tile=new Mesh(), left=Math.min(side*distance,side*(distance+330));
        tile.quad([left,WATER-.018,z],[left+330,WATER-.018,z],[left+330,WATER-.018,z+340],
          [left,WATER-.018,z+340],colors.water,'#ffffff',undefined,1);
        yield {mesh:tile};
      }
  }

  function* mamaiaMeshes(){
    const course=BSR.mamaiaTrack;
    const lights=[], courseChunks=[];
    for(let a=0;a<course.lapLength;a+=CHUNK){
      const b=Math.min(a+CHUNK,course.lapLength), mesh=new Mesh();
      roadRibbon(mesh,course,a,b);
      shoulderMarkers(mesh,course,a,b);
      decoration(mesh,course,a,b,lights);
      const gates=[0,...course.sectors.slice(0,-1).map(([s])=>s)];
      gates.forEach((s,i)=>{if(s>=a&&s<b)gantry(mesh,course,s,i);});
      for(const ramp of course.ramps)if(ramp.start<b&&ramp.end>a)drawRamp(mesh,course,ramp,a,b);
      const lakeRamp=course.ramps[course.ramps.length-1],pierStation=lakeRamp.launch-8;
      if(pierStation>=a&&pierStation<b)lakePier(mesh,course,lakeRamp,pierStation);
      courseChunks.push({mesh,a,b});
    }
    for(const {mesh,a,b} of courseChunks){
      // Restrict vertex lighting to lamps in neighboring chunks, including at the seam.
      const points=[course.at(a),course.at((a+b)*.5),course.at(b)];
      const localLights=lights.filter(light=>points.some(p=>(p.x-light.x)**2+(p.z-light.z)**2<=80**2));
      bakeStreetLight(mesh,localLights);
      yield {mesh};
    }
    yield* landscape();
    for(const [index,prop] of course.beachProps.entries()){
      const mesh=new Mesh(), d=course.edge(prop.s,prop.side)+prop.side*3.2;
      const placedProp=scenic(course,prop.s,d,.25,prop.type==='umbrella'?2.8:.8,prop.type==='umbrella'?2.8:2.1,q=>{
        if(prop.type==='umbrella')umbrella(mesh,q,fabric[index%4]);
        else sunbed(mesh,q,fabric[index%4]);
      });
      if(placedProp)yield {mesh};
    }
  }
  BSR.mamaiaMeshes=mamaiaMeshes;
})();
