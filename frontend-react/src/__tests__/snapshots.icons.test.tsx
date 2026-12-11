/**
 * Snapshot tests for every icon in the icon library.
 */
import React from 'react';
import { render } from '@testing-library/react';
import {
  IconShield,
  IconTerminal,
  IconTarget,
  IconBolt,
  IconEye,
  IconLock,
  IconWarning,
  IconChevron,
  IconGrid,
  IconUser,
  IconChat,
  IconClose,
} from '../components/ui/icons';

const icons: { name: string; Component: React.ComponentType<Record<string, unknown>> }[] = [
  { name: 'IconShield', Component: IconShield },
  { name: 'IconTerminal', Component: IconTerminal },
  { name: 'IconTarget', Component: IconTarget },
  { name: 'IconBolt', Component: IconBolt },
  { name: 'IconEye', Component: IconEye },
  { name: 'IconLock', Component: IconLock },
  { name: 'IconWarning', Component: IconWarning },
  { name: 'IconChevron', Component: IconChevron },
  { name: 'IconGrid', Component: IconGrid },
  { name: 'IconUser', Component: IconUser },
  { name: 'IconChat', Component: IconChat },
  { name: 'IconClose', Component: IconClose },
];

describe('Icon library snapshots', () => {
  icons.forEach(({ name, Component }) => {
    it(`${name} — default props`, () => {
      const { container } = render(<Component />);
      expect(container.firstChild).toMatchSnapshot();
    });

    it(`${name} — custom size & color`, () => {
      const { container } = render(<Component size={32} color="#ff00ff" />);
      expect(container.firstChild).toMatchSnapshot();
    });
  });

  it('all icons have aria-hidden', () => {
    icons.forEach(({ Component }) => {
      const { container } = render(<Component />);
      const svg = container.querySelector('svg');
      expect(svg).toHaveAttribute('aria-hidden', 'true');
    });
  });
});
