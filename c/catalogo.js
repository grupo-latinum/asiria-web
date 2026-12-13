/* Plantilla de catálogos digitales · Asiria
   1) Lee datos.json de la carpeta del negocio.
   2) Dibuja la página: portada, favoritos, menú, historia, visita y cierre.
      Cada sección opcional aparece solo si su dato existe en datos.json.
   3) Lleva el pedido y arma el mensaje de WhatsApp.
   Todo el texto del negocio se inserta con textContent (nunca como HTML),
   así un dato mal escrito no puede romper ni "inyectar" nada en la página.

   Campos opcionales de datos.json:
   etiqueta, titular, titularAcento     texto grande de la portada (el acento va en color)
   portada / portadaMovil / portadaAlt  foto de fondo de la portada
   opcionesEntrega                       p. ej. ["Para llevar", "Delivery"]
   destacado: true (en un producto)      aparece en "Favoritos de la casa"
   historia { etiqueta, titulo, parrafos[], foto, fotoAlt, cifras[[valor, texto]] }
   visita { titulo, direccion, horarios[], mapa }
   cierre { titulo, texto } */
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, props = {}, ...hijos) => {
    const n = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      if (k === 'texto') n.textContent = v;
      else if (k.startsWith('aria') || k.startsWith('data') || k === 'role') n.setAttribute(k.replace(/[A-Z]/g, m => '-' + m.toLowerCase()), v);
      else n[k] = v;
    });
    hijos.flat().forEach(h => h && n.append(h));
    return n;
  };

  let datos, moneda = 'S/';
  const pedido = new Map();     // id de producto -> cantidad
  const productos = new Map();  // id -> producto
  const vistas = new Map();     // id -> funciones que refrescan cada control de ese producto
  let filtroCategoria = null;
  let filtroTexto = '';
  const clave = 'pedido:' + location.pathname;

  const dinero = n => `${moneda} ${n.toFixed(2)}`;
  const normalizar = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wa = texto => `https://wa.me/${String(datos.whatsapp).replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;

  function guardar() {
    try { localStorage.setItem(clave, JSON.stringify([...pedido])); } catch (e) { /* sin almacenamiento: no pasa nada */ }
  }
  function recuperar() {
    try { (JSON.parse(localStorage.getItem(clave)) || []).forEach(([id, c]) => productos.has(id) && c > 0 && pedido.set(id, c)); } catch (e) { /* ignorar */ }
  }

  async function iniciar() {
    try {
      const r = await fetch('datos.json', { cache: 'no-cache' });
      datos = await r.json();
    } catch (e) {
      $('#productos').append(el('p', { className: 'vacio', texto: 'No pudimos cargar el catálogo. Intenta de nuevo en unos segundos.' }));
      return;
    }
    moneda = datos.moneda || 'S/';
    if (datos.color) document.documentElement.style.setProperty('--marca', datos.color);
    if (datos.acento) document.documentElement.style.setProperty('--acento', datos.acento);
    document.title = `${datos.negocio} · Menú y pedidos`;
    const meta = $('meta[name="description"]');
    if (meta) meta.content = `${datos.negocio}: ${datos.descripcion || 'catálogo digital'}. Pide por WhatsApp.`;

    datos.categorias.forEach((cat, ci) => cat.productos.forEach((p, pi) => {
      const id = `${ci}-${pi}`;
      productos.set(id, { ...p, id, categoria: cat.nombre });
    }));
    filtroCategoria = datos.categorias[0] ? datos.categorias[0].nombre : null;

    recuperar();
    pintarPortada();
    pintarDestacados();
    pintarChips();
    pintarProductos();
    pintarHistoria();
    pintarVisita();
    pintarCierre();
    pintarMenuSuperior();
    pintarEntrega();
    actualizarBarra();
  }

  function pintarPortada() {
    if (datos.demo) $('#aviso-demo').hidden = false;
    // Plan Pro: "firma": false oculta "Hecho por Asiria" (catálogo de marca blanca)
    if (datos.firma === false) $('#firma').hidden = true;

    const hero = $('.hero');
    if (datos.portada) {
      const img = el('img', { className: 'hero__foto', src: datos.portada, alt: datos.portadaAlt || '', width: 1800, height: 1350 });
      if (datos.portadaMovil) { img.srcset = `${datos.portadaMovil} 1000w, ${datos.portada} 1800w`; img.sizes = '100vw'; }
      hero.prepend(img);
    } else hero.classList.add('hero--sin-foto');

    const logo = $('#logo-negocio');
    if (datos.logo) logo.append(el('img', { src: datos.logo, alt: '', width: 44, height: 44 }));
    else logo.textContent = datos.negocio.trim().charAt(0).toUpperCase();
    $('#marca-nombre').textContent = datos.negocio;

    $('#hero-etiqueta').textContent = datos.etiqueta || datos.direccion || '';
    const h1 = $('#nombre-negocio');
    h1.textContent = '';
    const titular = datos.titular || datos.negocio;
    const acento = datos.titularAcento || '';
    const i = acento ? titular.toLowerCase().indexOf(acento.toLowerCase()) : -1;
    if (i >= 0) h1.append(titular.slice(0, i), el('em', { texto: titular.slice(i, i + acento.length) }), titular.slice(i + acento.length));
    else h1.textContent = titular;
    $('#descripcion-negocio').textContent = datos.descripcion || '';
    $('#hero-wa').href = wa(`Hola ${datos.negocio} 👋`);

    const precios = [...productos.values()].map(p => p.precio).filter(n => n > 0);
    const info = $('#datos-negocio');
    [precios.length && ['Desde', dinero(Math.min(...precios))], datos.horarioCorto && ['Horario', datos.horarioCorto], datos.entrega && ['Atención', datos.entrega]]
      .filter(Boolean)
      .forEach(([t, v]) => info.append(el('li', {}, el('span', { texto: t }), el('b', { texto: v }))));
  }

  function pintarMenuSuperior() {
    const nav = $('#barra-menu');
    [['favoritos', 'Favoritos'], ['menu', 'Menú'], ['historia', 'Nosotros'], ['visita', 'Visítanos']]
      .filter(([id]) => !$('#' + id).hidden)
      .forEach(([id, t]) => nav.append(el('a', { href: '#' + id, texto: t })));
    const barra = $('#barra');
    const alBajar = () => barra.classList.toggle('barra--solida', scrollY > 40);
    addEventListener('scroll', alBajar, { passive: true });
    alBajar();
  }

  function pintarChips() {
    const chips = $('#chips');
    datos.categorias.map(c => c.nombre).forEach(n => {
      const b = el('button', { type: 'button', className: 'chip', texto: n, ariaPressed: String(n === filtroCategoria) });
      b.addEventListener('click', () => {
        filtroCategoria = n;
        filtroTexto = '';
        $('#buscador').value = '';
        chips.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c === b)));
        pintarProductos();
      });
      chips.append(b);
    });
    $('#buscador').addEventListener('input', e => {
      filtroTexto = normalizar(e.target.value.trim());
      chips.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(!filtroTexto && c.textContent === filtroCategoria)));
      pintarProductos();
    });
  }

  function pintarEntrega() {
    const opciones = Array.isArray(datos.opcionesEntrega) && datos.opcionesEntrega.length ? datos.opcionesEntrega : ['Recojo en local', 'Delivery'];
    const cont = $('#opciones-entrega');
    opciones.forEach((o, i) => {
      const input = el('input', { type: 'radio', name: 'entrega', value: o, checked: i === 0 });
      input.addEventListener('change', actualizarEnlace);
      cont.append(el('label', {}, input, el('span', { texto: o })));
    });
  }

  // Control de cantidad: botón "+ Añadir" que se convierte en − n +
  function control(p, fijo) {
    const agregar = el('button', { type: 'button', className: 'agregar', ariaLabel: `Añadir ${p.nombre}` }, el('span', { ariaHidden: 'true', texto: '+ Añadir' }));
    const menos = el('button', { type: 'button', className: 'paso', ariaLabel: `Quitar un ${p.nombre}`, texto: '−' });
    const salida = el('output', { texto: '0' });
    const mas = el('button', { type: 'button', className: 'paso', ariaLabel: `Añadir otro ${p.nombre}`, texto: '+' });
    const pasos = el('div', { className: 'pasos' }, menos, salida, mas);

    const refrescar = () => {
      const n = pedido.get(p.id) || 0;
      salida.textContent = String(n);
      agregar.hidden = n > 0;
      pasos.hidden = n === 0;
    };
    refrescar.fijo = !!fijo; // los de favoritos no se rehacen al filtrar
    const cambiar = (d, foco) => {
      const n = Math.max(0, (pedido.get(p.id) || 0) + d);
      n ? pedido.set(p.id, n) : pedido.delete(p.id);
      guardar();
      vistas.get(p.id).forEach(f => f());
      actualizarBarra();
      if (foco) (n ? mas : agregar).focus();
    };
    agregar.addEventListener('click', () => cambiar(+1, true));
    mas.addEventListener('click', () => cambiar(+1));
    menos.addEventListener('click', () => cambiar(-1, (pedido.get(p.id) || 0) === 1));

    if (!vistas.has(p.id)) vistas.set(p.id, new Set());
    vistas.get(p.id).add(refrescar);
    refrescar();
    return el('div', { className: 'cantidad' }, agregar, pasos);
  }

  const foto = (p, clase, ancho) => el('div', { className: clase },
    p.foto ? el('img', { src: p.foto, alt: '', loading: 'lazy', decoding: 'async', width: ancho, height: ancho })
           : el('span', { className: 'sin-foto', ariaHidden: 'true', texto: p.nombre.charAt(0) }));

  function pintarDestacados() {
    const lista = [...productos.values()].filter(p => p.destacado);
    if (!lista.length) return;
    const cont = $('#carrusel');
    lista.forEach(p => cont.append(el('article', { className: 'favorito' },
      foto(p, 'favorito__foto', 640),
      el('div', { className: 'favorito__info' },
        el('h3', { texto: p.nombre }),
        p.descripcion ? el('p', { texto: p.descripcion }) : null,
        el('div', { className: 'favorito__pie' }, el('span', { className: 'precio', texto: dinero(p.precio) }), control(p, true))))));
    $('#favoritos').hidden = false;
  }

  function fila(p) {
    return el('article', { className: 'plato' },
      foto(p, 'plato__foto', 160),
      el('div', { className: 'plato__info' },
        el('div', { className: 'plato__cab' }, el('h3', { texto: p.nombre }), el('span', { className: 'precio', texto: dinero(p.precio) })),
        p.descripcion ? el('p', { texto: p.descripcion }) : null,
        control(p)));
  }

  function pintarProductos() {
    // Las filas del menú se rehacen: olvidamos sus controles viejos
    vistas.forEach(set => set.forEach(f => { if (!f.fijo) set.delete(f); }));
    const cont = $('#productos');
    cont.textContent = '';
    const lista = el('div', { className: 'platos' });
    productos.forEach(p => {
      if (filtroTexto ? !normalizar(p.nombre + ' ' + (p.descripcion || '')).includes(filtroTexto) : p.categoria !== filtroCategoria) return;
      lista.append(fila(p));
    });
    cont.append(lista.children.length ? lista : el('p', { className: 'vacio', texto: 'No encontramos nada con esa búsqueda. Prueba con otra palabra.' }));
  }

  function pintarHistoria() {
    const h = datos.historia;
    if (!h) return;
    $('#historia-etiqueta').textContent = h.etiqueta || 'Nuestra historia';
    $('#t-historia').textContent = h.titulo || '';
    (h.parrafos || []).forEach(t => $('#historia-texto').append(el('p', { texto: t })));
    const img = $('#historia-foto');
    if (h.foto) { img.src = h.foto; img.alt = h.fotoAlt || ''; } else img.remove();
    (h.cifras || []).forEach(([v, t]) => $('#historia-cifras').append(el('div', {}, el('dt', { texto: v }), el('dd', { texto: t }))));
    $('#historia').hidden = false;
  }

  function pintarVisita() {
    const v = datos.visita;
    if (!v) return;
    $('#t-visita').textContent = v.titulo || 'Te esperamos';
    $('#visita-direccion').textContent = v.direccion || datos.direccion || '';
    (v.horarios || [datos.horario]).filter(Boolean).forEach(t => $('#visita-horario').append(el('li', { texto: t })));
    if (v.mapa) $('#visita-mapa').href = v.mapa; else $('#visita-mapa').remove();
    $('#visita').hidden = false;
  }

  function pintarCierre() {
    const c = datos.cierre;
    if (!c) return;
    $('#cierre-titulo').textContent = c.titulo || '';
    $('#cierre-texto').textContent = c.texto || '';
    $('#cierre').hidden = false;
  }

  function resumen() {
    let unidades = 0, total = 0;
    const lineas = [];
    pedido.forEach((c, id) => {
      const p = productos.get(id);
      unidades += c; total += c * p.precio;
      lineas.push({ p, c });
    });
    return { unidades, total, lineas };
  }

  function actualizarBarra() {
    const { unidades, total } = resumen();
    $('#ver-pedido').disabled = unidades === 0;
    $('#barra-cuenta').textContent = String(unidades);
    $('#barra-total').textContent = unidades ? dinero(total) : '';
    $('#estado-pedido').textContent = unidades ? `Tu pedido: ${unidades} ${unidades === 1 ? 'producto' : 'productos'}, total ${dinero(total)}` : '';
  }

  function abrirPedido() {
    const { total, lineas } = resumen();
    const cont = $('#lineas');
    cont.textContent = '';
    lineas.forEach(({ p, c }) => cont.append(el('div', { className: 'linea' }, el('span', { texto: `${c} × ${p.nombre}` }), el('span', { texto: dinero(c * p.precio) }))));
    $('#total').textContent = dinero(total);
    actualizarEnlace();
    $('#ventana').showModal();
  }

  function actualizarEnlace() {
    if (!datos) return;
    const { total, lineas } = resumen();
    const nombre = $('#cliente').value.trim();
    const entrega = ($('input[name="entrega"]:checked') || {}).value || '';
    const direccion = $('#direccion').value.trim();
    const notas = $('#notas').value.trim();
    const esDelivery = /delivery|domicilio/i.test(entrega);
    $('#campo-direccion').hidden = !esDelivery;

    const partes = [`${datos.demo ? '[EJEMPLO] ' : ''}Hola ${datos.negocio} 👋, quiero hacer este pedido:`, ''];
    lineas.forEach(({ p, c }) => partes.push(`• ${c} × ${p.nombre} — ${dinero(c * p.precio)}`));
    partes.push('', `*Total: ${dinero(total)}*`);
    if (entrega) partes.push(`Entrega: ${entrega}`);
    if (esDelivery && direccion) partes.push(`Dirección: ${direccion}`);
    if (nombre) partes.push(`Nombre: ${nombre}`);
    if (notas) partes.push(`Notas: ${notas}`);
    $('#enviar').href = wa(partes.join('\n'));
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('#ver-pedido').addEventListener('click', abrirPedido);
    $('#cerrar').addEventListener('click', () => $('#ventana').close());
    $('#ventana').addEventListener('click', e => { if (e.target.id === 'ventana') e.target.close(); });
    ['#cliente', '#direccion', '#notas'].forEach(s => $(s).addEventListener('input', actualizarEnlace));
    document.documentElement.style.scrollBehavior = quieto() ? 'auto' : 'smooth';
    iniciar();
  });
})();
