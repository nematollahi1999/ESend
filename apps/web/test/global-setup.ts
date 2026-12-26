import { buildApp, resetDatabase, startApp } from './harness.ts';

export default async function setup() {
  await resetDatabase();
  buildApp();
  const app = await startApp();
  return app.stop;
}
