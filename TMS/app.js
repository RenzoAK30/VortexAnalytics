// CONFIGURACIÓN OFICIAL DE SUPABASE
const SUPABASE_URL = 'https://medgjttpoxpnhawkwfln.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1lZGdqdHRwb3hwbmhhd2t3ZmxuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1ODc1MzAsImV4cCI6MjEwODE2MzUzMH0.xax6XWGjjPdjwG4Kn7vwO69EkBgSlCkV6U_SjeQjT74';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Tipos de unidad considerados como Tracto/Camión tractor en Enganches
const TIPOS_TRACTORES = ['TRACTO', 'CAMION FURGON', 'CAMION PLATAFORMA'];
// Tipos que ya vienen completos y NO requieren carreta
const TIPOS_SIN_CARRETA = ['CAMION FURGON', 'CAMION PLATAFORMA'];

const ESTILOS_ESTADO = {
    CARGA: 'bg-amber-600/85 border-amber-400/50 text-amber-50',
    TRANSITO: 'bg-blue-600/85 border-blue-400/50 text-blue-50',
    DESCARGANDO: 'bg-purple-600/85 border-purple-400/50 text-purple-50',
    DESCARGO: 'bg-emerald-600/85 border-emerald-400/50 text-emerald-50'
};

let usuarioActual = null;
let estadoCache = {
    asignaciones: [],
    viajes: [],
    unidades: [],
    conductores: [],
    clientes: [],
    editandoUnidadCodigo: null,
    editandoConductorDni: null
};

// Notificación toast limpia sin bloquear la UI
function mostrarToast(mensaje, tipo = 'info') {
    const toast = document.getElementById('vortex-toast');
    if (!toast) return;

    const colores = {
        success: 'bg-emerald-900/95 border-emerald-500 text-emerald-100',
        error: 'bg-red-900/95 border-red-500 text-red-100',
        warning: 'bg-amber-900/95 border-amber-500 text-amber-100',
        info: 'bg-slate-800/95 border-blue-500 text-slate-100'
    };

    toast.className = `fixed bottom-5 right-5 z-[60] px-4 py-3 rounded-lg shadow-xl border text-xs font-semibold transition-all ${colores[tipo] || colores.info}`;
    toast.textContent = mensaje;
    toast.classList.remove('hidden');

    clearTimeout(mostrarToast._timer);
    mostrarToast._timer = setTimeout(() => {
        toast.classList.add('hidden');
    }, 3200);
}

function esUsuarioAdmin(user) {
    if (!user) return false;
    const u = String(user.USUARIO || user.usuario || '').toUpperCase();
    const r = String(user.ROL || user.rol || '').toUpperCase();
    return u === 'RCARRANZA' || r === 'ADMIN';
}

