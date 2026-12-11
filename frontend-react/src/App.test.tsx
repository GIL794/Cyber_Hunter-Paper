import { screen } from '@testing-library/react';
import { renderWithProviders as render } from './__tests__/test-utils';
import App from './App';

test('renders app (loading or main content)', () => {
  render(<App />);
  const loadingMarkers = screen.queryAllByText(/LOADING/i);
  const mainContent = document.getElementById('main-content');
  expect(loadingMarkers.length > 0 || Boolean(mainContent)).toBe(true);
});
