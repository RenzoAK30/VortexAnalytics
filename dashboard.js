// ==========================================
// VORTEX LOGISTICS - DASHBOARD LOGIC
// ==========================================

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

Chart.register(ChartDataLabels);
Chart.defaults.animation = !isIOS;
Chart.defaults.responsive = true;
Chart.defaults.maintainAspectRatio = false;

// ==========================================
// CONFIGURACIÓN Y CARGA DESDE SUPABASE
// ==========================================
const SUPABASE_URL = 'https://medgjttpoxpnhawkwfln.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1lZGdqdHRwb3hwbmhhd2t3ZmxuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1ODc1MzAsImV4cCI6MjEwODE2MzUzMH0.xax6XWGjjPdjwG4Kn7vwO69EkBgSlCkV6U_SjeQjT74';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let globalDataClientes = [];
let globalDataCaasa = [];
let filteredClientes = [];
let filteredCaasa = [];
let charts = {};
let currentTab = 'general';

// Descarga todos los registros paginando de 1000 en 1000 (supera el límite por defecto de Supabase)
async function fetchAllRows(tableName) {
    let allRows = [];
    let from = 0;
    const step = 1000;
    while (true) {
        const { data, error } = await supabaseClient
            .from(tableName)
            .select('*')
            .range(from, from + step - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        allRows = allRows.concat(data);
        if (data.length < step) break;
        from += step;
    }
    return allRows;
}

async function cargarDatosDesdeSupabase() {
    try {
        document.getElementById('loadingTitle').innerText = 'Sincronizando con Supabase...';
        document.getElementById('loadingText').innerText = 'Obteniendo todos los registros actualizados...';

        const [clientesData, caasaData] = await Promise.all([
            fetchAllRows('data_clientes'),
            fetchAllRows('data_caasa')
        ]);

        globalDataClientes = clientesData.map(r => {
            const d = r.fecha ? new Date(r.fecha + 'T00:00:00') : null;
            return {
                origen: 'DATA CLIENTES',
                date: d,
                day: d ? d.getDate() : null,
                monthYear: formatMonthYear(d),
                monthKey: d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : '9999-99',
                tracto: r.tracto || 'SIN PLACA',
                chofer: r.chofer || 'SIN CHOFER',
                programador: r.programador || 'SIN PROGRAMADOR',
                trailer: r.tipo_remolque || 'NO ESPECIFICADO',
                ruta: r.ruta || 'SIN RUTA',
                cliente: r.cliente || 'SIN CLIENTE',
                unidad: r.unidad || 'Tercero',
                oc: r.oc || '',
                propietario: r.propietario || '',
                suma_c_neta: r.suma_c_neta || 0
            };
        });

        globalDataCaasa = caasaData.map(r => {
            const d = r.fecha ? new Date(r.fecha + 'T00:00:00') : null;
            return {
                origen: 'DATA CAASA',
                date: d,
                day: d ? d.getDate() : null,
                monthYear: formatMonthYear(d),
                monthKey: d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : '9999-99',
                tracto: r.tracto || 'SIN PLACA',
                chofer: r.chofer || 'SIN CHOFER',
                dt: r.dt || '',
                trailer: r.tipo_remolque || 'NO ESPECIFICADO',
                ruta: r.ruta || 'SIN RUTA',
                programa: r.tipo_programa || 'OTRO',
                falsoFlete: r.falso_flete || 'NO APLICA',
                peso: r.peso || 0,
                costoEstiba: r.costo_estiba || 0
            };
        });

        onDataLoaded();

    } catch (error) {
        console.error('Error al cargar datos desde Supabase:', error);
        document.getElementById('loadingTitle').innerText = 'Error de Conexión';
        document.getElementById('loadingText').innerText = 'No se pudo conectar con Supabase. Revisa la consola (F12).';
    }
}

window.addEventListener('DOMContentLoaded', () => {
    cargarDatosDesdeSupabase();
});

// ==========================================
// NAVEGACIÓN Y UTILIDADES UI
// ==========================================

function toggleSidebar() {
    document.getElementById('sidebar')?.classList.toggle('hidden');
}

function toggleGroup(id) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('hidden');
}

function toggleRecordTable() {
    const container = document.getElementById('recordTableContainer');
    const icon = document.getElementById('tableToggleIcon');
    const text = document.getElementById('tableToggleText');
    if (container.classList.contains('hidden')) {
        container.classList.remove('hidden');
        icon.className = 'fa-solid fa-chevron-down';
        text.innerText = 'Ocultar Detalle de Registros';
    } else {
        container.classList.add('hidden');
        icon.className = 'fa-solid fa-chevron-right';
        text.innerText = 'Ver Detalle de Registros';
    }
}

function getRowValue(row, possibleKeys) {
    const keys = Object.keys(row);
    for (let targetKey of possibleKeys) {
        const foundKey = keys.find(k => k.trim().toLowerCase() === targetKey.trim().toLowerCase());
        if (foundKey !== undefined && row[foundKey] !== undefined && row[foundKey] !== null) {
            return String(row[foundKey]).trim();
        }
    }
    return '';
}

