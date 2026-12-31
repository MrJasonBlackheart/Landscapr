import './components.css';
import './controls.css';

/** Small DOM component helpers. Styling lives in components.css and only uses tokens. */

const COLLAPSE_KEY = 'landscapr:collapsed';
const closed = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(COLLAPSE_KEY) ?? '[]');
  } catch {
    return [];
  }
};

/** Title row with a right-aligned chevron that collapses everything else in `el`. The open/closed state is remembered per title. */
function collapsible(el: HTMLElement, title: string, children: HTMLElement[]): HTMLElement {
  const h = document.createElement('h2');
  h.className = 'ui-panel__title';
  const label = document.createElement('span');
  label.textContent = title;
  const chev = document.createElement('button');
  chev.type = 'button';
  chev.className = 'ui-panel__chevron';
  chev.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
  const set = (shut: boolean) => {
    el.classList.toggle('ui-panel--closed', shut);
    chev.setAttribute('aria-expanded', String(!shut));
    chev.setAttribute('aria-label', `${shut ? 'Expand' : 'Collapse'} ${title}`);
  };
  set(closed().includes(title));
  chev.addEventListener('click', () => {
    const shut = !el.classList.contains('ui-panel--closed');
    set(shut);
    const rest = closed().filter((t) => t !== title);
    try {
      localStorage.setItem(COLLAPSE_KEY, JSON.stringify(shut ? [...rest, title] : rest));
    } catch {
      /* not remembered */
    }
  });
  h.append(chev, label);
  el.append(h, ...children);
  return el;
}

export function Panel(title: string, ...children: HTMLElement[]): HTMLElement {
  const el = document.createElement('section');
  el.className = 'ui-panel';
  return collapsible(el, title, children);
}

/** A titled, collapsible group inside a panel (no box of its own). */
export function Section(title: string, ...children: HTMLElement[]): HTMLElement {
  const el = document.createElement('div');
  el.className = 'ui-section';
  return collapsible(el, title, children);
}

export function Field(label: string, control: HTMLElement): HTMLElement {
  const el = document.createElement('div');
  el.className = 'ui-field';
  const l = document.createElement('span');
  l.className = 'ui-field__label';
  l.textContent = label;
  el.append(l, control);
  return el;
}

export interface TextInputHandle {
  el: HTMLInputElement;
  set(value: string): void;
}

export function TextInput(value: string, onChange: (v: string) => void, placeholder = ''): TextInputHandle {
  const el = document.createElement('input');
  el.type = 'text';
  el.className = 'ui-input';
  el.placeholder = placeholder;
  el.value = value;
  el.addEventListener('input', () => onChange(el.value));
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === 'Escape') el.blur();
  });
  return {
    el,
    set(v) {
      if (document.activeElement !== el) el.value = v;
    },
  };
}

export interface SelectHandle {
  el: HTMLSelectElement;
  set(value: string): void;
}

export function Select<T extends string>(options: { value: T; label: string }[], value: T, onChange: (v: T) => void): SelectHandle {
  const el = document.createElement('select');
  el.className = 'ui-input';
  for (const o of options) el.add(new Option(o.label, o.value));
  el.value = value;
  el.addEventListener('change', () => {
    onChange(el.value as T);
    el.blur();
  });
  return { el, set: (v) => (el.value = v) };
}

/** Palette tile: a color swatch and a name; `aria-pressed` marks the active one. */
export function PaletteButton(label: string, color: string, round: boolean, onClick: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ui-tile';
  b.innerHTML = `<i style="background:${color};border-radius:${round ? '50%' : '3px'}"></i><span>${label}</span>`;
  b.addEventListener('click', onClick);
  return { el: b, set: (on: boolean) => b.setAttribute('aria-pressed', String(on)) };
}

export interface NumberInputHandle {
  el: HTMLInputElement;
  set(value: number): void;
}

/** Calls onChange only with valid values (> min); reverts to last valid value on blur. */
export function NumberInput(
  value: number,
  onChange: (v: number) => void,
  opts: { min?: number; step?: number; signed?: boolean } = {},
): NumberInputHandle {
  const el = document.createElement('input');
  el.type = 'number';
  el.className = 'ui-input';
  if (!opts.signed) el.min = String(opts.min ?? 0);
  el.step = String(opts.step ?? 'any');
  let last = value;
  el.value = String(value);
  el.addEventListener('input', () => {
    const v = el.valueAsNumber;
    if (isFinite(v) && (opts.signed || v > (opts.min ?? 0))) {
      last = v;
      onChange(v);
    }
  });
  el.addEventListener('blur', () => {
    el.value = String(last);
  });
  return {
    el,
    set(v) {
      last = v;
      if (document.activeElement !== el) el.value = String(v);
    },
  };
}

export interface SegmentedHandle {
  el: HTMLElement;
  set(value: string): void;
}

