/**
 * Local development / self-hosted entry point.
 *
 * On Vercel the same app is deployed as serverless functions (see ../api and
 * ../vercel.json); this file only binds a port for local runs.
 */
import app from './app.js';
import { DEFAULT_MODEL, getApiKey } from './ai.js';
import { cacheEnabled, cachedUserCount } from './ai-cache.js';

const PORT = Number(process.env.PORT || 8000);

function log(...args) {
  console.log(`[${new Date().toISOString()}]`, ...args);
}

app.listen(PORT, () => {
  log(`server ready → http://localhost:${PORT}`);
  log(`ai: model=${DEFAULT_MODEL} key=${getApiKey() ? 'configured' : 'missing'}`);
  log(`ai cache: ${cacheEnabled() ? `on (${cachedUserCount()} users)` : 'OFF — every request will call Gemini'}`);
});
