/**
 * Snapshot characterisation tests for all HUD UI primitives.
 */
import React from 'react';
import { render } from '@testing-library/react';

import HudFrame from '../components/ui/HudFrame';
import NeonButton from '../components/ui/NeonButton';
import XPBar from '../components/ui/XPBar';
import StatBadge from '../components/ui/StatBadge';
import TerminalText from '../components/ui/TerminalText';
import DataTicker from '../components/ui/DataTicker';
import ProgressRing from '../components/ui/ProgressRing';
import LevelUpOverlay from '../components/ui/LevelUpOverlay';

describe('HudFrame snapshots', () => {
  it('default variant', () => {
    const { container } = render(
      <HudFrame title="TEST FRAME"><p>content</p></HudFrame>
    );
    expect(container.firstChild).toMatchSnapshot();
  });

  it('magenta variant with glow', () => {
    const { container } = render(
      <HudFrame title="GLOW" variant="magenta" glow><span>glow</span></HudFrame>
    );
    expect(container.firstChild).toMatchSnapshot();
  });
});

describe('NeonButton snapshots', () => {
  it('default props', () => {
    const { container } = render(
      <NeonButton onClick={() => {}}>ACTION</NeonButton>
    );
    expect(container.firstChild).toMatchSnapshot();
  });

  it('loading state', () => {
    const { container } = render(
      <NeonButton onClick={() => {}} loading>LOADING</NeonButton>
    );
    expect(container.firstChild).toMatchSnapshot();
  });

  it('disabled state', () => {
    const { container } = render(
      <NeonButton onClick={() => {}} disabled>OFF</NeonButton>
    );
    expect(container.firstChild).toMatchSnapshot();
  });
});

describe('XPBar snapshots', () => {
  it('default state', () => {
    const { container } = render(
      <XPBar current={250} max={1000} level={3} />
    );
    expect(container.firstChild).toMatchSnapshot();
  });

  it('small variant', () => {
    const { container } = render(
      <XPBar current={100} max={500} level={1} size="sm" showLabel={false} />
    );
    expect(container.firstChild).toMatchSnapshot();
  });
});

describe('StatBadge snapshots', () => {
  it('default variant', () => {
    const { container } = render(
      <StatBadge label="Score" value="42" />
    );
    expect(container.firstChild).toMatchSnapshot();
  });

  it('magenta variant with icon', () => {
    const { container } = render(
      <StatBadge icon={<span>★</span>} label="Stars" value="5" variant="magenta" />
    );
    expect(container.firstChild).toMatchSnapshot();
  });
});

describe('TerminalText snapshots', () => {
  it('default render', () => {
    vi.useFakeTimers();
    const { container } = render(
      <TerminalText text="Hello world" speed={0} prefix="> " showCursor={false} />
    );
    vi.runAllTimers();
    expect(container.firstChild).toMatchSnapshot();
    vi.useRealTimers();
  });
});

describe('DataTicker snapshots', () => {
  it('renders items', () => {
    const { container } = render(
      <DataTicker items={['Alpha', 'Bravo', 'Charlie']} speed={60} />
    );
    expect(container.firstChild).toMatchSnapshot();
  });

  it('returns null for empty items', () => {
    const { container } = render(<DataTicker items={[]} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('ProgressRing snapshots', () => {
  it('default ring', () => {
    const { container } = render(
      <ProgressRing percentage={66} label="66%" />
    );
    expect(container.firstChild).toMatchSnapshot();
  });

  it('magenta variant', () => {
    const { container } = render(
      <ProgressRing percentage={100} variant="magenta" size={120} />
    );
    expect(container.firstChild).toMatchSnapshot();
  });
});

describe('LevelUpOverlay snapshots', () => {
  it('renders overlay', () => {
    vi.useFakeTimers();
    const { container } = render(
      <LevelUpOverlay newLevel={5} oldLevel={4} onDismiss={() => {}} />
    );
    expect(container.firstChild).toMatchSnapshot();
    vi.useRealTimers();
  });
});
