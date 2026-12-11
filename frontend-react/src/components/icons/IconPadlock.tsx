import React from 'react';
export default function IconPadlock(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" width="1em" height="1em" {...props}>
      <rect x="6" y="10" width="12" height="8" rx="2" fill="currentColor" />
      <path d="M8 10V8a4 4 0 1 1 8 0v2" stroke="#fff" strokeWidth="2" fill="none" />
    </svg>
  );
}
