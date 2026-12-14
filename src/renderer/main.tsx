import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';
import './lib/nonce.ts';
import { followColorScheme } from './lib/theme.ts';
import './styles.css';

const container = document.getElementById('root');

if (container === null) {
  throw new Error('화면을 그릴 요소가 없습니다');
}

followColorScheme();

const root = createRoot(container);

root.render(
  <StrictMode>
    <App />
  </StrictMode>,
);
