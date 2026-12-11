/**
 * Web-Vitals performance measurement.
 * Reports Core Web Vitals metrics: CLS, FID, FCP, LCP, TTFB.
 */
const reportWebVitals = (onPerfEntry?: (metric: unknown) => void): void => {
  if (!onPerfEntry || typeof onPerfEntry !== 'function') return;

  import('web-vitals').then(({ onCLS, onINP, onFCP, onLCP, onTTFB }) => {
    onCLS?.(onPerfEntry);
    onINP?.(onPerfEntry);
    onFCP?.(onPerfEntry);
    onLCP?.(onPerfEntry);
    onTTFB?.(onPerfEntry);
  }).catch(() => {
    /* web-vitals failed to load; ignore metrics */
  });
};

export default reportWebVitals;
