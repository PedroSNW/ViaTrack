
const header = document.querySelector('.site-header');
const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('#site-nav');
const reduceMotion = window.viatrackPreferences.motion;

function setMenu(open, restoreFocus = false) {
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  toggle.querySelector('use').setAttribute('href', '/media/icons.svg#' + (open ? 'x' : 'menu'));
  if (restoreFocus) toggle.focus();
}

function renderIcons(root) {
  for (const placeholder of root.querySelectorAll('[data-lucide]')) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'lucide-icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '/media/icons.svg#' + placeholder.dataset.lucide);
    svg.append(use);
    placeholder.replaceChildren(svg);
  }
}

renderIcons(document);
toggle.hidden = false;
toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
nav.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || toggle.getAttribute('aria-expanded') !== 'true') return;
  setMenu(false);
  const target = document.querySelector(link.hash);
  target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') setMenu(false, true);
});
document.addEventListener('click', event => {
  if (toggle.getAttribute('aria-expanded') === 'true' && !event.composedPath().includes(header)) setMenu(false);
});
window.matchMedia('(max-width: 59rem)').addEventListener('change', () => setMenu(false));
window.addEventListener('scroll', setHeaderState, { passive: true });
function setHeaderState() {
  header.classList.toggle('scrolled', window.scrollY > 12);
}
setHeaderState();

const navLinks = Array.from(nav.querySelectorAll('a'));
const inView = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    navLinks.forEach(link => {
      if (link.hash === '#' + entry.target.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
}, { rootMargin: '-20% 0px -60% 0px' });
navLinks.forEach(link => inView.observe(document.querySelector(link.hash)));

const stories = document.querySelector('#stories');
const storyCards = [...stories.children];
const storyPosition = document.querySelector('#story-position');
function storyIndex() {
  return Math.max(0, Math.min(storyCards.length - 1, Math.round(stories.scrollLeft / stories.clientWidth)));
}
function turnStory(direction) {
  const index = (storyIndex() + direction + storyCards.length) % storyCards.length;
  stories.scrollTo({ left: index * stories.clientWidth, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
}
document.querySelector('#story-prev').addEventListener('click', () => turnStory(-1));
document.querySelector('#story-next').addEventListener('click', () => turnStory(1));
stories.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  turnStory(event.key === 'ArrowLeft' ? -1 : 1);
});
let scrollTimer;
stories.addEventListener('scroll', () => {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    const active = storyIndex();
    storyPosition.textContent = 'Cenário ' + (active + 1) + ' de ' + storyCards.length + '. ' + storyCards[active].querySelector('h3').textContent;
  }, 100);
}, { passive: true });

const contact = document.querySelector('#contact-primary');
const contactActions = document.querySelector('#contact-actions');
const config = document.querySelector('#site-contact');
if (config) {
  const { email, whatsapp } = JSON.parse(config.textContent);
  const direct = whatsapp ? 'https://wa.me/' + whatsapp : 'mailto:' + email;
  let interest = '';
  function updateContact() {
    const topic = interest ? ' sobre ' + interest.toLocaleLowerCase('pt-BR') : '';
    const message = 'Olá! Gostaria de solicitar informações sobre a ViaTrack' + topic + '.';
    contact.href = direct + (whatsapp ? '?text=' : '?subject=ViaTrack&body=') + encodeURIComponent(message);
  }
  contact.textContent = 'Solicitar informações';
  document.querySelector('#contact-copy').textContent = 'Fale com a ViaTrack sobre o seu veículo, sua frota e a compatibilidade do seu equipamento.';
  document.querySelector('#faq-sales').textContent = 'Use o botão Solicitar informações para falar com a ViaTrack sobre a sua operação e consultar as condições comerciais.';
  document.querySelector('.header-actions .button').textContent = 'Solicitar informações';
  if (email && whatsapp) {
    const emailLink = document.createElement('a');
    emailLink.className = 'button button-outline';
    emailLink.href = 'mailto:' + email;
    emailLink.textContent = 'Enviar e-mail';
    contactActions.append(emailLink);
  }
  document.querySelector('#solucoes').addEventListener('click', event => {
    const link = event.target.closest('[data-interest]');
    if (!link) return;
    interest = link.dataset.interest;
    updateContact();
  });
  updateContact();
}

import { setupDemo } from './site-demo.js';
import { showPublicAccount } from './account-menu.js';
setupDemo(reduceMotion);
void showPublicAccount();

if (window.gsap && window.ScrollTrigger) {
  gsap.registerPlugin(ScrollTrigger);
  let media;
  function setupMotion() {
    media?.revert();
    if (reduceMotion.matches) return;
    media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', context => {
      const hero = document.querySelector('.hero');
      const heroObserver = new IntersectionObserver(([entry]) => {
        hero.classList.toggle('hero-motion', entry.isIntersecting);
      });
      heroObserver.observe(hero);
      gsap.timeline({ defaults: { ease: 'power3.out' } })
        .from('.hero-visual > img', { scale: 1.055, opacity: .45, duration: 1.55 }, 0)
        .from('.hero .kicker', { y: 10, opacity: 0, duration: .45 }, 0)
        .fromTo('.hero h1 span', { clipPath: 'inset(0 0 100% 0)', y: 19 }, {
          clipPath: 'inset(-5% 0 -5% 0)', y: 0, duration: .68, stagger: .08, clearProps: 'clipPath,transform'
        }, .04)
        .from('.hero-copy, .hero .actions', { y: 11, opacity: .55, duration: .45, stagger: .1 }, .18)
        .from('.hero-phone', { y: 26, opacity: 0, rotate: 3, duration: .9 }, .25)
        .from('.route-trace', { strokeDashoffset: 1, duration: 1.5 }, .28);

      ScrollTrigger.batch('[data-reveal]', {
        start: 'top 92%',
        once: true,
        onEnter: context.add(null, nodes => {
          gsap.fromTo(nodes, { y: 24, opacity: .62 }, {
            y: 0, opacity: 1, duration: .6, stagger: .1, ease: 'power2.out', clearProps: 'transform,opacity',
            onStart: () => nodes.forEach(node => node.classList.add('revealed'))
          });
        })
      });
      return () => {
        heroObserver.disconnect();
        hero.classList.remove('hero-motion');
      };
    });
    media.add('(min-width: 57rem) and (prefers-reduced-motion: no-preference)', () => {
      gsap.to('.hero-visual > img', {
        yPercent: 9,
        ease: 'none',
        scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true }
      });
    });
  }
  setupMotion();
  reduceMotion.addEventListener('change',setupMotion);
}

