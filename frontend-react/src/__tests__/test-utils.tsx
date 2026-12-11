/* eslint-disable react-refresh/only-export-components */
import React from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Api } from '../api';

export type MockApi = {
  get: any;
  post: any;
  put: any;
  delete: any;
  getAdminStats?: any;
  getAdminUsers?: any;
  updateOnboarding?: any;
  invalidateCache?: any;
  _clearCache?: any;
};

export function getMockApi(api: Api): MockApi {
  return api as unknown as MockApi;
}

export function QueryClientWrapper({ children }: React.PropsWithChildren<unknown>) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

export function renderWithProviders(
  ui: React.ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>,
) {
  return render(ui, { wrapper: QueryClientWrapper, ...options });
}

describe('test-utils', () => {
  it('exports getMockApi helper', () => {
    expect(typeof getMockApi).toBe('function');
  });
});
