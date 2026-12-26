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
  hero.imageSrcset = '/chilli-paneer-hero-small.webp 600w, /chilli-paneer-hero.webp 960w'
  hero.imageSizes = '(max-width: 730px) 490px, (max-width: 1000px) 50vw, 680px'
  hero.fetchPriority = 'high'
  document.head.append(hero)
}