function parseExcelDate(value) {
    if (!value) return null;
    if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
    if (typeof value === 'number') {
        const utc_days = Math.floor(value - 25569);
        const date = new Date(utc_days * 86400 * 1000);
        return isNaN(date.getTime()) ? null : date;
    }
    if (typeof value === 'string') {
        const cleanStr = value.trim();
        const dmyMatch = cleanStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
        if (dmyMatch) {
            return new Date(parseInt(dmyMatch[3], 10), parseInt(dmyMatch[2], 10) - 1, parseInt(dmyMatch[1], 10));
        }
        const parsed = new Date(cleanStr);
        if (!isNaN(parsed.getTime())) return parsed;
    }
    return null;
}

function formatMonthYear(date) {
    if (!date) return 'Sin Fecha';
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic'];
    return `${months[date.getMonth()]} ${date.getFullYear()}`;
}

// ==========================================
// CARGA MANUAL DE RESPALDO (EXCEL)
// ==========================================

function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });
        processWorkbook(workbook);
    };
    reader.readAsArrayBuffer(file);
}

function processWorkbook(workbook) {
    globalDataClientes = [];
    globalDataCaasa = [];

    const sheetClientesKey = workbook.SheetNames.find(n => n.trim().toLowerCase() === 'data clientes');
    const sheetCaasaKey = workbook.SheetNames.find(n => n.trim().toLowerCase() === 'data caasa');

    if (sheetClientesKey) {
        const sheet = workbook.Sheets[sheetClientesKey];
        const rows = XLSX.utils.sheet_to_json(sheet);
        globalDataClientes = rows.map(r => {
            const rawDate = getRowValue(r, ['F.Inicio', 'F. Inicio', 'FECHA']);
            const d = parseExcelDate(rawDate);
            return {
                origen: 'DATA CLIENTES',
                date: d,
                day: d ? d.getDate() : null,
                monthYear: formatMonthYear(d),
                monthKey: d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : '9999-99',
                tracto: getRowValue(r, ['Tracto', 'PLACA']) || 'SIN PLACA',
                chofer: getRowValue(r, ['Chofer', 'CONDUCTOR']) || 'SIN CHOFER',
                programador: getRowValue(r, ['Programador', 'PROGRAMADOR']) || 'SIN PROGRAMADOR',
                trailer: getRowValue(r, ['Tipo Remolque', 'REMOLQUE']) || 'NO ESPECIFICADO',
                ruta: getRowValue(r, ['RUTA', 'Ruta']) || 'SIN RUTA',
                cliente: getRowValue(r, ['Cliente', 'CLIENTE']) || 'SIN CLIENTE',
                unidad: getRowValue(r, ['Unidad', 'PROPIETARIO']) || 'Tercero'
            };
        });
    }

    if (sheetCaasaKey) {
        const sheet = workbook.Sheets[sheetCaasaKey];
        const rows = XLSX.utils.sheet_to_json(sheet);
        globalDataCaasa = rows.map(r => {
            const rawDate = getRowValue(r, ['F.Inicio', 'F. Inicio', 'FECHA']);
            const d = parseExcelDate(rawDate);
            const falsoVal = getRowValue(r, ['FALSO FLETE', 'FALSO_FLETE']).toUpperCase();
            return {
                origen: 'DATA CAASA',
                date: d,
                day: d ? d.getDate() : null,
                monthYear: formatMonthYear(d),
                monthKey: d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : '9999-99',
                tracto: getRowValue(r, ['Tracto', 'PLACA']) || 'SIN PLACA',
                chofer: getRowValue(r, ['Chofer', 'CONDUCTOR']) || 'SIN CHOFER',
                dt: getRowValue(r, ['DT']),
                trailer: getRowValue(r, ['Tipo Remolque', 'REMOLQUE']) || 'NO ESPECIFICADO',
                ruta: getRowValue(r, ['RUTA', 'Ruta']) || 'SIN RUTA',
                programa: getRowValue(r, ['TIPO DE PROGRAMA', 'PROGRAMA']) || 'OTRO',
                falsoFlete: falsoVal === 'APLICA' ? 'APLICA' : 'NO APLICA'
            };
        });
    }

    onDataLoaded();
}

// ==========================================
// INICIALIZACIÓN Y FILTROS
// ==========================================

function formatDayMonthEs(date) {
    if (!date || isNaN(date.getTime())) return '--';
    const monthsEs = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];
    return `${date.getDate()} de ${monthsEs[date.getMonth()]}`;
}

function updateLastUpdatedBadge() {
    const dateEl = document.getElementById('lastUpdatedDate');
    if (!dateEl) return;

    let maxDate = null;
    for (const row of globalDataClientes) {
        if (row.date && !isNaN(row.date.getTime())) {
            if (!maxDate || row.date.getTime() > maxDate.getTime()) {
                maxDate = row.date;
            }
        }
    }

    dateEl.innerText = maxDate ? formatDayMonthEs(maxDate) : '--';
}

function onDataLoaded() {
    updateLastUpdatedBadge();
    document.getElementById('uploadZone').classList.add('hidden');
    document.getElementById('dashboardApp').classList.remove('hidden');
    populateFilterDropdowns();
    applyFilters();
    switchTab('general');
}

