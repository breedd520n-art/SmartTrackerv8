import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import AdSenseLoader from './components/AdSenseLoader';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AdSenseLoader />
    <App />
  </StrictMode>,
);
