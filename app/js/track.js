/* Distances are in metres, headings in radians. A positive offset is road right. */
(() => {
  const game = window.BSR = {};
  const clamp = game.clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const mix = game.mix = (a, b, t) => a + (b - a) * t;
  const smooth = game.smooth = (x) => {
    x = clamp(x, 0, 1);
    return x * x * (3 - 2 * x);
  };
  const START = -150, FINISH = 8500, END = FINISH + 140, PORT = 1730, YARD = 2770;
  const startBarrier = { s:-61, width:22, height:3.1, depth:1.2, panels:8, stripeLow:.76, stripeHigh:1.62 };
  const BLUFF = 4390, UPLANDS = 5790, OVERLOOK = 7240;
  const checkpoints = [PORT, YARD, BLUFF, UPLANDS, OVERLOOK, FINISH];
  // Start, end, inside of the bend, shoulder width.
  const gravelSections = [[2070,2254,1,5.7],[4980,5240,-1,6.2],
    [6430,6675,-1,6.0],[7600,7795,1,6.1]];
  const nitroPickups = [[285,3.8],[1380,-3.3],[2152,11.8],[3548,-3.2],
    [5150,-13],[6600,-13],[7690,13.2]];
  function gravelWidth(s,side) {
    for (const [start,end,inside,width] of gravelSections) {
      if (s<start) break;
      if (s<end && inside===side) return width*smooth((s-start)/37)*smooth((end-s)/42);
    }
    return 0;
  }
  function isGravel(s,d) {
    const outside=Math.abs(d)-halfAt(s);
    return outside>0 && outside<=gravelWidth(s,Math.sign(d));
  }
  const PORT_APEX = 2180;
  const HALF = 10.4, CAR_HALF_W = 1.055, CAR_HALF_L = 2.26, CAR_HEIGHT = 1.30;
  const WALL_THICKNESS = .38;
  const STEP = 2, CHUNK = 48;
  const spans = [
    // End station, signed turn radius, end altitude, end half-width
    [78, Infinity, 4.9, 10.5], [305, 258, 11.8, 10.5], [435, -820, 4.7, 10.8],
    [625, -285, 12.3, 10.8], [925, 610, 6.6, 11.1], [1160, -510, 13.4, 10.1],
    [1420, 510, 19.2, 10.0], [1660, -1250, 13.2, 9.8],
    [1925, 720, 7.6, 9.5], [2055, 180, 12.4, 8.7], [2250, 86, 6.8, 8.0],
    [2460, -340, 12.9, 8.4], [2620, 850, 19.3, 9.0], [2835, -335, 10.4, 9.3],
    [3140, Infinity, 7.1, 9.4], [3460, 138, 7.5, 9.3], [3625, 410, 16.8, 9.1],
    [3845, -235, 10.2, 9.3], [4030, -210, 17.4, 10.5], [BLUFF, -475, 7.4, 10.5],
    [4670, -520, 20, 10.6], [4930, 615, 33, 10.2], [5250, -405, 49, 9.7],
    [5540, 490, 31, 10.2], [UPLANDS, -305, 24, 10.0], [6090, -430, 42, 9.8],
    [6380, 600, 55, 10.2], [6680, -385, 38, 9.5], [6960, -470, 29, 10.3],
    [OVERLOOK, 735, 45, 10.5], [7550, -470, 29, 10.8], [7810, 405, 15, 10.0],
    [8070, -815, 8, 10.7], [8330, 610, 12, 11.0], [END, Infinity, 4.7, 11.2]
  ];
  const SAMPLES = (END - START) / STEP + 1;
  const STRIDE = 6;
  const samples = new Float64Array(SAMPLES * STRIDE);
  let x = 0, z = START, heading = 0, segment = 0;
  let begin = 0, height = 4.3, half = HALF;
  for (let i = 0; i < SAMPLES; i++) {
    const s = START + STEP * i;
    if (s > spans[segment][0]) {
      const previous = spans[segment++];
      begin = previous[0];
      height = previous[2];
      half = previous[3];
    }
    const [end, radius, goal, goalHalf] = spans[segment];
    const previous = segment ? 1 / spans[segment - 1][1] : 0;
    const curvature = mix(previous, 1 / radius, smooth((s - begin) / 42));
    const t = smooth((s - begin) / (end - begin));
    const index = i * STRIDE;
    samples[index] = x;
    samples[index + 1] = mix(height, goal, t);
    samples[index + 2] = z;
    samples[index + 3] = heading;
    samples[index + 4] = curvature;
    samples[index + 5] = mix(half, goalHalf, t);
    x += Math.sin(heading + curvature * STEP / 2) * STEP;
    z += Math.cos(heading + curvature * STEP / 2) * STEP;
    heading += curvature * STEP;
  }
  const sampleNumber = s => clamp((s - START) / STEP, 0, SAMPLES - 1.00001);
  const interpolate = (i, t) => mix(samples[i], samples[i + STRIDE], t);
  function halfAt(s) {
    const sample = sampleNumber(s);
    return interpolate(Math.floor(sample) * STRIDE + 5, sample % 1);
  }
  function at(s, offset = 0) {
    const sample = sampleNumber(s);
    const base = Math.floor(sample) * STRIDE;
    const t = sample % 1;
    const h = interpolate(base + 3, t);
    return {
      x: interpolate(base, t) + Math.cos(h) * offset,
      y: interpolate(base + 1, t) - Math.abs(offset) * .007,
      z: interpolate(base + 2, t) - Math.sin(h) * offset,
      h,
      k: interpolate(base + 4, t)
    };
  }
  const ramp = {
    start:3090, launch:3252, land:3282, merge:3392, end:3500, half:3.05,
    center(s) {
      if (s <= this.launch) return mix(6.10, 21.3, smooth((s - this.start) / 148));
      return mix(21.3,3.0,smooth((s-this.launch)/(this.merge-this.launch)));
    },
    slope(s) {
      return (this.center(s+.5)-this.center(s-.5));
    },
    halfAt(s) {
      return this.half+1.35*smooth((s-this.launch)/24)*(1-smooth((s-this.merge)/45));
    },
    deck(s, approach = s <= this.launch) {
      if (approach) return 1.65 * clamp((s - 3224) / 28, 0, 1) ** 2;
      return 0;
    },
    bank(s,d) {
      if (s > this.launch || !this.contains(s,d)) return 0;
      // Keep the low edge above the asphalt while the bank first rises.
      const bank=.30*smooth((s-3224)/23);
      return Math.min(bank,Math.atan2(this.deck(s,true)*.87,this.halfAt(s)));
    },
    deckAt(s,d,approach = s <= this.launch) {
      return this.deck(s,approach) + (approach ? Math.tan(this.bank(s,d)) * (d - this.center(s)) : 0);
    },
    contains(s, d, clearance = 0) {
      // Include the mesh rim at center ± half width despite rounding.
      return s >= this.start && s <= this.end && Math.abs(d - this.center(s)) <= this.halfAt(s) - clearance + 1e-8;
    }
  };
  const barrier = (s, side) => (side === -1 || side === 1) && s >= START && s <= END;
  function edge(s, side) {
    const half = halfAt(s);
    if (side > 0 && s >= ramp.start && s <= ramp.end) {
      // The visible paved apron connects the main road, ramp side and rejoin.
      const outer = ramp.center(s) + ramp.halfAt(s) + .28;
      const blend = smooth((s - ramp.start) / 18) * (1 - smooth((s - ramp.end + 30) / 30));
      return half + Math.max(0, outer - half) * blend;
    }
    return (half+gravelWidth(s,side))*side;
  }
  function wallHeight(s, side) {
    if (side > 0 && s >= ramp.start && s <= ramp.end) return .74 +
      2.10 * smooth((s - 3200) / 37) * (1 - smooth((s - 3325) / 44));
    return s > 1900 && s < 2480 ? .86 : .74;
  }
  function surfaceHeight(s, d) {
    const onDeck = (s <= ramp.launch || s >= ramp.land) && ramp.contains(s,d);
    return at(s,d).y + (onDeck ? ramp.deckAt(s,d) : 0);
  }
  function makeProxy(s,d,w,l,height,yaw,x,y,z,type,side) {
    return { s, d, w, l, height, yaw, x, y, z, type, side, sin:Math.sin(yaw), cos:Math.cos(yaw) };
  }
  const wallBuckets = new Map(), solidBuckets = new Map();
  const empty = [];
  function bucketId(s) { return Math.floor((s - START) / CHUNK); }
  function addToBuckets(buckets, proxy, radius) {
    for (let n = bucketId(proxy.s - radius); n <= bucketId(proxy.s + radius); n++) {
      if (!buckets.has(n)) buckets.set(n,[]);
      buckets.get(n).push(proxy);
    }
  }
  for (let s = START; s < END; s += STEP) {
    const b = Math.min(END, s + STEP), middle = (s + b) / 2;
    for (const side of [-1,1]) {
      if (!barrier(middle,side)) continue;
      const p = at(s,edge(s,side) + side * WALL_THICKNESS / 2);
      const q = at(b,edge(b,side) + side * WALL_THICKNESS / 2);
      const d = edge(middle,side) + side * WALL_THICKNESS / 2;
      const proxy = makeProxy(middle,d,WALL_THICKNESS,Math.hypot(q.x-p.x,q.z-p.z)+.065,
        wallHeight(middle,side),Math.atan2(q.x-p.x,q.z-p.z),
        (p.x+q.x)/2,Math.min(p.y,q.y)-.06,(p.z+q.z)/2,'barrier',side);
      addToBuckets(wallBuckets,proxy,9);
    }
  }
  const solids = [];
  function setSolids(descriptors) {
    solids.length = 0;
    solidBuckets.clear();
    for (const source of descriptors) {
      if (source.solid === false || ![source.s,source.d,source.w,source.l,source.h].every(Number.isFinite) ||
          source.w <= 0 || source.l <= 0 || source.h <= 0) continue;
      const {s,d,w,l,h,type} = source;
      const p = at(s,d);
      const foundation=source.foundationDepth||0;
      const proxy = makeProxy(s,d,w,l,h+foundation,p.h + (source.angle || 0),p.x,p.y + (source.lift || 0)-foundation,p.z,type || 'prop',
        d < 0 ? -1 : 1);
      addToBuckets(solidBuckets,proxy,Math.hypot(w,l) * .75 + Math.abs(d) * .13 + 13);
      solids.push(proxy);
    }
  }
  function solidsNear(s,range = 35) {
    const found = new Set();
    for (let n=bucketId(s-range); n<=bucketId(s+range); n++) {
      for (const proxy of solidBuckets.get(n) || empty) {
        if (Math.abs(proxy.s-s) <= range + Math.hypot(proxy.w,proxy.l)*.6) found.add(proxy);
      }
    }
    return Array.from(found);
  }
  function carPose(s,d,slip,altitude = 0) {
    const p = at(s,d);
    const yaw = p.h + slip;
    return { s,d,w:2 * CAR_HALF_W,l:2 * CAR_HALF_L,height:CAR_HEIGHT,
      x:p.x,y:p.y + altitude,z:p.z,yaw,sin:Math.sin(yaw),cos:Math.cos(yaw) };
  }
  function overlap(a,b) {
    if (a.y > b.y + b.height - .025 || a.y + a.height < b.y) return null;
    const x = a.x - b.x, z = a.z - b.z;
    if (x*x + z*z > ((a.w+a.l+b.w+b.l)*.5) ** 2) return null;
    const cos = Math.abs(a.cos*b.cos + a.sin*b.sin);
    const sin = Math.abs(a.sin*b.cos - a.cos*b.sin);
    const ax = x*a.cos - z*a.sin, az = x*a.sin + z*a.cos;
    const bx = x*b.cos - z*b.sin, bz = x*b.sin + z*b.cos;
    const ar = (a.w + b.w*cos + b.l*sin)/2 - Math.abs(ax);
    const af = (a.l + b.w*sin + b.l*cos)/2 - Math.abs(az);
    const br = (b.w + a.w*cos + a.l*sin)/2 - Math.abs(bx);
    const bf = (b.l + a.w*sin + a.l*cos)/2 - Math.abs(bz);
    if (ar <= 0 || af <= 0 || br <= 0 || bf <= 0) return null;
    const depth = Math.min(ar,af,br,bf);
    if (depth === ar) return { x:Math.sign(ax || 1)*a.cos,z:-Math.sign(ax || 1)*a.sin,depth };
    if (depth === af) return { x:Math.sign(az || 1)*a.sin,z:Math.sign(az || 1)*a.cos,depth };
    if (depth === br) return { x:Math.sign(bx || 1)*b.cos,z:-Math.sign(bx || 1)*b.sin,depth };
    return { x:Math.sign(bz || 1)*b.sin,z:Math.sign(bz || 1)*b.cos,depth };
  }
  // Index road footprints in world space so nearby arms and circuit seams
  // participate in scenery placement checks.
  game.roadClearanceCheck = function ({at,edge},{
    start=0,end,extraWidth=1.4,segmentLength=6.4,cellSize=48
  }) {
    const roadCells=new Map();
    const footprint=(p,w,l,yaw)=>({x:p.x,z:p.z,y:0,height:1,w,l,cos:Math.cos(yaw),sin:Math.sin(yaw)});
    function visitCells(box,visit) {
      const radius=Math.hypot(box.w,box.l)*.5;
      for (let x=Math.floor((box.x-radius)/cellSize);x<=Math.floor((box.x+radius)/cellSize);x++) {
        for (let z=Math.floor((box.z-radius)/cellSize);z<=Math.floor((box.z+radius)/cellSize);z++) {
          if (visit(`${x},${z}`)) return true;
        }
      }
      return false;
    }
    for (let s=start;s<end;s+=4) {
      const mid=Math.min(s+2,end), left=edge(mid,-1), right=edge(mid,1);
      const p=at(mid,(left+right)*.5);
      const road=footprint(p,right-left+extraWidth,segmentLength,p.h);
      visitCells(road,key=>{
        if (!roadCells.has(key)) roadCells.set(key,[]);
        roadCells.get(key).push(road);
      });
    }
    return (p,w,l,yaw=p.h)=>{
      const box=footprint(p,w,l,yaw);
      return !visitCells(box,key=>roadCells.get(key)?.some(road=>overlap(box,road)));
    };
  };
  function contact(s,d,slip,altitude) {
    const n = bucketId(s);
    const nearWall = Math.min(d - edge(s,-1),edge(s,1)-d) < 3.4;
    const props = solidBuckets.get(n);
    if (!nearWall && !props) return null;
    const pose = carPose(s,d,slip,altitude);
    let hit = null;
    function test(list) {
      for (const proxy of list) {
        if (Math.abs(proxy.s - s) > (proxy.l + proxy.w) * .85 + 7 ||
            Math.abs(proxy.d - d) > (proxy.l + proxy.w) * .55 + 3) continue;
        const collision = overlap(pose,proxy);
        if (collision && (!hit || collision.depth > hit.depth)) {
          hit = collision;
          hit.object = proxy;
        }
      }
    }
    if (nearWall) test(wallBuckets.get(n) || empty);
    if (props) test(props);
    return hit;
  }
  const forward = game.track = {
    at, START, END, FINISH, PORT, PORT_APEX, YARD, BLUFF, UPLANDS, OVERLOOK, checkpoints, startBarrier,
    gravelSections, gravelWidth, isGravel, nitroPickups, HALF, ramp, halfAt, edge, barrier,
    WALL_THICKNESS, wallHeight, surfaceHeight, setSolids, solidsNear, solids, contact,
    carPose, overlap, CAR_HALF_W, CAR_HALF_L, CAR_HEIGHT, worldStation:s=>s };

  // Race logic always advances toward greater station values. Only the authored
  // world conversion changes direction, including the sign of the lane offset.
  const worldStation = s => FINISH-s;
  const reverseRampClosure = {
    start:worldStation(ramp.end), end:worldStation(ramp.start), side:-1
  };
  game.reverseTrack = {
    ...forward,
    START:worldStation(END), END:FINISH+57, reverse:true, worldStation,
    startBarrier:{...startBarrier,s:-73},
    checkpoints:[...checkpoints.slice(0,-1).reverse().map(worldStation),FINISH],
    gravelSections:gravelSections.slice().reverse().map(([first,last,side,width])=>
      [worldStation(last),worldStation(first),-side,width]),
    nitroPickups:nitroPickups.slice().reverse().map(([s,d])=>[worldStation(s),-d]),
    ramp:{start:Infinity,launch:Infinity,land:Infinity,end:Infinity,contains:()=>false},
    rampClosure:reverseRampClosure,
    at(s,d=0) {
      const p=at(worldStation(s),-d);
      return {...p,h:p.h+Math.PI,k:-p.k};
    },
    halfAt(s) { return halfAt(worldStation(s)); },
    edge(s,side) {
      if (side===reverseRampClosure.side && s>=reverseRampClosure.start && s<=reverseRampClosure.end) {
        return side*halfAt(worldStation(s));
      }
      return -edge(worldStation(s),-side);
    },
    barrier(s,side) { return barrier(worldStation(s),-side); },
    wallHeight(s,side) { return wallHeight(worldStation(s),-side); },
    gravelWidth(s,side) { return gravelWidth(worldStation(s),-side); },
    isGravel(s,d) { return isGravel(worldStation(s),-d); },
    surfaceHeight(s,d) { return at(worldStation(s),-d).y; },
    solidsNear(s,range) { return solidsNear(worldStation(s),range); },
    carPose(s,d,slip,altitude) { return carPose(worldStation(s),-d,slip+Math.PI,altitude); },
    contact(s,d,slip,altitude) {
      const hit=contact(worldStation(s),-d,slip+Math.PI,altitude);
      if (hit && hit.object.side) hit.object={...hit.object,side:-hit.object.side};
      return hit;
    }
  };
})();
