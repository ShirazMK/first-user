import { explore } from './explore.js';

export const PERSONAS = [
  { id: 'newcomer', name: 'First-time visitor', about: 'Looks around on a laptop and tries every button.', act: explore },
  { id: 'phone', name: 'Phone user', about: 'Does the same on a small touch screen.', viewport: { width: 390, height: 844 }, mobile: true, act: explore },
];
