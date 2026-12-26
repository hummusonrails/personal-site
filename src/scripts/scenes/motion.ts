const key = 'portfolio-motion';

export function motionPreference() {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let enabled = !preference.matches;
  try { if (sessionStorage.getItem(key) === 'pause') enabled = false; } catch { /* optional */ }
  return {
    get enabled() { return enabled; },
    bind(button: HTMLButtonElement, changed: (on: boolean) => void) {
      function apply(on: boolean) {
        enabled = on;
        const label = on ? 'Pause motion' : 'Enable motion';
        button.toggleAttribute('data-paused', !on);
        button.setAttribute('aria-label', label);
        button.title = label;
        button.hidden = false;
        button.closest('.scene')?.toggleAttribute('data-still', !on);
        changed(on);
      }
      apply(enabled);
      button.addEventListener('click', () => {
        apply(!enabled);
        try {
          if (enabled) sessionStorage.removeItem(key);
          else sessionStorage.setItem(key, 'pause');
        } catch { /* optional */ }
      });
      preference.addEventListener('change', () => apply(!preference.matches));
      window.addEventListener('pageshow', e => {
        if (e.persisted) apply(motionPreference().enabled);
      });
    },
  };
}
