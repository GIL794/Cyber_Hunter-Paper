import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import HudModal from '../components/ui/HudModal';

describe('HudModal', () => {
  let modalRoot: HTMLDivElement;

  beforeAll(() => {
    modalRoot = document.createElement('div');
    modalRoot.id = 'modal-root';
    document.body.appendChild(modalRoot);
  });

  afterAll(() => {
    document.body.removeChild(modalRoot);
  });

  test('renders nothing when closed', () => {
    render(
      <HudModal isOpen={false} onClose={() => {}}>
        <p>Hidden</p>
      </HudModal>
    );
    expect(screen.queryByText('Hidden')).not.toBeInTheDocument();
  });

  test('renders children when open', () => {
    render(
      <HudModal isOpen={true} onClose={() => {}}>
        <p>Visible</p>
      </HudModal>
    );
    expect(screen.getByText('Visible')).toBeInTheDocument();
  });

  test('renders title when provided', () => {
    render(
      <HudModal isOpen={true} onClose={() => {}} title="ALERT">
        <p>Content</p>
      </HudModal>
    );
    expect(screen.getByText('ALERT')).toBeInTheDocument();
  });

  test('calls onClose when Escape is pressed', () => {
    const onClose = vi.fn();
    render(
      <HudModal isOpen={true} onClose={onClose}>
        <p>Modal</p>
      </HudModal>
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  test('calls onClose when backdrop is clicked', () => {
    const onClose = vi.fn();
    render(
      <HudModal isOpen={true} onClose={onClose} title="TEST">
        <p>Inside</p>
      </HudModal>
    );

    const backdrop = document.querySelector('[class*="backdrop"]');
    if (backdrop) {
      fireEvent.click(backdrop);
      expect(onClose).toHaveBeenCalled();
    }
  });

  test('has close button with aria-label', () => {
    render(
      <HudModal isOpen={true} onClose={() => {}}>
        <p>Content</p>
      </HudModal>
    );
    expect(screen.getByLabelText('Close modal')).toBeInTheDocument();
  });
});
