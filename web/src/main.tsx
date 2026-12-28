import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/stage.css';
import { App } from './App';
import { WeaveProvider } from './state/store';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <WeaveProvider>
      <App />
    </WeaveProvider>
  </React.StrictMode>
);
