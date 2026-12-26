import { explore } from './explore.js';
import { careless } from './careless.js';
import { badNetwork } from './bad-network.js';
import { careful, heavy, impatient, kid } from './personalities.js';

export const PERSONAS = [
  { id: 'newcomer', name: 'First-time visitor', about: 'Looks around on a laptop and tries every button.', act: explore },
  { id: 'phone', name: 'Phone user', about: 'Does the same on a small touch screen.', viewport: { width: 390, height: 844 }, mobile: true, act: explore },
  { id: 'careless', name: 'Careless user', about: 'Submits empty forms, types nonsense and double-clicks.', act: careless },
  { id: 'bad-network', name: 'Bad connection', about: 'Gets slow, failed and empty data.', act: badNetwork },
  { id: 'kid', name: 'Kid', about: 'Taps around at random, very fast, and does not read anything.', viewport: { width: 820, height: 1180 }, mobile: true, act: kid },
  { id: 'impatient', name: 'Impatient adult', about: 'Does not wait: presses again, reloads and goes back before things have loaded.', act: impatient },
  { id: 'careful', name: 'Careful user', about: 'Fills in everything properly, then refreshes to check that it was really saved.', act: careful },
  { id: 'heavy', name: 'Heavy user', about: 'Adds a lot of things, one after another, and checks that they are all there.', act: heavy },
];
