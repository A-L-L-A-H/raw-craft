import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { CraftButton, CraftDialog, CraftToast } from './CraftPrimitives';
import { CraftAlert } from './SurfacePrimitives';

export function CraftSpinner({
  size = 'md',
  label = 'Loading…',
  className = '',
}: {
  size?: 'sm' | 'md';
  label?: string;
  className?: string;
}) {
  const dim = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  return (
    <span className={`inline-flex items-center gap-2 font-mono text-xs text-[var(--craft-muted)] ${className}`}>
      <Loader2 className={`${dim} animate-spin text-signal shrink-0`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function CraftConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <CraftDialog open={open} title={title} onClose={onCancel} maxWidth="max-w-md">
      <div className="space-y-5">
        <p className="text-sm text-[var(--craft-text)] leading-relaxed">{description}</p>
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--craft-border)]/20">
          <CraftButton variant="paper" size="sm" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </CraftButton>
          <CraftButton
            variant={tone === 'danger' ? 'danger' : 'primary'}
            size="sm"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Working…' : confirmLabel}
          </CraftButton>
        </div>
      </div>
    </CraftDialog>
  );
}

interface CraftErrorBoundaryProps {
  fallbackTitle?: string;
  children: React.ReactNode;
}

interface CraftErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class CraftErrorBoundary extends React.Component<
  CraftErrorBoundaryProps,
  CraftErrorBoundaryState
> {
  constructor(props: CraftErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): CraftErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 max-w-2xl mx-auto space-y-4">
          <CraftAlert tone="danger" title={this.props.fallbackTitle ?? 'Workspace view paused'}>
            {this.state.errorMessage ?? 'This panel hit an unexpected error.'}
          </CraftAlert>
          <CraftButton variant="primary" size="sm" onClick={this.handleReset}>
            Reload view
          </CraftButton>
        </div>
      );
    }
    return this.props.children;
  }
}

export type CraftToastTone = 'info' | 'success' | 'warning' | 'danger';

interface CraftToastContextValue {
  message: string | null;
  tone: CraftToastTone;
  showToast: (message: string, options?: { tone?: CraftToastTone; durationMs?: number }) => void;
  dismissToast: () => void;
}

const CraftToastContext = createContext<CraftToastContextValue | null>(null);

export function CraftToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const [tone, setTone] = useState<CraftToastTone>('info');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setMessage(null);
  }, []);

  const showToast = useCallback(
    (nextMessage: string, options?: { tone?: CraftToastTone; durationMs?: number }) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setMessage(nextMessage);
      setTone(options?.tone ?? 'info');
      const duration = options?.durationMs ?? 3600;
      if (duration > 0) {
        timerRef.current = setTimeout(() => {
          setMessage(null);
          timerRef.current = null;
        }, duration);
      }
    },
    []
  );

  const value = useMemo<CraftToastContextValue>(
    () => ({ message, tone, showToast, dismissToast }),
    [message, tone, showToast, dismissToast]
  );

  return (
    <CraftToastContext.Provider value={value}>
      {children}
      <CraftToast message={message} tone={tone} onDismiss={dismissToast} />
    </CraftToastContext.Provider>
  );
}

export function useCraftToast(): CraftToastContextValue {
  const ctx = useContext(CraftToastContext);
  if (!ctx) {
    return {
      message: null,
      tone: 'info',
      showToast: () => {},
      dismissToast: () => {},
    };
  }
  return ctx;
}
