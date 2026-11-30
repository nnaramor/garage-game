import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { EngineLab } from './demo/EngineLab';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <EngineLab />
  </StrictMode>,
);