function populateFilterDropdowns() {
    const clients = [...new Set(globalDataClientes.map(d => d.cliente))].filter(Boolean);
    const units = [...new Set(globalDataClientes.map(d => d.unidad))].filter(Boolean);
    const trailers = [...new Set([...globalDataClientes.map(d => d.trailer), ...globalDataCaasa.map(d => d.trailer)])].filter(Boolean);
    const choferes = [...new Set([...globalDataClientes.map(d => d.chofer), ...globalDataCaasa.map(d => d.chofer)])].filter(Boolean);
    const programadores = [...new Set(globalDataClientes.map(d => d.programador))].filter(Boolean);

    const monthObj = {};
    globalDataClientes.forEach(d => { if (d.monthKey !== '9999-99' && d.monthYear) monthObj[d.monthKey] = d.monthYear; });
    globalDataCaasa.forEach(d => { if (d.monthKey !== '9999-99' && d.monthYear) monthObj[d.monthKey] = d.monthYear; });
    const sortedKeys = Object.keys(monthObj).sort();
    const sortedMonths = sortedKeys.map(k => monthObj[k]);

    fillSelect('filterMonth', sortedMonths, 'Todos los Meses');
    fillSelect('filterClient', clients, 'Todos los Clientes');
    fillSelect('filterUnitType', units, 'Todas (Propia/Tercero)');
    fillSelect('filterTrailer', trailers, 'Todos los Remolques');
    fillSelect('filterChofer', choferes, 'Todos los Choferes');
    fillSelect('driverClientSelect', clients, 'Todos los Clientes');
    fillSelect('cargaClientFilter', clients, 'Todos los Clientes');
    fillSelect('compClientFilter', clients, 'Todos los Clientes');
    fillSelect('singleDriverSelect', choferes, '-- Seleccionar Conductor --');
    fillSelect('selectProgramador', programadores, '-- Seleccionar Programador --');

    const selA = document.getElementById('compMonthA');
    const selB = document.getElementById('compMonthB');
    if (selA && selB) {
        selA.innerHTML = '';
        selB.innerHTML = '';
        sortedKeys.forEach(k => {
            selA.innerHTML += `<option value="${k}">${monthObj[k]}</option>`;
            selB.innerHTML += `<option value="${k}">${monthObj[k]}</option>`;
        });
        if (sortedKeys.length > 1) {
            selA.selectedIndex = sortedKeys.length - 2;
            selB.selectedIndex = sortedKeys.length - 1;
        }
    }
}

function fillSelect(id, items, defaultText) {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = `<option value="">${defaultText}</option>`;
    items.forEach(i => { el.innerHTML += `<option value="${i}">${i}</option>`; });
}

function resetFilters() {
    ['filterMonth', 'filterClient', 'filterUnitType', 'filterTrailer', 'filterChofer'].forEach(id => {
        document.getElementById(id).value = '';
    });
    applyFilters();
}

function applyFilters() {
    const m = document.getElementById('filterMonth').value;
    const c = document.getElementById('filterClient').value;
    const u = document.getElementById('filterUnitType').value;
    const t = document.getElementById('filterTrailer').value;
    const ch = document.getElementById('filterChofer').value;

    filteredClientes = globalDataClientes.filter(row => {
        if (m && row.monthYear !== m) return false;
        if (c && row.cliente !== c) return false;
        if (u && row.unidad.toLowerCase() !== u.toLowerCase()) return false;
        if (t && row.trailer !== t) return false;
        if (ch && row.chofer !== ch) return false;
        return true;
    });

    filteredCaasa = globalDataCaasa.filter(row => {
        if (m && row.monthYear !== m) return false;
        if (t && row.trailer !== t) return false;
        if (ch && row.chofer !== ch) return false;
        return true;
    });

    updateKPIs();
    renderActiveTabContent();
}

function updateKPIs() {
    document.getElementById('kpiTotalViajes').innerText = filteredClientes.length.toLocaleString();
    document.getElementById('kpiClientesCount').innerText = new Set(filteredClientes.map(d => d.cliente)).size;

    const propia = filteredClientes.filter(d => d.unidad.toLowerCase().includes('propia')).length;
    const tercero = filteredClientes.filter(d => d.unidad.toLowerCase().includes('tercero')).length;
    const totalUnidades = propia + tercero;
    document.getElementById('kpiPropiaRatio').innerText = (totalUnidades > 0 ? ((propia / totalUnidades) * 100).toFixed(1) : 0) + '%';
    document.getElementById('kpiPropiaSub').innerText = `${propia} Propias / ${tercero} Terceros`;

    document.getElementById('kpiCaasaViajes').innerText = filteredCaasa.length.toLocaleString();
    const falsoFleteCount = filteredCaasa.filter(d => d.falsoFlete === 'APLICA').length;
    document.getElementById('kpiFalsoFlete').innerText = falsoFleteCount;
    document.getElementById('kpiFalsoFletePercent').innerText = (filteredCaasa.length > 0 ? ((falsoFleteCount / filteredCaasa.length) * 100).toFixed(1) : 0) + '%';
}

// ==========================================
// CONTROL DE PESTAÑAS Y GRÁFICOS
// ==========================================

