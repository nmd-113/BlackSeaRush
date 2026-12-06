(() => {
  const playlist = BSR.musicFiles = [
    'assets/music/01-breakwater.mp3',
    'assets/music/02-container-current.mp3',
    'assets/music/03-bluff-road.mp3',
    'assets/music/04-terminal-velocity.mp3',
    'assets/music/05-where-the-road-turns.mp3'
  ];
  const VOLUME=.52, DUCKED_VOLUME=.40;

  class Music {
    constructor(enabled) {
      this.enabled=enabled;
      this.started=false;
      this.index=0;
      this.failures=0;
      this.audio=new Audio();
      this.audio.preload='none';
      this.audio.volume=VOLUME;
      this.audio.addEventListener('ended',()=>{
        this.failures=0;
        this.next();
      });
      this.audio.addEventListener('error',()=>{
        if (this.started && this.enabled && ++this.failures<playlist.length) this.next();
      });
    }
    interact() {
      if (!this.enabled || (this.started && this.failures<playlist.length && !this.audio.paused)) return;
      this.started=true;
      if (!this.audio.getAttribute('src') || this.failures>=playlist.length) {
        this.failures=0;
        this.audio.src=playlist[this.index];
      }
      this.play();
    }
    play() {
      const request=this.audio.play();
      if (request?.catch) request.catch(()=>{});
    }
    next() {
      this.index=(this.index+1)%playlist.length;
      this.audio.src=playlist[this.index];
      if (this.enabled && !document.hidden) this.play();
    }
    setEnabled(enabled) {
      this.enabled=enabled;
      if (enabled) this.interact();
      else this.audio.pause();
    }
    suspend() { this.audio.pause(); }
    resume() {
      if (this.enabled && this.started && this.failures<playlist.length) this.play();
    }
    duck(critical,delta=1/60) {
      const target=critical ? DUCKED_VOLUME : VOLUME;
      this.audio.volume += (target-this.audio.volume)*(1-Math.exp(-11*delta));
    }
  }
  BSR.Music=Music;
})();