document.addEventListener('DOMContentLoaded', () => {
    const loginScreen = document.getElementById('login-screen');
    const appScreen = document.getElementById('app-screen');
    const loginForm = document.getElementById('login-form');
    const btnLogout = document.getElementById('btn-logout');
    const userBadge = document.getElementById('user-badge');
    const btnToggleFlota = document.getElementById('btn-toggle-flota');
    const flotaFlotante = document.getElementById('flota-flotante');
    const cerrarFlotante = document.getElementById('cerrar-flotante');
    const buscarUnidadInput = document.getElementById('buscar-unidad');
    const btnAdminPanel = document.getElementById('btn-admin-panel');
    const adminModal = document.getElementById('admin-modal');
    const cerrarAdminModal = document.getElementById('cerrar-admin-modal');

    // Modal de viaje
    const viajeModal = document.getElementById('viaje-modal');
    const cerrarViajeModal = document.getElementById('cerrar-viaje-modal');
    const btnCancelarViaje = document.getElementById('btn-cancelar-viaje');
    const formViaje = document.getElementById('form-viaje');
    const btnEliminarViaje = document.getElementById('btn-eliminar-viaje');

    // Formularios CRUD Admin
    const formUnidad = document.getElementById('form-unidad');
    const formConductor = document.getElementById('form-conductor');
    const formEnganche = document.getElementById('form-enganche');
    const selectTractoEnganche = document.getElementById('eng-tracto');
    const btnCancelarEditUnidad = document.getElementById('btn-cancelar-edit-unidad');
    const btnCancelarEditConductor = document.getElementById('btn-cancelar-edit-conductor');

    // Comprobar sesión activa
    const sessionRaw = localStorage.getItem('vortex_user');
    if (sessionRaw) {
        try {
            usuarioActual = JSON.parse(sessionRaw);
            activarSesion(usuarioActual);
        } catch {
            localStorage.removeItem('vortex_user');
        }
    }

    // Login
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const usuarioInput = document.getElementById('usuario-input').value.trim();
        const claveInput = document.getElementById('clave-input').value.trim();

        if (usuarioInput.toUpperCase() === 'RCARRANZA' && claveInput === '3012031131') {
            usuarioActual = { id: 'PROG-01', nombre: 'RCARRANZA', usuario: 'RCARRANZA', rol: 'ADMIN' };
            activarSesion(usuarioActual);
            return;
        }

        try {
            const { data, error } = await supabaseClient
                .from('programadores')
                .select('*')
                .ilike('usuario', usuarioInput);

            if (error || !data || data.length === 0) {
                mostrarToast('Usuario no encontrado en la base de datos.', 'error');
                return;
            }

            const userRecord = data[0];
            const claveBD = String(userRecord.clave || userRecord.CLAVE || '').trim();

            if (claveBD === claveInput) {
                usuarioActual = userRecord;
                activarSesion(usuarioActual);
            } else {
                mostrarToast('Clave incorrecta.', 'error');
            }
        } catch (err) {
            console.error(err);
            mostrarToast('Error al conectar con Supabase.', 'error');
        }
    });

    btnLogout.addEventListener('click', () => {
        localStorage.removeItem('vortex_user');
        usuarioActual = null;
        appScreen.classList.add('hidden');
        loginScreen.classList.remove('hidden');
        mostrarToast('Sesión cerrada.', 'info');
    });

    btnToggleFlota.addEventListener('click', () => flotaFlotante.classList.toggle('hidden'));
    cerrarFlotante.addEventListener('click', () => flotaFlotante.classList.add('hidden'));

    // Filtro en tiempo real de flota disponible
    buscarUnidadInput.addEventListener('input', (e) => {
        renderizarFlotaDisponible(estadoCache.asignaciones, e.target.value);
    });

    // Panel Admin
    btnAdminPanel.addEventListener('click', async () => {
        if (!esUsuarioAdmin(usuarioActual)) {
            mostrarToast('Acceso restringido al Administrador.', 'error');
            return;
        }
        adminModal.classList.remove('hidden');
        cambiarTabAdmin('unidades');
        await refrescarDatosAdmin();
    });

    cerrarAdminModal.addEventListener('click', () => {
        resetearFormUnidad();
        resetearFormConductor();
        adminModal.classList.add('hidden');
    });

    // Pestañas del Panel Admin vía data-tab
    document.querySelectorAll('[data-tab]').forEach(btn => {
        btn.addEventListener('click', () => cambiarTabAdmin(btn.dataset.tab));
    });

    // Actualizar selector de carreta según el tipo de tracto seleccionado
    selectTractoEnganche.addEventListener('change', () => {
        actualizarSelectorCarretaPorTracto();
    });

    // Cerrar / Cancelar modal de viaje
    [cerrarViajeModal, btnCancelarViaje].forEach(el => {
        el.addEventListener('click', () => viajeModal.classList.add('hidden'));
    });

    // Guardar o actualizar viaje en Supabase (relacionado a clientes por RUC)
    formViaje.addEventListener('submit', async (e) => {
        e.preventDefault();
        const viajeId = document.getElementById('viaje-id').value.trim();
        const asignacionBaseId = document.getElementById('viaje-asignacion-id').value.trim() || null;
        const conductorDni = document.getElementById('viaje-conductor-dni').value.trim();
        const tractoCodigo = document.getElementById('viaje-tracto-codigo').value.trim() || null;
        const carretaCodigo = document.getElementById('viaje-carreta-codigo').value.trim() || null;
        const diaSemana = document.getElementById('viaje-dia').value.trim();

        const selectCliente = document.getElementById('viaje-cliente-select');
        const clienteRuc = selectCliente.value.trim() || null;
        const opcionSeleccionada = selectCliente.options[selectCliente.selectedIndex];
        const clienteNombre = (opcionSeleccionada?.dataset?.nombre || '').trim().toUpperCase();

        const origen = document.getElementById('viaje-origen').value.trim().toUpperCase();
        const destino = document.getElementById('viaje-destino').value.trim().toUpperCase();
        const estado = document.getElementById('viaje-estado').value;
        const fechaViaje = document.getElementById('viaje-fecha').value || null;
        const observaciones = document.getElementById('viaje-obs').value.trim();

        if (!clienteRuc || !clienteNombre) {
            mostrarToast('Selecciona un cliente válido por RUC.', 'warning');
            return;
        }

        const payload = {
            asignacion_base_id: asignacionBaseId,
            conductor_dni: conductorDni,
            tracto_codigo: tractoCodigo,
            carreta_codigo: carretaCodigo,
            cliente_ruc: clienteRuc,
            cliente_nombre: clienteNombre,
            dia_semana: diaSemana,
            fecha_viaje: fechaViaje,
            origen: origen || null,
            destino: destino || null,
            estado,
            observaciones: observaciones || null,
            actualizado_en: new Date().toISOString()
        };

        if (viajeId) {
            const { error } = await supabaseClient
                .from('programaciones_viajes')
                .update(payload)
                .eq('id', viajeId);

            if (error) {
                mostrarToast('Error al actualizar viaje: ' + error.message, 'error');
                return;
            }
            mostrarToast('Viaje actualizado en el calendario.', 'success');
        } else {
            payload.creado_por = usuarioActual?.usuario || usuarioActual?.USUARIO || 'SISTEMA';
            const { error } = await supabaseClient
                .from('programaciones_viajes')
                .insert([payload]);

            if (error) {
                mostrarToast('Error al guardar viaje: ' + error.message, 'error');
                return;
            }
            mostrarToast('Viaje programado y guardado en Supabase.', 'success');
        }

        viajeModal.classList.add('hidden');
        await cargarTableroFlotaYAsignaciones();
    });

    // Eliminar viaje desde el modal
    btnEliminarViaje.addEventListener('click', async () => {
        const viajeId = document.getElementById('viaje-id').value.trim();
        if (!viajeId) return;

        const { error } = await supabaseClient
            .from('programaciones_viajes')
            .delete()
            .eq('id', viajeId);

        if (error) {
            mostrarToast('Error al eliminar viaje: ' + error.message, 'error');
            return;
        }

        mostrarToast('Viaje eliminado del calendario.', 'success');
        viajeModal.classList.add('hidden');
        await cargarTableroFlotaYAsignaciones();
    });

    // CRUD Unidades (Crear o Actualizar)
    formUnidad.addEventListener('submit', async (e) => {
        e.preventDefault();
        const codigo_interno = document.getElementById('uni-codigo').value.trim().toUpperCase();
        const placa = document.getElementById('uni-placa').value.trim().toUpperCase();
        const tipo = document.getElementById('uni-tipo').value.trim().toUpperCase();
        const marca = document.getElementById('uni-marca').value.trim().toUpperCase() || null;

        if (!estadoCache.editandoUnidadCodigo) {
            const duplicada = estadoCache.unidades.some(
                u => u.codigo_interno === codigo_interno || (placa && u.placa === placa)
            );
            if (duplicada) {
                mostrarToast('Ya existe una unidad con ese código interno o placa.', 'warning');
                return;
            }

            const { error } = await supabaseClient
                .from('unidades')
                .insert([{ codigo_interno, placa, tipo, marca }]);

            if (error) {
                mostrarToast('Error al guardar unidad: ' + error.message, 'error');
                return;
            }
            mostrarToast('Unidad registrada correctamente.', 'success');
        } else {
            const codigoOriginal = estadoCache.editandoUnidadCodigo;
            const { error } = await supabaseClient
                .from('unidades')
                .update({ codigo_interno, placa, tipo, marca })
                .eq('codigo_interno', codigoOriginal);

            if (error) {
                mostrarToast('Error al actualizar unidad: ' + error.message, 'error');
                return;
            }
            mostrarToast('Unidad actualizada correctamente.', 'success');
        }

        resetearFormUnidad();
        await refrescarDatosAdmin();
        await cargarTableroFlotaYAsignaciones();
    });

    btnCancelarEditUnidad.addEventListener('click', resetearFormUnidad);

    // CRUD Conductores (Crear o Actualizar)
    formConductor.addEventListener('submit', async (e) => {
        e.preventDefault();
        const dni = document.getElementById('cond-dni').value.trim();
        const conductor = document.getElementById('cond-nombre').value.trim().toUpperCase();
        const licencia_conductor = document.getElementById('cond-licencia').value.trim().toUpperCase() || null;
        const telefono = document.getElementById('cond-telefono').value.trim() || null;

        if (!estadoCache.editandoConductorDni) {
            const existeDni = estadoCache.conductores.some(c => String(c.dni) === dni);
            if (existeDni) {
                mostrarToast('Ya existe un conductor registrado con ese DNI.', 'warning');
                return;
            }

            const { error } = await supabaseClient
                .from('conductores')
                .insert([{ dni, conductor, licencia_conductor, telefono }]);

            if (error) {
                mostrarToast('Error al guardar conductor: ' + error.message, 'error');
                return;
            }
            mostrarToast('Conductor guardado correctamente.', 'success');
        } else {
            const dniOriginal = estadoCache.editandoConductorDni;
            const { error } = await supabaseClient
                .from('conductores')
                .update({ dni, conductor, licencia_conductor, telefono })
                .eq('dni', dniOriginal);

            if (error) {
                mostrarToast('Error al actualizar conductor: ' + error.message, 'error');
                return;
            }
            mostrarToast('Conductor actualizado correctamente.', 'success');
        }

        resetearFormConductor();
        await refrescarDatosAdmin();
        await cargarTableroFlotaYAsignaciones();
    });

    btnCancelarEditConductor.addEventListener('click', resetearFormConductor);

    // Crear Enganche Base con validación de duplicados y regla de carreta según tipo de tracto
    formEnganche.addEventListener('submit', async (e) => {
        e.preventDefault();
        const conductor_dni = document.getElementById('eng-conductor').value;
        const tracto_codigo = document.getElementById('eng-tracto').value;
        const selectCarreta = document.getElementById('eng-carreta');
        const carreta_codigo = selectCarreta.value || null;

        const uniTracto = estadoCache.unidades.find(u => u.codigo_interno === tracto_codigo);
        const tipoTracto = String(uniTracto?.tipo || '').trim().toUpperCase();
        const requiereCarreta = tipoTracto === 'TRACTO';

        if (!conductor_dni || !tracto_codigo) {
            mostrarToast('Selecciona conductor y unidad tracto/camión.', 'warning');
            return;
        }

        if (requiereCarreta && !carreta_codigo) {
            mostrarToast('Para unidades tipo TRACTO debes seleccionar una carreta.', 'warning');
            return;
        }

        const engancheDuplicado = estadoCache.asignaciones.some(a =>
            a.conductor?.dni === conductor_dni &&
            a.tracto?.codigo_interno === tracto_codigo &&
            (a.carreta?.codigo_interno || null) === carreta_codigo
        );

        if (engancheDuplicado) {
            mostrarToast('Ese enganche base ya se encuentra activo.', 'warning');
            return;
        }

        const { error } = await supabaseClient
            .from('asignaciones_base')
            .insert([{
                conductor_dni,
                tracto_codigo,
                carreta_codigo,
                activo: true
            }]);

        if (error) {
            mostrarToast('Error al enganchar: ' + error.message, 'error');
            return;
        }

        mostrarToast('Unidad enganchada correctamente.', 'success');
        formEnganche.reset();
        actualizarSelectorCarretaPorTracto();
        await refrescarDatosAdmin();
        await cargarTableroFlotaYAsignaciones();
    });

    function activarSesion(user) {
        localStorage.setItem('vortex_user', JSON.stringify(user));
        loginScreen.classList.add('hidden');
        appScreen.classList.remove('hidden');

        const nombreMostrar = user.NOMBRE || user.nombre || user.USUARIO || 'Usuario';
        const admin = esUsuarioAdmin(user);
        userBadge.textContent = `${nombreMostrar} (${admin ? 'ADMIN' : 'PROGRAMADOR'})`;

        if (admin) {
            btnAdminPanel.classList.remove('hidden');
        } else {
            btnAdminPanel.classList.add('hidden');
            adminModal.classList.add('hidden');
        }

        cargarTableroFlotaYAsignaciones();
        cargarCatalogoClientes();
    }
});

