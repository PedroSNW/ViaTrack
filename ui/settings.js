
import { preferences } from './account-store.js';
import { accountSignOut, accountToast, glyph, paintAvatar, roleLabel } from './account-menu.js';
import { setupAvatar } from './avatar-editor.js';

export const categories = {
  perfil:['user-round','Meu perfil','Gerencie como seu nome e sua foto aparecem na ViaTrack.'],
  aparencia:['palette','Aparência','Escolha a paleta que funciona melhor para você.'],
  acessibilidade:['accessibility','Acessibilidade','Ajuste a leitura, o contraste e o movimento da interface.'],
  preferencias:['sliders-horizontal','Preferências','Organize o espaço de trabalho e a visualização do mapa.'],
  seguranca:['shield-check','Segurança da conta','Consulte seu acesso e gerencie esta sessão.']
};

const toggle = (key, label, description) => '<label class="setting-row"><span><strong>' + label + '</strong><small>' + description +
  '</small></span><input type="checkbox" class="setting-toggle" name="' + key + '"></label>';
const select = (key, label, description, choices) => '<label class="setting-row"><span><strong>' + label + '</strong><small>' + description +
  '</small></span><select name="' + key + '">' + Object.entries(choices).map(([value,text]) => '<option value="' + value + '">' + text + '</option>').join('') + '</select></label>';
const prefs = {
  aparencia:'<fieldset class="theme-options"><legend>Tema</legend>' +
    Object.entries({light:'Claro',dark:'Escuro',auto:'Automático'}).map(([key,label]) => '<label class="theme-choice"><input type="radio" name="theme" value="' + key +
      '"><span aria-hidden="true" class="theme-sample ' + key + '"><i></i><b></b><b></b></span><strong>' + label + '</strong></label>').join('') +
    '</fieldset><p class="setting-note">O modo automático segue a aparência do seu dispositivo.</p>',
  acessibilidade:
    select('text','Tamanho do texto','Ajusta o tamanho dos textos e controles.',{normal:'Padrão',large:'Grande',extra:'Extra grande'}) +
    toggle('contrast','Contraste elevado','Realça textos, contornos e controles.') +
    toggle('motion','Reduzir movimento','Limita animações decorativas e rolagem suave.') +
    toggle('links','Destacar links','Sublinha links para facilitar a identificação.') +
    toggle('simple','Interface simplificada','Reduz elementos decorativos da interface.'),
  preferencias:
    select('density','Densidade','Define o espaçamento nas listas e tabelas.',{comfortable:'Confortável',compact:'Compacta'}) +
    select('sidebar','Barra lateral','Escolhe como a navegação aparece em telas maiores.',{expanded:'Expandida',collapsed:'Recolhida'}) +
    toggle('mapLabels','Exibir nomes no mapa','Mantém os nomes junto aos marcadores de veículos.') +
    select('start','Página inicial da plataforma','Se aplica ao abrir a área autenticada sem um destino específico.',{overview:'Visão geral e mapa',vehicles:'Veículos'})
};
const confirmation = '<dialog class="settings-dialog" aria-labelledby="confirm-title"><form method="dialog"><h3 id="confirm-title"></h3><p></p><div class="setting-actions"><button class="button" value="cancel" autofocus>Cancelar</button><button class="button primary" value="confirm">Confirmar</button></div></form></dialog>';