function switchTab(tab) {
    currentTab = tab;
    const tabs = ['General', 'Carga', 'Drivers', 'Programadores', 'History', 'Caasa', 'Monthly', 'Partial'];
    tabs.forEach(t => {
        document.getElementById(`tab${t}Content`)?.classList.add('hidden');
        const btn = document.getElementById(`nav${t}Btn`);
        if (btn) {
            btn.classList.remove('menu-item-active');
            btn.classList.add('text-slate-400');
        }
    });

    const activeTabName = tab.charAt(0).toUpperCase() + tab.slice(1);
    document.getElementById(`tab${activeTabName}Content`)?.classList.remove('hidden');
    const activeBtn = document.getElementById(`nav${activeTabName}Btn`);
    if (activeBtn) {
        activeBtn.classList.add('menu-item-active');
        activeBtn.classList.remove('text-slate-400');
    }

    document.getElementById('sidebar')?.classList.add('hidden');
    renderActiveTabContent();
}

function createChart(id, config) {
    if (charts[id]) {
        charts[id].destroy();
        delete charts[id];
    }
    const el = document.getElementById(id);
    if (!el) return;
    charts[id] = new Chart(el.getContext('2d'), config);
}

function renderActiveTabContent() {
    if (currentTab === 'general') {
        renderGeneralTab();
        renderProgramadoresLineChart();
    }
    if (currentTab === 'carga') renderCargaReport();
    if (currentTab === 'drivers') renderDriversTab();
    if (currentTab === 'programadores') renderProgramadorReport();
    if (currentTab === 'history') renderHistoryTab();
    if (currentTab === 'caasa') renderCaasaTab();
    if (currentTab === 'monthly') renderMonthlyTab();
    if (currentTab === 'partial') renderPartialComparison();
    renderTable();
}

function renderCargaReport() {
    const clientVal = document.getElementById('cargaClientFilter')?.value || 'ALL';
    const dateStartVal = document.getElementById('cargaDateStart')?.value;
    const dateEndVal = document.getElementById('cargaDateEnd')?.value;

    let dataToUse = filteredClientes;

    if (clientVal !== 'ALL') {
        dataToUse = dataToUse.filter(d => d.cliente === clientVal);
    }

    if (dateStartVal) {
        const startD = new Date(dateStartVal + 'T00:00:00');
        dataToUse = dataToUse.filter(d => d.date && d.date >= startD);
    }
    if (dateEndVal) {
        const endD = new Date(dateEndVal + 'T23:59:59');
        dataToUse = dataToUse.filter(d => d.date && d.date <= endD);
    }

    const totalCargas = dataToUse.length;
    const propiasCount = dataToUse.filter(d => d.unidad.toLowerCase().includes('propia')).length;
    const tercerosCount = dataToUse.filter(d => d.unidad.toLowerCase().includes('tercero')).length;

    document.getElementById('cargaKpiTotal').innerText = totalCargas.toLocaleString();
    document.getElementById('cargaKpiPropias').innerText = propiasCount.toLocaleString();
    document.getElementById('cargaKpiTerceros').innerText = tercerosCount.toLocaleString();

    const timelineMap = {};
    dataToUse.forEach(d => {
        if (!d.date) return;
        const dateStr = d.date.toISOString().split('T')[0];
        if (!timelineMap[dateStr]) timelineMap[dateStr] = { propias: 0, terceros: 0 };

        if (d.unidad.toLowerCase().includes('propia')) {
            timelineMap[dateStr].propias++;
        } else {
            timelineMap[dateStr].terceros++;
        }
    });

    const sortedDates = Object.keys(timelineMap).sort();
    const propiasSeries = sortedDates.map(dt => timelineMap[dt].propias);
    const tercerosSeries = sortedDates.map(dt => timelineMap[dt].terceros);

    createChart('chartCargaPropiasTerceros', {
        type: 'bar',
        data: {
            labels: sortedDates,
            datasets: [
                { label: 'Unidades Propias', data: propiasSeries, backgroundColor: '#10b981', borderRadius: 4 },
                { label: 'Unidades Terceros', data: tercerosSeries, backgroundColor: '#f43f5e', borderRadius: 4 }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: 25 } },
            plugins: {
                legend: { position: 'bottom', labels: { color: '#f1f5f9' } },
                datalabels: {
                    display: function (context) { return context.dataset.data[context.dataIndex] > 0; },
                    anchor: 'end',
                    align: 'top',
                    color: '#ffffff',
                    font: { size: 14, weight: 'bold' }
                }
            },
            scales: {
                x: { ticks: { color: '#94a3b8' }, grid: { color: '#1e293b' } },
                y: { ticks: { color: '#94a3b8', precision: 0 }, grid: { color: '#1e293b' } }
            }
        }
    });
}

function renderProgramadoresLineChart() {
    const monthObj = {};
    const monthLabelMap = {};
    filteredClientes.forEach(d => {
        if (d.monthKey && d.monthKey !== '9999-99') {
            monthObj[d.monthKey] = true;
            monthLabelMap[d.monthKey] = d.monthYear;
        }
    });
    const sortedKeys = Object.keys(monthObj).sort();
    const sortedMonthsLabels = sortedKeys.map(k => monthLabelMap[k]);

    const programadores = [...new Set(filteredClientes.map(d => d.programador))].filter(Boolean).sort();
    const palette = ['#00f2fe', '#9d4edd', '#f59e0b', '#10b981', '#f43f5e', '#3b82f6', '#ec4899', '#8b5cf6'];

    const datasets = programadores.map((prog, index) => {
        const color = palette[index % palette.length];
        const dataCounts = sortedKeys.map(mKey => {
            return filteredClientes.filter(d => d.programador === prog && d.monthKey === mKey).length;
        });

        return {
            label: prog,
            data: dataCounts,
            borderColor: color,
            backgroundColor: color,
            borderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 6,
            tension: 0.2
        };
    });

    createChart('chartProgramadoresLines', {
        type: 'line',
        data: { labels: sortedMonthsLabels, datasets: datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', labels: { color: '#f1f5f9', font: { size: 10 } } },
                datalabels: { display: false }
            },
            scales: {
                x: { ticks: { color: '#94a3b8' }, grid: { color: '#1e293b' } },
                y: { ticks: { color: '#94a3b8', precision: 0 }, grid: { color: '#1e293b' } }
            }
        }
    });
}

