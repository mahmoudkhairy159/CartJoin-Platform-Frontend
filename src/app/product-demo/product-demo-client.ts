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
async function post(url: string, body: object): Promise<Frame> {
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'omit',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(75000),
  });
  if (!response.ok) throw new Error('Guest workspace unavailable');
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
function action(id: string, command: Command) {
  return post(sessionUrl(id) + '/action', command);
}
async function open(role: LiveRole, lang: Locale, viewport: Viewport, view?: ProductView): Promise<Frame> {
  if (view && views[view].role !== role) throw new Error('Unknown workspace destination');
  let frame = await post(sessionsUrl, { role, lang, ...viewport, view });
  if (!view || frame.path === views[view].path) return frame;

  // Older renderers open the role's home first. Use the same shortcuts a visitor can choose there.
  const id = frame.id;
  try {
    if (view === 'catalog') {
      const products = frame.actions.find(a => a.kind === 'a' && a.label === (lang === 'ar' ? 'كل المنتجات' : 'All products'));
      if (!products) throw new Error('The products link is unavailable');
      frame = await action(id, { type: 'activate', id: products.id });
    } else {
      frame = await action(id, { type: 'view', view });
    }
    for (let attempt = 0; frame.path !== views[view].path && attempt < 3; attempt++) {
      // A legacy renderer can return the dashboard while Angular loads its lazy route.
      frame = await action(id, { type: 'resize', ...viewport });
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
