import { explore } from './explore.js';
import { careless } from './careless.js';
import { badNetwork } from './bad-network.js';

export const PERSONAS = [
  { id: 'newcomer', name: 'First-time visitor', about: 'Looks around on a laptop and tries every button.', act: explore },
  { id: 'phone', name: 'Phone user', about: 'Does the same on a small touch screen.', viewport: { width: 390, height: 844 }, mobile: true, act: explore },
  { id: 'careless', name: 'Careless user', about: 'Submits empty forms, types nonsense and double-clicks.', act: careless },
  { id: 'bad-network', name: 'Bad connection', about: 'Gets slow, failed and empty data.', act: badNetwork },
];
