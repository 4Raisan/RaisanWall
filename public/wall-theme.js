(() => {
  const key = 'raisanwall-theme';
  const root = document.documentElement;
  const themeColors = {
    'signal-yellow': '#f8e56b',
    orchid: '#e6dcff',
    terminal: '#07110c',
    ember: '#191410',
    white: '#ffffff',
    dark: '#09090b',
    ocean: '#c7eaff',
  };
  let selected = root.dataset.theme || 'ocean';
  try {
    const saved = localStorage.getItem(key);
    if (Object.hasOwn(themeColors, saved)) selected = saved;
  } catch {}
  root.dataset.theme = selected;
  const color = document.querySelector('meta[name="theme-color"]');
  if (color && themeColors[selected]) color.setAttribute('content', themeColors[selected]);

  const covers = [];
  window.__rwCovers = covers;
  document.addEventListener('load', (event) => {
    const img = event.target;
    if (img instanceof HTMLImageElement && img.hasAttribute('data-cover-fit')) covers.push(img);
  }, true);

  document.addEventListener('DOMContentLoaded', () => {
    const swatches = document.querySelectorAll('[data-theme-button]');
    function apply(theme, animate) {
      if (animate) root.dataset.themeAnimate = '1';
      root.dataset.theme = theme;
      if (color && themeColors[theme]) color.setAttribute('content', themeColors[theme]);
      swatches.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.themeButton === theme)));
    }
    apply(selected, false);
    swatches.forEach(button => button.addEventListener('click', () => {
      selected = button.dataset.themeButton;
      apply(selected, true);
      try { localStorage.setItem(key, selected); } catch {}
    }));
  });
})();
