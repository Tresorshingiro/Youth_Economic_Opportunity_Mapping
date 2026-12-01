import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { ThemeProvider } from './theme';

function Placeholder() {
  return <div className="p-8 text-ink">Youth Economic Opportunity Mapping</div>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <Placeholder />
    </ThemeProvider>
  </StrictMode>,
);
