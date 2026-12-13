import type { KeyboardEvent, ReactElement, ReactNode, SVGProps } from 'react';

/**
 * The props an interactive node inside an SVG needs to be reachable with the
 * keyboard.
 *
 * A `g` element with a click handler is not focusable and does not answer the
 * keyboard, so the node could only be reached with a pointer. This keeps the
 * focus ring, the role and the key handling in one place, so every scene node
 * behaves the same way.
 */
export interface AccessibleSvgNodeProps extends Omit<SVGProps<SVGGElement>, 'onClick'> {
  /** The label a screen reader announces for the node. */
  label: string;
  /** Called when the node is activated by pointer or by keyboard. */
  onActivate: () => void;
  /** The content of the node. */
  children?: ReactNode;
}

/**
 * An SVG group that behaves like a button.
 *
 * Enter and Space activate it, which is what a pointer user expects from a
 * clickable node, and the focus outline makes the selection visible.
 */
export function AccessibleSvgNode({
  label,
  onActivate,
  children,
  ...groupProps
}: AccessibleSvgNodeProps): ReactElement {
  const handleKeyDown = (event: KeyboardEvent<SVGGElement>): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onActivate();
    }
  };

  return (
    <g
      {...groupProps}
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={onActivate}
      onKeyDown={handleKeyDown}
      style={{ cursor: 'pointer', ...(groupProps.style ?? {}) }}
    >
      {children}
    </g>
  );
}
