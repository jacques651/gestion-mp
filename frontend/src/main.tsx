// Partie 20.1 — Point d'entrée React
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@frontend/index.css';
import { App } from '@frontend/App';
import { AuthProvider } from '@frontend/contexts/AuthContext';
import { installerIntercepteur } from '@frontend/features/auth/auth.api';

// Partie 22 — Jeton ajouté automatiquement à chaque appel /api
installerIntercepteur();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
