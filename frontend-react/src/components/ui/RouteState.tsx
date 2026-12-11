import React from 'react';
import HudFrame from './HudFrame';

interface RouteStateProps {
  title: string;
  message: React.ReactNode;
  actions?: React.ReactNode;
  frameClassName?: string;
}

export default function RouteState({
  title,
  message,
  actions,
  frameClassName = 'route-state-shell',
}: RouteStateProps): JSX.Element {
  return (
    <div className="route-state">
      <HudFrame title={title} className={frameClassName}>
        <p className="route-state-message">{message}</p>
        {actions ? <div className="route-state-actions">{actions}</div> : null}
      </HudFrame>
    </div>
  );
}
