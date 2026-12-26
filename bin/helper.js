#!/usr/bin/env node
import { PORT, startHelper } from '../src/helper.js';
try {
  await startHelper({ log: console.log });
  console.log('First User is ready. Open a page in your browser and press the First User button.\nKeep this window open; press Ctrl+C to stop.');
} catch (e) {
  console.error(e.code === 'EADDRINUSE' ? `First User is already running, or something else is using port ${PORT}.` : e.message);
  process.exit(1);
}
