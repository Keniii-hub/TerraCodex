(() => {
  const FIN = 8.5; // el video se detiene en el mismo cuadro que muestra la portada, antes de fundirse a negro
  const v = document.getElementById('video'), s = document.getElementById('sonido');
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  v.src = matchMedia('(max-width: 700px)').matches ? 'intro-vertical.mp4' : 'intro.mp4';
  s.hidden = false;
  const parar = () => { v.pause(); v.classList.remove('listo'); s.textContent = 'Ver con sonido'; };
  v.addEventListener('playing', () => v.classList.add('listo'));
  v.addEventListener('timeupdate', () => { if (!v.paused && v.currentTime >= FIN) parar(); });
  v.addEventListener('ended', parar);
  v.addEventListener('error', () => { parar(); s.hidden = true; });
  s.addEventListener('click', () => {
    if (!v.paused && !v.muted) return parar();
    v.muted = false; v.currentTime = 0; s.textContent = 'Detener';
    v.play().catch(parar);
  });
  if (!quieto) v.play().catch(() => {});

  // Música: se descarga recién al pedirla. El archivo repite medio segundo en cada borde para que el bucle no tenga corte.
  const BORDE = .5, DURA = 64, VOLUMEN = .35;
  const m = document.getElementById('musica');
  let ctx, volumen, pedida = false, cargada = null;
  const conVideo = () => !v.paused && !v.muted;
  const ajustar = () => {
    if (!ctx) return;
    const suena = pedida && !conVideo() && !document.hidden;
    if (suena) ctx.resume();
    volumen.gain.setTargetAtTime(suena ? VOLUMEN : 0, ctx.currentTime, .15);
    if (!suena) setTimeout(() => { if (!pedida || conVideo() || document.hidden) ctx.suspend(); }, 700);
  };
  const mostrar = texto => { m.textContent = texto; m.setAttribute('aria-pressed', pedida); };
  const cargar = async () => {
    const r = await fetch('musica.mp3');
    if (!r.ok) throw new Error(r.status);
    const f = ctx.createBufferSource();
    f.buffer = await ctx.decodeAudioData(await r.arrayBuffer());
    f.loop = true; f.loopStart = BORDE; f.loopEnd = BORDE + DURA;
    f.connect(volumen); f.start(0, BORDE);
  };
  m.hidden = !window.AudioContext;
  m.addEventListener('click', async () => {
    pedida = !pedida;
    if (!ctx) { ctx = new AudioContext(); volumen = ctx.createGain(); volumen.gain.value = 0; volumen.connect(ctx.destination); }
    mostrar(pedida ? 'Quitar música' : 'Poner música');
    ajustar();
    try { await (cargada ??= cargar()); }
    catch { cargada = null; pedida = false; mostrar('No se pudo cargar. Reintentar'); ajustar(); }
  });
  for (const e of ['play', 'pause', 'volumechange']) v.addEventListener(e, ajustar); // el video con sonido tiene prioridad
  document.addEventListener('visibilitychange', ajustar);

  // El botón ya baja el instalador escrito en index.html. Si GitHub responde, se cambia por el de la última versión.
  const repo = 'Keniii-hub/WikiTerraria-Releases';
  fetch(`https://api.github.com/repos/${repo}/releases/latest`)
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(j => {
      const a = j.assets.find(x => x.name.endsWith('.exe') && x.browser_download_url.startsWith(`https://github.com/${repo}/releases/download/`));
      if (!a) return;
      document.getElementById('bajar').href = a.browser_download_url;
      document.getElementById('nota').textContent = `Descarga de ${Math.round(a.size / 1e6)} MB. Windows 10 u 11 de 64 bits, con Terraria instalado.`;
    }).catch(() => {});

  const correo = document.getElementById('copiar-correo');
  correo.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText('Terracodex2004@gmail.com'); correo.textContent = 'Dirección copiada'; }
    catch { prompt('Copia esta dirección:', 'Terracodex2004@gmail.com'); }
  });

  // Comentarios: se guardan en una planilla de Keni (ComentariosWeb/Codigo.gs). La dirección está en el action del formulario.
  // Se escriben con textContent: lo que alguien ponga ahí nunca se ejecuta como código.
  const form = document.getElementById('form-comentario'), lista = document.getElementById('lista-comentarios'), aviso = document.getElementById('com-aviso');
  const servidor = () => form.getAttribute('action');
  const crear = (tipo, texto, clase = '') => Object.assign(document.createElement(tipo), { textContent: texto, className: clase });
  const ficha = x => {
    const caja = crear('article', '', 'comentario'), fecha = crear('time', new Date(x.fecha).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' }));
    fecha.dateTime = x.fecha;
    caja.append(crear('strong', x.nombre), fecha, crear('p', x.texto));
    return caja;
  };
  const pedir = async opciones => {
    const r = await fetch(servidor(), opciones);
    if (!r.ok) throw new Error(r.status);
    return r.json();
  };
  const comentarios = async () => {
    lista.replaceChildren(crear('p', 'Cargando comentarios…', 'nota'));
    try {
      const j = await pedir();
      lista.replaceChildren(...(j.comentarios.length ? j.comentarios.map(ficha) : [crear('p', 'Todavía no hay comentarios. ¡El primero puede ser el tuyo!', 'nota')]));
    } catch { lista.replaceChildren(crear('p', 'No se pudieron cargar los comentarios. Prueba más tarde.', 'nota')); }
  };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const boton = form.querySelector('button');
    boton.disabled = true; aviso.textContent = 'Publicando…';
    try {
      const j = await pedir({ method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      if (j.ok) {
        aviso.textContent = '¡Gracias! Tu comentario ya está publicado.';
        if (j.comentario) { lista.querySelector(':scope > .nota')?.remove(); lista.prepend(ficha(j.comentario)); }
        form.elements.texto.value = '';
      } else aviso.textContent = j.error;
    } catch { aviso.textContent = 'No se pudo publicar. Tu texto sigue aquí: prueba de nuevo en un momento.'; }
    boton.disabled = false;
  });
  const vigia = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { vigia.disconnect(); comentarios(); } }, { rootMargin: '400px' });
  vigia.observe(lista);

  const c = document.getElementById('compartir'), url = document.querySelector('link[rel=canonical]').href;
  c.addEventListener('click', async () => {
    try {
      if (navigator.share) return await navigator.share({ title: 'TerraCodex', url });
      await navigator.clipboard.writeText(url);
      c.textContent = 'Enlace copiado';
    } catch (e) { if (e.name !== 'AbortError') prompt('Copia este enlace:', url); }
  });
})();