export function showSettings(root, category, store) {
  const page = categories[category];
  root.innerHTML = '<div class="settings-layout"><nav class="settings-nav" aria-label="Categorias de configurações">' +
    Object.entries(categories).map(([id,[symbol,title]]) => '<a href="#configuracoes/' + id + '"' + (id === category ? ' aria-current="page"' : '') +
      '>' + glyph(symbol) + title + '</a>').join('') +
    '</nav><section class="settings-body" aria-labelledby="settings-title"><h2 id="settings-title" tabindex="-1">' + page[1] +
    '</h2><p class="settings-description">' + page[2] + '</p><div class="settings-content"></div>' + confirmation + '</section></div>';
  const content = root.querySelector('.settings-content');
  const prompt = root.querySelector('.settings-dialog');
  function confirm(title, message, callback) {
    prompt.querySelector('h3').textContent = title;
    prompt.querySelector('p').textContent = message;
    prompt.returnValue = '';
    prompt.addEventListener('close',() => { if (prompt.returnValue === 'confirm') callback(); }, {once:true});
    prompt.showModal();
  }

  if (category === 'perfil') {
    content.innerHTML = '<div class="profile-image-row"><button type="button" class="account-avatar profile-avatar" aria-label="Alterar foto de perfil" disabled></button>' +
      '<div><strong>Foto de perfil</strong><div class="setting-actions"><button class="button" type="button" data-edit-photo disabled>Alterar foto</button>' +
      '<button class="button" type="button" data-view-photo hidden>Visualizar foto</button>' +
      '<button class="button" type="button" data-remove-photo hidden>Remover foto personalizada</button>' +
      '<button class="button" type="button" data-default-photo hidden>Restaurar avatar padrão</button>' +
      '<button class="button" type="button" data-provider-photo hidden>Usar foto do Google</button></div></div></div>' +
      '<form class="profile-form"><label>Nome de exibição<input name="displayName" autocomplete="nickname" minlength="2" maxlength="80" required disabled></label>' +
      '<p data-profile-state role="status"></p><div class="setting-actions"><button class="button primary" disabled>Salvar alterações</button>' +
      '<button class="button" type="button" data-cancel-name disabled>Cancelar</button></div></form>' + accountFacts(store) +
      '<dialog class="settings-dialog" data-avatar-dialog aria-labelledby="crop-title"><h3 id="crop-title">Alterar foto de perfil</h3>' +
      '<p>Escolha uma imagem JPEG, PNG ou WebP de até 5 MB.</p><label>Selecionar imagem <input type="file" accept="image/jpeg,image/png,image/webp"></label>' +
      '<div class="crop-controls" hidden><canvas width="512" height="512" aria-label="Prévia circular do recorte"></canvas>' +
      '<label>Zoom<input type="range" name="zoom" min="1" max="3" step=".05"></label>' +
      '<label>Posição horizontal<input type="range" name="offset-x" min="-100" max="100"></label>' +
      '<label>Posição vertical<input type="range" name="offset-y" min="-100" max="100"></label></div>' +
      '<p role="status"></p><div class="setting-actions"><button type="button" class="button" data-close-photo>Cancelar</button>' +
      '<button type="button" class="button primary" data-save-photo disabled>Salvar foto</button></div></dialog>' +
      '<dialog class="settings-dialog avatar-view" aria-labelledby="view-photo-title"><h3 id="view-photo-title">Foto de perfil</h3>' +
      '<div class="account-avatar"></div><form method="dialog"><button class="button">Fechar</button></form></dialog>';
    const form = content.querySelector('.profile-form');
    const input = form.elements.displayName;
    const save = form.querySelector('button');
    const cancel = form.querySelector('[data-cancel-name]');
    const notice = form.querySelector('[data-profile-state]');
    const editor = content.querySelector('[data-avatar-dialog]');
    const preview = content.querySelector('.avatar-view');
    const mainAvatar = content.querySelector('.profile-avatar');
    const edit = content.querySelector('[data-edit-photo]');
    const view = content.querySelector('[data-view-photo]');
    const remove = content.querySelector('[data-remove-photo]');
    const useDefault = content.querySelector('[data-default-photo]');
    const provider = content.querySelector('[data-provider-photo]');
    let changedName = false;
    let saving = false;
    let avatarSaving = false;
    let attempted = false;
    function refresh() {
      if (!changedName && !saving) input.value = store.name;
      input.disabled = !store.loaded || saving;
      save.disabled = cancel.disabled = !changedName || !store.loaded || saving;
      mainAvatar.disabled = edit.disabled = !store.loaded || avatarSaving;
      view.hidden = !store.photo;
      remove.hidden = !store.hasCustom;
      useDefault.hidden = store.usesDefault || (!store.hasCustom && !store.fallbackPhoto);
      provider.hidden = !store.usesDefault || !store.hasGoogle;
      remove.disabled = useDefault.disabled = provider.disabled = avatarSaving || !store.loaded;
      paintAvatar(mainAvatar,store);
      notice.textContent = saving ? 'Salvando nome…' : !store.loaded ? (attempted ? 'O perfil está indisponível.' : 'Carregando perfil…') :
        changedName ? 'Há alterações no nome que ainda não foram salvas.' : '';
    }
    input.oninput = () => { changedName = input.value !== store.name; input.setCustomValidity(''); refresh(); };
    cancel.onclick = () => { changedName = false; input.setCustomValidity(''); refresh(); input.focus(); };
    form.onsubmit = async event => {
      event.preventDefault();
      const name = input.value.trim().replace(/\s+/g,' ');
      if (name.length < 2 || name.length > 80) {
        input.setCustomValidity('Digite um nome de 2 a 80 caracteres.');
        input.reportValidity();
        return;
      }
      if (saving || !changedName) return;
      saving = true;
      refresh();
      try { await store.saveName(name); changedName = false; accountToast('Nome atualizado.'); }
      catch { accountToast('Não foi possível salvar seu nome.'); }
      finally { saving = false; refresh(); input.focus(); }
    };
    setupAvatar(editor,store);
    editor.addEventListener('photo-saved',() => accountToast('Foto de perfil atualizada.'));
    mainAvatar.onclick = edit.onclick = () => editor.showModal();
    view.onclick = () => { paintAvatar(preview.querySelector('.account-avatar'),store); preview.showModal(); };
    function changeAvatar(mode) {
      confirm('Atualizar avatar?', 'Esta alteração será aplicada à sua conta ViaTrack.', async () => {
        if (avatarSaving) return;
        avatarSaving = true;
        refresh();
        try { await store.setAvatar(null,mode); accountToast('Avatar atualizado.'); }
        catch { accountToast('Não foi possível atualizar o avatar.'); }
        finally { avatarSaving = false; refresh(); }
      });
    }
    remove.onclick = provider.onclick = () => changeAvatar(false);
    useDefault.onclick = () => changeAvatar(true);
    store.updates.addEventListener('change',refresh);
    void store.ready.then(() => { if (content.isConnected) { attempted = true; refresh(); } });
    refresh();
    return () => store.updates.removeEventListener('change',refresh);
  }
  if (category === 'seguranca') {
    content.innerHTML = accountFacts(store) + '<p class="setting-note">A sessão atual está ativa neste navegador.</p>' +
      (store.method === 'Google' ? '<p class="setting-note">A senha do Google é gerenciada na sua conta Google.</p>' :
      store.method === 'E-mail e senha' ? '<form class="profile-form password-form"><label>Nova senha<input type="password" name="newPassword" autocomplete="new-password" minlength="6" required></label><button class="button primary">Alterar senha</button></form>' : '') +
      '<button type="button" class="button signout-current">Encerrar esta sessão</button>';
    const form = content.querySelector('.password-form');
    if (form) form.onsubmit = async event => {
      event.preventDefault();
      const button = form.querySelector('button');
      if (button.disabled) return;
      button.disabled = true;
      try {
        const { error } = await store.client.auth.updateUser({password:form.elements.newPassword.value});
        if (error) throw error;
        form.reset();
        accountToast('Senha alterada.');
      } catch { accountToast('Não foi possível alterar a senha. Entre novamente e tente outra vez.'); }
      finally { button.disabled = false; }
    };
    const signout = content.querySelector('.signout-current');
    signout.onclick = () => confirm('Encerrar esta sessão?', 'Você voltará ao site inicial da ViaTrack.',() => void accountSignOut(store,signout));
    return;
  }
  content.innerHTML = '<form class="settings-form">' + prefs[category] + '</form><p class="setting-note" role="status"></p>' +
    '<button type="button" class="button restore-settings">Restaurar configurações padrão</button>';
  const form = content.querySelector('form');
  const status = content.querySelector('[role=status]');
  function refresh() {
    for (const control of form.elements) {
      const value = preferences.values[control.name];
      if (control.type === 'checkbox') control.checked = value;
      else if (control.type === 'radio') control.checked = control.value === value;
      else if (control.name) control.value = value;
    }
    status.textContent = store.sync;
  }
  form.onchange = event => {
    const control = event.target;
    store.change({[control.name]:control.type === 'checkbox' ? control.checked : control.value});
  };
  content.querySelector('.restore-settings').onclick = () => confirm('Restaurar preferências?', 'A aparência, a acessibilidade e as preferências de interface voltarão aos valores padrão.', () => {
    store.change(preferences.defaults);
    accountToast('Configurações padrão aplicadas.');
  });
  store.updates.addEventListener('change',refresh);
  refresh();
  return () => store.updates.removeEventListener('change',refresh);
}

function accountFacts(store) {
  const date = new Date(store.user.created_at);
  const entries = [
    ['E-mail',store.user.email || 'Não informado'], ['Tipo de conta',roleLabel(store.role)], ['Método de acesso',store.method]
  ];
  if (!Number.isNaN(date.valueOf())) entries.push(['Conta criada em', new Intl.DateTimeFormat('pt-BR',{dateStyle:'long'}).format(date)]);
  const list = document.createElement('dl');
  list.className = 'account-facts';
  for (const [label,value] of entries) {
    const div = document.createElement('div');
    const term = document.createElement('dt'), info = document.createElement('dd');
    term.textContent = label;
    info.textContent = value;
    div.append(term,info);
    list.append(div);
  }
  return list.outerHTML;
}

