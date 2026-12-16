import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import CookieBanner from './components/consent/CookieBanner';
import UnderageNotice from './components/consent/UnderageNotice';
import './index.css';
import './styles/theme-light.css';
import './styles/themeColor';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <CookieBanner />
      <UnderageNotice />
    </BrowserRouter>
  </React.StrictMode>
);