import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { App } from './App.js';
import { Crash } from './components/Crash.js';
import { restoreFullscreen } from './lib/fullscreen.js';
import { panelAddress } from './lib/panel.js';
import { webApp } from './lib/telegram.js';

// Telegram passes launch data in the address hash, which the router also uses.
// telegram-web-app.js has read it by now, so the router can start clean.
// The buttons of the bot open the app at the chat or at one section.
const asked = new URLSearchParams(window.location.search);
const first = asked.get('bolim') === 'chat' ? '#/chat' : `#${panelAddress(window.location.search) ?? '/'}`;
if (window.location.hash.startsWith('#tgWebApp')) window.history.replaceState(null, '', first);
webApp()?.ready();
webApp()?.expand();
restoreFullscreen();

const root = document.getElementById('root');
if (root)
  createRoot(root).render(
    <StrictMode>
      <Crash>
        <HashRouter>
          <App />
        </HashRouter>
      </Crash>
    </StrictMode>,
  );
