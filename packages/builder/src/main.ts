/// <reference types="vite/client" />
import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';
import { commandLine } from './command-line.ts';

mount(App, { target: document.getElementById('app')!, props: { host: commandLine } });
