import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

gsap.registerPlugin(ScrollTrigger)

export function startLandingMotion(root: HTMLElement) {
  const media = gsap.matchMedia(root)
  media.add('(prefers-reduced-motion: no-preference)', () => {
    const lenis = new Lenis({ smoothWheel: true, lerp: 0.13 })
    lenis.on('scroll', ScrollTrigger.update)
    const scrollToSection = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return
      if (!(event.target instanceof Element)) return
      const link = event.target.closest<HTMLAnchorElement>(
        'a[href="#menu"], a[href="#how-mcp-works"]',
      )
      const section = link && root.querySelector<HTMLElement>(link.hash)
      if (!link || !section) return
      event.preventDefault()
      const position = window.scrollY
      const target = position + section.getBoundingClientRect().top
      if (location.hash !== link.hash) history.pushState(null, '', link.hash)
      // Focus may have scrolled the header back into view before this click.
      lenis.scrollTo(position, { immediate: true })
      lenis.scrollTo(target)
    }
    root.addEventListener('click', scrollToSection)
    const marquee = root.querySelector<HTMLElement>('.flavorTrack')
    const firstRun = marquee?.firstElementChild
    const marqueeButton = root.querySelector<HTMLElement>('.flavorStrip')
    let runWidth = firstRun?.getBoundingClientRect().width ?? 0
    let distance = 0
    let speed = 48
    const resize = new ResizeObserver(() => {
      runWidth = firstRun?.getBoundingClientRect().width ?? 0
    })
    if (firstRun) resize.observe(firstRun)
    if (marquee) marquee.dataset.driven = 'true'
    const tick = (seconds: number, elapsedMs: number) => {
      lenis.raf(seconds * 1000)
      if (!marquee || !runWidth || !marqueeButton) return
      const elapsed = Math.min(45, elapsedMs)
      const targetSpeed = 48 + Math.min(Math.abs(lenis.velocity) * 12, 235)
      speed += (targetSpeed - speed) * (1 - Math.exp(-elapsed / 210))
      if (marquee.dataset.paused === 'true' || marqueeButton.matches(':hover,:focus-visible'))
        return
      distance = (distance + (speed * elapsed) / 1000) % runWidth
      marquee.style.transform = `translate3d(${-distance}px,0,0)`
    }
    gsap.ticker.add(tick)

    // Conceal the descending ends behind the plate before lifting the chopsticks away.
    const hero = gsap.timeline({
      scrollTrigger: { trigger: '.landingHero', start: 'top top', end: 'bottom 18%', scrub: 0.85 },
      defaults: { ease: 'sine.inOut' },
    })
    hero
      .to('[data-noodle-lift]', { yPercent: 23, xPercent: -10, rotation: -8, duration: 0.56 }, 0)
      .to('[data-hero-plate]', { yPercent: -3, rotation: -3, duration: 0.45 }, 0)
      .to('.heroRim', { opacity: 1, duration: 0.16 }, 0.29)
      .to('.noodleSink', { clipPath: 'inset(0% 0% 51% 0%)', duration: 0.38 }, 0.25)
      .to('[data-hero-plate]', { yPercent: -1, scale: 1.025, rotation: -4.5, duration: 0.24 }, 0.49)
      .to('[data-hero-plate]', { yPercent: 3, scale: 1, duration: 0.25 }, 0.73)
      .to('[data-noodle-lift]', { yPercent: -10, xPercent: 17, rotation: 4, duration: 0.43 }, 0.57)
      .to('[data-noodle-lift]', { opacity: 0, duration: 0.25 }, 0.75)
      .to('.heroLime', { xPercent: -46, yPercent: 36, rotation: -25, duration: 1 }, 0)
      .to('.heroChilli', { xPercent: -25, yPercent: -38, rotation: -31, duration: 1 }, 0)
      .to('.heroScallion', { xPercent: 34, yPercent: -70, rotation: -12, duration: 1 }, 0)

    // Keep the visual beside the readable chapters and choreograph both dish cutouts.
    const story = gsap.timeline({
      scrollTrigger: {
        trigger: '.storyChapters',
        start: 'top 56%',
        end: 'bottom 65%',
        scrub: 0.65,
      },
    })
    story
      .fromTo(
        '.scenePlateNoodles',
        { rotation: -14, scale: 0.88 },
        { rotation: 11, scale: 1, duration: 0.4 },
        0,
      )
      .to('.sceneLime', { xPercent: -112, yPercent: 39, rotation: -49, duration: 0.6 }, 0.08)
      .to('.sceneCoriander', { xPercent: -28, yPercent: -40, rotation: -18, duration: 0.85 }, 0)
      .to('.sceneTagPrompt', { opacity: 0, y: -20, duration: 0.13 }, 0.24)
      .to('.sceneTagMatch', { opacity: 1, y: 0, duration: 0.16 }, 0.32)
      .to(
        '.scenePlateNoodles',
        { xPercent: -46, yPercent: -13, rotation: -20, opacity: 0, duration: 0.34 },
        0.44,
      )
      .fromTo(
        '.scenePlateDosa',
        { opacity: 0, xPercent: 51, rotation: 20, scale: 0.83 },
        { opacity: 1, xPercent: 0, rotation: -5, scale: 1, duration: 0.34 },
        0.4,
      )
      .to('.sceneTagMatch', { opacity: 0, y: -14, duration: 0.14 }, 0.65)
      .to('.scenePlateDosa', { yPercent: -5, rotation: -8, scale: 0.94, duration: 0.2 }, 0.76)
      .to('.sceneTagReview', { opacity: 1, y: 0, duration: 0.21 }, 0.75)

    gsap.fromTo(
      '.cravingStage',
      { '--garnish-x': '34px', '--garnish-y': '76px' },
      {
        '--garnish-x': '0px',
        '--garnish-y': '0px',
        ease: 'none',
        scrollTrigger: { trigger: '.landingEnd', start: 'top bottom', end: 'center center', scrub: 0.75 },
      },
    )

    gsap.fromTo(
      '.mcpPaths path',
      { strokeDashoffset: 100 },
      {
        strokeDashoffset: 0,
        duration: 1,
        scrollTrigger: { trigger: '.mcpPaths', start: 'top 94%', end: 'center 61%', scrub: 0.65 },
      },
    )

    for (const section of root.querySelectorAll('[data-reveal]')) {
      gsap.from(section, {
        y: 30,
        opacity: 0.25,
        duration: 0.65,
        ease: 'power2.out',
        scrollTrigger: { trigger: section, start: 'top 92%', once: true },
      })
    }

    return () => {
      root.removeEventListener('click', scrollToSection)
      gsap.ticker.remove(tick)
      resize.disconnect()
      if (marquee) {
        delete marquee.dataset.driven
        marquee.style.removeProperty('transform')
      }
      lenis.destroy()
    }
  })
  return () => media.revert()
}
