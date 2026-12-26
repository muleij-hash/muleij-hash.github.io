// Port of main.c from Raceway_TurnIn: same ten states, same timings, same LCD text.
export const S = { WELCOME: 1, RACE_READY: 2, RED: 3, YELLOW: 4, GREEN: 5, RACING: 6, RESULT: 7, FALSE_START: 8, GAME_OVER: 9, NO_FINISH: 10 };

const LIGHT_MS = 1000, FALSE_START_MS = 2000, NO_FINISH_MS = 10000, LAST_RESULT_MS = 3000;
const NUM_RACES = 3, BEEP_MS = 200, GO_BEEP_MS = 500, NO_BEST = 0xffff;

// What the page's button says in each state
const LABEL = { [S.WELCOME]: 'Start', [S.RACE_READY]: 'Start countdown', [S.RED]: 'Wait for green', [S.YELLOW]: 'Wait for green', [S.GREEN]: 'Release the car', [S.RACING]: 'Racing', [S.RESULT]: 'Next race', [S.FALSE_START]: 'False start', [S.GAME_OVER]: 'Play again', [S.NO_FINISH]: 'No finish' };
export const label = game => game.state === S.RESULT && game.race === NUM_RACES ? 'Best time' : LABEL[game.state];
// RF4 toggles every 200 us: 2.5 kHz
export function beep(audio, ms) { if (!audio) return; const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime; o.type = 'square'; o.frequency.value = 2500; g.gain.value = 0.03; o.connect(g).connect(audio.destination); o.start(t); o.stop(t + ms / 1000); }

export function timeLine(label, ms) {
  if (ms === NO_BEST) return label + ' -.--S';
  const h = Math.min(9999, Math.floor((ms + 5) / 10));
  return label + (h / 100).toFixed(2).padStart(5) + 'S';
}

export class Raceway {
  state = S.WELCOME; entry = true; start = 0; green = 0; raceMs = 0; best = NO_BEST; race = 1;
  lcd = ['', '', '', '']; light = null; gateOpen = false; armed = false;
  #pressed = false; #crossed = null;

  constructor(onBeep = () => {}) { this.beep = onBeep; }
  press() { this.#pressed = true; }
  // The interrupt stamps the time itself, and only the first edge counts.
  beamBreak(now) { if (this.armed) { this.#crossed = now; this.armed = false; } }

  #take() { const p = this.#pressed; this.#pressed = false; return p; }
  #go(s) { this.state = s; this.entry = true; }
  #lines(a, b, c, d) { [a, b, c, d].forEach((t, i) => { if (t !== undefined) this.lcd[i] = t; }); }
  #reset() { this.light = null; this.gateOpen = false; this.armed = false; }

  tick(now) {
    const first = this.entry, since = now - this.start;
    this.entry = false;
    switch (this.state) {
      case S.WELCOME:
        if (first) { this.#reset(); this.#lines('    RAMP RACEWAY', '', '    JOSHUA MULEI', '       EGR227'); this.race = 1; this.best = NO_BEST; this.#take(); }
        if (this.#take()) this.#go(S.RACE_READY);
        break;
      case S.RACE_READY:
        if (first) { this.#reset(); this.#lines(`RACE #: ${this.race}`, '', 'Press Button to', 'Start Countdown'); this.#take(); }
        if (this.#take()) this.#go(S.RED);
        break;
      case S.RED:
        if (first) { this.#lines(undefined, '', 'Get ready...', ''); this.light = 'red'; this.beep(BEEP_MS); this.#take(); this.start = now; break; }
        if (this.#take()) this.#go(S.FALSE_START);
        else if (since >= LIGHT_MS) this.#go(S.YELLOW);
        break;
      case S.YELLOW:
        if (first) { this.light = 'yellow'; this.beep(BEEP_MS); this.start = now; break; }
        if (this.#take()) this.#go(S.FALSE_START);
        else if (since >= LIGHT_MS) this.#go(S.GREEN);
        break;
      case S.GREEN:
        if (first) { this.light = 'green'; this.green = now; this.beep(GO_BEEP_MS); this.#lines(undefined, undefined, 'GO! Press Button to', 'Release the Car'); }
        if (this.#take()) { this.#crossed = null; this.armed = true; this.gateOpen = true; this.#go(S.RACING); }
        else if (now - this.green >= NO_FINISH_MS) this.#go(S.NO_FINISH);
        break;
      case S.RACING:
        if (first) this.#lines(undefined, undefined, 'RACING...', '');
        if (this.#crossed !== null) { this.raceMs = this.#crossed - this.green; this.#go(S.RESULT); }
        else if (now - this.green >= NO_FINISH_MS) this.#go(S.NO_FINISH);
        break;
      case S.RESULT:
        if (first) {
          this.#reset(); this.beep(BEEP_MS); this.best = Math.min(this.best, this.raceMs);
          this.#lines(`RACE #: ${this.race}`, this.race < NUM_RACES ? 'Push for next race' : '', timeLine('RACE TIME ', this.raceMs), timeLine('BEST TIME ', this.best));
          this.#take(); this.start = now; break;
        }
        if (this.race >= NUM_RACES) { if (since >= LAST_RESULT_MS) this.#go(S.GAME_OVER); }
        else if (this.#take()) { this.race++; this.#go(S.RACE_READY); }
        break;
      case S.FALSE_START:
        if (first) { this.light = null; this.beep(800); this.#lines(undefined, undefined, '    FALSE START!', ''); this.start = now; break; }
        if (since >= FALSE_START_MS) this.#go(S.RACE_READY);
        break;
      case S.GAME_OVER:
        if (first) { this.light = null; this.#lines('     GAME OVER', timeLine('BEST TIME ', this.best), 'Press Button to', 'Play Again'); this.#take(); }
        if (this.#take()) { this.race = 1; this.best = NO_BEST; this.#go(S.RACE_READY); }
        break;
      case S.NO_FINISH:
        if (first) { this.#reset(); this.beep(800); this.#lines(undefined, undefined, 'NO FINISH IN 10 S', 'Race will restart'); this.start = now; break; }
        if (since >= FALSE_START_MS) this.#go(S.RACE_READY);
        break;
    }
  }
}
