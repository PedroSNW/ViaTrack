
import { accountStore, preferences } from './account-store.js';
import { openSession } from './session.js';

export const roleLabel = role => role === 'admin' ? 'Administrador' : 'Cliente';
export const glyph = name => '<svg class="account-icon" aria-hidden="true" viewBox="0 0 24 24"><use href="/media/icons.svg#' + name + '"></use></svg>';
export const accountLinks = [
  ['house','Voltar ao site inicial','/'],
  ['layout-dashboard','Meu dashboard','/painel.html#dashboard'],
  ['user-round','Meu perfil','/painel.html#configuracoes/perfil'],
  ['settings','Configurações','/painel.html#configuracoes'],
  ['palette','Aparência','/painel.html#configuracoes/aparencia'],
  ['accessibility','Acessibilidade','/painel.html#configuracoes/acessibilidade'],
  ['circle-help','Ajuda','/#perguntas']
];

export function paintAvatar(node, store) {
  const initials = store.name.trim().split(/\s+/).slice(0,2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase('pt-BR');
  const url = store.photo;
  const avatarKey = initials + ' ' + url;
  if (node.dataset.avatarKey === avatarKey) return;
  node.dataset.avatarKey = avatarKey;
  node.textContent = initials || 'VT';
  if (!url) return;
  const image = new Image();
  image.alt = '';
  image.referrerPolicy = 'no-referrer';
  image.onerror = () => {
    if (store.fallbackPhoto && image.getAttribute('src') !== store.fallbackPhoto) image.src = store.fallbackPhoto;
    else image.remove();
  };
  image.src = url;
  node.append(image);
}

export function accountToast(message) {
  const toast = document.querySelector('#account-toast');
  clearTimeout(accountToast.timer);
  toast.textContent = message;
  accountToast.timer = setTimeout(() => { toast.textContent = ''; }, 5500);
}

export async function accountSignOut(store, button) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    const {error} = await store.client.auth.signOut({ scope:'local' });
    if (error) throw error;
  } catch { accountToast('Não foi possível sair. Tente novamente.'); }
  finally { button.disabled = false; }
}

export function mountAccountMenu(host, store, { compact = false } = {}) {
  const id = host.id + '-options';
  host.innerHTML = '<button class="account-trigger" type="button" aria-controls="' + id + '" aria-expanded="false">' +
    '<span class="account-avatar"></span><span class="account-trigger-name"></span>' + glyph('chevron-down') + '</button>' +
    '<div class="account-popover" id="' + id + '" hidden><div class="account-menu-identity">' +
    '<span class="account-avatar"></span><div><strong></strong><small></small><span class="account-role"></span></div></div>' +
    '<nav aria-label="Opções da conta">' + accountLinks.map(([icon,label,href]) =>
      '<a href="' + href + '">' + glyph(icon) + '<span>' + label + '</span></a>').join('') +
    '</nav><button class="account-exit" type="button">' + glyph('log-out') + 'Sair da conta</button></div>';
  host.classList.toggle('account-compact', compact);
  const trigger = host.querySelector('.account-trigger');
  const popup = host.querySelector('.account-popover');
  const close = (restore = false) => {
    popup.hidden = true;
    trigger.setAttribute('aria-expanded','false');
    if (restore) trigger.focus();
  };
  function identity() {
    trigger.setAttribute('aria-label', 'Opções da conta de ' + store.name);
    trigger.querySelector('.account-trigger-name').textContent = store.name;
    popup.querySelector('strong').textContent = store.name;
    popup.querySelector('small').textContent = store.user.email || '';
    popup.querySelector('.account-role').textContent = roleLabel(store.role);
    for (const avatar of host.querySelectorAll('.account-avatar')) paintAvatar(avatar, store);
  }
  trigger.onclick = () => {
    if (!popup.hidden) close();
    else {
      popup.hidden = false;
      trigger.setAttribute('aria-expanded','true');
      for (const link of popup.querySelectorAll('a')) {
        if (link.href === location.href) link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      }
    }
  };
  host.onkeydown = event => {
    if (event.key === 'Escape' && !popup.hidden) {
      event.stopPropagation();
      close(true);
    }
  };
  host.onfocusout = event => { if (event.relatedTarget && !host.contains(event.relatedTarget)) close(); };
  popup.querySelector('nav').onclick = event => { if (event.target.closest('a')) close(true); };
  popup.querySelector('.account-exit').onclick = event => void accountSignOut(store, event.currentTarget);
  const outside = event => { if (!event.composedPath().includes(host)) close(); };
  document.addEventListener('click', outside);
  store.updates.addEventListener('change',identity);
  identity();
  return () => {
    document.removeEventListener('click', outside);
    store.updates.removeEventListener('change', identity);
    host.replaceChildren();
  };
}

export async function showPublicAccount() {
  const host = document.querySelector('#public-account');
  const login = document.querySelector('.login-link');
  const signup = document.querySelector('#contact-primary');
  const original = { href:signup.getAttribute('href'), text:signup.textContent };
  const copy = document.querySelector('#contact-copy');
  const originalCopy = copy.textContent;
  let dispose;
  let store;
  let revision = 0;
  try {
    const { client, storageKey } = await openSession();
    client.auth.onAuthStateChange((event, session) => {
      if (store?.user.id === session?.user.id && session) return;
      const next = ++revision;
      setTimeout(async () => {
        if (next !== revision) return;
        dispose?.();
        store?.dispose();
        store = null;
        host.hidden = true;
        login.textContent = session ? 'Acessar plataforma' : 'Entrar';
        if (original.href.includes('modo=cadastro')) {
          signup.href = session ? '/painel.html' : original.href;
          signup.textContent = session ? 'Acessar plataforma' : original.text;
          copy.textContent = session ? 'Acesse sua conta ou explore a demonstração com a frota de exemplo.' : originalCopy;
        }
        preferences.use(session?.user.id ?? null, storageKey);
        if (!session) return;
        let data;
        try { ({ data } = await client.rpc('is_viatrack_administrator')); } catch {}
        if (next !== revision) return;
        store = accountStore(client,session.user,data === true ? 'admin' : 'client',storageKey);
        dispose = mountAccountMenu(host,store,{compact:true});
        host.hidden = false;
      },0);
    });
  } catch {}
}

