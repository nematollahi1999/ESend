import { buildApp, resetDatabase, startApp } from './harness.ts';

export default async function setup() {
  buildApp();
  await resetDatabase();
  const app = await startApp();
  return app.stop;
}
