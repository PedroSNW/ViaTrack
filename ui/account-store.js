
export const preferences = window.viatrackPreferences;

export function accountStore(client, user, role, storageKey) {
  const updates = new EventTarget();
  const changed = () => updates.dispatchEvent(new Event('change'));
  const scoped = () => client.from('viatrack_profiles');
  const bucket = client.storage.from('avatars');
  const pendingKey = 'viatrack.pending.' + user.id;
  let profile = {};
  let signedPhoto = '';
  let loaded = false;
  let pending = preferences.clean(preferences.read(pendingKey));
  let sync = '';
  let syncing = false;
  let preferencesReady = false;
  let alive = true;
  let avatarJob = 0;
  preferences.use(user.id, storageKey);

  const remember = () => preferences.save(pendingKey, pending);
  const provider = user.app_metadata?.provider;
  const google = provider === 'google' || user.identities?.some(identity => identity.provider === 'google');
  function providerPhoto() {
    if (!google || profile.avatar_default) return '';
    const source = user.user_metadata?.picture || user.user_metadata?.avatar_url;
    try {
      const url = new URL(source);
      return url.protocol === 'https:' && /^lh\d+\.googleusercontent\.com$/.test(url.hostname) ? url.href : '';
    } catch { return ''; }
  }
  async function updatePhoto() {
    const path = profile.avatar_path;
    const job = ++avatarJob;
    signedPhoto = '';
    if (path) {
      try {
        const { data } = await bucket.createSignedUrl(path, 3600);
        if (alive && job === avatarJob) signedPhoto = data?.signedUrl || '';
      } catch {}
    }
    if (alive && job === avatarJob) changed();
  }

  async function flush() {
    if (!preferencesReady || syncing || !alive || !Object.keys(pending).length) return;
    syncing = true;
    sync = 'Sincronizando preferências…';
    changed();
    const batch = { ...pending };
    try {
      const { error } = await client.from('viatrack_preferences').upsert(
        Object.entries(batch).map(([key,value]) => ({ user_id:user.id, key, value }))
      );
      if (error) throw error;
      for (const [key,value] of Object.entries(batch)) {
        if (pending[key] === value) delete pending[key];
      }
      remember();
      sync = 'Preferências sincronizadas.';
    } catch {
      sync = 'Preferências aplicadas neste dispositivo. Sincronização pendente.';
    } finally {
      syncing = false;
      if (alive) changed();
    }
    if (alive && Object.keys(pending).some(key => batch[key] !== pending[key])) void flush();
  }

  const ready = Promise.allSettled([
    scoped().select('display_name,avatar_path,avatar_default').eq('user_id',user.id).maybeSingle(),
    client.from('viatrack_preferences').select('key,value').eq('user_id',user.id)
  ]).then(([account, saved]) => {
    if (!alive) return;
    preferencesReady = true;
    if (account.status === 'fulfilled' && !account.value.error) {
      profile = account.value.data || {};
      loaded = true;
      void updatePhoto();
    }
    if (saved.status === 'fulfilled' && !saved.value.error) {
      const stored = Object.fromEntries(saved.value.data.map(({key,value}) => [key,value]));
      preferences.set({ ...stored, ...pending });
    } else sync = 'Preferências locais. Sincronização indisponível.';
    changed();
    void flush();
  });

  async function ensureProfile() {
    if (!loaded) throw new Error('O perfil está indisponível. Tente recarregar a página.');
    const { error } = await scoped().upsert({ user_id:user.id }, { ignoreDuplicates:true });
    if (error) throw error;
  }

  async function setAvatar(blob, useDefault = false) {
    await ensureProfile();
    const previous = profile.avatar_path;
    const path = blob ? user.id + '/' + crypto.randomUUID() + '.jpg' : null;
    if (path) {
      const { error } = await bucket.upload(path, blob, { contentType:'image/jpeg' });
      if (error) throw error;
    }
    let result;
    try {
      const mutation = scoped().update({ avatar_path:path, avatar_default:useDefault }).eq('user_id',user.id).eq('avatar_default',profile.avatar_default ?? false);
      result = await (previous ? mutation.eq('avatar_path',previous) : mutation.is('avatar_path',null)).select('avatar_path,avatar_default').maybeSingle();
    } catch (error) {
      // A transport failure can leave the update committed. Verify before deleting the upload.
      const check = await scoped().select('avatar_path,avatar_default').eq('user_id',user.id).maybeSingle();
      if (check.error) throw error;
      result = check.data?.avatar_path === path && check.data?.avatar_default === useDefault ? check : { error };
    }
    if (result.error || !result.data) {
      const check = await scoped().select('avatar_path,avatar_default').eq('user_id',user.id).maybeSingle();
      if (!check.error && check.data?.avatar_path === path && check.data.avatar_default === useDefault) result = check;
      else {
        if (path && !check.error && check.data?.avatar_path !== path) await bucket.remove([path]);
        throw new Error('A foto não foi atualizada. Recarregue o perfil e tente novamente.');
      }
    }
    Object.assign(profile, result.data);
    await updatePhoto();
    if (previous) {
      try { await bucket.remove([previous]); } catch {}
    }
  }

  window.addEventListener('online', flush);
  return {
    updates, client, user, role, ready, setAvatar,
    get loaded() { return loaded; },
    get sync() { return sync; },
    get name() {
      return [profile.display_name,user.user_metadata?.full_name,user.user_metadata?.name,user.email?.split('@')[0]]
        .find(name => typeof name === 'string' && name.trim())?.trim() || 'Minha conta';
    },
    get photo() { return signedPhoto || providerPhoto(); },
    get fallbackPhoto() { return providerPhoto(); },
    get hasCustom() { return !!profile.avatar_path; },
    get usesDefault() { return profile.avatar_default === true; },
    get method() { return provider === 'email' ? 'E-mail e senha' : google ? 'Google' : 'Não informado'; },
    get hasGoogle() { return google; },
    change(source) {
      Object.assign(pending, preferences.clean(source));
      remember();
      preferences.set({ ...preferences.values, ...pending });
      changed();
      void flush();
    },
    async saveName(name) {
      await ensureProfile();
      const {data,error} = await scoped().update({display_name:name}).eq('user_id',user.id).select('display_name').single();
      if (error) throw error;
      profile.display_name = data.display_name;
      changed();
    },
    dispose() {
      alive = false;
      window.removeEventListener('online', flush);
    }
  };
}

