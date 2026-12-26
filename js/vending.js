// The vending machine's nine states, from the hand-drawn diagram and the final report (EGR 224, December 2026).
// LCD wording comes from the project brief. Its menu line is 17 characters and the display has 16, so one space is dropped. The report does not quote the insufficient-funds message, so its wording here is a stand-in.
export const STATES = ['start', 'del1', 'menu', 'select', 'pop', 'candy', 'fail', 'del2', 'dispense'];
export const PRICE = { pop: 25, candy: 50 };
// Their Seg_Decoder's outputs for 0 to 9, read off its simulation waveform: segments a to g, 0 is lit
export const SEG = ['0000001', '1001111', '0010010', '0000110', '1001100', '0100100', '0100000', '0001111', '0000000', '0000100'];
const DEL1_MS = 5000, DEL2_MS = 2500;
const LCD = { start: ['EGR224', 'Vending Machine'], del1: ['EGR224', 'Vending Machine'], menu: ['INSERT MONEY', '25c POP50c CANDY'], select: ['INSERT MONEY', '25c POP50c CANDY'],
  pop: ['You selected', 'POP'], candy: ['You selected', 'CANDY'], fail: ['Insufficient', 'funds'], del2: ['Insufficient', 'funds'] };

// free: the Line page's additions. A choice can be changed before buying, a sale says "Vending..." and starts over by itself. still: no moving dots or lights
export const AGAIN_MS = 10000;
export class Vending {
  constructor({ free = false, still = () => false } = {}) { this.free = free; this.still = still; this.reset(); }
  reset() { Object.assign(this, { state: 'start', digits: [0, 0], sw: null, since: null, change: null, trail: [], bought: null, confirmed: false, spent: 0, last: null }); }
  get money() { return this.digits[0] * 10 + this.digits[1]; }
  get lcd() { return this.free && this.state === 'dispense' ? ['VENDING' + '.'.repeat(this.still() ? 3 : Math.floor(this.spent / 450) % 4), this.bought.toUpperCase()] : this.state === 'dispense' ? ['You selected', this.bought.toUpperCase()] : LCD[this.state]; }
  get servo() { return this.state === 'dispense' ? 90 : 0; }
  get leds() { return this.state === 'dispense'; }
  get lit() { return !this.leds ? 0 : this.free && !this.still() ? Math.min(16, 1 + Math.floor(this.spent / 90)) : 16; }
  get left() { return this.free && this.leds ? Math.max(0, 1 - this.spent / AGAIN_MS) : 0; }      // of the time until it starts over
  get ready() { return this.state in PRICE && this.money >= PRICE[this.state]; }
  key(d) { if (this.free && this.leds) this.reset(); this.digits = [this.digits[1], d]; }                   // only the last two presses count
  toggle(item) { if (this.free && ['fail', 'del2', 'dispense'].includes(this.state)) return; this.sw = this.sw === item ? null : item; }      // SW1 pop, SW2 candy
  confirm() { this.confirmed = true; }                            // BTNU
  #go(state, now) { this.trail.push([this.state, state]); this.state = state; this.since = now; }
  tick(now) {
    this.since ??= now; this.spent += this.state === 'dispense' ? Math.min(200, now - (this.last ?? now)) : 0; this.last = now;     // the count stands still while nobody ticks it
    const waited = now - this.since, pressed = this.confirmed;
    this.confirmed = false;
    switch (this.state) {
      case 'start': this.#go('del1', now); break;
      case 'del1': if (waited >= DEL1_MS) this.#go('menu', now); break;
      case 'menu': this.#go('select', now); break;
      case 'select': if (this.sw) this.#go(this.sw, now); break;
      case 'pop': case 'candy':
        if (this.free && this.sw !== this.state) { this.#go('select', now); if (this.sw) this.#go(this.sw, now); break; }
        if (pressed) {
          if (this.money < PRICE[this.state]) this.#go('fail', now);
          else { this.change = this.money - PRICE[this.state]; this.bought = this.state; this.#go('dispense', now); }
        }
        break;                                                     // as drawn, there is no way back once a product is picked
      case 'fail': this.#go('del2', now); break;
      case 'del2': if (waited >= DEL2_MS) { if (this.free) this.sw = null; this.#go('menu', now); } break;
      case 'dispense': if (this.free && this.spent >= AGAIN_MS) { this.reset(); this.last = now; } break;
    }
  }
}
