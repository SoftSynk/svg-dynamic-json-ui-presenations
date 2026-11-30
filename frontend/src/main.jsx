// @ts-check
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { initialExample } from './catalog.js';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Studio root element is missing');

const example = await initialExample(window.location.search);
createRoot(root).render(
  <StrictMode>
    <App example={example} />
  </StrictMode>,
);
