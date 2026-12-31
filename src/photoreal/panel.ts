import { withoutViewpoint, type Pt, type PhotoRef } from '../model/plan';
import type { Store } from '../store/store';
import { deletePhoto, loadPhoto, savePhoto } from '../store/photos';
import { generateRender, getPrompt, setPrompt } from './renders';
import { Button, ICONS, IconButton, Panel, Section, Segmented, Select, TextInput } from '../ui/components';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Viewpoints and reference photos for the photoreal render. Loaded on demand. */
export function createPhotorealPanel(store: Store, placeViewpoint: () => void, center: () => Pt): { el: HTMLElement; refresh(): void } {
  const vpList = document.createElement('div');
  vpList.className = 'ui-list';
  const photoGrid = document.createElement('div');
  photoGrid.className = 'ui-thumbs';
  const urls = new Map<string, string>();
  let kind: PhotoRef['kind'] = 'space';

  const file = document.createElement('input');
  file.type = 'file';
  file.accept = 'image/*';
  file.multiple = true;
  file.hidden = true;
  file.addEventListener('change', async () => {
    const added: PhotoRef[] = [];
    for (const f of Array.from(file.files ?? [])) {
      const id = uid();
      try {
        await savePhoto(id, f);
        added.push({ id, kind, name: f.name.replace(/\.[^.]+$/, '') });
      } catch {
        /* unreadable image: skip it */
      }
    }
    file.value = '';
    if (added.length) store.setPlan({ ...store.plan, photos: [...(store.plan.photos ?? []), ...added] });
  });

  const kinds = Segmented<PhotoRef['kind']>(
    [
      { value: 'space', label: 'My space' },
      { value: 'inspiration', label: 'Inspiration' },
    ],
    kind,
    (k) => (kind = k),
  );

  function thumb(p: PhotoRef): HTMLElement {
    const cell = document.createElement('div');
    cell.className = 'ui-thumb';
    const img = document.createElement('img');
    img.alt = p.name;
    img.title = `${p.kind === 'space' ? 'My space' : 'Inspiration'}: ${p.name}`;
    const cached = urls.get(p.id);
    if (cached) img.src = cached;
    else
      loadPhoto(p.id).then((b) => {
        if (!b) return;
        const u = URL.createObjectURL(b);
        urls.set(p.id, u);
        img.src = u;
      });
    const del = IconButton('Remove photo', ICONS.trash, () => {
      deletePhoto(p.id);
      const u = urls.get(p.id);
      if (u) URL.revokeObjectURL(u);
      urls.delete(p.id);
      store.setPlan({ ...store.plan, photos: store.plan.photos?.filter((x) => x.id !== p.id) });
    }, { variant: 'danger' });
    cell.append(img, del);
    const vps = store.plan.viewpoints ?? [];
    if (p.kind === 'space' && vps.length) {
      const pick = Select([{ value: '', label: 'Any spot' }, ...vps.map((v) => ({ value: v.id, label: v.name }))], p.viewpointId ?? '', (v) =>
        store.setPlan({ ...store.plan, photos: store.plan.photos?.map((x) => (x.id === p.id ? { ...x, viewpointId: v || undefined } : x)) }),
      );
      cell.append(pick.el);
    }
    return cell;
  }

  const style = TextInput(getPrompt(store.currentId), (t) => setPrompt(styleFor, t), 'Describe the look');
  let vpSig = '';
  let photoSig = '';
  let styleFor = store.currentId;
  function refresh() {
    if (styleFor !== store.currentId) {
      styleFor = store.currentId;
      style.el.value = getPrompt(styleFor);
    }
    const { viewpoints = [], photos = [] } = store.plan;
    // The name inputs are rebuilt only when viewpoints are added or removed, so typing is never interrupted.
    const ids = viewpoints.map((v) => v.id).join();
    if (ids !== vpSig) {
      vpSig = ids;
      vpList.replaceChildren(
        ...viewpoints.map((v) => {
          const row = document.createElement('div');
          row.className = 'ui-inline';
          const name = TextInput(v.name, (t) =>
            store.setPlan({ ...store.plan, viewpoints: store.plan.viewpoints?.map((x) => (x.id === v.id ? { ...x, name: t } : x)) }),
          );
          row.append(name.el, IconButton('Generate photoreal', ICONS.spark, () => generateRender(store.plan, store.currentId, v, style.el.value)), IconButton('View 360°', ICONS.eye, () => import('./viewer').then((m) => m.openViewer(store, v.id))), IconButton('Delete viewpoint', ICONS.trash, () => store.setPlan(withoutViewpoint(store.plan, v.id)), { variant: 'danger' }));
          return row;
        }),
      );
    }
    const next = JSON.stringify([photos, viewpoints.map((v) => [v.id, v.name])]);
    if (next !== photoSig) {
      photoSig = next;
      photoGrid.replaceChildren(...photos.map(thumb));
    }
  }

  const el = Panel(
    'Photoreal',
    Button('Add viewpoint', placeViewpoint),
    vpList,
    style.el,
    Section('Photos', kinds.el, Button('Add photos', () => file.click()), photoGrid, file),
  );
  refresh();
  // The assistant lives in this box, under Photos, and loads separately.
  import('./chat').then(({ createChatPanel }) => {
    const chat = createChatPanel(store, center);
    el.append(chat.el);
    store.subscribe(chat.refresh);
  });
  return { el, refresh };
}
