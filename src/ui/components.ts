import './components.css';

/** Small DOM component helpers. Styling lives in components.css and only uses tokens. */

export function Panel(title: string, ...children: HTMLElement[]): HTMLElement {
  const el = document.createElement('section');
  el.className = 'ui-panel';
  const h = document.createElement('h2');
  h.className = 'ui-panel__title';
  h.textContent = title;
  el.append(h, ...children);
  return el;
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

export interface NumberInputHandle {
  el: HTMLInputElement;
  set(value: number): void;
}

/** Calls onChange only with valid values (> min); reverts to last valid value on blur. */
export function NumberInput(
  value: number,
  onChange: (v: number) => void,
  opts: { min?: number; step?: number } = {},
): NumberInputHandle {
  const el = document.createElement('input');
  el.type = 'number';
  el.className = 'ui-input';
  el.min = String(opts.min ?? 0);
  el.step = String(opts.step ?? 'any');
  let last = value;
  el.value = String(value);
  el.addEventListener('input', () => {
    const v = el.valueAsNumber;
    if (isFinite(v) && v > (opts.min ?? 0)) {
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
