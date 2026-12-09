(() => {
  const {events,clamp} = BSR;
  const carsCatalog = [
    {id:'tomis-rs',name:'Tomis RS',acceleration:1.14,topSpeed:.964,grip:1.15,drift:.95,paint:'marina-blue',
      description:'Quick off the line with extra grip and a lower top speed.',unlock:'Starter car'},
    {id:'logan-2005',name:'Balkan Bullet',acceleration:1.18,topSpeed:.98,grip:1.16,drift:.97,paint:'sunburst',
      description:'A light front-drive sedan that builds speed smoothly and stays composed through bends.',
      unlock:'Complete Constanța Waterfront',unlockChapter:'mamaia'},
    {id:'harbour-gt',name:'Harbour R',acceleration:1.23,topSpeed:1.03,grip:1.18,drift:1.04,paint:'ember',
      description:'A balanced rear drive coupe with a forgiving drift.',
      unlock:'Complete Mamaia Sun & Sand Circuit',unlockChapter:'tuzla'},
    {id:'vesper-r',name:'Vesper R',acceleration:1.29,topSpeed:1.08,grip:1.20,drift:1.14,paint:'glacier',
      description:'A high-speed coupe with the strongest acceleration and drift response.',
      unlock:'Complete Tuzla Cliff Run',unlockChapter:'mangalia'}
  ];
  const paints = [
    {id:'ember',name:'Ember',color:'#ee503e'},
    {id:'glacier',name:'Glacier',color:'#dce4ef'},
    {id:'marina-blue',name:'Marina Blue',color:'#137ab8'},
    {id:'sunburst',name:'Sunburst',color:'#efa335'},
    {id:'graphite',name:'Graphite',color:'#3c4655'}
  ];
  const chapters = [
    {id:'constanta',name:'Constanța Waterfront',distance:BSR.track.FINISH,
      events:['harbour-race','midnight-trial','reverse-sunny','reverse-storm']},
    {id:'mamaia',name:'Mamaia Sun & Sand Circuit',distance:BSR.mamaiaTrack.lapLength,
      events:['mamaia-classic','mamaia-trial','mamaia-points','mamaia-elimination']},
    {id:'tuzla',name:'Tuzla Cliff Run',distance:BSR.makeCoastCourse('tuzla').length,
      events:['tuzla-ridge','tuzla-light','tuzla-climb','tuzla-showdown']},
    {id:'mangalia',name:'Mangalia After Dark',distance:BSR.makeCoastCourse('mangalia').length,lap:true,
      events:['mangalia-brawl','mangalia-attack','mangalia-reverse','mangalia-last-car']}
  ].map(chapter=>({...chapter,events:chapter.events.map(id=>{
    const event=events.find(item=>item.id===id);
    if (!event) throw new Error('Missing race event '+id);
    return event;
  })}));

  function parse(read,key) {
    try { return JSON.parse(read(key)) || {}; } catch (_) { return {}; }
  }
  function seconds(value) {
    const time=Number(value);
    return Number.isFinite(time) && time>0 ? time : 0;
  }
  const stars = value => Number.isFinite(Number(value)) ? clamp(Math.floor(Number(value)),0,3) : 0;
  const score = value => Number.isInteger(value) && value>=0 ? value : null;
  class Career {
    constructor(read,write) {
      this.write=write;
      const campaign=parse(read,'campaign-v1');
      const quick=parse(read,'quick-race-v1');
      this.campaign={};
      this.quick={};
      this.paintChoices=parse(read,'paint-v1');
      if (typeof this.paintChoices!=='object' || Array.isArray(this.paintChoices)) this.paintChoices={};
      for (const event of events) {
        const saved=campaign[event.id];
        this.campaign[event.id]={
          stars:stars(saved?.stars ?? read('stars-'+event.id)),
          time:seconds(saved?.time ?? read('time-'+event.id))
        };
        this.quick[event.id]={stars:stars(quick[event.id]?.stars),time:seconds(quick[event.id]?.time)};
        if (event.points) {
          this.campaign[event.id].points=score(saved?.points);
          this.quick[event.id].points=score(quick[event.id]?.points);
        }
      }
    }
    record(event,mode) {
      return this[mode][event.id];
    }
    chapterStars(chapter) {
      return chapter.events.reduce((sum,event)=>sum+this.campaign[event.id].stars,0);
    }
    chapterComplete(chapter) {
      return chapter.events.length>0 && chapter.events.every(event=>this.campaign[event.id].stars>0);
    }
    chapterOpen(index) {
      return chapters.slice(0,index).every(chapter=>this.chapterComplete(chapter));
    }
    eventOpen(chapter,index) {
      return this.chapterOpen(chapters.indexOf(chapter)) &&
        chapter.events.slice(0,index).every(event=>this.campaign[event.id].stars>0);
    }
    carOpen(car,mode) {
      if(mode==='quick' || car===carsCatalog[0]) return true;
      const unlockIndex=chapters.findIndex(chapter=>chapter.id===car.unlockChapter);
      return unlockIndex>0 && this.chapterOpen(unlockIndex);
    }
    paintFor(car) {
      return paints.find(paint=>paint.id===this.paintChoices[car.id]) ?? paints.find(paint=>paint.id===car.paint);
    }
    setPaint(car,paint) {
      this.paintChoices[car.id]=paint.id;
      this.write('paint-v1',JSON.stringify(this.paintChoices));
    }
    complete(event,mode,time,earnedStars,points) {
      const before=this.record(event,mode);
      time=seconds(time);
      if (!time) return {record:false,best:before,unlocked:[]};
      const newPoints=score(points);
      const record=event.points
        ? newPoints!==null && (before.points===null || newPoints>before.points ||
          (newPoints===before.points && (!before.time || time<before.time)))
        : !before.time || (event.elimination ? time>before.time : time<before.time);
      const unlockedBefore=carsCatalog.filter(car=>this.carOpen(car,mode));
      const best={...before,stars:Math.max(before.stars,stars(earnedStars)),time:record ? time : before.time};
      if (event.points && record) best.points=newPoints;
      if (record || best.stars!==before.stars) {
        this[mode][event.id]=best;
        this.write(mode==='campaign'?'campaign-v1':'quick-race-v1',JSON.stringify(this[mode]));
      }
      const unlocked=carsCatalog.filter(car=>!unlockedBefore.includes(car) && this.carOpen(car,mode));
      return {record,best,unlocked};
    }
  }
  Object.assign(BSR,{Career,carsCatalog,paints,chapters});
})();
