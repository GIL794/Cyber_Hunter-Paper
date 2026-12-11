import React from 'react';
export default function IconLink(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" width="1em" height="1em" {...props}>
      <rect x="7" y="11" width="10" height="2" fill="currentColor" />
      <rect x="11" y="7" width="2" height="10" fill="currentColor" />
    </svg>
  );
}