// CARGAR CLIENTES DESDE SUPABASE RELACIONADOS POR RUC
async function cargarCatalogoClientes() {
    try {
        const { data, error } = await supabaseClient
            .from('clientes')
            .select('id, razon_social, ruc_dni')
            .order('razon_social');

        if (error) {
            console.warn('No se pudo cargar la tabla clientes:', error);
            return;
        }

        estadoCache.clientes = data || [];
        const selectCliente = document.getElementById('viaje-cliente-select');
        if (!selectCliente) return;

        selectCliente.innerHTML = '<option value="">Seleccionar cliente...</option>';
        estadoCache.clientes.forEach(cli => {
            const ruc = String(cli.ruc_dni || '').trim();
            const nombre = String(cli.razon_social || '').trim();
            if (!ruc) return;
            const opt = document.createElement('option');
            opt.value = ruc;
            opt.dataset.nombre = nombre;
            opt.textContent = `${ruc} - ${nombre}`;
            selectCliente.appendChild(opt);
        });
    } catch (e) {
        console.warn('Error al cargar catálogo de clientes:', e);
    }
}

// CARGAR FLOTA, VIAJES PERSISTENTES Y GANTT DESDE SUPABASE
async function cargarTableroFlotaYAsignaciones() {
    try {
        const [asigRes, viajesRes] = await Promise.all([
            supabaseClient
                .from('asignaciones_base')
                .select(`
                    id,
                    conductor:conductor_dni (dni, conductor, telefono),
                    tracto:tracto_codigo (codigo_interno, placa, tipo),
                    carreta:carreta_codigo (codigo_interno, placa, tipo)
                `)
                .eq('activo', true),
            supabaseClient
                .from('programaciones_viajes')
                .select('*')
                .order('creado_en', { ascending: true })
        ]);

        if (asigRes.error) {
            console.warn('No se pudieron cargar asignaciones base:', asigRes.error);
            estadoCache.asignaciones = [];
        } else {
            estadoCache.asignaciones = asigRes.data || [];
        }

        if (viajesRes.error) {
            console.warn('No se pudieron cargar programaciones_viajes:', viajesRes.error);
            estadoCache.viajes = [];
        } else {
            estadoCache.viajes = viajesRes.data || [];
        }

        const filtroActual = document.getElementById('buscar-unidad')?.value || '';
        renderizarFlotaDisponible(estadoCache.asignaciones, filtroActual);
        renderGanttGrid(estadoCache.asignaciones, estadoCache.viajes);
    } catch (e) {
        console.error(e);
        mostrarToast('Error al cargar el tablero de programación.', 'error');
    }
}

