
const vehicles = [
  { area: 'Pampulha', destination: 'Via da Pampulha', speed: 48, route: 'M226 129 301 120 396 111 466 101 498 57' },
  { area: 'Centro', destination: 'Avenida Central', speed: 34, route: 'M252 244 308 304 420 197 507 208' },
  { area: 'Barreiro', destination: 'Terminal do Barreiro', speed: 0, route: 'M242 416 275 415 408 360' }
];

export function setupDemo(reduceMotion) {
  const section = document.querySelector('#demonstracao');
  const buttons = [...section.querySelectorAll('[data-vehicle]')];
  const route = document.querySelector('#demo-route');
  const ghost = document.querySelector('#demo-route-ghost');
  const marker = document.querySelector('#demo-marker');
  const statusLabel = document.querySelector('#demo-status');
  const reading = document.querySelector('#demo-reading');
  const history = document.querySelector('#demo-history');
  const play = document.querySelector('#demo-play');
  const reset = document.querySelector('#demo-reset');
  const duration = 6700;
  let selected = 0;
  let length = 0;
  let progress = 0;
  let running = false;
  let frame = 0;
  let start = 0;
  let passedCheckpoint = false;

  function addHistory(message) {
    const item = document.createElement('li');
    item.textContent = message;
    history.append(item);
  }

  function setReading(status, speed) {
    statusLabel.className = 'vehicle-status ' + status;
    statusLabel.textContent = { moving: 'Em movimento', stopped: 'Parado', offline: 'Sem sinal' }[status];
    reading.textContent = speed === null ? 'Última posição' : speed + ' km/h';
  }

  function draw() {
    const point = route.getPointAtLength(progress * length);
    marker.setAttribute('transform', 'translate(' + point.x + ' ' + point.y + ')');
    route.style.strokeDashoffset = String(length * (1 - progress));
  }

  function select(index) {
    cancelAnimationFrame(frame);
    selected = index;
    const vehicle = vehicles[index];
    running = false;
    progress = 0;
    passedCheckpoint = false;
    buttons.forEach((button, number) => button.setAttribute('aria-pressed', String(number === index)));
    route.setAttribute('d', vehicle.route);
    ghost.setAttribute('d', vehicle.route);
    length = route.getTotalLength();
    route.style.strokeDasharray = String(length);
    ghost.style.visibility = vehicle.speed ? 'visible' : 'hidden';
    draw();
    history.replaceChildren();
    addHistory(vehicle.speed ? 'Posição inicial em ' + vehicle.area + '.' : 'Última posição registrada em ' + vehicle.area + '.');
    play.disabled = !vehicle.speed;
    play.textContent = vehicle.speed ? 'Simular trajeto' : 'Trajeto indisponível';
    setReading(vehicle.speed ? 'stopped' : 'offline', vehicle.speed ? 0 : null);
    reset.hidden = true;
  }

  function pause() {
    cancelAnimationFrame(frame);
    running = false;
    play.textContent = 'Continuar trajeto';
    setReading('stopped', 0);
  }

  function step(time) {
    const vehicle = vehicles[selected];
    progress = Math.min((time - start) / duration, 1);
    draw();
    if (progress >= .45 && !passedCheckpoint) {
      passedCheckpoint = true;
      addHistory('Nova posição registrada durante o deslocamento.');
    }
    if (progress >= 1) {
      running = false;
      play.textContent = 'Simular de novo';
      setReading('stopped', 0);
      addHistory('Chegada em ' + vehicle.destination + '.');
      return;
    }
    frame = requestAnimationFrame(step);
  }

  buttons.forEach((button, index) => button.addEventListener('click', () => select(index)));
  reset.addEventListener('click', () => {
    select(selected);
    play.focus();
  });
  play.addEventListener('click', () => {
    if (running) {
      pause();
      return;
    }
    if (progress >= 1) select(selected);
    const continuing = progress > 0;
    running = true;
    play.textContent = 'Pausar';
    reset.hidden = false;
    setReading('moving', vehicles[selected].speed);
    if (!continuing) addHistory('Deslocamento iniciado.');
    start = performance.now() - (reduceMotion.matches ? duration : progress * duration);
    frame = requestAnimationFrame(step);
  });

  const visibility = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && running) pause();
  });
  visibility.observe(section);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && running) pause();
  });
  reduceMotion.addEventListener('change', () => {
    if (reduceMotion.matches && running) pause();
  });
  select(0);
}

