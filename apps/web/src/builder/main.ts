/// <reference types="vite/client" />
// The builder as the server's page runs it. The part of the address after # says which
// workspace and template are open.
import App from '@mail/builder/App.svelte';
import '@mail/builder/app.css';
import { mount } from 'svelte';
import { webHost } from './host.ts';

mount(App, { target: document.getElementById('app')!, props: { host: webHost } });
