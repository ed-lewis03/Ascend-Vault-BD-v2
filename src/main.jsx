import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import AscendVault from './AscendVault.jsx'

// Polyfill window.storage for localStorage-based persistence
window.storage = {
  get: (key) => {
    const value = localStorage.getItem(key);
    return value !== null ? { value } : null;
  },
  set: (key, value) => {
    localStorage.setItem(key, value);
  },
};

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AscendVault />
  </StrictMode>,
)
