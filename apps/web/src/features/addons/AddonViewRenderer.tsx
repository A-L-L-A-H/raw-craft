import type { ViewSpec } from '@craft/kernel';
import { ModelCardGridView, ModelListView } from '@craft/blocks';

/**
 * Renders one declared view.
 *
 * The views of an add-on are the contract between the schema of a world and
 * the screen that shows it. Every surface that shows a world renders them
 * through here, so a world does not need a screen of its own for the records
 * it keeps.
 */
export interface AddonViewRendererProps {
  view: ViewSpec;
  workspaceId: string;
  onNotify: (msg: string) => void;
}

export function AddonViewRenderer({ view, workspaceId, onNotify }: AddonViewRendererProps) {
  if (view.type === 'list') {
    return (
      <ModelListView
        key={view.id}
        view={view}
        workspaceId={workspaceId}
        onNotify={onNotify}
      />
    );
  }
  if (view.type === 'cards') {
    return (
      <ModelCardGridView
        key={view.id}
        view={view}
        workspaceId={workspaceId}
        onNotify={onNotify}
      />
    );
  }
  // A widget needs the world it belongs to, so it is rendered by the surface
  // that has one.
  return null;
}
