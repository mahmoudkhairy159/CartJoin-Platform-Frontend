/** The public tour shares the platform origin. Only its server can open a sample workspace. */
const sessionsUrl = '/product-demo/sessions';

export type LiveRole = 'tenant' | 'vendor' | 'user';
export type Locale = 'en' | 'ar';
export type ProductView = 'shop' | 'orders' | 'settlements';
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
export const guestDemo = {
  open(role: LiveRole, lang: Locale, viewport: Viewport) {
    return post(sessionsUrl, { role, lang, ...viewport });
  },
  action(id: string, command: Command) {
    return post(sessionUrl(id) + '/action', command);
  },
  release(id: string) {
    void fetch(sessionUrl(id), { method: 'DELETE', credentials: 'omit', keepalive: true }).catch(
      () => {},
    );
  },
};
