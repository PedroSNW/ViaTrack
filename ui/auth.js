let client;
export const getSupabase = () => client;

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

    if (new URL(location.href).searchParams.has('error')) {
      notice.textContent = 'O provedor não concluiu o acesso. Tente novamente.';
      history.replaceState(null, '', '/');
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
      const action = event.submitter?.value || 'login';
      const { email, password } = Object.fromEntries(new FormData(form));
      const buttons = Array.from(form.querySelectorAll('button'));
      buttons.forEach(button => button.disabled = true);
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
        buttons.forEach(button => button.disabled = false);
      }
    };

    await client.auth.getSession();
  } catch {
    notice.textContent = 'O serviço de login está indisponível. Recarregue a página para tentar novamente.';
  }
}
