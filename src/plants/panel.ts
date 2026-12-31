import { PLANTS, TYPES, type Plant, type PlantType, type Water } from './data';
import { zoneLabel, type Site } from './climate';
import { matchPlants, type Query } from './match';
import { Button, Panel, Select, TextInput, Toggle } from '../ui/components';

export interface PlantDeps {
  place(p: Plant): void;
  /** Highlights where a plant fits on the plan; null clears it. */
  showFit(p: Plant | null): void;
  unit: () => 'ft' | 'in' | 'm' | 'cm';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SUN: Record<string, [string, number | null]> = {
  any: ['Any sun', null],
  full: ['Full sun', 8],
  part: ['Part sun', 5],
  pshade: ['Part shade', 3],
  shade: ['Shade', 1],
};
const LIMIT = 40;

/** Searchable plant list with sun, zone and region matching. Built on demand. */
export function createPlantsPanel(deps: PlantDeps) {
  let site: Site | null = null;
  let spot: number | null = null;
  let open: string | null = null;
  let fit: string | null = null;
  const q: Query & { sun: string } = { sun: 'any' };
  let zoneOnly = true;

  const siteLine = document.createElement('p');
  siteLine.className = 'ui-hint';
  const search = TextInput('', (v) => ((q.text = v), render()), 'Search plants');
  search.el.addEventListener('input', () => ((q.text = search.el.value), render()));
  const type = Select<string>([{ value: '', label: 'All types' }, ...TYPES], '', (v) => ((q.type = (v || null) as PlantType | null), render()));
  const sun = Select<string>([...Object.entries(SUN).map(([value, [label]]) => ({ value, label })), { value: 'spot', label: 'This spot' }], 'any', (v) => {
    q.sun = v;
    render();
  });
  const spotOpt = sun.el.options[sun.el.options.length - 1];
  spotOpt.hidden = true;
  const water = Select<string>(
    [{ value: '', label: 'Any water' }, { value: 'low', label: 'Low water' }, { value: 'medium', label: 'Medium water' }, { value: 'high', label: 'High water' }],
    '',
    (v) => ((q.water = (v || null) as Water | null), render()),
  );
  const height = Select<string>(
    [{ value: '', label: 'Any height' }, { value: 'short', label: 'Under 1.5 ft' }, { value: 'medium', label: '1.5 – 5 ft' }, { value: 'tall', label: 'Over 5 ft' }],
    '',
    (v) => ((q.height = (v || null) as Query['height']), render()),
  );
  const bloom = Select<string>(
    [{ value: '', label: 'Any bloom' }, ...MONTHS.map((m, i) => ({ value: String(i + 1), label: `Blooms ${m}` }))],
    '',
    (v) => ((q.bloomMonth = v ? +v : null), render()),
  );
  const pair = (a: HTMLElement, b: HTMLElement) => {
    const d = document.createElement('div');
    d.className = 'ui-row';
    d.append(a, b);
    return d;
  };
  const zoneToggle = Toggle('My zone only', true, (v) => ((zoneOnly = v), render()));
  const edible = Toggle('Edible', false, (v) => ((q.edible = v), render()));
  const native = Toggle('Native only', false, (v) => ((q.nativeOnly = v), render()));
  const count = document.createElement('p');
  count.className = 'ui-hint';
  const list = document.createElement('div');
  list.className = 'ui-list ui-plants';

  const el = Panel('Plants', siteLine, search.el, pair(type.el, sun.el), pair(water.el, height.el), bloom.el, zoneToggle.el, edible.el, native.el, count, list);

  const m = (v: number) => (deps.unit() === 'm' || deps.unit() === 'cm' ? `${+v.toFixed(1)} m` : `${+(v * 3.281).toFixed(1)} ft`);
  const sunText = (p: Plant) => (p.sun[1] >= 24 ? `${p.sun[0]}+ h sun` : `${p.sun[0]}–${p.sun[1]} h sun`);

  function card(p: Plant, isNative: boolean) {
    const d = document.createElement('div');
    d.className = 'ui-plant';
    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'ui-plant__head';
    head.setAttribute('aria-expanded', String(open === p.id));
    head.innerHTML = '<span></span><small></small>';
    head.firstElementChild!.textContent = p.name;
    if (isNative) {
      const b = document.createElement('em');
      b.className = 'ui-badge';
      b.textContent = 'Native';
      head.firstElementChild!.append(b);
    }
    head.lastElementChild!.textContent = `${TYPES.find((t) => t.value === p.type)!.label.replace(/s$/, '')} · ${sunText(p)}`;
    head.addEventListener('click', () => ((open = open === p.id ? null : p.id), render()));
    d.append(head);
    if (open === p.id) {
      const info = document.createElement('div');
      info.className = 'ui-plant__body';
      const bloomText = p.bloom ? `Blooms ${MONTHS[p.bloom[0] - 1]}–${MONTHS[p.bloom[1] - 1]}` : 'Grown for foliage';
      info.innerHTML = '<i></i><p></p>';
      info.firstElementChild!.textContent = p.latin;
      info.lastElementChild!.textContent = `${sunText(p)} · ${p.water} water · ${m(p.height)} tall, ${m(p.spread)} wide · zones ${p.zones[0]}–${p.zones[1]} · ${bloomText}${p.edible ? ' · edible' : ''}`;
      const acts = document.createElement('div');
      acts.className = 'ui-row';
      const fitBtn = Button(fit === p.id ? 'Hide fit' : 'Show where it fits', () => {
        fit = fit === p.id ? null : p.id;
        deps.showFit(fit ? p : null);
        render();
      });
      acts.append(fitBtn, Button('Place in plan', () => deps.place(p)));
      info.append(acts);
      d.append(info);
    }
    return d;
  }

  function render() {
    siteLine.textContent = site
      ? `${site.zone ? `Zone ${zoneLabel(site.zone)}${site.source === 'estimate' ? ' (approx.)' : ''}` : 'Zone unknown'}${site.lastFrost ? ` · last frost ${site.lastFrost}` : ''}${site.firstFrost ? ` · first ${site.firstFrost}` : ''}${site.state ? ` · ${site.state}` : ''}`
      : 'Looking up your climate…';
    zoneToggle.el.hidden = !site?.zone;
    const sunHours = q.sun === 'spot' ? spot : SUN[q.sun]?.[1] ?? null;
    const res = matchPlants(PLANTS, { ...q, sunHours, zone: zoneOnly ? site?.zone : null, region: site?.region });
    count.textContent = `${res.length} plant${res.length === 1 ? '' : 's'}${res.length > LIMIT ? ` · showing ${LIMIT}` : ''}`;
    list.replaceChildren(...res.slice(0, LIMIT).map((r) => card(r.plant, r.native)));
  }

  render();
  return {
    el,
    setSite(s: Site | null) {
      site = s;
      render();
    },
    /** Opens the panel filtered to a spot's average growing-season sun. */
    openWith(hours: number) {
      spot = hours;
      spotOpt.hidden = false;
      spotOpt.textContent = `This spot (${hours.toFixed(1)} h)`;
      sun.set('spot');
      q.sun = 'spot';
      render();
      if (el.classList.contains('ui-panel--closed')) (el.querySelector('.ui-panel__chevron') as HTMLElement).click();
      el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    },
    clearFit() {
      fit = null;
      render();
    },
  };
}