export function Segmented<T extends string>(
  options: { value: T; label: string }[],
  value: T,
  onChange: (v: T) => void,
): SegmentedHandle {
  const el = document.createElement('div');
  el.className = 'ui-segmented';
  el.setAttribute('role', 'radiogroup');
  const buttons = options.map((o) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.role = 'radio';
    b.textContent = o.label;
    b.addEventListener('click', () => {
      set(o.value);
      onChange(o.value);
    });
    el.append(b);
    return { b, value: o.value };
  });
  function set(v: string) {
    buttons.forEach(({ b, value: bv }) => b.setAttribute('aria-checked', String(bv === v)));
  }
  set(value);
  return { el, set };
}

export interface ButtonOptions {
  variant?: 'default' | 'danger';
}

export function Button(label: string, onClick: () => void, opts: ButtonOptions = {}): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `ui-button ui-button--${opts.variant ?? 'default'}`;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

export interface ToggleHandle {
  el: HTMLButtonElement;
  set(checked: boolean): void;
}

/** Switch with a label on the left. */
export function Toggle(label: string, checked: boolean, onChange: (v: boolean) => void): ToggleHandle {
  const el = document.createElement('button');
  el.type = 'button';
  el.role = 'switch';
  el.className = 'ui-toggle';
  el.innerHTML = `<span>${label}</span><i></i>`;
  const set = (v: boolean) => el.setAttribute('aria-checked', String(v));
  set(checked);
  el.addEventListener('click', () => {
    const v = el.getAttribute('aria-checked') !== 'true';
    set(v);
    onChange(v);
  });
  return { el, set };
}

export interface SliderHandle {
  el: HTMLElement;
  set(value: number, label: string): void;
}

/** Horizontal range slider (-1..1) with a value label and a center tick; double-click resets to 0. */
export function Slider(onInput: (v: number) => void, ariaLabel: string, opts: { min?: number; max?: number; tick?: boolean } = {}): SliderHandle {
  const el = document.createElement('div');
  el.className = 'ui-slider';
  const input = document.createElement('input');
  input.type = 'range';
  const min = opts.min ?? -1;
  const max = opts.max ?? 1;
  input.min = String(min * 1000);
  input.max = String(max * 1000);
  input.step = '1';
  input.value = '0';
  input.setAttribute('aria-label', ariaLabel);
  const tick = document.createElement('span');
  tick.className = 'ui-slider__tick';
  const value = document.createElement('span');
  value.className = 'ui-slider__value';
  const track = document.createElement('div');
  track.className = 'ui-slider__track';
  track.append(tick, input);
  if (opts.tick === false) {
    tick.remove();
    el.classList.add('ui-slider--inline');
  }
  el.append(track, value);
  input.addEventListener('input', () => onInput(input.valueAsNumber / 1000));
  // Double-click the track or label to return to the center (100%).
  if (opts.tick !== false) {
    const reset = () => onInput(0);
    input.addEventListener('dblclick', reset);
    value.addEventListener('dblclick', reset);
  }
  return {
    el,
    set(v, label) {
      input.value = String(Math.round(v * 1000));
      value.textContent = label;
    },
  };
}

const LOCKED = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const UNLOCKED = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></svg>';

/** Square icon button with a padlock; pressed = locked. */
export function LockToggle(title: string, checked: boolean, onChange: (v: boolean) => void): ToggleHandle {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ui-icon-toggle';
  b.title = title;
  b.setAttribute('aria-label', title);
  const set = (v: boolean) => {
    b.setAttribute('aria-pressed', String(v));
    b.innerHTML = v ? LOCKED : UNLOCKED;
  };
  set(checked);
  b.addEventListener('click', () => {
    onChange(b.getAttribute('aria-pressed') !== 'true');
    b.blur();
  });
  return { el: b, set };
}

const svg = (d: string) => `<svg viewBox="0 0 24 24">${d}</svg>`;
export const ICONS = {
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  share: svg('<path d="M12 15V3M8 7l4-4 4 4"/><path d="M7 10H5.5A1.5 1.5 0 0 0 4 11.5v8A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5H17"/>'),
  eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  spark: svg('<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
};

/** Square icon-only button; the label is its tooltip and accessible name. */
export function IconButton(label: string, icon: string, onClick: () => void, opts: ButtonOptions = {}): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `ui-icon-toggle ui-icon-button ui-icon-button--${opts.variant ?? 'default'}`;
  b.title = label;
  b.setAttribute('aria-label', label);
  b.innerHTML = icon;
  b.addEventListener('click', () => {
    onClick();
    b.blur();
  });
  return b;
}

/** Brief, self-dismissing message at the bottom of the screen. */
export function toast(text: string): void {
  const t = document.createElement('div');
  t.className = 'ui-toast';
  t.setAttribute('role', 'status');
  t.textContent = text;
  document.body.append(t);
  setTimeout(() => t.remove(), 1800);
}