function renderizarFlotaDisponible(listaAsignaciones, filtro = '') {
    const contenedorFlota = document.getElementById('lista-unidades-disponibles');
    contenedorFlota.innerHTML = '';

    const termino = filtro.trim().toLowerCase();
    const filtradas = !termino
        ? listaAsignaciones
        : listaAsignaciones.filter(asig => {
            const cond = (asig.conductor?.conductor || '').toLowerCase();
            const dni = (asig.conductor?.dni || '').toLowerCase();
            const trPlaca = (asig.tracto?.placa || '').toLowerCase();
            const trCod = (asig.tracto?.codigo_interno || '').toLowerCase();
            const crPlaca = (asig.carreta?.placa || '').toLowerCase();
            const crTipo = (asig.carreta?.tipo || '').toLowerCase();
            return (
                cond.includes(termino) ||
                dni.includes(termino) ||
                trPlaca.includes(termino) ||
                trCod.includes(termino) ||
                crPlaca.includes(termino) ||
                crTipo.includes(termino)
            );
        });

    if (filtradas.length === 0) {
        const msg = listaAsignaciones.length === 0
            ? 'No hay unidades enganchadas. Configure los enganches en el Panel Admin.'
            : 'No se encontraron unidades que coincidan con el filtro.';
        contenedorFlota.innerHTML = `<div class="text-xs text-slate-400 p-3 text-center">${msg}</div>`;
        return;
    }

    filtradas.forEach(asig => {
        const unidadObj = {
            asignacionId: asig.id,
            conductorDni: asig.conductor?.dni || '',
            conductor: asig.conductor?.conductor || 'Sin Conductor',
            tractoCodigo: asig.tracto?.codigo_interno || '',
            tracto: asig.tracto?.placa || 'S/Tracto',
            carretaCodigo: asig.carreta?.codigo_interno || '',
            carreta: asig.carreta?.placa || 'Sin Carreta',
            tipoCarreta: asig.carreta?.tipo || ''
        };

        const card = document.createElement('div');
        card.className = 'draggable-card bg-slate-900 border border-slate-700 p-3 rounded-lg shadow cursor-pointer hover:border-blue-500';
        card.setAttribute('draggable', 'true');
        card.innerHTML = `
            <div class="font-bold text-xs text-blue-400">${unidadObj.conductor}</div>
            <div class="text-xs text-slate-400 mt-1 flex justify-between">
                <span>Tracto: <strong class="text-slate-200">${unidadObj.tracto}</strong></span>
                <span>Carreta: <strong class="text-slate-200">${unidadObj.carreta}</strong></span>
            </div>
            ${unidadObj.tipoCarreta ? `<div class="text-[10px] text-slate-500 mt-1">Tipo: ${unidadObj.tipoCarreta}</div>` : ''}
        `;

        card.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', JSON.stringify(unidadObj));
            card.classList.add('dragging');
        });

        card.addEventListener('dragend', () => card.classList.remove('dragging'));
        contenedorFlota.appendChild(card);
    });
}

