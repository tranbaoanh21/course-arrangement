// Runs before the stylesheet/app: explicit defaults, no OS-theme auto-detection.
(() => {
  let theme = 'light';
  let locale = 'vi';
  try {
    const preferences = JSON.parse(localStorage.getItem('hcmut-planner:preferences:v1') || 'null');
    if (preferences && preferences.theme === 'dark') theme = 'dark';
    if (preferences && preferences.locale === 'en') locale = 'en';
  } catch { /* Defaults also work with blocked storage. */ }
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.lang = locale;
  document.documentElement.style.colorScheme = theme;
})();
