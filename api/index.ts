import { buildApp } from '../server/index.js';

const app = buildApp();

export default { fetch: (request: Request) => app.fetch(request) };
