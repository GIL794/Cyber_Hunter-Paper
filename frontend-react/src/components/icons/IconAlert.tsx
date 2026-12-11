import React from 'react';
export default function IconAlert(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" width="1em" height="1em" {...props}>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" fill="none" />
      <rect x="11" y="7" width="2" height="7" fill="currentColor" />
      <rect x="11" y="16" width="2" height="2" fill="currentColor" />
    </svg>
  );
}
