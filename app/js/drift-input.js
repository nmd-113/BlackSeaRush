(() => {
  const FIRST_TAP = 160, BETWEEN_PRESSES = 250, SECOND_HOLD = 140;

  // Steering is handled by the device adapter. This tracks only deliberate edges.
  class DriftInput {
    constructor() { this.reset(); }
    reset() {
      this.held = null;
      this.armed = null;
    }
    press(source,direction,now) {
      if (this.held?.source===source && this.held.direction===direction) return;
      const second = !this.held && this.armed?.source===source &&
        this.armed.direction===direction && now-this.armed.released<=BETWEEN_PRESSES;
      this.held={source,direction,started:now,second,consumed:false};
      this.armed=null;
    }
    release(source,direction,now) {
      const held=this.held;
      if (!held || held.source!==source || held.direction!==direction) return;
      this.held=null;
      if (!held.second && now-held.started<=FIRST_TAP) {
        this.armed={source,direction,released:now};
      }
    }
    cancel(source) {
      if (!source || this.held?.source===source) this.held=null;
      if (!source || this.armed?.source===source) this.armed=null;
    }
    advance(now,eligible) {
      const held=this.held;
      if (!held?.second || held.consumed || now-held.started<SECOND_HOLD) return 0;
      held.consumed=true;
      return eligible ? held.direction : 0;
    }
  }
  BSR.DriftInput=DriftInput;
})();
