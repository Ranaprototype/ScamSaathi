import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/components/ui';
import ComponentShowcase from '@/dev/ComponentShowcase';
import '@/styles/global.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MemoryRouter>
      <ToastProvider>
        <ComponentShowcase />
      </ToastProvider>
    </MemoryRouter>
  </StrictMode>,
);
