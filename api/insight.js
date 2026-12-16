/**
 * Vercel serverless entry for POST /api/insight.
 *
 * Vercel maps api/<name>.js to /api/<name>, so the incoming path already
 * matches the Express route and no rewrite is needed. The whole app is reused
 * as the handler.
 */
import app from '../server/app.js';

export default app;
