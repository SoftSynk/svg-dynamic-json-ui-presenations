// @ts-check
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { initialExample } from './catalog.js';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Studio root element is missing');

const search = window.location.search;
const example = await initialExample(new URLSearchParams(search).get('mode') === 'html' ? '' : search);
createRoot(root).render(
  <StrictMode>
    <App example={example} />
  </StrictMode>,
);
