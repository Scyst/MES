import { useEffect, useCallback } from 'react';

/**
 * Shared dismiss hook for Store Management modals and drawers.
 * Closes on Escape key press and backdrop click (only when clicking the overlay itself).
 */
export function useModalDismiss(isOpen, onClose) {
  useEffect(() => {
    if (!isOpen || typeof onClose !== 'function') return;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const onBackdropClick = useCallback(
    (event) => {
      if (event.target === event.currentTarget && typeof onClose === 'function') {
        onClose();
      }
    },
    [onClose]
  );

  return onBackdropClick;
}

export default useModalDismiss;
