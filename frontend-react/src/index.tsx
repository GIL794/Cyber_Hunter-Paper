import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/tokens.css';
import './styles/effects.css';
import './styles/App.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000,   // 5 min default; per-query overrides can go higher
      gcTime: 10 * 60 * 1000,     // keep inactive cache for 10 min before GC
      retry: 1,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000), // 1s, 2s, 4s…
    },
    mutations: {
      retry: 0, // don't retry mutations — side effects must not duplicate
    },
  },
});

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>
);

reportWebVitals();
