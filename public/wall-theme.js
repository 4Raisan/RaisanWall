(() => {
  const key = 'raisanwall-theme';
  const root = document.documentElement;
  const themes = ['lavender', 'newsprint', 'terminal', 'tide', 'orchard', 'signal', 'signal-yellow'];
  let selected = 'terminal';
  try {
    const saved = localStorage.getItem(key);
    if (themes.includes(saved)) selected = saved;
  } catch {}
  root.dataset.theme = selected;

  document.addEventListener('DOMContentLoaded', () => {
    const swatches = document.querySelectorAll('[data-theme-button]');
    function apply(theme) {
      root.dataset.theme = theme;
      swatches.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.themeButton === theme)));
    }
    apply(selected);
    swatches.forEach(button => button.addEventListener('click', () => {
      selected = button.dataset.themeButton;
      apply(selected);
      try { localStorage.setItem(key, selected); } catch {}
    }));
  });
})();
