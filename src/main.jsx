import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import AscendVault from './AscendVault.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AscendVault />
  </StrictMode>,
)
