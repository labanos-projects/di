import './styles.css';
import 'virtual:di-site.css';
import './app.css';
import { startNative } from './native.js';

// The website's code reads the saved login as soon as it loads, so native storage has to be put back
// first. Never let that hold up the start for more than 2 seconds.
await Promise.race([startNative().catch(() => {}), new Promise((r) => setTimeout(r, 2000))]);
await import('virtual:di-site.jsx');
