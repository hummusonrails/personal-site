import { geoInterpolate, geoDistance } from 'd3-geo';

const radians = Math.PI / 180;
const angle = (n: number) => Math.atan2(Math.sin(n), Math.cos(n));

function position(lon: number, lat: number, yaw: number, tilt: number) {
  const x = Math.sin(lon - yaw) * Math.cos(lat);
  const y = Math.sin(lat) * Math.cos(tilt) - Math.cos(lon - yaw) * Math.cos(lat) * Math.sin(tilt);
  const z = Math.sin(lat) * Math.sin(tilt) + Math.cos(lon - yaw) * Math.cos(lat) * Math.cos(tilt);
  return { x, y: -y, z };
}

// Sample an elevated great circle once per selection. Project these same
// coordinates with the LED camera, clipping only where the Earth hides a path.
type Point = { lon: number; lat: number };
function arc(start: Point, end: Point) {
  const a: [number, number] = [start.lon / radians, start.lat / radians];
  const b: [number, number] = [end.lon / radians, end.lat / radians];
  const route = geoInterpolate(a, b);
  const altitude = Math.min(.21, geoDistance(a, b) * .14);
  return Array.from({ length: 49 }, (_, i) => {
    const t = i / 48;
    const [lon, lat] = route(t);
    return { lon: lon * radians, lat: lat * radians, height: 1 + altitude * Math.sin(t * Math.PI) };
  });
}

