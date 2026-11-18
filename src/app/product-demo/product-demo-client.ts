import views from '../../../scripts/product-demo/views.json';

/** The public tour shares the platform origin. Only its server can open a sample workspace. */
const sessionsUrl = '/product-demo/sessions';

export type LiveRole = 'tenant' | 'vendor' | 'user';
export type Locale = 'en' | 'ar';
export type ProductView = keyof typeof views;
export const productViews = views;
export interface Viewport {
  width: number;
  height: number;
}
export interface LiveAction {
  id: string;
  label: string;
  kind?: string;
  group?: 'screen' | 'navigation';
}
export interface SelectMenu {
  label: string;
  items: { id: string; label: string; selected: boolean; disabled: boolean }[];
}
export interface Frame extends Viewport {
  id: string;
  image: string;
  title: string;
  path: string;
  canBack: boolean;
  actions: LiveAction[];
  selectMenu?: SelectMenu;
  /** Null for a non-editable control. An unnamed editable field returns an empty string. */
  textField?: string | null;
}
export type Command =
  | { type: 'click'; x: number; y: number }
  | { type: 'activate'; id: string }
  | { type: 'key'; key: string }
  | { type: 'text'; text: string }
  | { type: 'scroll'; dy: number; dx?: number; x?: number; y?: number }
  | ({ type: 'resize' } & Viewport)
  | { type: 'view'; view: ProductView }
  | { type: 'back' | 'home' };

function sessionUrl(id: string) {
  return sessionsUrl + '/' + encodeURIComponent(id);
}
export class GuestResponseError extends Error {
  constructor(readonly status: number) {
    super('Guest workspace unavailable');
  }
}
async function post(url: string, body: object, signal?: AbortSignal): Promise<Frame> {
  const timeout = AbortSignal.timeout(75000);
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'omit',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
  });
  if (!response.ok) throw new GuestResponseError(response.status);
  const frame: Frame = await response.json();
  if (
    !frame.id ||
    !/^data:image\/(png|jpeg);base64,/.test(frame.image) ||
    !Number.isInteger(frame.width) ||
    !Number.isInteger(frame.height) ||
    !Array.isArray(frame.actions)
  ) {
    throw new Error('Invalid product frame');
  }
  return frame;
}
function release(id: string) {
  void fetch(sessionUrl(id), { method: 'DELETE', credentials: 'omit', keepalive: true }).catch(() => {});
}
function action(id: string, command: Command, signal?: AbortSignal) {
  return post(sessionUrl(id) + '/action', command, signal);
}
async function open(role: LiveRole, lang: Locale, viewport: Viewport, view?: ProductView, signal?: AbortSignal): Promise<Frame> {
  if (view && views[view].role !== role) throw new Error('Unknown workspace destination');
  const request = { role, lang, ...viewport, view };
  signal?.throwIfAborted();
  // Finish reading the creating response so a workspace switch can release its allocated ID.
  let frame: Frame;
  try {
    frame = await post(sessionsUrl, request);
  } catch (error) {
    // The local reverse proxy can be ready a moment before the renderer at startup.
    signal?.throwIfAborted();
    if (!(error instanceof GuestResponseError) || ![502, 503, 504].includes(error.status)) throw error;
    await new Promise(resolve => setTimeout(resolve, 900));
    signal?.throwIfAborted();
    frame = await post(sessionsUrl, request);
  }
  if (signal?.aborted) {
    release(frame.id);
    signal.throwIfAborted();
  }
  if (!view || frame.path === views[view].path) return frame;

  // Older renderers open the role's home first. Use the same shortcuts a visitor can choose there.
  const id = frame.id;
  try {
    const anchorLabel = view === 'shop' ? views.shop[lang] :
      view === 'catalog' ? (lang === 'ar' ? 'كل المنتجات' : 'All products') : undefined;
    const link = anchorLabel && frame.actions.find(item => item.kind === 'a' && item.label === anchorLabel);
    frame = link
      ? await action(id, { type: 'activate', id: link.id }, signal)
      : await action(id, { type: 'view', view }, signal);
    for (let attempt = 0; frame.path !== views[view].path && attempt < 3; attempt++) {
      // A legacy renderer can return the dashboard while Angular loads its lazy route.
      frame = await action(id, { type: 'resize', ...viewport }, signal);
    }
    if (frame.path !== views[view].path) throw new Error('The requested screen is unavailable');
    return frame;
  } catch (error) {
    release(id);
    throw error;
  }
}
export const guestDemo = {
  open,
  action,
  release,
};
