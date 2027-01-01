import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { App } from './App.js';
import { Crash } from './components/Crash.js';
import { restoreFullscreen } from './lib/fullscreen.js';
import { webApp } from './lib/telegram.js';

// Telegram passes launch data in the address hash, which the router also uses.
// telegram-web-app.js has read it by now, so the router can start clean.
// The bot's chat button opens the app at the chat.
const first = new URLSearchParams(window.location.search).get('bolim') === 'chat' ? '#/chat' : '#/';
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
