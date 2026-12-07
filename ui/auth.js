let client;
export const getSupabase = () => client;

function prepareForm(gate, form, notice) {
  const modes = gate.querySelector('.auth-mode');
  const submit = form.querySelector('#auth-submit');
  const password = form.elements.password;
  const hint = form.querySelector('.password-hint');
  const title = gate.querySelector('#auth-title');
  const intro = gate.querySelector('#auth-intro');

  function setMode(mode) {
    const signup = mode === 'signup';
    submit.value = mode;
    submit.textContent = signup ? 'Criar minha conta' : 'Entrar';
    password.autocomplete = signup ? 'new-password' : 'current-password';
    password.value = '';
    hint.hidden = !signup;
    title.textContent = signup ? 'Crie sua conta' : 'Acesse sua conta';
    intro.textContent = signup
      ? 'Cadastre-se para acessar a área do cliente ViaTrack.'
      : 'Consulte os veículos e equipamentos vinculados ao seu perfil.';
    modes.querySelectorAll('button').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.authMode === mode));
    });
  }

  const page = new URL(location.href);
  setMode(page.searchParams.get('modo') === 'cadastro' ? 'signup' : 'login');
  modes.hidden = false;
  modes.addEventListener('click', event => {
    const mode = event.target.closest('[data-auth-mode]')?.dataset.authMode;
    if (!mode || submit.value === mode) return;
    setMode(mode);
    history.replaceState(null, '', page.pathname + (mode === 'signup' ? '?modo=cadastro' : ''));
    notice.textContent = '';
  });
  return { submit, modes };
}

export async function prepareAuth(onRole) {
  const gate = document.querySelector('#auth-gate');
  const shell = document.querySelector('.shell');
  const notice = gate.querySelector('[role=status]');
  try {
    const response = await fetch('/api/auth-config.json');
    if (!response.ok) throw new Error();
    const config = await response.json();
    if (!config.enabled) {
      throw new Error('Autenticação desativada');
    }

    client = window.supabase.createClient(config.url, config.publishableKey, {
      auth: { flowType: 'pkce' }
    });
    const form = gate.querySelector('form');
    form.hidden = false;
    const { submit, modes } = prepareForm(gate, form, notice);
    const redirectTo = new URL('/', location.origin).href;
    const signOut = document.querySelector('.logout');

    let activeUserId = null;
    let sessionRevision = 0;

    async function showAccount(userId, revision) {
      let role = 'client';
      try {
        const { data, error } = await client.rpc('is_viatrack_administrator');
        if (!error && data === true) role = 'admin';
      } catch {
        // A failed role lookup grants only client access.
      }
      if (sessionRevision !== revision || activeUserId !== userId) return;
      gate.hidden = true;
      shell.hidden = false;
      onRole(role);
    }

    client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        ++sessionRevision;
        activeUserId = null;
        shell.hidden = true;
        location.replace('/');
        return;
      }
      const userId = session?.user.id ?? null;
      if (!userId || userId === activeUserId) return;
      activeUserId = userId;
      const revision = ++sessionRevision;
      gate.hidden = false;
      shell.hidden = true;
      notice.textContent = 'Carregando perfil…';
      // Supabase Auth callbacks run while the session lock is held.
      setTimeout(() => void showAccount(userId, revision), 0);
    });

    const callback = new URL(location.href);
    const failedCallback = ['error', 'error_code'].some(key => callback.searchParams.has(key)) ||
      /(?:^#|&)error=/.test(callback.hash);
    if (failedCallback) {
      notice.textContent = 'O provedor não concluiu o acesso. Tente novamente.';
      history.replaceState(null, '', callback.pathname);
    } else {
      notice.textContent = '';
    }

    signOut.onclick = async event => {
      event.preventDefault();
      const { error } = await client.auth.signOut();
      if (error) window.alert('Não foi possível sair. Tente novamente.');
    };

    form.onsubmit = async event => {
      event.preventDefault();
      const action = event.submitter?.value || submit.value;
      const { email, password } = Object.fromEntries(new FormData(form));
      const buttons = [...form.querySelectorAll('button'), ...modes.querySelectorAll('button')];
      buttons.forEach(button => button.disabled = true);
      form.setAttribute('aria-busy', 'true');
      notice.textContent = 'Validando acesso…';
      try {
        const result = action === 'google'
          ? await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
          : action === 'signup'
            ? await client.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirectTo } })
            : await client.auth.signInWithPassword({ email: email.trim(), password });
        if (result.error) {
          notice.textContent = action === 'google'
            ? 'O acesso com Google está indisponível. Tente novamente ou use e-mail.'
            : result.error.code === 'email_not_confirmed'
              ? 'Confirme seu e-mail antes de entrar.'
              : 'Não foi possível concluir. Confira o e-mail e a senha e tente novamente.';
        } else if (action === 'signup' && !result.data.session) {
          form.reset();
          notice.textContent = 'Confira sua caixa de entrada para confirmar o cadastro.';
        } else {
          form.reset();
          notice.textContent = '';
        }
      } catch {
        notice.textContent = 'Falha de conexão. Tente novamente.';
      } finally {
        form.removeAttribute('aria-busy');
        buttons.forEach(button => button.disabled = false);
      }
    };

    await client.auth.getSession();
  } catch {
    notice.textContent = 'O serviço de login está indisponível. Recarregue a página para tentar novamente.';
  }
}
