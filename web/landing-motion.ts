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
    const tick = (seconds: number) => lenis.raf(seconds * 1000)
    gsap.ticker.add(tick)

    // Move the lifted bite and plate on separate layers as the hero leaves view.
    const hero = gsap.timeline({
      scrollTrigger: { trigger: '.landingHero', start: 'top top', end: 'bottom 30%', scrub: 0.6 },
    })
    hero
      .to(
        '[data-noodle-lift]',
        { yPercent: 28, xPercent: -13, scale: 0.91, rotation: -14, ease: 'none' },
        0,
      )
      .to('[data-hero-plate]', { yPercent: -8, rotation: -6, ease: 'none' }, 0)
      .to('.heroLime', { xPercent: -54, yPercent: 42, rotation: -25, ease: 'none' }, 0)
      .to('[data-noodle-lift]', { opacity: 0, duration: 0.23, ease: 'power1.in' }, 0.32)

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
      .to('.sceneChilli', { xPercent: 48, yPercent: -45, rotation: 22, duration: 0.65 }, 0)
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
      .to('.sceneTagReview', { opacity: 1, y: 0, duration: 0.19 }, 0.75)
      .to('.sceneOrbit', { rotation: 55, ease: 'none', duration: 1 }, 0)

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
      gsap.ticker.remove(tick)
      lenis.destroy()
    }
  })
  return () => media.revert()
}
