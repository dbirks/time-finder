import { useRef, type KeyboardEvent } from 'react';

import { viewIcons } from '../../../../packages/ui/src/icons/index';
import type { ViewId } from '../store';

export interface ViewOption {
  readonly id: ViewId;
  readonly label: string;
}

export const VIEW_OPTIONS: readonly ViewOption[] = [
  { id: 'rings', label: 'Rings' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'polar', label: 'Polar' },
  { id: 'globe', label: 'Globe' },
  { id: 'map', label: 'Map' },
] as const;

export interface ViewSwitcherProps {
  activeView: ViewId;
  onSelectView: (view: ViewId) => void;
}

export function ViewSwitcher({ activeView, onSelectView }: ViewSwitcherProps) {
  const tabRefs = useRef<Partial<Record<ViewId, HTMLButtonElement | null>>>({});

  const focusAndSelect = (index: number) => {
    const option = VIEW_OPTIONS[index];
    if (!option) return;
    onSelectView(option.id);
    tabRefs.current[option.id]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    const count = VIEW_OPTIONS.length;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        focusAndSelect((currentIndex + 1) % count);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        focusAndSelect((currentIndex - 1 + count) % count);
        break;
      case 'Home':
        event.preventDefault();
        focusAndSelect(0);
        break;
      case 'End':
        event.preventDefault();
        focusAndSelect(count - 1);
        break;
      default:
        break;
    }
  };

  return (
    <div
      className="tf-view-switcher"
      role="tablist"
      aria-label="Visualization views"
      data-testid="view-switcher"
    >
      {VIEW_OPTIONS.map((option, index) => {
        const isSelected = option.id === activeView;
        return (
          <button
            key={option.id}
            ref={(el) => {
              tabRefs.current[option.id] = el;
            }}
            id={`view-tab-${option.id}`}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-controls="viz-panel"
            tabIndex={isSelected ? 0 : -1}
            data-testid={`view-tab-${option.id}`}
            className={isSelected ? 'tf-view-tab tf-view-tab--active' : 'tf-view-tab'}
            onClick={() => onSelectView(option.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            <span
              className="tf-view-tab-icon"
              aria-hidden="true"
              // Trusted static SVG icon strings from @time-finder/ui
              dangerouslySetInnerHTML={{ __html: viewIcons[option.id] }}
            />
            <span className="tf-view-tab-label">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
