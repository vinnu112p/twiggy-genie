try {
  document.documentElement.dataset.theme = localStorage.getItem('twiggy-theme') || 'system'
} catch {
  document.documentElement.dataset.theme = 'system'
}

// Discover the hero image while the landing's JS module is still loading.
if (!['#chat', '#signin', '#mcp', '#signup'].includes(location.hash)) {
  const hero = document.createElement('link')
  hero.rel = 'preload'
  hero.as = 'image'
  hero.imageSrcset = '/noodle-plate-small.webp 560w, /noodle-plate.webp 860w'
  hero.imageSizes = '(max-width: 740px) 86vw, 51vw'
  hero.fetchPriority = 'high'
  document.head.append(hero)
}
