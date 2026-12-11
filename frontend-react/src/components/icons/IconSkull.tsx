import React from 'react';
export default function IconSkull(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" width="1em" height="1em" {...props}>
      <ellipse cx="12" cy="14" rx="8" ry="6" stroke="currentColor" strokeWidth="2" fill="none" />
      <circle cx="9" cy="14" r="1" fill="currentColor" />
      <circle cx="15" cy="14" r="1" fill="currentColor" />
    </svg>
  );
}