function renderGeneralTab() {
    const counts = {};
    filteredClientes.forEach(d => counts[d.cliente] = (counts[d.cliente] || 0) + 1);
    let sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    document.getElementById('totalClientsCountBadge').innerText = `${sorted.length} Clientes`;

    const limit = isIOS ? 8 : 15;
    const displayData = sorted.slice(0, limit);

    createChart('chartAllClients', {
        type: 'bar',
        data: {
            labels: displayData.map(s => s[0]),
            datasets: [{ label: 'Viajes', data: displayData.map(s => s[1]), backgroundColor: '#00f2fe', borderRadius: 4 }]
        },
        options: {
            indexAxis: 'y',
            plugins: { legend: { display: false }, datalabels: { anchor: 'end', align: 'right', color: '#00f2fe', font: { size: 9 } } },
            scales: { x: { ticks: { color: '#94a3b8' }, grid: { color: '#1e293b' } }, y: { ticks: { color: '#94a3b8', font: { size: 9 } }, grid: { display: false } } }
        }
    });

    const trailers = {};
    filteredClientes.forEach(d => trailers[d.trailer] = (trailers[d.trailer] || 0) + 1);
    const topTrailers = Object.entries(trailers).sort((a, b) => b[1] - a[1]).slice(0, limit);
    createChart('chartTrailerTypes', {
        type: 'bar',
        data: {
            labels: topTrailers.map(t => t[0]),
            datasets: [{ label: 'Viajes', data: topTrailers.map(t => t[1]), backgroundColor: '#9d4edd', borderRadius: 6 }]
        },
        options: {
            plugins: { legend: { display: false }, datalabels: { display: !isIOS } },
            scales: { x: { ticks: { color: '#94a3b8' } }, y: { ticks: { color: '#94a3b8' } } }
        }
    });

    const propia = filteredClientes.filter(d => d.unidad.toLowerCase().includes('propia')).length;
    const tercero = filteredClientes.filter(d => d.unidad.toLowerCase().includes('tercero')).length;
    createChart('chartUnitOwnership', {
        type: 'doughnut',
        data: {
            labels: ['Propia', 'Tercero'],
            datasets: [{ data: [propia, tercero], backgroundColor: ['#10b981', '#f43f5e'], borderWidth: 0 }]
        },
        options: {
            plugins: { legend: { labels: { color: '#f1f5f9' } }, datalabels: { display: false } }
        }
    });

    const routes = {};
    filteredClientes.forEach(d => routes[d.ruta] = (routes[d.ruta] || 0) + 1);
    const topRoutes = Object.entries(routes).sort((a, b) => b[1] - a[1]).slice(0, 5);
    createChart('chartTopRoutes', {
        type: 'bar',
        data: {
            labels: topRoutes.map(r => r[0]),
            datasets: [{ label: 'Viajes', data: topRoutes.map(r => r[1]), backgroundColor: '#f59e0b', borderRadius: 6 }]
        },
        options: {
            indexAxis: 'y',
            plugins: { legend: { display: false }, datalabels: { display: false } },
            scales: { x: { ticks: { color: '#94a3b8' } }, y: { ticks: { color: '#94a3b8', font: { size: 8 } } } }
        }
    });
}

