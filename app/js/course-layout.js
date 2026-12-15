/* Render and collision share these dimensions. s/d locate the footprint centre;
   w/l are across/along its local axis and h is measured from the road datum. */
(() => {
  const { track } = BSR;
  const blocks = [];
  const buildings=new Set(['hotel','pavilion','marina','tidehouse','city','dock']);
  const roadsideDecor=new Set([...buildings,'planter','tree','outcrop','container','tank','tower','serviceTruck']);

  const clearsRoadFootprint=BSR.roadClearanceCheck(track,{
    start:track.START,end:track.END,extraWidth:2.2,segmentLength:6.2,cellSize:64
  });
  function clearsRoad(obj) {
    const p=track.at(obj.s,obj.d), extra=buildings.has(obj.type)?3:0;
    const treeRadius=obj.type==='tree'?3.1*obj.scale:0;
    const planterRadius=obj.type==='planter'?3.1*(.88+obj.style*.12):0;
    return clearsRoadFootprint(p,
      Math.max(obj.w+extra,treeRadius*2,planterRadius*2),
      Math.max(obj.l+extra,treeRadius*2,planterRadius*2),p.h+(obj.angle||0));
  }

  // Match the terrain surface used by the scene. The foundation extends down
  // to the lowest sampled corner while the occupied floors stay above grade.
  function terrainHeight(s,d,side,from,to,zone) {
    const relief=.40+.26*Math.sin(s*.022+side)+.17*Math.sin(s*.008+d*.105)+.13*Math.sin(s*.041-d*.162);
    return relief*(zone==='coast'?21:13)*BSR.clamp((Math.abs(d)-from)/(to-from),0,1)**1.17-.10;
  }
  function groundY(s,d) {
    const coast=s<track.PORT, side=d<0?-1:1, from=coast?63:side<0?71:92;
    const p=track.at(s,d);
    const to=coast||side<0?157:166;
    const level=coast&&side<0?-.065:Math.abs(d)>from?terrainHeight(s,d,side,from,to,coast?'coast':'inland'):-.10;
    return p.y+level;
  }
  BSR.terrainHeight=terrainHeight;
  function place(type,s,d,w,l,h,style = 0,extra = {}) {
    const obj={type,s,d,w,l,h,style,...extra};
    if(roadsideDecor.has(type)) {
      if(!clearsRoad(obj)) {
        const original=d, side=d<0?-1:1;
        let found=false;
        for(let distance=1.5;distance<=90;distance+=1.5) {
          obj.d=original+side*distance;
          // Keep the seafront promenade on land unless it has a waterfront site.
          if(s<track.PORT&&obj.d< -25&&!buildings.has(type)) break;
          if(clearsRoad(obj)) { found=true; break; }
        }
        if(!found) return;
      }
      const base=track.at(obj.s,obj.d);
      obj.lift=groundY(obj.s,obj.d)-base.y+(type==='tree'?-.11:0);
    }
    if(buildings.has(type)){
      const base=track.at(obj.s,obj.d), halfRun=l*.5/Math.max(.5,1-base.k*obj.d);
      const grades=[];
      for(const ds of [-halfRun,0,halfRun]) for(const dd of [-w*.5,0,w*.5])
        grades.push(groundY(obj.s+ds,obj.d+dd));
      const high=Math.max(...grades), low=Math.min(...grades);
      obj.lift=high-base.y+.025;
      obj.foundationDepth=Math.max(type==='dock'?3.15:2.36,high-low+.3);
    }
    blocks.push(obj);
  }
  // Seafront hotels step back from the promenade. The pavilion anchors the first bend.
  place('hotel',-36,28,21,32,14,0);
  place('hotel',17,26,17,25,11,1);
  place('hotel',56,32,22,32,15,2);
  place('hotel',111,41,21,24,17,0);
  place('hotel',153,29,17,25,12,1);
  place('hotel',205,33,23,31,15,2);
  place('hotel',251,26,17,23,11,0);
  place('pavilion',160,-34,21,37,11,0);
  for (const [s,d] of [[37,-16],[86,-17],[142,-16],[196,-17],[240,-16],[275,-17]]) {
    place('planter',s,d,2.4,4.1,.64);
  }

  // The waterfront alternates open views, short frontage clusters and the marina breakwater.
  for (const [s,d,w,l,h,style] of [
    [293,30,18,31,15,2],[346,25,15,28,12,1],[393,28,18,28,14,0],
    [466,28,18,25,11,0],[506,25,16,22,10,2],[547,27,17,28,11,1],
    [680,28,15,28,12,0],[719,27,18,22,13,2],[761,29,19,32,14,1],
    [882,27,19,28,13,1],[925,27,19,30,17,2],[971,26,17,27,12,0],
    [1096,28,20,27,14,2],[1154,32,21,30,18,1],[1201,28,17,26,13,0],
    [1340,31,23,29,15,0],[1385,30,21,26,14,1],[1435,32,24,32,14,2],
    [1588,29,24,30,15,1]
  ]) place('hotel',s,d,w,l,h,style);
  place('marina',495,-33,17,37,8.0,0);
  place('pavilion',1006,-36,19,31,10,1);
  place('tidehouse',1460,-31,17,25,13,1);
  for (const [s,d,w,l,h,k] of [[85,26,15,19,10,1],[336,48,25,27,17,0],
    [394,51,22,32,21,2],[584,32,20,28,12,1],[647,31,20,25,18,2],
    [804,30,17,25,13,0],[840,35,22,31,16,2],[1010,31,24,29,18,1],
    [1055,31,20,35,19,0],[1235,34,25,28,15,2],[1295,33,24,35,16,1],
    [1485,43,31,48,24,2],[1556,33,22,30,18,0],[1628,34,24,31,21,1]]) {
    place('city',s,d,w,l,h,k);
  }
  for (const group of [324,426,582,643,791,833,991,1050,1241,1277,1505,1630]) {
    place('planter',group,-15.0,2.2,4.7,.58,1);
    place('planter',group+12.5,-15.2,2.2,4.1,.58,0);
  }
  for (const [s,d,a] of [[82,-39,-.22],[116,-44,.38],[205,-48,.42],[250,-46,.22],
    [411,-43,.2],[437,-47,-.15],[468,-58,.15],[539,-54,.25],[561,-50,.15],[615,-39,-.06],[864,-38,.13],[1373,-44,-.5]]) {
    place('boat',s,d,3.8,12.7,5.5,Math.round(s)%2,{angle:a,lift:.06-track.at(s,d).y,solid:false});
  }
  // Sea level is shared by the marina, the workboats and the water mesh.
  for (const [s,d,angle,style] of [[222,-59,.29,0],[523,-69,-.02,1],[831,-64,.30,0],[1339,-74,.36,1]]) {
    place('workboat',s,d,6.6,22,6.8,style,{angle,lift:-track.at(s,d).y,solid:false});
  }
  for (const [s,d,w,l] of [[109,-37,2.4,14],[464,-59,3.1,16],[553,-41,3.2,24],[830,-38,2.5,18]]) {
    place('jetty',s,d,w,l,1.3,0,{lift:-track.at(s,d).y,solid:false,angle:Math.PI*.48});
  }
  for (const [s,d,style,scale] of [[34,15.2,0,1.05],[79,14.4,1,.9],[120,17.1,2,1.20],[229,16.3,1,.9],
    [288,-18,0,.98],[310,16,2,1.1],[430,19,0,1.1],[530,15.1,1,.85],[614,15.0,1,1.0],[639,18.3,2,1.17],
    [692,-19,0,1.06],[774,-17,1,1.06],[854,17.9,1,1.1],[918,-19,2,.97],
    [1005,15,2,1.05],[1105,-17.8,0,1.18],[1144,-18.5,1,1.0],[1266,20,2,1.18],[1327,15.1,1,.94],
    [1408,-17.8,0,1.15],[1492,17.2,1,.94],[1534,-17.8,2,1.16],[1611,-18.2,0,1.1],
    [1944,15.1,1,.94],[1998,14.2,1,.85],[2052,13.8,0,1.15],[2137,20.2,1,.97],[2198,15.1,2,1.26],
    [2276,19.5,1,.98],[2364,15.8,0,1.02],[2443,-16.3,1,.92],[2556,16.3,2,1.1],[2603,-17,0,.96]]) {
    place('tree',s,d,.64,.65,4.2*scale,style,{scale,lift:-.21});
  }

  // A low terminal roof frames the approach. The striped signal tower marks the tightening bend.
  place('dock',1762,-30,25,49,9.5,0,{terminal:true});
  place('dock',1831,-30,24,48,11,1);
  place('dock',1921,-28,23,37,8.5,2);
  place('dock',2018,-29,26,56,10.2,0);
  place('dock',2122,-29,24,52,10.8,1);
  place('tank',1995,24,15,15,11,0);
  place('tank',2024,30,16,16,13,1);
  place('tower',2179,29,6.6,6.6,29,0);
  for (const [s,d] of [[2084,14],[2120,14],[2209,14],[2244,14],[2280,16],[2310,17]]) {
    place('planter',s,Math.max(d,track.edge(s,1)+2.7),3.15,5.85,.56,1);
  }
  place('crane',1812,-59,58,14,46,0,{scale:.60,angle:.19,solid:false});
  place('crane',1907,-62,53,13,42,1,{scale:.55,angle:-.36,solid:false});
  place('crane',1677,48,61,13,49,1,{scale:.65,angle:2.79,solid:false});
  place('crane',1748,56,62,14,50,0,{scale:.67,angle:2.86,solid:false});
  place('dock',2388,-28,22,47,10,1);
  place('dock',2520,35,25,52,13,2);
  place('dock',2640,-30,23,60,10,0);

  // Freight blocks follow container bays. No corner projects into the paved ramp apron.
  const bays = [[2795,2865,13.2],[2897,2997,13.5],[3040,3083,13.1],[3112,3374,30.5],
    [3418,3530,15.1],[3558,3710,13.5],[3735,3890,14.4],[3930,4080,15],[4100,4220,14.3],[4264,4356,16.3]];
  for (const [start,end,right] of bays) {
    for (let s=start,index=0;s<end;s+=15,index++) {
      for (const side of [-1,1]) {
        const key=Math.floor(s/15)+side+index;
        const d=side>0?right + (index%3===0?2.4:0):-(13.3 + (index%5===0?2.7:0));
        if (key%7===0) continue;
        const layers=key%4===0?1:key%3===0?3:2;
        const size=index%5===0?6.06:12.18;
        place('container',s,d,2.58,size,layers*2.65,(key+1000)%5,{layers});
        if (index%2===0) place('container',s+3.4,d+side*5.2,2.58,12.18,5.3,(key+1001)%5,{layers:2});
      }
    }
  }
  place('crane',2885,-65,67,15,53,1,{scale:.70,angle:.10,solid:false});
  place('crane',3172,77,64,15,50,0,{scale:.67,angle:2.86,solid:false});
  place('crane',3450,-67,69,15,54,1,{scale:.72,angle:.32,solid:false});
  place('crane',3768,76,62,15,49,1,{scale:.66,angle:2.74,solid:false});
  place('crane',4107,-69,59,14,47,0,{scale:.62,angle:.32,solid:false});
  place('dock',3989,38,21,60,13.5,1);
  place('dock',4286,33,13,31,10.0,2);
  for (const [s,d,heading] of [[1749,17,.24],[1936,22,-.38],[2498,-18,.32],[2768,18,.3],
    [2911,-19,.3],[3057,19,-.38],[3184,28,.15],[3375,18,-.34],[3598,-22,.5],[4035,18,-.18]]) {
    place('serviceTruck',s,d,2.60,6.70,3.04,0,{angle:heading});
  }
  for (const s of [3177,3182.7,3188.4,3194.1,3199.8,3205.5,3211.2]) {
    place('divider',s,11.55,.61,5.67,.66);
  }

  for (const s of [75,136,208,277,385,432,456,486,521,572,639,718,768,805,849,943,1036,1104,1211,1304,1386,1513,1586,1651]) {
    place('promenadeLamp',s,-21.6,.72,.44,3.87,0,{lift:-.10});
  }

  // The climb out of the freight yard leads through dry rock cuts and broadleaf groves.
  for (const [start,end,side] of [[4432,4715,1],[4860,5160,-1],[5242,5460,1],
    [5575,5760,-1],[5830,6148,1],[6210,6470,-1],[6515,6810,1],[6907,7140,-1],
    [7275,7500,1],[7525,7740,-1],[7800,8070,1],[8130,8405,-1]]) {
    for (let s=start,i=0;s<end;s+=22+(i*13)%31,i++) {
      const d=side*(20+(i*17)%19), scale=.90+(i%5)*.11;
      place('tree',s,d,.64,.65,4.2*scale,(i+Number(side>0))%3,{scale,lift:-.21});
      if (i%2===0) {
        const stoneD=-side*(21+(i*3)%14);
        place('outcrop',s+8,stoneD,5.4,6.8,2.1,i%3);
      }
    }
  }
  for (const [s,d,w,l,h,style] of [[4704,-32,20,27,10,1],[5032,35,22,32,12,2],
    [5670,34,21,30,10,0],[5805,-36,24,33,12,1],[6050,-32,23,26,10,0],
    [6905,35,19,32,11,2],[7242,-34,22,32,12,0],[8070,-35,26,32,13,1],
    [8190,34,22,27,11,2],[8350,-34,21,30,11,0],[8530,31,20,30,12,1]]) {
    place('tidehouse',s,d,w,l,h,style);
  }
  place('tower',5230,44,6.6,6.6,24);
  place('tower',6410,45,6.6,6.6,27);

  for (let s=Math.ceil(track.START/37)*37;s<track.END;s+=37) {
    const d=track.edge(s,-1)-(s<track.PORT?1.83:1.55);
    place('light',s,d,.22,.24,5.95);
  }
  const gates = [[.5,'start'],[track.PORT,'port'],[track.YARD,'yard'],[track.FINISH,'finish']];
  const boards = [[track.PORT+116,'turn',16],[track.ramp.start-125,'ramp',15],[track.ramp.start-47,'ramp',15],[116,'marina',-16]];
  for(const [s] of gates) for(const side of [-1,1]) {
    place('post',s,side*(track.halfAt(s)+1.2),.47,.53,7.23);
  }
  for(const [s,,d] of boards) place('post',s,d,.23,.24,4.35);
  BSR.courseLayout = blocks;
  BSR.courseSigns = {gates,boards};
  track.setSolids(blocks);
})();
