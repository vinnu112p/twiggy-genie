try {
  document.documentElement.dataset.theme = localStorage.getItem('twiggy-theme') || 'system'
} catch {
  document.documentElement.dataset.theme = 'system'
}
