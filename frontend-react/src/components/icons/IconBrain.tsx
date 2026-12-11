import React from 'react';
export default function IconBrain(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" width="1em" height="1em" {...props}>
      <ellipse cx="12" cy="12" rx="10" ry="7" stroke="currentColor" strokeWidth="2" fill="none" />
      <path d="M8 12a4 4 0 0 1 8 0" stroke="currentColor" strokeWidth="2" fill="none" />
    </svg>
  );
}
