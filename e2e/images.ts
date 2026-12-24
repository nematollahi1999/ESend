// The emails name pictures on a CDN. Tests draw a placeholder instead, so they need no network.
import type { Page } from '@playwright/test';

const PLACEHOLDER = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#cbd5e0"/></svg>';

export const stubImages = (page: Page) =>
  page.route('https://cdn.portino.app/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: PLACEHOLDER }));
