// One quiet loader for every wait: a short line that slides under a status label.
(() => {
  class CartJoinLoader extends HTMLElement {
    connectedCallback() {
      if (this.firstElementChild) return;
      const bar = document.createElement('span');
      bar.className = 'cj-loader-bar';
      this.append(bar);
      if (this.getAttribute('aria-hidden') === 'true') return;
      const label = document.createElement('span');
      label.className = 'cj-loader-label';
      label.textContent = document.documentElement.lang.startsWith('ar') ? 'جارٍ التحميل' : 'Loading';
      this.setAttribute('role', 'status');
      this.append(label);
    }
  }
  customElements.define('cj-page-loader', CartJoinLoader);
  const emptyRoot = document.querySelector('app-root:empty');
  if (emptyRoot) emptyRoot.append(document.createElement('cj-page-loader'));
})();
