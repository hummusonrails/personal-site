import config from '../../astro.config.mjs';

// The dev toolbar has separate headings and reads localStorage itself. Keep
// the visitor tests focused on the UI and scripts shipped to readers.
export default { ...config, devToolbar: { enabled: false } };
