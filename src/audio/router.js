export function createAudioRouter(synth) {
  return {
    handleEvents(events, state) {
      for (const event of events) {
        if (event.type === 'catch') synth.catchPluck(state.chain);
        else if (event.type === 'release') synth.releaseSnap();
        else if (event.type === 'snap') synth.snapBell();
        else if (event.type === 'kick') synth.kickScuff();
        else if (event.type === 'ricochet') synth.ricochetChirp();
        else if (event.type === 'crack') synth.chalkCrack();
        else if (event.type === 'break') synth.chalkBreak();
        else if (event.type === 'overcharge') synth.overcharge();
        else if (event.type === 'strike') synth.thunder();
        else if (event.type === 'splash') synth.splash();
        else if (event.type === 'zone') synth.zoneGong();
      }
    },
    update(state, paused) {
      synth.update(state, paused);
    },
    stopSustained() {
      synth.stopSustained();
    },
  };
}
