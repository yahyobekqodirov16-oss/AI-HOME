import '@telegram-apps/telegram-ui/dist/styles.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { App } from './App.js';
import { Crash } from './components/Crash.js';
import { webApp } from './lib/telegram.js';

// Telegram passes launch data in the address hash, which the router also uses.
// telegram-web-app.js has read it by now, so the router can start clean.
if (window.location.hash.startsWith('#tgWebApp')) window.history.replaceState(null, '', '#/');
webApp()?.ready();
webApp()?.expand();
// The app has no header of its own, so Telegram's takes the page colour.
webApp()?.setHeaderColor?.('secondary_bg_color');
webApp()?.setBackgroundColor?.('secondary_bg_color');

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
