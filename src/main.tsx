import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import JoinScreen from './join/JoinScreen.tsx'

// Phones arrive from the QR code at ?join=CODE; everyone else gets the host app.
const joinCode = new URLSearchParams(window.location.search).get('join')?.trim().toUpperCase()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {joinCode ? <JoinScreen code={joinCode} /> : <App />}
  </StrictMode>,
)
