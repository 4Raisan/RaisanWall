(() => {
  const key = 'raisanwall-theme';
  const root = document.documentElement;
  let saved;

  try {
    saved = localStorage.getItem(key);
  } catch {
    // The picker still works for this page when storage is unavailable.
  }
  if (saved) root.dataset.theme = saved;

  document.addEventListener('DOMContentLoaded', () => {
    const picker = document.querySelector('#wall-theme');
    if (!picker) return;

    if ([...picker.options].some(option => option.value === saved)) {
      picker.value = saved;
    } else {
      delete root.dataset.theme;
    }

    picker.addEventListener('change', () => {
      root.dataset.theme = picker.value;
      try {
        localStorage.setItem(key, picker.value);
      } catch {
        // Keep the current selection even when it cannot be saved.
      }
    });
    picker.hidden = false;
  });
})();