function renderDriversTab() {
    renderDriverCrossChart();
    const tbody = document.getElementById('driverTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const map = {};
    filteredClientes.forEach(d => {
        const key = `${d.chofer}_${d.cliente}`;
        if (!map[key]) map[key] = { chofer: d.chofer, cliente: d.cliente, count: 0, unidad: d.unidad, dates: [] };
        map[key].count++;
        if (d.date) map[key].dates.push(d.date);
    });

    const clientTotalMap = {};
    filteredClientes.forEach(d => clientTotalMap[d.cliente] = (clientTotalMap[d.cliente] || 0) + 1);

    const rowLimit = isIOS ? 25 : 50;
    Object.values(map).sort((a, b) => b.count - a.count).slice(0, rowLimit).forEach(row => {
        const totalClient = clientTotalMap[row.cliente] || 1;
        const pct = ((row.count / totalClient) * 100).toFixed(1);
        row.dates.sort((x, y) => x - y);
        const datesStr = row.dates.length > 0 ? row.dates.map(d => d.toLocaleDateString()).join(', ') : 'Sin Fecha';

        tbody.innerHTML += `
            <tr class="hover:bg-slate-900/60 transition">
                <td class="p-3 font-semibold text-white whitespace-nowrap">${row.chofer}</td>
                <td class="p-3 text-slate-300 whitespace-nowrap">${row.cliente}</td>
                <td class="p-3 text-cyan-300 font-mono text-[11px] max-w-xs truncate">${datesStr}</td>
                <td class="p-3 text-center font-bold text-amber-400">${row.count}</td>
                <td class="p-3 text-center font-semibold text-emerald-400">${pct}%</td>
                <td class="p-3 text-slate-400 whitespace-nowrap">${row.unidad}</td>
            </tr>
        `;
    });
}

function renderProgramadorReport() {
    const progName = document.getElementById('selectProgramador')?.value;
    if (!progName) return;

    const progData = filteredClientes.filter(d => d.programador === progName);

    const monthMap = {};
    const monthLabelMap = {};
    progData.forEach(d => {
        if (d.monthKey && d.monthKey !== '9999-99') {
            monthMap[d.monthKey] = (monthMap[d.monthKey] || 0) + 1;
            monthLabelMap[d.monthKey] = d.monthYear;
        }
    });
    const sortedKeys = Object.keys(monthMap).sort();
    const sortedLabels = sortedKeys.map(k => monthLabelMap[k]);
    const sortedValues = sortedKeys.map(k => monthMap[k]);

    createChart('chartProgramadorMonthly', {
        type: 'bar',
        data: {
            labels: sortedLabels,
            datasets: [{
                label: 'Viajes Programados',
                data: sortedValues,
                backgroundColor: '#00f2fe',
                borderRadius: 6
            }]
        },
        options: {
            layout: { padding: { top: 25 } },
            plugins: {
                legend: { display: false },
                datalabels: {
                    anchor: 'end',
                    align: 'top',
                    color: '#ffffff',
                    font: { weight: 'bold', size: 14 }
                }
            },
            scales: { x: { ticks: { color: '#94a3b8' } }, y: { ticks: { color: '#94a3b8' } } }
        }
    });

    const clientMap = {};
    progData.forEach(d => { clientMap[d.cliente] = (clientMap[d.cliente] || 0) + 1; });
    const sortedClients = Object.entries(clientMap).sort((a, b) => b[1] - a[1]).slice(0, 8);

    createChart('chartProgramadorClients', {
        type: 'bar',
        data: {
            labels: sortedClients.map(c => c[0]),
            datasets: [{
                label: 'Viajes por Cliente',
                data: sortedClients.map(c => c[1]),
                backgroundColor: '#f59e0b',
                borderRadius: 6
            }]
        },
        options: {
            indexAxis: 'y',
            plugins: {
                legend: { display: false },
                datalabels: {
                    anchor: 'end',
                    align: 'right',
                    color: '#ffffff',
                    font: { size: 14, weight: 'bold' }
                }
            },
            scales: { x: { ticks: { color: '#94a3b8' } }, y: { ticks: { color: '#94a3b8', font: { size: 9 } }, grid: { display: false } } }
        }
    });

    const propia = progData.filter(d => d.unidad.toLowerCase().includes('propia')).length;
    const tercero = progData.filter(d => d.unidad.toLowerCase().includes('tercero')).length;
    createChart('chartProgramadorOwnership', {
        type: 'doughnut',
        data: {
            labels: ['Propia', 'Tercero'],
            datasets: [{ data: [propia, tercero], backgroundColor: ['#10b981', '#f43f5e'], borderWidth: 0 }]
        },
        options: {
            plugins: {
                legend: { labels: { color: '#f1f5f9' } },
                datalabels: {
                    formatter: (value, ctx) => {
                        let sum = ctx.chart.data.datasets[0].data.reduce((a, b) => a + b, 0);
                        let percentage = sum > 0 ? ((value * 100) / sum).toFixed(1) + "%" : "0%";
                        return `${value} (${percentage})`;
                    },
                    color: '#ffffff',
                    font: { size: 14, weight: 'bold' }
                }
            }
        }
    });

    const trailerMap = {};
    progData.forEach(d => { trailerMap[d.trailer] = (trailerMap[d.trailer] || 0) + 1; });
    const sortedTrailers = Object.entries(trailerMap).sort((a, b) => b[1] - a[1]).slice(0, 8);

    createChart('chartProgramadorUnits', {
        type: 'bar',
        data: {
            labels: sortedTrailers.map(t => t[0]),
            datasets: [{
                label: 'Cantidad',
                data: sortedTrailers.map(t => t[1]),
                backgroundColor: '#9d4edd',
                borderRadius: 6
            }]
        },
        options: {
            layout: { padding: { top: 25 } },
            plugins: {
                legend: { display: false },
                datalabels: {
                    display: function (context) { return context.dataset.data[context.dataIndex] > 0; },
                    anchor: 'end',
                    align: 'top',
                    color: '#ffffff',
                    font: { size: 14, weight: 'bold' }
                }
            },
            scales: { x: { ticks: { color: '#94a3b8' } }, y: { ticks: { color: '#94a3b8' } } }
        }
    });

    const containerRutas = document.getElementById('containerProgramadorRutas');
    if (progName.trim().toLowerCase() === 'jesus portilla') {
        containerRutas.classList.remove('hidden');

        let trujilloCount = 0;
        let piuraCount = 0;

        progData.forEach(d => {
            const rUpper = (d.ruta || '').trim().toUpperCase();
            if (rUpper.startsWith('TRUJILLO')) {
                trujilloCount++;
            } else if (rUpper.startsWith('PIURA')) {
                piuraCount++;
            }
        });

        createChart('chartProgramadorRutas', {
            type: 'bar',
            data: {
                labels: ['TRUJILLO', 'PIURA'],
                datasets: [{
                    label: 'Viajes por Origen',
                    data: [trujilloCount, piuraCount],
                    backgroundColor: ['#00f2fe', '#f43f5e'],
                    borderRadius: 6
                }]
            },
            options: {
                layout: { padding: { top: 25 } },
                plugins: {
                    legend: { display: false },
                    datalabels: {
                        anchor: 'end',
                        align: 'top',
                        color: '#ffffff',
                        font: { size: 14, weight: 'bold' }
                    }
                },
                scales: {
                    x: { ticks: { color: '#94a3b8' }, grid: { color: '#1e293b' } },
                    y: { ticks: { color: '#94a3b8', precision: 0 }, grid: { color: '#1e293b' } }
                }
            }
        });
    } else {
        containerRutas.classList.add('hidden');
    }
}

function renderHistoryTab() {
    renderSingleDriverTimeline();
}

function renderSingleDriverTimeline() {
    const driverName = document.getElementById('singleDriverSelect')?.value;
    const tbody = document.getElementById('singleDriverTimelineBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (!driverName) {
        tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-slate-500 italic">Selecciona un conductor arriba.</td></tr>`;
        return;
    }

    const driverTrips = filteredClientes
        .filter(d => d.chofer === driverName)
        .sort((a, b) => (a.date || 0) - (b.date || 0));

    driverTrips.slice(0, 30).forEach((r, idx) => {
        tbody.innerHTML += `
            <tr class="hover:bg-slate-900/60 transition">
                <td class="p-3 font-mono text-slate-500">${idx + 1}</td>
                <td class="p-3 text-amber-400 font-semibold whitespace-nowrap">${r.date ? r.date.toLocaleDateString() : 'Sin Fecha'}</td>
                <td class="p-3 text-white font-bold whitespace-nowrap">${r.cliente}</td>
                <td class="p-3 text-slate-300 whitespace-nowrap">${r.ruta}</td>
                <td class="p-3 text-cyan-400 font-mono whitespace-nowrap">${r.tracto}</td>
                <td class="p-3 text-slate-400 whitespace-nowrap">${r.trailer}</td>
                <td class="p-3 text-slate-300 whitespace-nowrap">${r.unidad}</td>
            </tr>
        `;
    });
}

function renderDriverCrossChart() {
    const selClient = document.getElementById('driverClientSelect')?.value || 'ALL';
    const dataToUse = selClient === 'ALL' ? filteredClientes : filteredClientes.filter(d => d.cliente === selClient);

    const counts = {};
    dataToUse.forEach(d => counts[d.chofer] = (counts[d.chofer] || 0) + 1);
    let sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, isIOS ? 6 : 10);

    createChart('chartDriverCross', {
        type: 'bar',
        data: {
            labels: sorted.map(s => s[0]),
            datasets: [{ label: 'Viajes Realizados', data: sorted.map(s => s[1]), backgroundColor: '#f59e0b', borderRadius: 4 }]
        },
        options: {
            indexAxis: 'y',
            plugins: { legend: { display: false }, datalabels: { display: !isIOS, color: '#ffffff', font: { size: 11 } } },
            scales: { x: { ticks: { color: '#94a3b8' } }, y: { ticks: { color: '#94a3b8', font: { size: 9 } } } }
        }
    });
}