function renderGanttGrid(asignaciones, viajes = []) {
    const tbody = document.getElementById('gantt-tbody');
    tbody.innerHTML = '';

    if (asignaciones.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="p-4 text-center text-slate-500 text-xs">Sin flota disponible en el calendario.</td></tr>`;
        return;
    }

    const dias = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];

    asignaciones.forEach(asig => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-700/30';

        const conductorDni = asig.conductor?.dni || '';
        const conductorNombre = asig.conductor?.conductor || 'S/Chofer';
        const tractoPlaca = asig.tracto?.placa || '';
        const carretaPlaca = asig.carreta?.placa || '';

        const tdInfo = document.createElement('td');
        tdInfo.className = 'p-3 border-b border-slate-700 bg-slate-900/40 text-xs align-top';
        tdInfo.innerHTML = `
            <div class="font-bold text-slate-200">${conductorNombre}</div>
            <div class="text-slate-400 text-[10px] mt-0.5">Tr: ${tractoPlaca || 'S/P'} | Cr: ${carretaPlaca || 'N/A'}</div>
        `;
        tr.appendChild(tdInfo);

        dias.forEach(dia => {
            const tdCell = document.createElement('td');
            tdCell.className = 'droppable-cell p-1.5 border-b border-slate-700 h-24 align-top relative';

            // Buscar viajes persistidos para esta fila y día
            const viajesCelda = viajes.filter(v => {
                const mismoDia = v.dia_semana === dia;
                if (!mismoDia) return false;
                if (asig.id && v.asignacion_base_id) {
                    return v.asignacion_base_id === asig.id;
                }
                return v.conductor_dni === conductorDni;
            });

            viajesCelda.forEach(viaje => {
                const badgeClass = ESTILOS_ESTADO[viaje.estado] || 'bg-blue-600/85 border-blue-400/50 text-white';
                const viajeTag = document.createElement('div');
                viajeTag.className = `viaje-card ${badgeClass} border p-1.5 rounded text-[11px] shadow cursor-pointer mb-1.5`;
                viajeTag.title = 'Clic para editar estado, cliente o eliminar viaje';
                viajeTag.innerHTML = `
                    <div class="font-bold truncate">${viaje.cliente_nombre || 'Cliente'}</div>
                    ${viaje.cliente_ruc ? `<div class="text-[9px] opacity-80">RUC: ${viaje.cliente_ruc}</div>` : ''}
                    ${(viaje.origen || viaje.destino)
                        ? `<div class="text-[10px] opacity-90 truncate">${viaje.origen || '?'} → ${viaje.destino || '?'}</div>`
                        : ''}
                    <div class="flex justify-between items-center mt-1">
                        <span class="px-1.5 py-0.5 bg-black/30 text-[9px] rounded uppercase font-bold">${viaje.estado}</span>
                        ${viaje.fecha_viaje ? `<span class="text-[9px] opacity-80">${viaje.fecha_viaje}</span>` : ''}
                    </div>
                `;

                viajeTag.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    abrirModalViaje({
                        viajeExistente: viaje,
                        unidadObj: {
                            asignacionId: asig.id,
                            conductorDni,
                            conductor: conductorNombre,
                            tractoCodigo: asig.tracto?.codigo_interno || '',
                            tracto: tractoPlaca,
                            carretaCodigo: asig.carreta?.codigo_interno || '',
                            carreta: carretaPlaca || 'Sin Carreta'
                        },
                        dia
                    });
                });

                tdCell.appendChild(viajeTag);
            });

            tdCell.addEventListener('dragover', (e) => {
                e.preventDefault();
                tdCell.classList.add('drag-over');
            });
            tdCell.addEventListener('dragleave', () => tdCell.classList.remove('drag-over'));
            tdCell.addEventListener('drop', (e) => {
                e.preventDefault();
                tdCell.classList.remove('drag-over');
                const dataStr = e.dataTransfer.getData('text/plain');
                if (!dataStr) return;
                const unidadData = JSON.parse(dataStr);

                abrirModalViaje({
                    viajeExistente: null,
                    unidadObj: unidadData,
                    dia
                });
            });

            tr.appendChild(tdCell);
        });

        tbody.appendChild(tr);
    });
}

function abrirModalViaje({ viajeExistente, unidadObj, dia }) {
    const modal = document.getElementById('viaje-modal');
    const titulo = document.getElementById('titulo-viaje-modal');
    const btnEliminar = document.getElementById('btn-eliminar-viaje');
    const selectCliente = document.getElementById('viaje-cliente-select');

    document.getElementById('form-viaje').reset();

    document.getElementById('viaje-id').value = viajeExistente?.id || '';
    document.getElementById('viaje-asignacion-id').value = viajeExistente?.asignacion_base_id || unidadObj.asignacionId || '';
    document.getElementById('viaje-conductor-dni').value = viajeExistente?.conductor_dni || unidadObj.conductorDni || '';
    document.getElementById('viaje-tracto-codigo').value = viajeExistente?.tracto_codigo || unidadObj.tractoCodigo || '';
    document.getElementById('viaje-carreta-codigo').value = viajeExistente?.carreta_codigo || unidadObj.carretaCodigo || '';
    document.getElementById('viaje-dia').value = viajeExistente?.dia_semana || dia;

    document.getElementById('lbl-viaje-conductor').textContent = unidadObj.conductor || viajeExistente?.conductor_dni || 'Conductor';
    document.getElementById('lbl-viaje-conjunto').textContent = `Tracto: ${unidadObj.tracto || 'S/P'} | Carreta: ${unidadObj.carreta || 'Sin Carreta'}`;
    document.getElementById('lbl-viaje-dia').textContent = viajeExistente?.dia_semana || dia;

    if (viajeExistente) {
        titulo.textContent = 'Editar Viaje / Estado';
        btnEliminar.classList.remove('hidden');
        selectCliente.value = viajeExistente.cliente_ruc || '';
        document.getElementById('viaje-origen').value = viajeExistente.origen || '';
        document.getElementById('viaje-destino').value = viajeExistente.destino || '';
        document.getElementById('viaje-estado').value = viajeExistente.estado || 'CARGA';
        document.getElementById('viaje-fecha').value = viajeExistente.fecha_viaje || '';
        document.getElementById('viaje-obs').value = viajeExistente.observaciones || '';
    } else {
        titulo.textContent = 'Programar Nuevo Viaje';
        btnEliminar.classList.add('hidden');
        selectCliente.value = '';
        document.getElementById('viaje-estado').value = 'CARGA';
    }

    modal.classList.remove('hidden');
    selectCliente.focus();
}

// GESTIÓN DE PESTAÑAS DEL PANEL ADMIN
function cambiarTabAdmin(tab) {
    document.querySelectorAll('.admin-section').forEach(sec => sec.classList.add('hidden'));
    document.getElementById(`seccion-${tab}`).classList.remove('hidden');

    ['unidades', 'conductores', 'enganches'].forEach(t => {
        const btn = document.getElementById(`tab-btn-${t}`);
        if (t === tab) {
            btn.className = 'px-4 py-2 bg-purple-600 text-white rounded-lg text-xs font-semibold shadow';
        } else {
            btn.className = 'px-4 py-2 bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold hover:bg-slate-600';
        }
    });
}

async function refrescarDatosAdmin() {
    await Promise.all([
        cargarDatosCrudUnidades(),
        cargarDatosCrudConductores()
    ]);
    await cargarDatosEnganches();
}

function resetearFormUnidad() {
    estadoCache.editandoUnidadCodigo = null;
    document.getElementById('form-unidad').reset();
    document.getElementById('uni-codigo').disabled = false;
    document.getElementById('titulo-form-unidad').textContent = 'Añadir Nueva Unidad';
    document.getElementById('btn-submit-unidad').textContent = 'Guardar Unidad';
    document.getElementById('btn-cancelar-edit-unidad').classList.add('hidden');
}

function prepararEdicionUnidad(codigo) {
    const uni = estadoCache.unidades.find(u => u.codigo_interno === codigo);
    if (!uni) return;

    estadoCache.editandoUnidadCodigo = uni.codigo_interno;
    document.getElementById('uni-codigo').value = uni.codigo_interno;
    document.getElementById('uni-codigo').disabled = true;
    document.getElementById('uni-placa').value = uni.placa || '';
    document.getElementById('uni-tipo').value = uni.tipo || '';
    document.getElementById('uni-marca').value = uni.marca || '';

    document.getElementById('titulo-form-unidad').textContent = `Editando Unidad: ${uni.codigo_interno}`;
    document.getElementById('btn-submit-unidad').textContent = 'Actualizar Unidad';
    document.getElementById('btn-cancelar-edit-unidad').classList.remove('hidden');
    cambiarTabAdmin('unidades');
}

function resetearFormConductor() {
    estadoCache.editandoConductorDni = null;
    document.getElementById('form-conductor').reset();
    document.getElementById('cond-dni').disabled = false;
    document.getElementById('titulo-form-conductor').textContent = 'Añadir Nuevo Conductor';
    document.getElementById('btn-submit-conductor').textContent = 'Guardar Conductor';
    document.getElementById('btn-cancelar-edit-conductor').classList.add('hidden');
}

function prepararEdicionConductor(dni) {
    const cond = estadoCache.conductores.find(c => String(c.dni) === String(dni));
    if (!cond) return;

    estadoCache.editandoConductorDni = cond.dni;
    document.getElementById('cond-dni').value = cond.dni;
    document.getElementById('cond-dni').disabled = true;
    document.getElementById('cond-nombre').value = cond.conductor || '';
    document.getElementById('cond-licencia').value = cond.licencia_conductor || '';
    document.getElementById('cond-telefono').value = cond.telefono || '';

    document.getElementById('titulo-form-conductor').textContent = `Editando Conductor DNI: ${cond.dni}`;
    document.getElementById('btn-submit-conductor').textContent = 'Actualizar Conductor';
    document.getElementById('btn-cancelar-edit-conductor').classList.remove('hidden');
    cambiarTabAdmin('conductores');
}

// CRUD UNIDADES
async function cargarDatosCrudUnidades() {
    const tbody = document.getElementById('tabla-crud-unidades');
    tbody.innerHTML = `<tr><td colspan="5" class="p-3 text-center text-slate-400">Cargando unidades...</td></tr>`;

    const { data, error } = await supabaseClient.from('unidades').select('*').order('codigo_interno');
    if (error) {
        tbody.innerHTML = `<tr><td colspan="5" class="p-3 text-center text-red-400">Error al cargar unidades</td></tr>`;
        return;
    }

    estadoCache.unidades = data || [];
    tbody.innerHTML = '';

    estadoCache.unidades.forEach(uni => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-700/30';
        tr.innerHTML = `
            <td class="p-3 font-semibold text-slate-200">${uni.codigo_interno}</td>
            <td class="p-3 text-slate-300">${uni.placa || '-'}</td>
            <td class="p-3 text-slate-300">${uni.tipo}</td>
            <td class="p-3 text-slate-300">${uni.marca || '-'}</td>
            <td class="p-3 text-right space-x-1">
                <button type="button" data-edit-unidad="${uni.codigo_interno}" class="bg-amber-600/80 hover:bg-amber-500 text-white px-2 py-1 rounded text-[10px]">Editar</button>
                <button type="button" data-del-unidad="${uni.codigo_interno}" class="bg-red-600/80 hover:bg-red-500 text-white px-2 py-1 rounded text-[10px]">Eliminar</button>
            </td>
        `;

        tr.querySelector('[data-edit-unidad]').addEventListener('click', () => prepararEdicionUnidad(uni.codigo_interno));
        tr.querySelector('[data-del-unidad]').addEventListener('click', () => eliminarUnidad(uni.codigo_interno));
        tbody.appendChild(tr);
    });
}

async function eliminarUnidad(codigo) {
    const { error } = await supabaseClient.from('unidades').delete().eq('codigo_interno', codigo);
    if (error) {
        mostrarToast('Error al eliminar unidad: ' + error.message, 'error');
    } else {
        mostrarToast(`Unidad ${codigo} eliminada.`, 'success');
        if (estadoCache.editandoUnidadCodigo === codigo) resetearFormUnidad();
        await refrescarDatosAdmin();
        await cargarTableroFlotaYAsignaciones();
    }
}

// CRUD CONDUCTORES
async function cargarDatosCrudConductores() {
    const tbody = document.getElementById('tabla-crud-conductores');
    tbody.innerHTML = `<tr><td colspan="5" class="p-3 text-center text-slate-400">Cargando conductores...</td></tr>`;

    const { data, error } = await supabaseClient.from('conductores').select('*').order('conductor');
    if (error) {
        tbody.innerHTML = `<tr><td colspan="5" class="p-3 text-center text-red-400">Error al cargar conductores</td></tr>`;
        return;
    }

    estadoCache.conductores = data || [];
    tbody.innerHTML = '';

    estadoCache.conductores.forEach(cond => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-700/30';
        tr.innerHTML = `
            <td class="p-3 font-semibold text-slate-200">${cond.dni}</td>
            <td class="p-3 text-slate-300">${cond.conductor}</td>
            <td class="p-3 text-slate-300">${cond.licencia_conductor || '-'}</td>
            <td class="p-3 text-slate-300">${cond.telefono || '-'}</td>
            <td class="p-3 text-right space-x-1">
                <button type="button" data-edit-cond="${cond.dni}" class="bg-amber-600/80 hover:bg-amber-500 text-white px-2 py-1 rounded text-[10px]">Editar</button>
                <button type="button" data-del-cond="${cond.dni}" class="bg-red-600/80 hover:bg-red-500 text-white px-2 py-1 rounded text-[10px]">Eliminar</button>
            </td>
        `;

        tr.querySelector('[data-edit-cond]').addEventListener('click', () => prepararEdicionConductor(cond.dni));
        tr.querySelector('[data-del-cond]').addEventListener('click', () => eliminarConductor(cond.dni));
        tbody.appendChild(tr);
    });
}

async function eliminarConductor(dni) {
    const { error } = await supabaseClient.from('conductores').delete().eq('dni', dni);
    if (error) {
        mostrarToast('Error al eliminar conductor: ' + error.message, 'error');
    } else {
        mostrarToast(`Conductor DNI ${dni} eliminado.`, 'success');
        if (estadoCache.editandoConductorDni === dni) resetearFormConductor();
        await refrescarDatosAdmin();
        await cargarTableroFlotaYAsignaciones();
    }
}

// Actualiza el selector de carreta según el tipo de unidad seleccionada en Tracto:
// - CAMION PLATAFORMA o CAMION FURGON: queda vacío y deshabilitado (no necesitan carreta)
// - TRACTO: habilita las carretas registradas (excluyendo tractos y tipos sin carreta)
function actualizarSelectorCarretaPorTracto() {
    const selectTracto = document.getElementById('eng-tracto');
    const selectCarreta = document.getElementById('eng-carreta');
    if (!selectTracto || !selectCarreta) return;

    const codigoTracto = selectTracto.value;
    const uniTracto = estadoCache.unidades.find(u => u.codigo_interno === codigoTracto);
    const tipoTracto = String(uniTracto?.tipo || '').trim().toUpperCase();

    if (!codigoTracto || TIPOS_SIN_CARRETA.includes(tipoTracto)) {
        selectCarreta.innerHTML = '<option value="">Seleccionar Carreta...</option>';
        selectCarreta.value = '';
        selectCarreta.disabled = true;
        selectCarreta.required = false;
        return;
    }

    // Caso TRACTO: admitir carretas registradas
    selectCarreta.disabled = false;
    selectCarreta.required = true;
    selectCarreta.innerHTML = '<option value="">Seleccionar Carreta...</option>';

    estadoCache.unidades.forEach(u => {
        const tipoNorm = String(u.tipo || '').trim().toUpperCase();
        if (!TIPOS_TRACTORES.includes(tipoNorm)) {
            selectCarreta.innerHTML += `<option value="${u.codigo_interno}">${u.placa || u.codigo_interno} - ${tipoNorm}</option>`;
        }
    });
}

// ASIGNACIONES Y ENGANCHES
async function cargarDatosEnganches() {
    const selectCond = document.getElementById('eng-conductor');
    const selectTracto = document.getElementById('eng-tracto');

    selectCond.innerHTML = '<option value="">Seleccionar Conductor...</option>';
    selectTracto.innerHTML = '<option value="">Seleccionar Tracto...</option>';

    const { data: conds } = await supabaseClient.from('conductores').select('dni, conductor').order('conductor');
    if (conds) {
        conds.forEach(c => {
            selectCond.innerHTML += `<option value="${c.dni}">${c.conductor}</option>`;
        });
    }

    const { data: unis } = await supabaseClient.from('unidades').select('*').order('codigo_interno');
    if (unis) {
        estadoCache.unidades = unis;
        unis.forEach(u => {
            const tipoNorm = String(u.tipo || '').trim().toUpperCase();
            if (TIPOS_TRACTORES.includes(tipoNorm)) {
                selectTracto.innerHTML += `<option value="${u.codigo_interno}">${u.placa || u.codigo_interno} (${tipoNorm})</option>`;
            }
        });
    }

    actualizarSelectorCarretaPorTracto();

    const tbody = document.getElementById('tabla-crud-enganches');
    tbody.innerHTML = `<tr><td colspan="4" class="p-3 text-center text-slate-400">Cargando enganches...</td></tr>`;

    const { data: asigs, error } = await supabaseClient
        .from('asignaciones_base')
        .select(`
            id,
            conductor:conductor_dni (dni, conductor),
            tracto:tracto_codigo (codigo_interno, placa, tipo),
            carreta:carreta_codigo (codigo_interno, placa, tipo)
        `)
        .eq('activo', true);

    if (error) {
        tbody.innerHTML = `<tr><td colspan="4" class="p-3 text-center text-red-400">Error al cargar enganches</td></tr>`;
        return;
    }

    estadoCache.asignaciones = asigs || [];
    tbody.innerHTML = '';

    estadoCache.asignaciones.forEach(asig => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-700/30';
        const carretaTexto = asig.carreta?.placa
            ? `${asig.carreta.placa} (${asig.carreta.tipo || ''})`
            : 'Sin carreta (Unidad completa)';

        tr.innerHTML = `
            <td class="p-3 font-semibold text-slate-200">${asig.conductor?.conductor || 'N/D'}</td>
            <td class="p-3 text-slate-300">${asig.tracto?.placa || 'N/D'} (${asig.tracto?.tipo || ''})</td>
            <td class="p-3 text-slate-300">${carretaTexto}</td>
            <td class="p-3 text-right">
                <button type="button" data-del-enganche="${asig.id}" class="bg-red-600/80 hover:bg-red-500 text-white px-2 py-1 rounded text-[10px]">Desenganchar</button>
            </td>
        `;

        tr.querySelector('[data-del-enganche]').addEventListener('click', () => eliminarEnganche(asig.id));
        tbody.appendChild(tr);
    });
}

async function eliminarEnganche(id) {
    const { error } = await supabaseClient.from('asignaciones_base').delete().eq('id', id);
    if (error) {
        mostrarToast('Error al desenganchar: ' + error.message, 'error');
    } else {
        mostrarToast('Unidad desenganchada.', 'success');
        await cargarDatosEnganches();
        await cargarTableroFlotaYAsignaciones();
    }
}