import { serve } from '@hono/node-server';
import { buildApp } from '../server/index.js';

const port = Number(process.env.PORT ?? 3001);
serve({ fetch: buildApp().fetch, port }, () => console.log(`API: http://localhost:${port}/api/health`));
