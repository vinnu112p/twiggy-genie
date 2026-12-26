import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

gsap.registerPlugin(ScrollTrigger)

export function startLandingMotion(root: HTMLElement) {
  const media = gsap.matchMedia(root)
  media.add('(prefers-reduced-motion: no-preference)', () => {
    const lenis = new Lenis({ smoothWheel: true, lerp: 0.115 })
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (seconds: number) => lenis.raf(seconds * 1000)
    gsap.ticker.add(tick)

    const hero = root.querySelector('[data-hero-meal]')
    if (hero)
      gsap.to(hero, {
        yPercent: 9,
        rotation: -8,
        ease: 'none',
        scrollTrigger: {
          trigger: '.landingHero',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      })

    for (const section of root.querySelectorAll('[data-reveal]')) {
      gsap.from(section, {
        y: 31,
        opacity: 0,
        duration: 0.65,
        ease: 'power2.out',
        scrollTrigger: { trigger: section, start: 'top 95%', once: true },
      })
    }
    return () => {
      gsap.ticker.remove(tick)
      lenis.destroy()
    }
  })
  return () => media.revert()
}