function filterDriverTable() {
    const query = document.getElementById('driverSearchInput').value.toLowerCase();
    document.querySelectorAll('#driverTableBody tr').forEach(row => {
        row.style.display = row.innerText.toLowerCase().includes(query) ? '' : 'none';
    });
}

function renderCaasaTab() {
    const programs = {};
    filteredCaasa.forEach(d => programs[d.programa] = (programs[d.programa] || 0) + 1);
    createChart('chartCaasaProgram', {
        type: 'bar',
        data: {
            labels: Object.keys(programs),
            datasets: [{ label: 'Viajes CAASA', data: Object.values(programs), backgroundColor: '#9d4edd', borderRadius: 6 }]
        },
        options: {
            plugins: { legend: { display: false }, datalabels: { display: false } }
        }
    });

    const aplica = filteredCaasa.filter(d => d.falsoFlete === 'APLICA').length;
    const noAplica = filteredCaasa.length - aplica;
    createChart('chartCaasaFalsoFlete', {
        type: 'doughnut',
        data: {
            labels: ['Aplica', 'No Aplica'],
            datasets: [{ data: [aplica, noAplica], backgroundColor: ['#f43f5e', '#0284c7'], borderWidth: 0 }]
        },
        options: {
            plugins: { legend: { labels: { color: '#f1f5f9' } }, datalabels: { display: false } }
        }
    });

    const trailers = {};
    filteredCaasa.forEach(d => trailers[d.trailer] = (trailers[d.trailer] || 0) + 1);
    createChart('chartCaasaTrailers', {
        type: 'bar',
        data: {
            labels: Object.keys(trailers),
            datasets: [{ label: 'Remolques/Unidades CAASA', data: Object.values(trailers), backgroundColor: '#00f2fe', borderRadius: 6 }]
        },
        options: {
            plugins: { legend: { display: false }, datalabels: { display: false } }
        }
    });

    const routes = {};
    filteredCaasa.forEach(d => routes[d.ruta] = (routes[d.ruta] || 0) + 1);
    const topRoutes = Object.entries(routes).sort((a, b) => b[1] - a[1]).slice(0, 5);
    createChart('chartCaasaRoutes', {
        type: 'bar',
        data: {
            labels: topRoutes.map(r => r[0]),
            datasets: [{ label: 'Rutas CAASA', data: topRoutes.map(r => r[1]), backgroundColor: '#10b981', borderRadius: 6 }]
        },
        options: {
            indexAxis: 'y',
            plugins: { legend: { display: false }, datalabels: { display: false } }
        }
    });
}

