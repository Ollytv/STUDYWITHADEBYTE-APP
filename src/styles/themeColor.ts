// src/styles/themeColor.ts
// Keeps the browser / Android address-bar colour in step with the theme.
// Runs once at start-up and again whenever <html> gains or loses the "dark" class.
const LIGHT = '#E8EAED';
const DARK = '#0a0a0a';

function apply(): void {
  const isDark = document.documentElement.classList.contains('dark');
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = isDark ? DARK : LIGHT;
}

apply();
new MutationObserver(apply).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['class'],
});