export function orbit(host: HTMLElement, invalidate: () => void) {
  const pins = [...host.querySelectorAll<HTMLElement>('.city')].map(el => ({
    el, lon: Number(el.dataset.lon) * radians, lat: Number(el.dataset.lat) * radians,
  }));
  const index = document.querySelector<HTMLElement>('.route-index')!;
  const stops = [...index.querySelectorAll('li')];
  const talks = stops.map(stop => [...stop.querySelectorAll<HTMLElement>('.route-talk')]);
  const [previous, next, choose, more] = index.querySelectorAll<HTMLButtonElement>('.route-controls button');
  const picker = document.querySelector<HTMLDialogElement>('#city-picker')!;
  const choices = [...picker.querySelectorAll<HTMLButtonElement>('[data-stop]')];
  const lines = [...host.querySelectorAll('path')];
  const flight = host.querySelector('circle')!;
  let active = 0;
  let talk = 0;
  let travel = 1;
  let paths: ReturnType<typeof arc>[] = [];
  let yaw = pins[0].lon - .28;
  let tilt = pins[0].lat - .31;
  let longitude = yaw;
  let targetYaw = yaw;
  let targetTilt = tilt;
  let drag: { x: number; yaw: number; pointer: number } | undefined;

  function showTalk(i: number) {
    const list = talks[active];
    talk = i % list.length;
    list.forEach((item, j) => item.classList.toggle('selected', j === talk));
    more.hidden = list.length < 2;
    more.querySelector('span')!.textContent = `Talk ${talk + 1} of ${list.length}`;
    more.setAttribute('aria-label', `Next talk in ${pins[active].el.title}, showing talk ${talk + 1} of ${list.length}`);
  }

  const select = (i: number) => {
    const last = active;
    active = (i + pins.length) % pins.length;
    // Keep every stop visible, but only draw a few routes. Always include
    // the city we just left, then skip destinations close to a drawn one.
    const routes: Point[] = [];
    const origin = pins[active];
    const nearby = (a: Point, b: Point) => position(a.lon, a.lat, b.lon, b.lat).z > .975;
    if (last !== active) routes.push(pins[last]);
    for (let j = 1; j < pins.length && routes.length < lines.length; j++) {
      const pin = pins[(active + j) % pins.length];
      if (!nearby(origin, pin) && !routes.some(other => nearby(other, pin))) routes.push(pin);
    }
    paths = routes.map(pin => arc(origin, pin));
    lines.slice(paths.length).forEach(line => line.removeAttribute('d'));
    travel = last === active ? 1 : 0;
    pins.forEach(({ el }, n) => {
      el.classList.toggle('current', n === active);
      el.classList.remove('pointed');
      stops[n].classList.toggle('selected', n === active);
    });
    choices.forEach(choice => {
      if (Number(choice.dataset.stop) === active) choice.setAttribute('aria-current', 'true');
      else choice.removeAttribute('aria-current');
    });
    showTalk(last === active ? talk : 0);
    targetYaw = origin.lon - .28;
    targetTilt = origin.lat - .31;
    invalidate();
  };
  previous.addEventListener('click', () => select(active - 1));
  next.addEventListener('click', () => select(active + 1));
  more.addEventListener('click', () => showTalk(talk + 1));
  if (typeof picker.showModal === 'function') {
    choose.hidden = false;
    choose.addEventListener('click', () => {
      // Safari doesn't focus clicked buttons. Set the native return target now
      // so a delayed close event can't steal focus from the next interaction.
      choose.focus({ preventScroll: true });
      picker.showModal();
      picker.scrollTop = 0;
    });
    picker.addEventListener('click', e => {
      if (e.target === picker) picker.close();
    });
    // Typing a letter cycles through matching destinations in the visible list.
    picker.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey || !/^[a-z]$/i.test(e.key)) return;
      const start = choices.findIndex(choice => choice === e.target) + 1;
      const match = [...choices.slice(start), ...choices.slice(0, start)]
        .find(choice => choice.textContent?.trim().toLowerCase().startsWith(e.key.toLowerCase()));
      match?.focus();
    });
    choices.forEach(choice => choice.addEventListener('click', () => {
      picker.close();
      select(Number(choice.dataset.stop));
    }));
  }
  index.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    select(active + (event.key === 'ArrowLeft' ? -1 : 1));
    if (event.target instanceof HTMLAnchorElement) {
      talks[active][talk].querySelector('a')?.focus({ preventScroll: true });
    } else if (event.target === more && more.hidden) {
      next.focus({ preventScroll: true });
    }
  });
  index.dataset.ready = '';
  select(0);

  function closest(e: PointerEvent, radius: number) {
    const rect = host.getBoundingClientRect();
    const x = (e.clientX - rect.left - rect.width / 2) / (rect.width * .46);
    const y = (e.clientY - rect.top - rect.height / 2) / (rect.width * .46);
    let nearest = -1;
    pins.forEach(({lon, lat}, i) => {
      const p = position(lon, lat, longitude, tilt);
      const distance = Math.hypot(p.x - x, p.y - y);
      if (p.z > 0 && distance < radius) {
        nearest = i;
        radius = distance;
      }
    });
    return nearest;
  }

  function pointAt(i: number) {
    host.classList.toggle('pointing', i >= 0);
    pins.forEach(({ el }, n) => el.classList.toggle('pointed', n === i));
  }
  host.addEventListener('pointerleave', () => pointAt(-1));
  // Native vertical scrolling stays available even when a swipe starts on the globe.
  host.addEventListener('pointerdown', e => {
    if (e.button || !e.isPrimary || !host.closest('.projecting')) return;
    pointAt(-1);
    drag = { x: e.clientX, yaw, pointer: e.pointerId };
    host.setPointerCapture(e.pointerId);
  });
  host.addEventListener('pointermove', e => {
    if (!drag && e.pointerType === 'mouse' && host.closest('.projecting')) pointAt(closest(e, .08));
    if (!drag || drag.pointer !== e.pointerId) return;
    yaw = targetYaw = drag.yaw - (e.clientX - drag.x) * 3.8 / host.offsetWidth;
    invalidate();
  });
  host.addEventListener('lostpointercapture', e => {
    if (drag?.pointer !== e.pointerId) return;
    drag = undefined;
    select(active);
  });
  host.addEventListener('pointerup', e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const delta = e.clientX - drag.x;
    drag = undefined;
    if (Math.abs(delta) > 14) {
      const distance = (i: number) => Math.abs(angle(pins[i].lon - .28 - yaw));
      select(pins.reduce((best, _, i) => distance(i) < distance(best) ? i : best, active));
    } else {
      const i = closest(e, e.pointerType === 'mouse' ? .08 : .16);
      select(i < 0 ? active : i);
    }
  });

  return {
    get moving() { return travel < 1 || Math.abs(angle(targetYaw - yaw)) + Math.abs(targetTilt - tilt) > .0002; },
    reset() {
      host.style.removeProperty('opacity');
      for (const pin of pins) {
        pin.el.style.left = (50 + pin.lon / (2 * Math.PI) * 100) + '%';
        pin.el.style.top = (50 - pin.lat / Math.PI * 50) + '%';
        pin.el.style.removeProperty('opacity');
      }
      lines.forEach(line => line.removeAttribute('d'));
      flight.style.opacity = '0';
    },
    update(elapsed: number, motion: boolean, width: number, rotation: number): [number, number] {
      const ease = motion ? 1 - Math.exp(-elapsed * 6) : 1;
      yaw += angle(targetYaw - yaw) * ease;
      tilt += (targetTilt - tilt) * ease;
      longitude = yaw + rotation;
      const radius = width * .46;
      pins.forEach(({el, lon, lat}) => {
        const p = position(lon, lat, longitude, tilt);
        const x = width / 2 + p.x * radius;
        const y = width / 2 + p.y * radius;
        el.style.left = x.toFixed(1) + 'px';
        el.style.top = y.toFixed(1) + 'px';
        el.style.opacity = String(Math.min(1, Math.max(0, p.z * 6)));
      });
      travel = motion ? Math.min(1, travel + elapsed / 1.08) : 1;
      flight.style.opacity = '0';
      paths.forEach((path, i) => {
        const current = i === 0 && travel < 1;
        let d = '';
        let drawing = false;
        for (const {lon, lat, height} of path) {
          const p = position(lon, lat, longitude, tilt);
          if (p.z < 0 && (1 - p.z * p.z) * height * height < 1) {
            drawing = false;
            continue;
          }
          const x = width / 2 + p.x * radius * height;
          const y = width / 2 + p.y * radius * height;
          d += (drawing ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
          drawing = true;
        }
        lines[i].setAttribute('d', d);
        lines[i].classList.toggle('flying', current);
        if (current) {
          // The path starts at the destination. The light travels from the last city.
          const t = (1 - travel) * (path.length - 1);
          const a = path[Math.floor(t)], b = path[Math.ceil(t)];
          const f = t % 1;
          const p = position(a.lon + angle(b.lon - a.lon) * f, a.lat + (b.lat - a.lat) * f, longitude, tilt);
          const h = a.height + (b.height - a.height) * f;
          if (p.z >= 0 || (1 - p.z * p.z) * h * h >= 1) {
            flight.setAttribute('cx', String(width / 2 + p.x * radius * h));
            flight.setAttribute('cy', String(width / 2 + p.y * radius * h));
            flight.style.opacity = '1';
          }
        }
      });
      return [longitude, tilt];
    },
  };
}
