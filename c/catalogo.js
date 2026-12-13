/* Plantilla de catálogos digitales · Asiria
   1) Lee datos.json de la carpeta del negocio.
   2) Dibuja la portada, los favoritos, las categorías y los productos.
   3) Lleva el pedido y arma el mensaje de WhatsApp.
   Todo el texto del negocio se inserta con textContent (nunca como HTML),
   así un dato mal escrito no puede romper ni "inyectar" nada en la página.

   Campos opcionales de datos.json:
   portada / portadaMovil / portadaAlt  foto de fondo de la cabecera
   logoPortada                           logo ancho que reemplaza al nombre escrito
   opcionesEntrega                       p. ej. ["Para llevar", "Delivery"]
   destacado: true (en un producto)      aparece en "Los favoritos de la casa" */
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
  let filtroCategoria = 'todas';
  let filtroTexto = '';
  const clave = 'pedido:' + location.pathname;

  const dinero = n => `${moneda} ${n.toFixed(2)}`;
  const normalizar = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    document.title = `${datos.negocio} · Catálogo`;
    const meta = $('meta[name="description"]');
    if (meta) meta.content = `${datos.negocio}: ${datos.descripcion || 'catálogo digital'}. Pide por WhatsApp.`;

    datos.categorias.forEach((cat, ci) => cat.productos.forEach((p, pi) => {
      const id = `${ci}-${pi}`;
      productos.set(id, { ...p, id, categoria: cat.nombre });
    }));

    recuperar();
    pintarPortada();
    pintarChips();
    pintarEntrega();
    pintarDestacados();
    pintarProductos();
    actualizarBarra();
  }

  function pintarPortada() {
    if (datos.demo) $('#aviso-demo').hidden = false;
    // Plan Pro: "firma": false oculta "Hecho por Asiria" (catálogo de marca blanca)
    if (datos.firma === false) $('#firma').hidden = true;

    if (datos.portada) {
      const img = el('img', { className: 'portada__foto', src: datos.portada, alt: datos.portadaAlt || '', width: 1600, height: 1000 });
      if (datos.portadaMovil) {
        img.srcset = `${datos.portadaMovil} 900w, ${datos.portada} 1600w`;
        img.sizes = '100vw';
      }
      const portada = $('#portada');
      portada.classList.add('portada--foto');
      portada.prepend(img);
    }

    const logo = $('#logo-negocio');
    if (datos.logoPortada) logo.hidden = true; // el logo ancho ya lleva la marca
    else if (datos.logo) logo.append(el('img', { src: datos.logo, alt: '', width: 96, height: 96 }));
    else logo.textContent = datos.negocio.trim().charAt(0).toUpperCase();

    const h1 = $('#nombre-negocio');
    h1.textContent = '';
    if (datos.logoPortada) h1.append(el('img', { className: 'logo-portada', src: datos.logoPortada, alt: datos.negocio }));
    else h1.textContent = datos.negocio;
    $('#descripcion-negocio').textContent = datos.descripcion || '';

    const info = $('#datos-negocio');
    [['🕒', datos.horario], ['📍', datos.direccion], ['🛍️', datos.entrega]]
      .filter(([, t]) => t)
      .forEach(([icono, t]) => info.append(el('li', {}, el('span', { ariaHidden: 'true', texto: icono }), el('span', { texto: t }))));
  }

  function pintarChips() {
    const chips = $('#chips');
    ['todas', ...datos.categorias.map(c => c.nombre)].forEach(n => {
      const b = el('button', { type: 'button', className: 'chip', texto: n === 'todas' ? 'Todo' : n, ariaPressed: String(n === filtroCategoria) });
      b.addEventListener('click', () => {
        filtroCategoria = n;
        chips.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c === b)));
        pintarProductos();
        const arriba = $('#contenido').getBoundingClientRect().top + scrollY - $('.herramientas').offsetHeight;
        if (scrollY > arriba) scrollTo({ top: arriba, behavior: quieto() ? 'auto' : 'smooth' });
      });
      chips.append(b);
    });
    $('#buscador').addEventListener('input', e => { filtroTexto = normalizar(e.target.value.trim()); pintarProductos(); });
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

  // Control de cantidad: botón "+" que se convierte en − n +
  function control(p, fijo) {
    const agregar = el('button', { type: 'button', className: 'agregar', ariaLabel: `Agregar ${p.nombre}` }, el('span', { ariaHidden: 'true', texto: '+' }));
    const menos = el('button', { type: 'button', className: 'paso', ariaLabel: `Quitar un ${p.nombre}`, texto: '−' });
    const salida = el('output', { texto: '0' });
    const mas = el('button', { type: 'button', className: 'paso', ariaLabel: `Agregar otro ${p.nombre}`, texto: '+' });
    const pasos = el('div', { className: 'pasos' }, menos, salida, mas);

    const refrescar = () => {
      const n = pedido.get(p.id) || 0;
      salida.textContent = String(n);
      agregar.hidden = n > 0;
      pasos.hidden = n === 0;
    };
    refrescar.fijo = !!fijo; // los del carrusel no se rehacen al filtrar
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

  function foto(p, clase) {
    return el('div', { className: clase },
      p.foto ? el('img', { src: p.foto, alt: '', loading: 'lazy', decoding: 'async', width: 520, height: 520 })
             : el('span', { className: 'sin-foto', ariaHidden: 'true', texto: p.nombre.charAt(0) }));
  }

  function tarjeta(p) {
    return el('article', { className: 'producto' },
      foto(p, 'producto__foto'),
      el('h3', { texto: p.nombre }),
      p.descripcion ? el('p', { className: 'producto__desc', texto: p.descripcion }) : null,
      el('div', { className: 'producto__pie' }, el('span', { className: 'precio', texto: dinero(p.precio) }), control(p)));
  }

  function pintarDestacados() {
    const lista = [...productos.values()].filter(p => p.destacado);
    if (!lista.length) return;
    const carrusel = $('#carrusel');
    lista.forEach(p => carrusel.append(el('article', { className: 'favorito' },
      foto(p, 'favorito__foto'),
      el('div', { className: 'favorito__info' },
        el('h3', { texto: p.nombre }),
        p.descripcion ? el('p', { texto: p.descripcion }) : null,
        el('div', { className: 'producto__pie' }, el('span', { className: 'precio', texto: dinero(p.precio) }), control(p, true))))));
    $('#destacados').hidden = false;
  }

  function pintarProductos() {
    // Las tarjetas de la grilla se rehacen: olvidamos sus controles viejos
    vistas.forEach(set => set.forEach(f => { if (!f.fijo) set.delete(f); }));
    const cont = $('#productos');
    cont.textContent = '';
    $('#destacados').classList.toggle('oculta', filtroCategoria !== 'todas' || !!filtroTexto);
    let hay = 0;
    datos.categorias.forEach((cat, ci) => {
      if (filtroCategoria !== 'todas' && filtroCategoria !== cat.nombre) return;
      const grilla = el('div', { className: 'grilla' });
      cat.productos.forEach((p, pi) => {
        if (filtroTexto && !normalizar(p.nombre + ' ' + (p.descripcion || '')).includes(filtroTexto)) return;
        grilla.append(tarjeta(productos.get(`${ci}-${pi}`)));
        hay++;
      });
      if (grilla.children.length) cont.append(el('section', { className: 'categoria' }, el('h2', { texto: cat.nombre }), grilla));
    });
    if (!hay) cont.append(el('p', { className: 'vacio', texto: 'No encontramos nada con esa búsqueda. Prueba con otra palabra.' }));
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
    const esDelivery = /delivery/i.test(entrega);
    $('#campo-direccion').hidden = !esDelivery;

    const partes = [`${datos.demo ? '[EJEMPLO] ' : ''}Hola ${datos.negocio} 👋, quiero hacer este pedido:`, ''];
    lineas.forEach(({ p, c }) => partes.push(`• ${c} × ${p.nombre} — ${dinero(c * p.precio)}`));
    partes.push('', `*Total: ${dinero(total)}*`);
    if (entrega) partes.push(`Entrega: ${entrega}`);
    if (esDelivery && direccion) partes.push(`Dirección: ${direccion}`);
    if (nombre) partes.push(`Nombre: ${nombre}`);
    if (notas) partes.push(`Notas: ${notas}`);
    const numero = String(datos.whatsapp).replace(/\D/g, '');
    $('#enviar').href = `https://wa.me/${numero}?text=${encodeURIComponent(partes.join('\n'))}`;
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('#ver-pedido').addEventListener('click', abrirPedido);
    $('#cerrar').addEventListener('click', () => $('#ventana').close());
    $('#ventana').addEventListener('click', e => { if (e.target.id === 'ventana') e.target.close(); });
    ['#cliente', '#direccion', '#notas'].forEach(s => $(s).addEventListener('input', actualizarEnlace));
    iniciar();
  });
})();
