
(() => {
  const defaults = { theme:'auto', text:'normal', contrast:false, motion:false, links:false, simple:false, density:'comfortable', sidebar:'expanded', mapLabels:false, start:'overview' };
  const options = { theme:['light','dark','auto'], text:['normal','large','extra'], density:['comfortable','compact'], sidebar:['expanded','collapsed'], start:['overview','vehicles'] };
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const clean = source => Object.fromEntries(Object.entries(source ?? {}).filter(([key,value]) =>
    Object.hasOwn(defaults, key) && (options[key]?.includes(value) ?? typeof value === 'boolean')));
  const active = read('viatrack.active');
  let owner = active?.id && read(active.storageKey)?.user?.id === active.id ? active.id : null;
  const cache = id => 'viatrack.preferences.' + (id || 'visitor');
  let values;
  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = new EventTarget();
  motion.matches = systemMotion.matches;
  function apply(source) {
    values = { ...defaults, ...clean(source) };
    const root = document.documentElement;
    Object.assign(root.dataset, values);
    root.dataset.theme = values.theme === 'auto' ? (systemTheme.matches ? 'dark' : 'light') : values.theme;
    const nextMotion = values.motion || systemMotion.matches;
    root.dataset.motion = nextMotion;
    if (nextMotion !== motion.matches) {
      motion.matches = nextMotion;
      motion.dispatchEvent(new Event('change'));
    }
    dispatchEvent(new CustomEvent('viatrack:preferences', { detail:values }));
  }
  window.viatrackPreferences = {
    defaults, clean, read, save, motion,
    get values() { return values; },
    use(id, storageKey) {
      owner = id;
      save('viatrack.active', id ? { id, storageKey } : null);
      apply(read(cache(id)));
    },
    set(source) { apply(source); save(cache(owner), values); }
  };
  systemTheme.addEventListener('change', () => apply(values));
  systemMotion.addEventListener('change', () => apply(values));
  apply(read(cache(owner)));
})();

