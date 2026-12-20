'use client';

import {
  Children,
  type ChangeEvent,
  isValidElement,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

interface Option {
  value: string;
  label: string;
}

// Reads <option> children, so a Select is written like a native <select>.
function optionsOf(children: ReactNode): Option[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child) || child.type !== 'option') return [];
    const props = child.props as { value?: string | number; children?: ReactNode };
    const label = Children.toArray(props.children).join('');
    return [{ value: String(props.value ?? label), label }];
  });
}

// Closes on a click elsewhere or on Escape.
function useDismiss(open: boolean, close: () => void, ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const down = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close();
    };
    const key = (event: KeyboardEvent) => event.key === 'Escape' && close();
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open, close, ref]);
}

// Opens upwards when there is no room below.
function useFlip(open: boolean, ref: React.RefObject<HTMLElement | null>) {
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (!open || !ref.current) return;
    const box = ref.current.getBoundingClientRect();
    setUp(window.innerHeight - box.bottom < 280 && box.top > 280);
  }, [open, ref]);
  return up;
}

const PANEL =
  'rise border-line bg-surface absolute z-50 max-h-64 min-w-full overflow-y-auto rounded-lg border p-1 shadow-xl [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin]';

// Lists longer than this get a search box.
const SEARCH_FROM = 8;

function Chevron({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`text-muted h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m5 8 5 5 5-5" />
    </svg>
  );
}

// A drop-in for <select>: the same props and <option> children, with a menu
// that matches the app instead of the browser's own.
export function Select({
  value,
  onChange,
  className = '',
  required,
  disabled,
  children,
  ordered = false,
  blank,
  lead,
  ...aria
}: {
  value?: string | number;
  onChange?: (event: ChangeEvent<HTMLSelectElement>) => void;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  children?: ReactNode;
  // Keep the options as written (heights, sort modes). Otherwise A to Z.
  ordered?: boolean;
  // What the button says while nothing is chosen.
  blank?: string;
  lead?: ReactNode;
  'aria-label'?: string;
}) {
  const options = useMemo(() => {
    const list = optionsOf(children);
    if (ordered) return list;
    // A blank "Any" / "Choose…" option stays on top; the rest go A to Z.
    const head = list.filter((o) => o.value === '');
    const rest = list.filter((o) => o.value !== '');
    rest.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }));
    return [...head, ...rest];
  }, [children, ordered]);
  const current = String(value ?? '');
  // Like a native select with no matching value, show the first option.
  const selected =
    options.find((o) => o.value === current) ??
    (options.some((o) => o.value === '') ? undefined : options[0]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const up = useFlip(open, box);
  useDismiss(open, () => setOpen(false), box);
  const button = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState('');
  const searchable = options.length > SEARCH_FROM;
  const wanted = query.trim().toLowerCase();
  const visible = wanted
    ? options.filter((o) => o.value !== '' && o.label.toLowerCase().includes(wanted))
    : options;

  const pick = (option: Option) => {
    onChange?.({ target: { value: option.value } } as ChangeEvent<HTMLSelectElement>);
    setOpen(false);
    button.current?.focus();
  };
  const show = () => {
    setQuery('');
    setActive(Math.max(0, options.findIndex((o) => o.value === current)));
    setOpen(true);
  };

  useEffect(() => {
    if (open) list.current?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  function onKey(event: React.KeyboardEvent) {
    if (disabled) return;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        show();
      }
      return;
    }
    if (event.key === 'ArrowDown') setActive((i) => Math.min(visible.length - 1, i + 1));
    else if (event.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1));
    else if (event.key === 'Home') setActive(0);
    else if (event.key === 'End') setActive(visible.length - 1);
    // In the search box a space is part of what is being typed.
    else if (event.key === 'Enter' || (event.key === ' ' && !searchable)) {
      if (visible[active]) pick(visible[active]!);
    } else if (event.key === 'Tab') setOpen(false);
    else if (event.key.length === 1 && !searchable) {
      // Typing a letter jumps to the next option starting with it.
      const at = options.findIndex(
        (o, i) => i > active && o.label.toLowerCase().startsWith(event.key.toLowerCase()),
      );
      const first = options.findIndex((o) => o.label.toLowerCase().startsWith(event.key.toLowerCase()));
      if (at >= 0 || first >= 0) setActive(at >= 0 ? at : first);
      return;
    } else return;
    event.preventDefault();
  }

  // The field look belongs to the button; layout classes stay on the wrapper.
  const layout = className.split(/\s+/).filter((c) => c && c !== 'field').join(' ');
  return (
    <div ref={box} className={`relative ${layout}`}>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-label={aria['aria-label']}
        disabled={disabled}
        className={`field flex w-full [text-transform:inherit] cursor-pointer items-center justify-between gap-2 text-left disabled:opacity-50 ${selected?.value ? '' : 'text-muted'}`}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
      >
        {lead}
        <span className="truncate">
          {(!selected?.value && blank) || (selected?.label ?? '')}
        </span>
        <Chevron open={open} />
      </button>
      {/* So a required field still blocks an empty form. */}
      {required && (
        <input tabIndex={-1} aria-hidden className="pointer-events-none absolute inset-0 opacity-0" required value={current} onChange={() => {}} />
      )}
      {open && (
        <div ref={list} className={`${PANEL} ${up ? 'bottom-full mb-1' : 'top-full mt-1'}`}>
          {searchable && (
            <div className="bg-surface sticky -top-1 z-10 -mx-1 -mt-1 p-1">
              <input
                type="search"
                autoFocus
                className="field !py-1.5 normal-case"
                placeholder="Search…"
                aria-label="Search options"
                aria-controls={`${id}-list`}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(0);
                }}
                onKeyDown={onKey}
              />
            </div>
          )}
          <div id={`${id}-list`} role="listbox">
          {visible.map((option, index) => (
            <div
              key={option.value}
              role="option"
              aria-selected={option.value === current}
              data-active={index === active}
              className={`flex cursor-pointer scroll-mt-12 items-center justify-between gap-3 rounded-md px-3 py-2 text-sm ${index === active ? 'bg-soft' : ''} ${option.value === current ? 'text-accent font-medium' : ''}`}
              onMouseEnter={() => setActive(index)}
              onClick={() => pick(option)}
            >
              <span className="truncate">{option.label}</span>
              {option.value === current && <span aria-hidden>✓</span>}
            </div>
          ))}
          </div>
          {visible.length === 0 && <p className="text-muted px-3 py-2 text-sm">Nothing by that name.</p>}
        </div>
      )}
    </div>
  );
}

// A text box that suggests values as you type, replacing the browser's datalist.
export function Combo({
  value,
  onChange,
  options,
  className = '',
  ...rest
}: {
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
  className?: string;
  placeholder?: string;
  maxLength?: number;
  'aria-label'?: string;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const up = useFlip(open, box);
  useDismiss(open, () => setOpen(false), box);
  const shown = options.filter((o) => o.toLowerCase().includes(value.trim().toLowerCase()) && o !== value);
  return (
    <div ref={box} className="relative">
      <input
        {...rest}
        className={className || 'field'}
        value={value}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
        }}
      />
      {open && shown.length > 0 && (
        <div role="listbox" className={`${PANEL} ${up ? 'bottom-full mb-1' : 'top-full mt-1'}`}>
          {shown.map((option) => (
            <div
              key={option}
              role="option"
              aria-selected={false}
              className="hover:bg-soft cursor-pointer rounded-md px-3 py-2 text-sm"
              onPointerDown={(event) => {
                event.preventDefault();
                onChange(option);
                setOpen(false);
              }}
            >
              {option}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