function renderMonthlyTab() {
    const monthsObj = {};
    const monthLabelMap = {};

    filteredClientes.forEach(d => {
        if (d.monthKey && d.monthKey !== '9999-99') {
            monthsObj[d.monthKey] = true;
            monthLabelMap[d.monthKey] = d.monthYear;
        }
    });

    const sortedKeys = Object.keys(monthsObj).sort();
    const months = sortedKeys.map(k => monthLabelMap[k]);
    const genCounts = sortedKeys.map(k => filteredClientes.filter(d => d.monthKey === k).length);

    createChart('chartMonthlyComparative', {
        type: 'bar',
        data: {
            labels: months,
            datasets: [
                { label: 'Viajes Totales Clientes', data: genCounts, backgroundColor: '#00f2fe', borderRadius: 6 }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: 25 } },
            plugins: {
                legend: { position: 'bottom', labels: { color: '#f1f5f9' } },
                datalabels: {
                    anchor: 'end',
                    align: 'top',
                    color: '#ffffff',
                    font: { size: 14, weight: 'bold' }
                }
            },
            scales: {
                x: { ticks: { color: '#94a3b8' }, grid: { color: '#1e293b' } },
                y: { ticks: { color: '#94a3b8', precision: 0 }, grid: { color: '#1e293b' } }
            }
        }
    });
}

function renderPartialComparison() {
    const mA = document.getElementById('compMonthA')?.value;
    const mB = document.getElementById('compMonthB')?.value;
    const compClient = document.getElementById('compClientFilter')?.value || 'ALL';
    const dayStart = parseInt(document.getElementById('compDayStart')?.value) || 1;
    const dayEnd = parseInt(document.getElementById('compDayEnd')?.value) || 31;

    if (!mA || !mB) return;

    let baseClientes = globalDataClientes;
    if (compClient !== 'ALL') {
        baseClientes = baseClientes.filter(d => d.cliente === compClient);
    }

    const filterRange = (arr, monthKey) => arr.filter(d => d.monthKey === monthKey && d.day >= dayStart && d.day <= dayEnd);

    const clientesA = filterRange(baseClientes, mA);
    const clientesB = filterRange(baseClientes, mB);
    const caasaA = filterRange(globalDataCaasa, mA);
    const caasaB = filterRange(globalDataCaasa, mB);

    document.getElementById('compValA').innerText = clientesA.length;
    document.getElementById('compValB').innerText = clientesB.length;
    document.getElementById('compCaasaA').innerText = caasaA.length;
    document.getElementById('compCaasaB').innerText = caasaB.length;

    const clientsSet = new Set([...clientesA.map(d => d.cliente), ...clientesB.map(d => d.cliente)]);
    const labels = Array.from(clientsSet).slice(0, isIOS ? 5 : 10);
    const dataA = labels.map(c => clientesA.filter(d => d.cliente === c).length);
    const dataB = labels.map(c => clientesB.filter(d => d.cliente === c).length);

    createChart('chartPartialComparison', {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                { label: `Período A`, data: dataA, backgroundColor: '#00f2fe', borderRadius: 4 },
                { label: `Período B`, data: dataB, backgroundColor: '#9d4edd', borderRadius: 4 }
            ]
        },
        options: {
            plugins: { legend: { labels: { color: '#f1f5f9' } }, datalabels: { display: false } }
        }
    });
}

function renderTable() {
    const tbody = document.getElementById('dataTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    document.getElementById('recordCountBadge').innerText = `${filteredClientes.length} Registros`;

    const tableLimit = isIOS ? 20 : 50;
    filteredClientes.slice(0, tableLimit).forEach(r => {
        tbody.innerHTML += `
            <tr class="hover:bg-slate-900/60 transition">
                <td class="p-3 text-cyan-400 font-semibold whitespace-nowrap">${r.origen}</td>
                <td class="p-3 text-slate-300 whitespace-nowrap">${r.date ? r.date.toLocaleDateString() : 'Sin Fecha'}</td>
                <td class="p-3 text-white font-mono whitespace-nowrap">${r.tracto}</td>
                <td class="p-3 text-slate-300 whitespace-nowrap">${r.chofer}</td>
                <td class="p-3 text-purple-300 whitespace-nowrap font-semibold">${r.programador}</td>
                <td class="p-3 text-slate-400 whitespace-nowrap">${r.trailer}</td>
                <td class="p-3 text-slate-300 whitespace-nowrap">${r.ruta}</td>
                <td class="p-3 font-bold text-amber-400 whitespace-nowrap">${r.cliente}</td>
                <td class="p-3 text-slate-400 whitespace-nowrap">${r.unidad}</td>
            </tr>
        `;
    });
}