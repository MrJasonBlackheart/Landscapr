import { gridMeters, type Pt } from '../model/plan';
import type { Store } from '../store/store';
import { Button, Section, TextInput } from '../ui/components';
import { applyOps, parseCommand, validateOps, type Parsed } from './ops';

interface Msg {
  role: 'user' | 'assistant';
  text: string;
  /** Set on replies that changed the plan, so the change can be undone from the chat. */
  changed?: boolean;
}

const key = (id: string) => `landscapr:chat:${id}`;
const MAX_MSGS = 100;
let counter = 0;
const newId = () => `c${Date.now().toString(36)}${(counter++).toString(36)}`;

/** Where replies come from. Today a built-in rule parser; the AI service plugs in here and returns the same ops. */
export type Responder = (text: string, store: Store) => Promise<Parsed>;
export const localResponder: Responder = async (text, store) => parseCommand(text, store.plan);

/** Chat that edits the plan through validated ops. History is kept per project on this device and is not shared. */
export function createChatPanel(store: Store, center: () => Pt, respond: Responder = localResponder): { el: HTMLElement; refresh(): void } {
  const log = document.createElement('div');
  log.className = 'ui-chat__log';
  let loaded = '';
  let msgs: Msg[] = [];

  const load = () => {
    if (loaded === store.currentId) return;
    loaded = store.currentId;
    try {
      msgs = JSON.parse(localStorage.getItem(key(loaded)) ?? '[]');
    } catch {
      msgs = [];
    }
    draw();
  };
  const save = () => {
    if (store.readOnly) return;
    try {
      localStorage.setItem(key(loaded), JSON.stringify(msgs.slice(-MAX_MSGS)));
    } catch {
      /* storage full: history just isn't kept */
    }
  };
  function draw() {
    log.replaceChildren(
      ...msgs.map((m, i) => {
        const row = document.createElement('div');
        row.className = `ui-chat__msg ui-chat__msg--${m.role}`;
        row.textContent = m.text;
        if (m.changed && i === msgs.length - 1) {
          const undo = Button('Undo', () => {
            store.undo();
            msgs[i] = { ...m, changed: false };
            msgs.push({ role: 'assistant', text: 'Undone.' });
            save();
            draw();
          });
          undo.classList.add('ui-chat__undo');
          row.append(undo);
        }
        return row;
      }),
    );
    log.scrollTop = log.scrollHeight;
  }

  let busy = false;
  async function send() {
    const text = input.el.value.trim();
    if (!text || busy || store.readOnly) return;
    input.el.value = '';
    busy = true;
    msgs.push({ role: 'user', text });
    draw();
    let reply: Msg;
    try {
      const parsed = await respond(text, store);
      const { ok, errors } = validateOps(store.plan, parsed.ops);
      if (ok.length) {
        const out = applyOps(store.plan, ok, { center: center(), step: gridMeters(store.plan.settings), newId });
        store.setPlan(out.plan);
        store.setEditor({ selectedIds: out.touched, tool: 'select' });
      }
      const skipped = errors.length ? ` (${errors.length} change${errors.length > 1 ? 's' : ''} skipped: ${errors[0]})` : '';
      reply = { role: 'assistant', text: parsed.reply + skipped, changed: ok.length > 0 };
    } catch {
      reply = { role: 'assistant', text: 'Something went wrong. Nothing was changed.' };
    }
    msgs.push(reply);
    busy = false;
    save();
    draw();
  }

  const input = TextInput('', () => undefined, 'Ask for a change');
  input.el.addEventListener('keydown', (e) => e.key === 'Enter' && send());
  const row = document.createElement('div');
  row.className = 'ui-inline';
  row.append(input.el, Button('Send', send));
  const el = Section('Assistant', log, row);
  load();
  return { el, refresh: load };
}
