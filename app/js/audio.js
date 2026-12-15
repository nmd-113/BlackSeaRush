(() => {
  const { clamp, TOP_SPEED } = BSR;
  const GEAR_LIMITS = [.21,.38,.55,.71,.85,1.02];
  const smooth = (param,value,now,seconds) => {
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value,now,seconds);
  };
  function disconnectOnEnd(source,...nodes) {
    source.onended=()=>{
      source.disconnect();
      for (const node of nodes) node.disconnect();
    };
  }
  class Sound {
    constructor(enabled = true) {
      this.enabled = enabled;
      this.impactSerials = new Uint32Array(11);
      this.crashCounts = new Uint32Array(11);
      this.racing = false;
      this.menuNotes = 0;
    }
    setEnabled(enabled) {
      this.enabled = enabled;
      if (this.output) this.output.gain.value = Number(enabled);
      if (!enabled) this.mute();
    }
    reset() {
      this.lastBoost = false;
      this.lastLanding = 0;
      this.variation=0;
      this.impactSerials.fill(0);
      this.crashCounts.fill(0);
      if (this.voices) for (const voice of this.voices) {
        voice.gear = null;
        voice.shiftUntil = 0;
        voice.car = null;
      }
    }
    oscillator(type) {
      const oscillator = this.context.createOscillator();
      if (typeof type === 'string') oscillator.type = type;
      else oscillator.setPeriodicWave(type);
      return oscillator;
    }
    voice(wave,rival) {
      const ac = this.context;
      const motor = this.oscillator(wave);
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 350;
      const volume = ac.createGain();
      volume.gain.value = 0;
      const pan = rival && ac.createStereoPanner ? ac.createStereoPanner() : null;
      motor.connect(filter);
      filter.connect(volume);
      if (pan) {
        volume.connect(pan);
        pan.connect(this.master);
      } else volume.connect(this.master);
      motor.start();
      return { motor,filter,volume,pan,gear:null,shiftUntil:0 };
    }
    noiseTone(type,frequency,q) {
      const ac = this.context;
      const filter = ac.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = ac.createGain();
      gain.gain.value = 0;
      this.noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      return { filter,gain };
    }
    createGraph(Context) {
      const ac = this.context = new Context();
      this.output = ac.createGain();
      this.output.connect(ac.destination);
      this.master = ac.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.output);
      const harmonic = new Float32Array([0,.66,.29,.45,.24,.14,.12,.08,.07,.07,.035]);
      const motorWave = ac.createPeriodicWave(new Float32Array(harmonic.length),harmonic);
      this.voices = Array.from({length:4},(_,i)=>this.voice(motorWave,i!==0));
      const buffer = this.noiseBuffer = ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1;
      this.noise = ac.createBufferSource();
      this.noise.buffer = buffer;
      this.noise.loop = true;
      this.tire = this.noiseTone('bandpass',1190,1.05);
      this.wind = this.noiseTone('lowpass',720,.54);
      this.boost = this.noiseTone('bandpass',380,.78);
      this.rain = this.noiseTone('bandpass',2140,.58);
      this.rainRoad = this.noiseTone('lowpass',1180,.46);
      this.noise.start();
      const makeWave=levels=>ac.createPeriodicWave(new Float32Array(levels.length),new Float32Array(levels));
      this.motors={
        race:motorWave,
        car:makeWave([0,.86,.27,.15,.07,.07]),
        heavy:makeWave([0,.62,.48,.37,.09,.19,.12]),
        bike:makeWave([0,.37,.74,.57,.30,.15,.23])
      };
      this.ambience=this.noiseTone('bandpass',188,.56);
      this.reset();
    }
    openGraph() {
      if (this.context) return this.context;
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return null;
      try {
        this.createGraph(Context);
        this.menuNotes = 0;
        return this.context;
      } catch (_) {
        if (this.context) this.context.close().catch(() => {});
        this.context = null;
        return null;
      }
    }
    wake(race) {
      if (!this.enabled) return;
      try {
        const ac = this.openGraph();
        if (!ac) return;
        this.racing = true;
        this.lastBoost = race.player.boost > 0;
        this.lastLanding = race.player.landing;
        for (const [i, car] of race.cars.entries()) {
          this.impactSerials[i] = car.impactSerial || 0;
          this.crashCounts[i] = car.crashes || 0;
        }
        ac.resume().catch(() => {});
        smooth(this.master.gain,.54,ac.currentTime,.028);
      } catch (_) {
        if (this.context) this.context.close().catch(() => {});
        this.context = null;
        this.racing = false;
      }
    }
    mute() {
      this.racing = false;
      const ac = this.context;
      if (!ac || ac.state === 'closed') return;
      this.master.gain.cancelScheduledValues(ac.currentTime);
      this.master.gain.setValueAtTime(0,ac.currentTime);
      for (const voice of this.voices) voice.volume.gain.setValueAtTime(0,ac.currentTime);
      ac.suspend().catch(() => {});
    }
    cue(frequency,length = .13) {
      const ac = this.context;
      if (!this.enabled || !this.racing || !ac || ac.state === 'closed') return;
      const oscillator = this.oscillator('sine'), gain = ac.createGain(), now = ac.currentTime;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.14,now);
      gain.gain.exponentialRampToValueAtTime(.001,now+length);
      oscillator.connect(gain).connect(this.master);
      disconnectOnEnd(oscillator,gain);
      oscillator.start();
      oscillator.stop(now+length+.01);
    }
    menuCue(frequency,length=.085) {
      if (!this.enabled) return;
      try {
        const ac=this.openGraph();
        if(!ac)return;
        ac.resume().catch(()=>{});
        const now=ac.currentTime, note=this.oscillator('triangle'), level=ac.createGain();
        note.frequency.value=frequency;
        level.gain.setValueAtTime(.001,now);
        level.gain.linearRampToValueAtTime(.045,now+.012);
        level.gain.exponentialRampToValueAtTime(.001,now+length);
        note.connect(level).connect(this.output);
        note.start(now);
        note.stop(now+length+.02);
        this.menuNotes++;
        note.onended=()=>{
          note.disconnect();
          level.disconnect();
          if (this.context!==ac) return;
          this.menuNotes--;
          if (!this.racing && !this.menuNotes) ac.suspend().catch(()=>{});
        };
      } catch (_) {}
    }
    transient(now,from,to,level,duration,noiseAmount) {
      const ac = this.context;
      const oscillator = this.oscillator('sine'), gain = ac.createGain();
      oscillator.frequency.setValueAtTime(from,now);
      oscillator.frequency.exponentialRampToValueAtTime(to,now+duration*.78);
      gain.gain.setValueAtTime(level,now);
      gain.gain.exponentialRampToValueAtTime(.001,now+duration);
      oscillator.connect(gain).connect(this.master);
      disconnectOnEnd(oscillator,gain);
      oscillator.start(now);
      oscillator.stop(now+duration+.01);
      if (!noiseAmount) return;
      const noise = ac.createBufferSource(), tone = ac.createBiquadFilter(), tail = ac.createGain();
      noise.buffer = this.noiseBuffer;
      tone.type = 'lowpass';
      tone.frequency.setValueAtTime(from>100?2100:420,now);
      tone.frequency.exponentialRampToValueAtTime(95,now+duration);
      tail.gain.setValueAtTime(noiseAmount,now);
      tail.gain.exponentialRampToValueAtTime(.001,now+duration);
      noise.connect(tone).connect(tail).connect(this.master);
      disconnectOnEnd(noise,tone,tail);
      noise.start(now,Math.random()*.85);
      noise.stop(now+duration+.01);
    }
    impactSound(now,strength,crash) {
      const tune=[.93,1.04,.98,1.10,1.00][this.variation++%5];
      if (!crash) {
        this.transient(now,143*tune,65*tune,strength*.135,.15,strength*.25);
        return;
      }
      this.transient(now,92*tune,32*tune,strength*.31,.37,strength*.34);
      const ac=this.context, noise=ac.createBufferSource(), tone=ac.createBiquadFilter(), tail=ac.createGain();
      const level=strength*.26;
      noise.buffer=this.noiseBuffer;
      tone.type='bandpass';
      tone.Q.value=1.3;
      tone.frequency.setValueAtTime(2760,now);
      tone.frequency.exponentialRampToValueAtTime(370,now+.30);
      tail.gain.setValueAtTime(level,now);
      tail.gain.exponentialRampToValueAtTime(level*.25,now+.038);
      tail.gain.linearRampToValueAtTime(level*.58,now+.054);
      tail.gain.exponentialRampToValueAtTime(.001,now+.31);
      noise.connect(tone).connect(tail).connect(this.master);
      disconnectOnEnd(noise,tone,tail);
      noise.start(now,Math.random()*.85);
      noise.stop(now+.32);
    }
    impacts(car,race,now) {
      let strength=0, crash=false;
      for (let i=0;i<this.impactSerials.length;i++) {
        const other=i===0?car:race?.cars[i];
        if (!other) continue;
        const serial=other.impactSerial||0, crashes=other.crashes||0;
        const hard=crashes>this.crashCounts[i];
        if (serial===this.impactSerials[i] && !hard) continue;
        this.impactSerials[i]=serial;
        this.crashCounts[i]=crashes;
        const distance=Math.hypot(other.s-car.s,(other.d-car.d)*1.3);
        const proximity=i===0?1:.60*clamp(1-distance/64,0,1)**2;
        const level=clamp(other.impact||0,.20,1)*proximity;
        // A two-car collision can signal from both cars in the same frame.
        if (level*(hard?1.8:1)>strength*(crash?1.8:1)) {
          strength=level;
          crash=hard;
        }
      }
      if (strength>.025) this.impactSound(now,strength,crash);
    }
    engine(voice,car,now,level,detune) {
      const heavy=car.kind==='bus'||car.kind==='truck';
      const topSpeed=car.traffic ? car.cruise*(heavy?1.16:1.28) : TOP_SPEED*(car.model?.topSpeed ?? 1);
      const roadSpeed=car.speed/topSpeed;
      const lastGear=GEAR_LIMITS.length-1;
      const old = voice.gear;
      if (old===null) {
        const gear=GEAR_LIMITS.findIndex(limit=>roadSpeed<=limit);
        voice.gear=gear<0 ? lastGear : gear;
      } else {
        while (voice.gear<lastGear && roadSpeed>GEAR_LIMITS[voice.gear]) voice.gear++;
        while (voice.gear>0 && roadSpeed<GEAR_LIMITS[voice.gear-1]-.035) voice.gear--;
        if (voice.gear!==old) voice.shiftUntil=now+.14;
      }
      const lower = voice.gear ? GEAR_LIMITS[voice.gear-1]-.035 : 0;
      const fraction = clamp((roadSpeed-lower)/(GEAR_LIMITS[voice.gear]-lower),0,1.13);
      const thrust = clamp(car.boostThrust ?? 0,0,1.3);
      const shifted = now < voice.shiftUntil;
      // The oscillation is combustion pulse rate. The audible note falls after each upshift.
      const frequency=(voice.gear ? 84 : 30)+fraction*(voice.gear ? 83 : 137)+
        thrust*9+(car.airborne && car.throttle ? 8 : 0);
      const signature=car.kind==='motorcycle'?2.15:heavy?.49:car.traffic?.83:1;
      const load=clamp(car.traffic ? .42 : car.engineLoad,0,1);
      smooth(voice.motor.frequency,frequency*signature*detune,now,shifted?.024:.065);
      smooth(voice.filter.frequency,205+frequency*signature*3.1+load*590+thrust*145,now,.065);
      smooth(voice.volume.gain,level*(.43+.57*load)*(shifted?.60:1),now,.040);
    }
    update(car,race) {
      const ac = this.context;
      if (!this.enabled || !ac || ac.state !== 'running') return;
      const now = ac.currentTime, boosted = car.boost > 0;
      const speed = car.speed;
      const thrust = car.boostThrust ?? (boosted ? 1 : 0);
      this.engine(this.voices[0],car,now,.212,1);
      const wet=race.event.weather==='storm';
      const course=race.course, origin=course.at(car.s,car.d);
      const sin=Math.sin(origin.h+car.slip*.35), cos=Math.cos(origin.h+car.slip*.35);
      const nearest=[];
      let nearbySpray=0;
      const {cars,traffic}=race;
      for(let i=0;i<cars.length+traffic.length;i++){
        const other=i<cars.length?cars[i]:traffic[i-cars.length];
        const gap=course.stationGap?.(other.s,car.s) ?? other.s-car.s;
        if(other===car||other.done||other.eliminated||Math.abs(gap)>100)continue;
        const q=course.at(other.s,other.d), x=q.x-origin.x,z=q.z-origin.z;
        const across=x*cos-z*sin, ahead=x*sin+z*cos, distance=Math.hypot(x,z);
        const proximity=clamp(1-distance/(other.traffic?92:72),0,1);
        const heavy=other.kind==='bus'||other.kind==='truck';
        const level=proximity**2*(heavy?.11:other.traffic?.084:.071);
        if (level>.003) nearest.push({other,ahead,across,level,score:level+(this.voices.some(voice=>voice.car===other)?.006:0)});
        if (wet && ahead>0 && ahead<26 && Math.abs(across)<7) {
          nearbySpray=Math.max(nearbySpray,clamp(1-ahead/26,0,1)*clamp(other.speed/52,0,1)*(1-Math.abs(across)/7));
        }
      }
      nearest.sort((a,b)=>b.score-a.score);
      nearest.length=Math.min(nearest.length,this.voices.length-1);
      const incoming=nearest.filter(item=>!this.voices.some((voice,i)=>i>0&&voice.car===item.other));
      for (let i=1;i<this.voices.length;i++) {
        const voice=this.voices[i];
        const audible=nearest.find(item=>item.other===voice.car)||incoming.shift();
        const other=audible?.other;
        if (!other) {
          smooth(voice.volume.gain,0,now,.08);
          voice.car=null;
          continue;
        }
        if(voice.car!==other){
          voice.car=other;
          const type=other.kind==='motorcycle'?'bike':other.kind==='truck'||other.kind==='bus'?'heavy':other.traffic?'car':'race';
          voice.motor.setPeriodicWave(this.motors[type]);
          voice.gear=null;
          voice.shiftUntil=0;
        }
        const {ahead,across,level}=audible;
        const closing=ahead/Math.max(3,Math.hypot(ahead,across))*(speed-other.speed);
        this.engine(voice,other,now,level,1.0+other.id%5*.019+clamp(closing*.002,-.14,.14));
        if (voice.pan) smooth(voice.pan.pan,clamp(across/9,-.85,.85),now,.088);
      }
      const slip = Math.abs(car.velocitySlip ?? car.slip);
      const grip = car.airborne ? 0 : clamp((slip-.053)*2.3+Number(car.slide!==0)*.09,0,1);
      smooth(this.tire.filter.frequency,865+grip*880+car.scrape*420,now,.061);
      smooth(this.tire.gain.gain,Math.max(grip*clamp(speed/42,0,1)*(wet?.25:.30),car.scrape*.21),now,.051);
      const airflow=clamp(speed/79,0,1.18), world=course.worldStation(car.s);
      const gust=race.event.weather==='overcast' ? .027*(1+.35*Math.sin(race.time*1.7)) : 0;
      smooth(this.wind.filter.frequency,208+speed*19+thrust*365*airflow,now,.12);
      smooth(this.wind.gain.gain,airflow**1.31*(.176+thrust*.083)+(car.airborne?.062:0)+gust,now,.097);
      smooth(this.rain.gain.gain,wet?.108:0,now,.12);
      smooth(this.rainRoad.gain.gain,wet ? airflow*.064+nearbySpray*.12 : 0,now,.16);
      smooth(this.rainRoad.filter.frequency,630+speed*12,now,.16);
      const waterfront=course.id==='tuzla'?.77:course.id==='mangalia'?clamp((world-1020)/260,0,1)*clamp((2690-world)/330,0,1):
        course.lapLength ? clamp((965-world)/150,0,1) : clamp((1970-world)/330,0,1);
      const port=course.curvatureAt ? 0 : clamp(1-Math.abs(world-2940)/1400,0,1);
      const swell=.77+.23*Math.sin(race.time*.78);
      smooth(this.ambience.filter.frequency,162+port*93,now,.3);
      smooth(this.ambience.gain.gain,(waterfront*.046*swell+port*.033)*(wet?.55:1)*(.97-airflow*.35),now,.3);
      smooth(this.boost.filter.frequency,385+speed*5+(car.boostPulse||0)*280,now,.090);
      smooth(this.boost.gain.gain,thrust*.205,now,boosted?.050:.13);
      if (boosted && !this.lastBoost) this.transient(now,165,car.boostClean?420:350,.16,.28,.18);
      else if (!boosted && this.lastBoost) this.transient(now,191,70,.071,.18,.16);
      if (car.landing > this.lastLanding + .08) {
        const severity = car.landImpact;
        this.transient(now,79,32,.16+.15*severity,.19+severity*.14,.16+.29*severity);
      }
      this.impacts(car,race,now);
      this.lastBoost = boosted;
      this.lastLanding = car.landing;
    }
  }
  BSR.Sound = Sound;
})();
