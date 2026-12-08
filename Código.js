/**
 * GESTION DE COCINA - Backend Google Apps Script
 * ------------------------------------------------
 * Archivo único de servidor. La base de datos es Google Sheets.
 *
 * Puesta en marcha:
 * 1) Cree un proyecto de Apps Script (independiente o vinculado a una hoja).
 * 2) Añada este archivo como Code.gs y el archivo Index.html.
 * 3) Ejecute setupApplication() una vez desde el editor y autorice.
 * 4) Implemente como aplicación web, ejecutando como el propietario.
 *
 * Credenciales iniciales: admin / Cambiar123!
 * El administrador deberá cambiar la contraseña tras el primer acceso.
 */

const APP = Object.freeze({
  NAME: 'Gestión de Cocina',
  VERSION: '1.20.0',
  TIMEZONE: 'Europe/Madrid',
  LOCALE: 'es_ES',
  SPREADSHEET_ID: '', // Opcional. Déjelo vacío para usar la hoja vinculada o crear una nueva.
  DB_PROPERTY: 'GESTION_COCINA_DB_ID',
  IMAGE_FOLDER_PROPERTY: 'GESTION_COCINA_IMAGE_FOLDER_ID',
  IMAGE_FOLDER_NAME: 'GestionCocina_Imagenes',
  SESSION_HOURS: 8,
  CACHE_SECONDS: 600,
  AUTH_CACHE_SECONDS: 120,
  MAX_IMAGE_BYTES: 2.5 * 1024 * 1024,
  DEFAULT_ADMIN_USER: 'admin',
  DEFAULT_ADMIN_PASSWORD: 'Cambiar123!',
  PASSWORD_ROUNDS: 500,
  WHATSAPP_DEFAULT_PREFIX: '34'
});

const MODULES = Object.freeze([
  { code: 'INICIO', name: 'Inicio', order: 10, icon: 'home' },
  { code: 'CONFIGURACION', name: 'Configuración', order: 15, icon: 'settings' },
  { code: 'USUARIOS', name: 'Usuarios y permisos', order: 20, icon: 'users' },
  { code: 'PROVEEDORES', name: 'Proveedores', order: 30, icon: 'truck' },
  { code: 'IVA', name: 'Tipos de IVA', order: 40, icon: 'percent' },
  { code: 'PRODUCTOS', name: 'Productos', order: 50, icon: 'box' },
  { code: 'RECETAS', name: 'Recetas y escandallos', order: 60, icon: 'chef' },
  { code: 'PEDIDOS', name: 'Pedidos', order: 70, icon: 'cart' }
]);

const SHEETS = Object.freeze({
  Configuracion: [
    'Clave', 'Valor', 'Descripcion', 'FechaActualizacion'
  ],
  Usuarios: [
    'UsuarioID', 'Usuario', 'Nombre', 'Email', 'Rol', 'PasswordHash', 'Salt',
    'Activo', 'CambiarClave', 'FechaCreacion', 'FechaActualizacion'
  ],
  Permisos: [
    'PermisoID', 'UsuarioID', 'Modulo', 'PuedeVer', 'PuedeEditar', 'FechaActualizacion'
  ],
  Modulos: [
    'Codigo', 'Nombre', 'Orden', 'Icono', 'Activo', 'FechaActualizacion'
  ],
  Proveedores: [
    'ProveedorID', 'Nombre', 'Contacto', 'Telefono', 'Email',
    'DiasReparto', 'Puesto', 'Imagen', 'Activo', 'FechaCreacion', 'FechaActualizacion'
  ],
  IVA: [
    'IVAID', 'Porcentaje', 'Abreviado', 'Descripcion', 'Activo',
    'FechaCreacion', 'FechaActualizacion'
  ],
  Productos: [
    'ProductoID', 'Nombre', 'ProveedorID', 'BaseImponible',
    'IVAID', 'PVP', 'UnidadesPack', 'Raciones', 'PesoGramos', 'Imagen',
    'Activo', 'FechaCreacion', 'FechaActualizacion'
  ],
  Recetas: [
    'RecetaID', 'Nombre', 'Tipo', 'Raciones', 'IVAID', 'PVPRacion',
    'ProduccionGramos', 'Descripcion', 'Imagen', 'FechaCreacion', 'Activa',
    'Finalizada', 'CosteRacionSinIVA',
    'CosteRacionConIVA', 'BaseImponible', 'PVP', 'MargenCoste',
    'MargenPorcentaje', 'FechaActualizacion'
  ],
  Escandallos: [
    'LineaID', 'RecetaID', 'TipoElemento', 'ElementoID',
    'NombreElemento', 'UnidadMedida', 'Cantidad', 'BaseImponible', 'PVP',
    'FechaCreacion', 'FechaActualizacion'
  ],
  Pedidos: [
    'PedidoID', 'NumeroPedido', 'ProveedorID', 'Estado', 'FechaCreacion',
    'FechaEnvio', 'FechaRecepcion', 'CanalEnvio', 'Destinatario', 'Observaciones',
    'BaseImponibleEnviado', 'TotalEnviado', 'BaseImponibleRecibido',
    'TotalRecibido', 'CreadoPor', 'FechaActualizacion',
    'TokenProveedor', 'FechaConfirmacionProveedor', 'ConfirmadoPorProveedor', 'ComentarioProveedor'
  ],
  PedidoLineas: [
    'LineaPedidoID', 'PedidoID', 'ProductoID', 'NombreProducto',
    'CantidadPedida', 'CantidadRecibida', 'PrecioBaseUnitario', 'PorcentajeIVA',
    'BaseEnviada', 'TotalEnviado', 'BaseRecibida', 'TotalRecibido', 'Activo',
    'FechaCreacion', 'FechaActualizacion'
  ],
  Sesiones: [
    'TokenHash', 'UsuarioID', 'FechaCreacion', 'FechaExpiracion', 'UltimoAcceso', 'Activo'
  ],
  Auditoria: [
    'AuditoriaID', 'Fecha', 'UsuarioID', 'Usuario', 'Accion', 'Entidad',
    'EntidadID', 'Detalle'
  ]
});

// Columnas que siempre son texto. Se formatean como "Texto sin formato" para que
// Google Sheets no convierta, por ejemplo, "1/2 kilo" en una fecha o "0034…" en un número.
const TEXT_COLUMNS = Object.freeze({
  Configuracion: ['Clave', 'Valor', 'Descripcion'],
  Usuarios: ['UsuarioID', 'Usuario', 'Nombre', 'Email', 'Rol', 'PasswordHash', 'Salt'],
  Permisos: ['PermisoID', 'UsuarioID', 'Modulo'],
  Modulos: ['Codigo', 'Nombre', 'Icono'],
  Proveedores: ['ProveedorID', 'Nombre', 'Contacto', 'Telefono', 'Email', 'DiasReparto', 'Puesto', 'Imagen'],
  IVA: ['IVAID', 'Abreviado', 'Descripcion'],
  Productos: ['ProductoID', 'Nombre', 'ProveedorID', 'IVAID', 'Imagen'],
  Recetas: ['RecetaID', 'Nombre', 'Tipo', 'IVAID', 'Descripcion', 'Imagen'],
  Escandallos: ['LineaID', 'RecetaID', 'TipoElemento', 'ElementoID', 'NombreElemento', 'UnidadMedida'],
  Pedidos: ['PedidoID', 'NumeroPedido', 'ProveedorID', 'Estado', 'CanalEnvio', 'Destinatario', 'Observaciones', 'CreadoPor', 'TokenProveedor', 'ConfirmadoPorProveedor', 'ComentarioProveedor'],
  PedidoLineas: ['LineaPedidoID', 'PedidoID', 'ProductoID', 'NombreProducto'],
  Sesiones: ['TokenHash', 'UsuarioID'],
  Auditoria: ['AuditoriaID', 'UsuarioID', 'Usuario', 'Accion', 'Entidad', 'EntidadID', 'Detalle']
});

const VALID_RECIPE_TYPES = ['DULCE', 'SALADO', 'TOPPING', 'ELABORACION'];
const VALID_ROLES = ['admin', 'escritura', 'lectura'];
const ORDER_STATES = Object.freeze({
  DRAFT: 'SIN_ENVIAR',
  SENT: 'ENVIADO',
  CANCELLED: 'CANCELADO',
  RECEIVED: 'RECIBIDO'
});

/** Punto de entrada de la aplicación web. */
function doGet(e) {
  ensureSetup_();
  const supplierToken = e && e.parameter ? cleanString_(e.parameter.pedido) : '';
  if (supplierToken) return renderSupplierConfirmationPage_(supplierToken);
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(brandingFromConfig_(getConfigMap_()).businessName)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

/**
 * Crea la hoja de cálculo si hace falta, todas las pestañas y sus columnas,
 * los módulos y el usuario administrador inicial.
 */
function setupApplication() {
  return withScriptLock_(function () {
    const result = ensureSetupInternal_();
    // Recalcula también las recetas existentes al instalar esta versión.
    recalculateAllRecipes_();
    return {
      ok: true,
      app: APP.NAME,
      version: APP.VERSION,
      spreadsheetId: result.spreadsheet.getId(),
      spreadsheetUrl: result.spreadsheet.getUrl(),
      adminCreated: result.adminCreated,
      migrated: result.migrated,
      initialUser: result.adminCreated ? APP.DEFAULT_ADMIN_USER : '',
      initialPassword: result.adminCreated ? APP.DEFAULT_ADMIN_PASSWORD : '',
      message: result.adminCreated
        ? 'Aplicación inicializada. Cambie la contraseña del usuario admin tras el primer acceso.'
        : 'La estructura ya estaba inicializada; se han comprobado y añadido las columnas que faltaban.'
    };
  });
}

/** Login público. Devuelve un token de sesión. */
function login(credentials) {
  ensureSetup_();
  credentials = credentials || {};
  const username = cleanString_(credentials.username).toLowerCase();
  const password = String(credentials.password || '');
  if (!username || !password) throw new Error('Indique usuario y contraseña.');
  const loginCache = CacheService.getScriptCache();
  const attemptKey = 'LOGIN_FAIL_' + sha256_(username).substring(0, 24);
  const attempts = Number(loginCache.get(attemptKey) || 0);
  if (attempts >= 10) throw new Error('Se han producido demasiados intentos. Espere unos minutos antes de volver a probar.');

  const user = readSheetObjects_('Usuarios').find(function (row) {
    return cleanString_(row.Usuario).toLowerCase() === username;
  });

  // Se calcula siempre un hash para reducir diferencias de tiempo entre usuario existente/no existente.
  const salt = user ? String(user.Salt || '') : Utilities.getUuid();
  const candidateHash = hashPassword_(password, salt);
  if (!user || !toBool_(user.Activo) || !constantTimeEquals_(candidateHash, String(user.PasswordHash || ''))) {
    loginCache.put(attemptKey, String(attempts + 1), 600);
    throw new Error('Usuario o contraseña incorrectos.');
  }
  loginCache.remove(attemptKey);

  const token = createSession_(user);
  audit_(user, 'LOGIN', 'SESION', user.UsuarioID, 'Inicio de sesión correcto');
  const publicUser = publicUser_(user);
  publicUser.permissions = permissionsForUser_(user);
  return {
    token: token,
    user: publicUser,
    appName: APP.NAME,
    version: APP.VERSION
  };
}

/**
 * Puerta de entrada autenticada de la interfaz.
 * Todas las operaciones de escritura vuelven a comprobar permisos en servidor.
 */
function api(token, action, payload) {
  ensureSetup_();
  const session = requireSession_(token);
  payload = payload || {};
  action = cleanString_(action).toUpperCase();
  // Con la contraseña inicial o restablecida solo se permite cambiarla (o salir).
  if (toBool_(session.user.CambiarClave) && ['BOOTSTRAP', 'LOGOUT', 'CHANGE_PASSWORD'].indexOf(action) === -1) {
    throw new Error('Debe cambiar la contraseña antes de continuar.');
  }

  switch (action) {
    case 'BOOTSTRAP':
      return getBootstrap_(session);
    case 'LOGOUT':
      return logout_(token, session);
    case 'CHANGE_PASSWORD':
      return changePassword_(session, payload);

    case 'LIST_USERS':
      assertPermission_(session, 'USUARIOS', false);
      return listUsers_();
    case 'DELETE_USER':
      assertPermission_(session, 'USUARIOS', true);
      return deleteRecord_(session, 'USUARIO', payload.id);
    case 'DELETE_SUPPLIER':
      assertPermission_(session, 'PROVEEDORES', true);
      return deleteRecord_(session, 'PROVEEDOR', payload.id);
    case 'DELETE_VAT':
      assertPermission_(session, 'IVA', true);
      return deleteRecord_(session, 'IVA', payload.id);
    case 'DELETE_PRODUCT':
      assertPermission_(session, 'PRODUCTOS', true);
      return deleteRecord_(session, 'PRODUCTO', payload.id);
    case 'DELETE_RECIPE':
      assertPermission_(session, 'RECETAS', true);
      return deleteRecord_(session, 'RECETA', payload.id);
    case 'SAVE_USER':
      assertPermission_(session, 'USUARIOS', true);
      return saveUser_(session, payload);

    case 'LIST_SUPPLIERS':
      assertAnyPermission_(session, ['PROVEEDORES', 'PRODUCTOS', 'PEDIDOS'], false);
      return listSuppliers_();
    case 'SAVE_SUPPLIER':
      assertPermission_(session, 'PROVEEDORES', true);
      return saveSupplier_(session, payload);

    case 'LIST_VAT':
      assertAnyPermission_(session, ['IVA', 'PRODUCTOS', 'RECETAS'], false);
      return listVat_();
    case 'SAVE_VAT':
      assertPermission_(session, 'IVA', true);
      return saveVat_(session, payload);

    case 'LIST_PRODUCTS':
      assertAnyPermission_(session, ['PRODUCTOS', 'RECETAS', 'PEDIDOS'], false);
      return listProducts_(payload);
    case 'SAVE_PRODUCT':
      assertPermission_(session, 'PRODUCTOS', true);
      return saveProduct_(session, payload);

    case 'LIST_RECIPES':
      assertPermission_(session, 'RECETAS', false);
      return listRecipes_(payload);
    case 'GET_RECIPE':
      assertPermission_(session, 'RECETAS', false);
      return getRecipeDetail_(payload.recipeId);
    case 'SAVE_RECIPE':
      assertPermission_(session, 'RECETAS', true);
      return saveRecipe_(session, payload);
    case 'OFFLINE_SNAPSHOT':
      return getOfflineSnapshot_(session);
    case 'DUPLICATE_RECIPE':
      assertPermission_(session, 'RECETAS', true);
      return duplicateRecipe_(session, payload);
    case 'SAVE_RECIPE_LINE':
      assertPermission_(session, 'RECETAS', true);
      return saveRecipeLine_(session, payload);
    case 'DELETE_RECIPE_LINE':
      assertPermission_(session, 'RECETAS', true);
      return deleteRecipeLine_(session, payload);

    case 'LIST_ORDERS':
      assertPermission_(session, 'PEDIDOS', false);
      return listOrders_(payload);
    case 'GET_ORDER':
      assertPermission_(session, 'PEDIDOS', false);
      return getOrderDetail_(payload.orderId);
    case 'SAVE_ORDER':
      assertPermission_(session, 'PEDIDOS', true);
      return saveOrder_(session, payload);
    case 'CONFIRM_ORDER':
      assertPermission_(session, 'PEDIDOS', true);
      return confirmOrder_(session, payload);
    case 'RESEND_ORDER':
      assertPermission_(session, 'PEDIDOS', true);
      return resendOrder_(session, payload);
    case 'CANCEL_ORDER':
      assertPermission_(session, 'PEDIDOS', true);
      return cancelOrder_(session, payload);
    case 'DELETE_ORDER':
      assertPermission_(session, 'PEDIDOS', true);
      return deleteOrder_(session, payload);
    case 'RECEIVE_ORDER':
      assertPermission_(session, 'PEDIDOS', true);
      return receiveOrder_(session, payload);

    case 'GET_CONFIG':
      assertPermission_(session, 'CONFIGURACION', false);
      return Object.assign(brandingFromConfig_(getConfigMap_()), {
        publicUrl: cleanString_(getConfigMap_().URL_PUBLICA),
        detectedUrl: detectedAppUrl_()
      });
    case 'SAVE_CONFIG':
      assertPermission_(session, 'CONFIGURACION', true);
      return saveConfig_(session, payload);

    case 'UPLOAD_IMAGE':
      assertAnyPermission_(session, ['USUARIOS', 'PROVEEDORES', 'PRODUCTOS', 'RECETAS', 'CONFIGURACION'], true);
      return uploadImage_(session, payload);

    default:
      throw new Error('Operación no reconocida: ' + action);
  }
}

/* ========================================================================== */
/* CONFIGURACION Y BASE DE DATOS                                               */
/* ========================================================================== */

function ensureSetup_() {
  const cache = CacheService.getScriptCache();
  if (cache.get('APP_SETUP_' + APP.VERSION) === '1') return;
  withScriptLock_(function () {
    ensureSetupInternal_();
  });
  cache.put('APP_SETUP_' + APP.VERSION, '1', APP.CACHE_SECONDS);
}

function ensureSetupInternal_() {
  const ss = getDatabaseSpreadsheet_();
  try { ss.setSpreadsheetTimeZone(APP.TIMEZONE); } catch (ignore) {}
  try { ss.setSpreadsheetLocale(APP.LOCALE); } catch (ignore) {}

  // Convierte bases de datos anteriores a v1.11 (sin columnas Codigo) antes de comprobar columnas.
  const migrated = migrateCodesToIds_(ss);

  Object.keys(SHEETS).forEach(function (sheetName) {
    ensureSheet_(ss, sheetName, SHEETS[sheetName]);
  });

  applyTextFormats_(ss);
  seedConfiguration_();
  migrateOrderPermissions_();
  seedModules_();
  const adminCreated = seedAdmin_();
  recalculateOncePerVersion_();
  cleanupExpiredSessions_();

  // Las sesiones no contienen el token en claro, pero se ocultan para evitar edición accidental.
  try {
    const sessionSheet = ss.getSheetByName('Sesiones');
    if (sessionSheet && !sessionSheet.isSheetHidden()) sessionSheet.hideSheet();
  } catch (ignore) {}

  invalidateReadCache_();
  return { spreadsheet: ss, adminCreated: adminCreated, migrated: migrated };
}

// Recalcula todas las recetas la primera vez que se usa una versión nueva
// (por ejemplo, cuando cambia la forma de calcular los escandallos).
function recalculateOncePerVersion_() {
  const props = PropertiesService.getScriptProperties();
  const flag = 'RECALC_' + APP.VERSION;
  if (props.getProperty(flag) === '1') return;
  try {
    recalculateAllRecipes_();
    props.setProperty(flag, '1');
  } catch (err) {
    console.error('No se pudieron recalcular las recetas: ' + err.message);
  }
}

// Se aplica una vez por versión (y si se añaden filas nuevas a la hoja, heredan el formato).
function applyTextFormats_(ss) {
  const props = PropertiesService.getScriptProperties();
  const flag = 'TEXT_FORMATS_' + APP.VERSION;
  if (props.getProperty(flag) === '1') return;
  Object.keys(TEXT_COLUMNS).forEach(function (sheetName) {
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet || sheet.getLastColumn() === 0) return;
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(cleanString_);
    const rows = Math.max(sheet.getMaxRows() - 1, 1);
    TEXT_COLUMNS[sheetName].forEach(function (header) {
      const col = headers.indexOf(header);
      if (col !== -1) sheet.getRange(2, col + 1, rows, 1).setNumberFormat('@');
    });
  });
  props.setProperty(flag, '1');
}

function getDatabaseSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const configuredId = cleanString_(APP.SPREADSHEET_ID) || cleanString_(props.getProperty(APP.DB_PROPERTY));
  if (configuredId) {
    try {
      return SpreadsheetApp.openById(configuredId);
    } catch (err) {
      throw new Error('No se puede abrir la hoja configurada. Revise APP.SPREADSHEET_ID o la propiedad ' + APP.DB_PROPERTY + '. ' + err.message);
    }
  }

  let ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (ignore) {}
  if (!ss) ss = SpreadsheetApp.create(APP.NAME + ' - Base de datos');
  props.setProperty(APP.DB_PROPERTY, ss.getId());
  return ss;
}

function ensureSheet_(ss, sheetName, requiredHeaders) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);

  const lastColumn = sheet.getLastColumn();
  let currentHeaders = [];
  if (lastColumn > 0) {
    currentHeaders = sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(cleanString_);
  }

  if (!currentHeaders.length || currentHeaders.every(function (v) { return !v; })) {
    sheet.clear(); invalidateReadCache_(sheet.getName());
    sheet.getRange(1, 1, 1, requiredHeaders.length).setValues([requiredHeaders]); invalidateReadCache_(sheet.getName());
    currentHeaders = requiredHeaders.slice();
  } else {
    const missing = requiredHeaders.filter(function (header) {
      return currentHeaders.indexOf(header) === -1;
    });
    if (missing.length) {
      sheet.getRange(1, currentHeaders.length + 1, 1, missing.length).setValues([missing]); invalidateReadCache_(sheet.getName());
      currentHeaders = currentHeaders.concat(missing);
    }
  }

  sheet.setFrozenRows(1);
  const headerRange = sheet.getRange(1, 1, 1, currentHeaders.length);
  headerRange
    .setFontWeight('bold')
    .setBackground('#152238')
    .setFontColor('#ffffff')
    .setHorizontalAlignment('center');
  try { sheet.autoResizeColumns(1, Math.min(currentHeaders.length, 12)); } catch (ignore) {}
  if (sheet.getMaxRows() < 200) sheet.insertRowsAfter(sheet.getMaxRows(), 200 - sheet.getMaxRows());
}

function seedConfiguration_() {
  const now = new Date();
  const defaults = [
    { Clave: 'APP_VERSION', Valor: APP.VERSION, Descripcion: 'Versión de la aplicación', FechaActualizacion: now },
    { Clave: 'MONEDA', Valor: 'EUR', Descripcion: 'Moneda usada en importes', FechaActualizacion: now },
    { Clave: 'WHATSAPP_PREFIJO', Valor: APP.WHATSAPP_DEFAULT_PREFIX, Descripcion: 'Prefijo internacional cuando el teléfono no lo incluye', FechaActualizacion: now },
    { Clave: 'NOMBRE_NEGOCIO', Valor: APP.NAME, Descripcion: 'Nombre que aparece en la aplicación, pedidos y correos', FechaActualizacion: now },
    { Clave: 'LOGO_URL', Valor: '', Descripcion: 'Imagen que sustituye a las iniciales en el menú y el acceso', FechaActualizacion: now },
    { Clave: 'URL_PUBLICA', Valor: '', Descripcion: 'Dirección pública de la aplicación (enlace de confirmación para proveedores). Vacío = la detectada automáticamente', FechaActualizacion: now }
  ];
  defaults.forEach(function (row) {
    if (!findByKey_('Configuracion', 'Clave', row.Clave)) appendObject_('Configuracion', row);
  });
}

// v1.16: "Hacer pedidos" y "Ver pedidos" se unifican en un único módulo "Pedidos".
const LEGACY_ORDER_MODULES = ['PEDIDOS_CREAR', 'PEDIDOS_VER'];

function migrateOrderPermissions_() {
  const legacy = readSheetObjects_('Permisos').filter(function (p) { return LEGACY_ORDER_MODULES.indexOf(String(p.Modulo)) !== -1; });
  if (!legacy.length) return;
  const current = readSheetObjects_('Permisos').filter(function (p) { return String(p.Modulo) === 'PEDIDOS'; });
  const hasNew = {};
  current.forEach(function (p) { hasNew[String(p.UsuarioID)] = true; });
  const byUser = {};
  legacy.forEach(function (p) {
    const id = String(p.UsuarioID);
    byUser[id] = byUser[id] || { view: false, edit: false };
    byUser[id].view = byUser[id].view || toBool_(p.PuedeVer);
    byUser[id].edit = byUser[id].edit || toBool_(p.PuedeEditar);
  });
  const now = new Date();
  Object.keys(byUser).forEach(function (userId) {
    if (hasNew[userId] || !byUser[userId].view) return;
    appendObject_('Permisos', {
      PermisoID: Utilities.getUuid(), UsuarioID: userId, Modulo: 'PEDIDOS',
      PuedeVer: true, PuedeEditar: byUser[userId].edit, FechaActualizacion: now
    });
  });
  deleteRowsWhere_('Permisos', function (p) { return LEGACY_ORDER_MODULES.indexOf(String(p.Modulo)) !== -1; });
}

function seedModules_() {
  deleteRowsWhere_('Modulos', function (m) { return LEGACY_ORDER_MODULES.indexOf(String(m.Codigo)) !== -1; });
  const now = new Date();
  MODULES.forEach(function (module) {
    upsertObject_('Modulos', 'Codigo', module.code, {
      Codigo: module.code,
      Nombre: module.name,
      Orden: module.order,
      Icono: module.icon,
      Activo: true,
      FechaActualizacion: now
    });
  });
}

function seedAdmin_() {
  const users = readSheetObjects_('Usuarios');
  if (users.length) return false;

  const now = new Date();
  const salt = Utilities.getUuid();
  const userId = Utilities.getUuid();
  appendObject_('Usuarios', {
    UsuarioID: userId,
    Usuario: APP.DEFAULT_ADMIN_USER,
    Nombre: 'Administrador',
    Email: '',
    Rol: 'admin',
    PasswordHash: hashPassword_(APP.DEFAULT_ADMIN_PASSWORD, salt),
    Salt: salt,
    Activo: true,
    CambiarClave: true,
    FechaCreacion: now,
    FechaActualizacion: now
  });
  replaceUserPermissions_(userId, MODULES.map(function (m) { return m.code; }), 'admin');
  return true;
}

/* ========================================================================== */
/* MIGRACION DE CODIGOS A IDENTIFICADORES INTERNOS (v1.11.0)                   */
/* ========================================================================== */

/**
 * Convierte una base de datos anterior: las referencias por "Codigo" pasan a
 * ProveedorID / IVAID / ProductoID, se eliminan las columnas Codigo y las de
 * coste duplicadas. Es idempotente: si ya está migrada no hace nada.
 * Antes de modificar nada crea una copia de seguridad en Drive.
 */
function migrateCodesToIds_(ss) {
  const legacy = [
    ['Proveedores', 'Codigo'], ['IVA', 'Codigo'], ['Productos', 'Codigo'], ['Recetas', 'Codigo'],
    ['Productos', 'CodigoProveedor'], ['Productos', 'CodigoIVA'], ['Recetas', 'CodigoIVA'],
    ['Recetas', 'CosteSinIVA'], ['Recetas', 'CosteConIVA'],
    ['Escandallos', 'CodigoElemento'], ['Escandallos', 'CosteSinIVA'], ['Escandallos', 'CosteConIVA'],
    ['Pedidos', 'CodigoProveedor'], ['PedidoLineas', 'CodigoProducto']
  ];
  const needed = legacy.some(function (pair) {
    const sheet = ss.getSheetByName(pair[0]);
    return !!sheet && sheetHeaders_(sheet).indexOf(pair[1]) !== -1;
  });
  if (!needed) return false;

  backupDatabase_(ss);

  const sheet = function (name) { return ss.getSheetByName(name); };
  // Los mapas código -> ID se construyen antes de borrar ninguna columna.
  const supplierMap = buildCodeMap_(sheet('Proveedores'), 'Codigo', 'ProveedorID');
  const vatMap = buildCodeMap_(sheet('IVA'), 'Codigo', 'IVAID');
  const productMap = buildCodeMap_(sheet('Productos'), 'Codigo', 'ProductoID');

  convertColumn_(sheet('Productos'), 'CodigoProveedor', 'ProveedorID', supplierMap);
  convertColumn_(sheet('Productos'), 'CodigoIVA', 'IVAID', vatMap);
  convertColumn_(sheet('Recetas'), 'CodigoIVA', 'IVAID', vatMap);
  convertColumn_(sheet('Pedidos'), 'CodigoProveedor', 'ProveedorID', supplierMap);
  convertColumn_(sheet('PedidoLineas'), 'CodigoProducto', 'ProductoID', productMap);
  convertColumn_(sheet('Escandallos'), 'CosteSinIVA', 'BaseImponible', null);
  convertColumn_(sheet('Escandallos'), 'CosteConIVA', 'PVP', null);

  dropColumn_(sheet('Escandallos'), 'CodigoElemento');
  dropColumn_(sheet('Recetas'), 'CosteSinIVA');
  dropColumn_(sheet('Recetas'), 'CosteConIVA');
  dropColumn_(sheet('Recetas'), 'Codigo');
  dropColumn_(sheet('Productos'), 'Codigo');
  dropColumn_(sheet('IVA'), 'Codigo');
  dropColumn_(sheet('Proveedores'), 'Codigo');
  SpreadsheetApp.flush();
  return true;
}

function backupDatabase_(ss) {
  try {
    const stamp = Utilities.formatDate(new Date(), APP.TIMEZONE, 'yyyy-MM-dd HH.mm');
    DriveApp.getFileById(ss.getId()).makeCopy(ss.getName() + ' - copia previa a v' + APP.VERSION + ' (' + stamp + ')');
  } catch (err) {
    throw new Error('No se pudo crear la copia de seguridad antes de migrar la base de datos; no se ha modificado nada. ' + err.message);
  }
}

function sheetHeaders_(sheet) {
  const lastColumn = sheet.getLastColumn();
  return lastColumn ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(cleanString_) : [];
}

function buildCodeMap_(sheet, codeHeader, idHeader) {
  const map = {};
  if (!sheet || sheet.getLastRow() <= 1) return map;
  const headers = sheetHeaders_(sheet);
  const idxCode = headers.indexOf(codeHeader);
  const idxId = headers.indexOf(idHeader);
  if (idxCode === -1 || idxId === -1) return map;
  sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues().forEach(function (row) {
    if (row[idxCode] !== '' && row[idxId] !== '') map[String(row[idxCode])] = String(row[idxId]);
  });
  return map;
}

/** Renombra una columna y, si se indica un mapa, traduce sus valores (código -> ID). */
function convertColumn_(sheet, oldHeader, newHeader, map) {
  if (!sheet) return;
  const headers = sheetHeaders_(sheet);
  const oldIdx = headers.indexOf(oldHeader);
  if (oldIdx === -1) return;
  const newIdx = headers.indexOf(newHeader);
  const lastRow = sheet.getLastRow();
  const translate = function (value) {
    if (!map || value === '' || value === null) return value;
    return map[String(value)] || value;
  };
  if (newIdx === -1) {
    sheet.getRange(1, oldIdx + 1).setValue(newHeader); invalidateReadCache_(sheet.getName());
    if (lastRow > 1) {
      const range = sheet.getRange(2, oldIdx + 1, lastRow - 1, 1);
      range.setValues(range.getValues().map(function (row) { return [translate(row[0])]; })); invalidateReadCache_(sheet.getName());
    }
  } else {
    // La columna nueva ya existe: se completa donde esté vacía y se elimina la antigua.
    if (lastRow > 1) {
      const oldValues = sheet.getRange(2, oldIdx + 1, lastRow - 1, 1).getValues();
      const target = sheet.getRange(2, newIdx + 1, lastRow - 1, 1);
      target.setValues(target.getValues().map(function (row, i) {
        return [row[0] !== '' ? row[0] : translate(oldValues[i][0])];
      }));
    }
    sheet.deleteColumn(oldIdx + 1); invalidateReadCache_(sheet.getName());
  }
}

function dropColumn_(sheet, header) {
  if (!sheet) return;
  const idx = sheetHeaders_(sheet).indexOf(header);
  if (idx !== -1) sheet.deleteColumn(idx + 1); invalidateReadCache_(sheet.getName());
}

/** Devuelve el ID de un registro existente o genera uno nuevo. El ID es interno y no se puede definir desde fuera. */
function resolveRecordId_(sheetName, idColumn, requestedId, label, allowNew) {
  const requested = cleanString_(requestedId);
  if (!requested) return { id: Utilities.getUuid(), existing: null };
  const existing = findByKey_(sheetName, idColumn, requested);
  // Un alta hecha sin conexión llega con su identificador ya generado en el dispositivo.
  if (!existing && allowNew && /^[A-Za-z0-9-]{16,64}$/.test(requested)) return { id: requested, existing: null };
  if (!existing) throw new Error('No se ha encontrado el registro de ' + label + ' que intenta modificar. El identificador es de uso interno y no se puede editar.');
  return { id: requested, existing: existing };
}

/** Nombre y logotipo del negocio a partir de la hoja Configuracion. */
function brandingFromConfig_(config) {
  return {
    businessName: cleanString_(config.NOMBRE_NEGOCIO) || APP.NAME,
    logoUrl: cleanString_(config.LOGO_URL)
  };
}

/** Marca visible antes de iniciar sesión: solo nombre y logotipo, sin datos sensibles. */
function getPublicBranding() {
  ensureSetup_();
  return brandingFromConfig_(getConfigMap_());
}

function saveConfig_(session, payload) {
  return withScriptLock_(function () {
    const name = cleanString_(payload.NombreNegocio);
    if (!name) throw new Error('El nombre del negocio es obligatorio.');
    if (name.length > 80) throw new Error('El nombre del negocio no puede superar los 80 caracteres.');
    const logo = normalizeImageUrl_(payload.LogoUrl);
    const now = new Date();
    upsertObject_('Configuracion', 'Clave', 'NOMBRE_NEGOCIO', {
      Clave: 'NOMBRE_NEGOCIO', Valor: name,
      Descripcion: 'Nombre que aparece en la aplicación, pedidos y correos', FechaActualizacion: now
    });
    upsertObject_('Configuracion', 'Clave', 'LOGO_URL', {
      Clave: 'LOGO_URL', Valor: logo,
      Descripcion: 'Imagen que sustituye a las iniciales en el menú y el acceso', FechaActualizacion: now
    });
    if (payload.PublicUrl !== undefined) {
      const publicUrl = cleanString_(payload.PublicUrl);
      if (publicUrl && !/^https:\/\/[^\s]+$/i.test(publicUrl)) throw new Error('La dirección pública debe empezar por https://');
      upsertObject_('Configuracion', 'Clave', 'URL_PUBLICA', {
        Clave: 'URL_PUBLICA', Valor: publicUrl.replace(/[?#].*$/, ''),
        Descripcion: 'Dirección pública de la aplicación (enlace de confirmación para proveedores). Vacío = la detectada automáticamente', FechaActualizacion: now
      });
    }
    audit_(session.user, 'MODIFICAR', 'CONFIGURACION', 'NOMBRE_NEGOCIO', name);
    return { ok: true, config: brandingFromConfig_(getConfigMap_()) };
  });
}

function getConfigMap_() {
  const map = {};
  readSheetObjects_('Configuracion').forEach(function (row) {
    map[String(row.Clave)] = row.Valor;
  });
  return map;
}

/* ========================================================================== */
/* AUTENTICACION, SESIONES Y PERMISOS                                          */
/* ========================================================================== */

function hashPassword_(password, salt) {
  let value = String(salt || '') + '|' + String(password || '');
  for (let i = 0; i < APP.PASSWORD_ROUNDS; i++) {
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8);
    value = Utilities.base64EncodeWebSafe(bytes) + '|' + salt;
  }
  return value.split('|')[0];
}

function constantTimeEquals_(a, b) {
  a = String(a || '');
  b = String(b || '');
  let diff = a.length ^ b.length;
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i++) {
    diff |= (a.charCodeAt(i % Math.max(1, a.length)) || 0) ^ (b.charCodeAt(i % Math.max(1, b.length)) || 0);
  }
  return diff === 0;
}

function createSession_(user) {
  return withScriptLock_(function () {
    const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
    const tokenHash = sha256_(token);
    const now = new Date();
    const expires = new Date(now.getTime() + APP.SESSION_HOURS * 60 * 60 * 1000);
    appendObject_('Sesiones', {
      TokenHash: tokenHash,
      UsuarioID: user.UsuarioID,
      FechaCreacion: now,
      FechaExpiracion: expires,
      UltimoAcceso: now,
      Activo: true
    });
    const cacheData = JSON.stringify({
      userId: user.UsuarioID,
      expires: expires.toISOString()
    });
    CacheService.getScriptCache().put('SESSION_' + tokenHash, cacheData, APP.CACHE_SECONDS);
    return token;
  });
}

function requireSession_(token) {
  token = cleanString_(token);
  if (!token) throw new Error('Sesión no válida. Vuelva a iniciar sesión.');
  const tokenHash = sha256_(token);
  const cache = CacheService.getScriptCache();
  let sessionData = null;
  const cached = cache.get('SESSION_' + tokenHash);
  if (cached) {
    try { sessionData = JSON.parse(cached); } catch (ignore) {}
  }

  if (!sessionData) {
    const sessionRow = findByKey_('Sesiones', 'TokenHash', tokenHash);
    if (!sessionRow || !toBool_(sessionRow.Activo)) throw new Error('La sesión ha caducado. Vuelva a iniciar sesión.');
    const expires = toDate_(sessionRow.FechaExpiracion);
    if (!expires || expires.getTime() <= Date.now()) {
      upsertObject_('Sesiones', 'TokenHash', tokenHash, { Activo: false, UltimoAcceso: new Date() });
      throw new Error('La sesión ha caducado. Vuelva a iniciar sesión.');
    }
    sessionData = { userId: sessionRow.UsuarioID, expires: expires.toISOString() };
    cache.put('SESSION_' + tokenHash, JSON.stringify(sessionData), APP.CACHE_SECONDS);
  }

  if (new Date(sessionData.expires).getTime() <= Date.now()) {
    throw new Error('La sesión ha caducado. Vuelva a iniciar sesión.');
  }

  // Usuario y permisos se guardan en caché unos minutos para no leer tres pestañas en cada petición.
  const authKey = authCacheKey_(sessionData.userId);
  let profile = null;
  const cachedProfile = cache.get(authKey);
  if (cachedProfile) {
    try { profile = JSON.parse(cachedProfile); } catch (ignore) {}
  }
  if (!profile) {
    const user = findByKey_('Usuarios', 'UsuarioID', sessionData.userId);
    if (!user || !toBool_(user.Activo)) throw new Error('El usuario está desactivado.');
    profile = { user: publicUser_(user), permissions: permissionsForUser_(user) };
    cache.put(authKey, JSON.stringify(profile), APP.AUTH_CACHE_SECONDS);
  }
  if (!profile.user.Activo) throw new Error('El usuario está desactivado.');
  return {
    tokenHash: tokenHash,
    user: profile.user,
    permissions: profile.permissions
  };
}

function authCacheKey_(userId) {
  return 'AUTH_' + APP.VERSION + '_' + userId;
}

function clearAuthCache_(userId) {
  CacheService.getScriptCache().remove(authCacheKey_(userId));
}

function logout_(token, session) {
  upsertObject_('Sesiones', 'TokenHash', session.tokenHash, {
    Activo: false,
    UltimoAcceso: new Date()
  });
  CacheService.getScriptCache().remove('SESSION_' + session.tokenHash);
  audit_(session.user, 'LOGOUT', 'SESION', session.user.UsuarioID, 'Cierre de sesión');
  return { ok: true };
}

function cleanupExpiredSessions_() {
  const sheet = getSheet_('Sesiones');
  if (sheet.getLastRow() <= 1) return;
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const idxExpiry = headers.indexOf('FechaExpiracion');
  const idxActive = headers.indexOf('Activo');
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  for (let row = values.length - 1; row >= 1; row--) {
    const expiry = toDate_(values[row][idxExpiry]);
    const active = toBool_(values[row][idxActive]);
    if (!expiry) continue;
    if (expiry.getTime() <= Date.now() && active) {
      sheet.getRange(row + 1, idxActive + 1).setValue(false); invalidateReadCache_(sheet.getName());
    }
    if (expiry.getTime() < cutoff) sheet.deleteRow(row + 1); invalidateReadCache_(sheet.getName());
  }
}

function permissionsForUser_(user) {
  const modules = readSheetObjects_('Modulos')
    .filter(function (m) { return toBool_(m.Activo); })
    .sort(function (a, b) { return toNumber_(a.Orden) - toNumber_(b.Orden); });

  if (String(user.Rol) === 'admin') {
    return modules.map(function (m) {
      return { module: m.Codigo, name: m.Nombre, icon: m.Icono, order: toNumber_(m.Orden), view: true, edit: true };
    });
  }

  const explicitRows = readSheetObjects_('Permisos').filter(function (p) {
    return String(p.UsuarioID) === String(user.UsuarioID);
  });
  const explicitMap = {};
  explicitRows.forEach(function (p) { explicitMap[p.Modulo] = p; });
  const hasExplicit = explicitRows.length > 0;
  const role = String(user.Rol || 'lectura');

  return modules.map(function (m) {
    let view = false;
    let edit = false;
    if (hasExplicit && explicitMap[m.Codigo]) {
      view = toBool_(explicitMap[m.Codigo].PuedeVer);
      edit = role === 'escritura' && toBool_(explicitMap[m.Codigo].PuedeEditar);
    } else if (!hasExplicit) {
      const adminOnly = m.Codigo === 'USUARIOS' || m.Codigo === 'CONFIGURACION';
      view = !adminOnly;
      edit = role === 'escritura' && !adminOnly;
    }
    if (m.Codigo === 'INICIO') view = true;
    return { module: m.Codigo, name: m.Nombre, icon: m.Icono, order: toNumber_(m.Orden), view: view, edit: edit };
  }).filter(function (p) { return p.view; });
}

function assertPermission_(session, moduleCode, write) {
  if (String(session.user.Rol) === 'admin') return;
  const permission = session.permissions.find(function (p) { return p.module === moduleCode; });
  if (!permission || !permission.view || (write && !permission.edit)) {
    throw new Error(write ? 'No tiene permiso de escritura para esta función.' : 'No tiene acceso a esta función.');
  }
}

function assertAnyPermission_(session, moduleCodes, write) {
  if (String(session.user.Rol) === 'admin') return;
  const allowed = moduleCodes.some(function (moduleCode) {
    const p = session.permissions.find(function (item) { return item.module === moduleCode; });
    return p && p.view && (!write || p.edit);
  });
  if (!allowed) throw new Error(write ? 'No tiene permiso de escritura para esta operación.' : 'No tiene acceso a esta operación.');
}

function replaceUserPermissions_(userId, moduleCodes, role) {
  deleteRowsWhere_('Permisos', function (row) { return String(row.UsuarioID) === String(userId); });
  const now = new Date();
  const validCodes = MODULES.map(function (m) { return m.code; });
  const unique = Array.from(new Set((moduleCodes || []).filter(function (code) {
    return validCodes.indexOf(code) !== -1;
  })));
  if (unique.indexOf('INICIO') === -1) unique.unshift('INICIO');
  appendObjects_('Permisos', unique.map(function (code) {
    return {
      PermisoID: Utilities.getUuid(),
      UsuarioID: userId,
      Modulo: code,
      PuedeVer: true,
      PuedeEditar: role === 'admin' || role === 'escritura',
      FechaActualizacion: now
    };
  }));
}

function changePassword_(session, payload) {
  return withScriptLock_(function () {
    const currentPassword = String(payload.currentPassword || '');
    const newPassword = String(payload.newPassword || '');
    validatePassword_(newPassword);
    const user = findByKey_('Usuarios', 'UsuarioID', session.user.UsuarioID);
    if (!user || !constantTimeEquals_(hashPassword_(currentPassword, user.Salt), String(user.PasswordHash))) {
      throw new Error('La contraseña actual no es correcta.');
    }
    const salt = Utilities.getUuid();
    upsertObject_('Usuarios', 'UsuarioID', user.UsuarioID, {
      PasswordHash: hashPassword_(newPassword, salt),
      Salt: salt,
      CambiarClave: false,
      FechaActualizacion: new Date()
    });
    clearAuthCache_(user.UsuarioID);
    deactivateUserSessions_(user.UsuarioID, session.tokenHash);
    audit_(user, 'CAMBIO_CLAVE', 'USUARIO', user.UsuarioID, 'Cambio de contraseña por el propio usuario');
    return { ok: true, message: 'Contraseña actualizada.' };
  });
}

/* ========================================================================== */
/* BOOTSTRAP Y DASHBOARD                                                       */
/* ========================================================================== */

function getBootstrap_(session) {
  const isAdmin = String(session.user.Rol) === 'admin';
  const config = getConfigMap_();
  const data = {
    appName: APP.NAME,
    version: APP.VERSION,
    user: publicUser_(session.user),
    permissions: session.permissions,
    modules: readSheetObjects_('Modulos').filter(function (m) { return toBool_(m.Activo); }).map(serializeObject_),
    config: {
      currency: config.MONEDA || 'EUR',
      businessName: config.NOMBRE_NEGOCIO || APP.NAME,
      logoUrl: cleanString_(config.LOGO_URL)
    },
    stats: {}
  };
  // El resumen solo lo ve el administrador: se cuenta directamente sobre las pestañas, sin cálculos.
  if (isAdmin) {
    const countActive = function (sheetName, field) {
      return readSheetObjects_(sheetName).filter(function (row) { return toBool_(row[field]); }).length;
    };
    const orders = readSheetObjects_('Pedidos');
    data.stats = {
      suppliers: countActive('Proveedores', 'Activo'),
      products: countActive('Productos', 'Activo'),
      recipes: countActive('Recetas', 'Activa'),
      draftOrders: orders.filter(function (o) { return o.Estado === ORDER_STATES.DRAFT; }).length,
      pendingOrders: orders.filter(function (o) { return o.Estado === ORDER_STATES.SENT; }).length
    };
  }
  if (String(session.user.Rol) === 'admin') data.databaseUrl = getDatabaseSpreadsheet_().getUrl();
  return data;
}

/* ========================================================================== */
/* USUARIOS                                                                    */
/* ========================================================================== */

function listUsers_() {
  const usage = buildUsage_();
  const users = readSheetObjects_('Usuarios').map(function (row) {
    const user = publicUser_(row);
    user.modules = permissionsForUser_(row).filter(function (p) { return p.view; }).map(function (p) { return p.module; });
    user.MotivoUso = usageReason_('USUARIO', user.UsuarioID, usage);
    user.EnUso = !!user.MotivoUso;
    return user;
  });
  users.sort(function (a, b) { return String(a.Nombre || a.Usuario).localeCompare(String(b.Nombre || b.Usuario), 'es'); });
  return users;
}

function saveUser_(session, payload) {
  return withScriptLock_(function () {
    const now = new Date();
    const userId = cleanString_(payload.UsuarioID) || Utilities.getUuid();
    const existing = findByKey_('Usuarios', 'UsuarioID', userId);
    const username = cleanString_(payload.Usuario).toLowerCase();
    const name = cleanString_(payload.Nombre);
    const email = cleanString_(payload.Email).toLowerCase();
    const role = cleanString_(payload.Rol).toLowerCase();
    const active = toBool_(payload.Activo);
    const password = String(payload.Password || '');
    const modules = Array.isArray(payload.modules) ? payload.modules : [];
    const allUsers = readSheetObjects_('Usuarios');

    if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
      throw new Error('El usuario debe tener entre 3 y 50 caracteres y solo puede contener letras, números, punto, guion o guion bajo.');
    }
    if (!name) throw new Error('El nombre es obligatorio.');
    if (VALID_ROLES.indexOf(role) === -1) throw new Error('Rol no válido.');
    if (email && !isValidEmail_(email)) throw new Error('El correo electrónico no es válido.');

    const duplicate = allUsers.find(function (u) {
      return String(u.UsuarioID) !== String(userId) && cleanString_(u.Usuario).toLowerCase() === username;
    });
    if (duplicate) throw new Error('Ya existe otro usuario con ese identificador.');

    if (!existing && !password) throw new Error('La contraseña inicial es obligatoria.');
    if (password) validatePassword_(password);
    if (role !== 'admin' && !modules.length) throw new Error('Seleccione al menos un módulo para el usuario.');
    if (String(session.user.UsuarioID) === String(userId) && !active) {
      throw new Error('No puede desactivar su propio usuario.');
    }
    const otherActiveAdmins = allUsers.filter(function (u) {
      return String(u.UsuarioID) !== String(userId) && toBool_(u.Activo) && String(u.Rol) === 'admin';
    }).length;
    if (!otherActiveAdmins && !(active && role === 'admin')) {
      throw new Error('Debe existir al menos un administrador activo.');
    }

    const row = {
      UsuarioID: userId,
      Usuario: username,
      Nombre: name,
      Email: email,
      Rol: role,
      Activo: active,
      CambiarClave: existing ? toBool_(existing.CambiarClave) : true,
      FechaCreacion: existing ? existing.FechaCreacion : now,
      FechaActualizacion: now
    };
    if (password) {
      const salt = Utilities.getUuid();
      row.Salt = salt;
      row.PasswordHash = hashPassword_(password, salt);
      row.CambiarClave = true;
    } else if (existing) {
      row.Salt = existing.Salt;
      row.PasswordHash = existing.PasswordHash;
    }

    upsertObject_('Usuarios', 'UsuarioID', userId, row);
    const selectedModules = role === 'admin' ? MODULES.map(function (m) { return m.code; }) : modules;
    replaceUserPermissions_(userId, selectedModules, role);
    clearAuthCache_(userId);
    if (password || !active) deactivateUserSessions_(userId, String(session.user.UsuarioID) === String(userId) ? session.tokenHash : '');
    SpreadsheetApp.flush();
    audit_(session.user, existing ? 'MODIFICAR' : 'CREAR', 'USUARIO', userId, username + ' / ' + role);
    return { ok: true, user: listUsers_().find(function (u) { return String(u.UsuarioID) === String(userId); }) };
  });
}

function ensureActiveAdminExists_() {
  const activeAdmins = readSheetObjects_('Usuarios').filter(function (u) {
    return toBool_(u.Activo) && String(u.Rol) === 'admin';
  });
  if (!activeAdmins.length) throw new Error('Debe existir al menos un administrador activo.');
}

function publicUser_(row) {
  return {
    UsuarioID: String(row.UsuarioID || ''),
    Usuario: String(row.Usuario || ''),
    Nombre: String(row.Nombre || ''),
    Email: String(row.Email || ''),
    Rol: String(row.Rol || ''),
    Activo: toBool_(row.Activo),
    CambiarClave: toBool_(row.CambiarClave),
    FechaCreacion: serializeValue_(row.FechaCreacion),
    FechaActualizacion: serializeValue_(row.FechaActualizacion)
  };
}

/* ========================================================================== */
/* PROVEEDORES                                                                 */
/* ========================================================================== */

function listSuppliers_() {
  const usage = buildUsage_();
  const rows = readSheetObjects_('Proveedores').map(function (row) {
    row.Activo = toBool_(row.Activo);
    const item = serializeObject_(row);
    item.MotivoUso = usageReason_('PROVEEDOR', item.ProveedorID, usage);
    item.EnUso = !!item.MotivoUso;
    return item;
  });
  rows.sort(function (a, b) { return String(a.Nombre).localeCompare(String(b.Nombre), 'es'); });
  return rows;
}

function saveSupplier_(session, payload) {
  return withScriptLock_(function () {
    const now = new Date();
    const ref = resolveRecordId_('Proveedores', 'ProveedorID', payload.ProveedorID, 'proveedor', toBool_(payload.NuevoRegistro));
    const id = ref.id;
    const existing = ref.existing;
    const name = cleanString_(payload.Nombre);
    const email = cleanString_(payload.Email).toLowerCase();
    if (!name) throw new Error('El nombre del proveedor es obligatorio.');
    if (email && !isValidEmail_(email)) throw new Error('El correo del proveedor no es válido.');

    const row = {
      ProveedorID: id,
      Nombre: name,
      Contacto: cleanString_(payload.Contacto),
      Telefono: cleanString_(payload.Telefono),
      Email: email,
      DiasReparto: cleanString_(payload.DiasReparto),
      Puesto: cleanString_(payload.Puesto),
      Imagen: normalizeImageUrl_(payload.Imagen),
      Activo: payload.Activo === undefined ? true : toBool_(payload.Activo),
      FechaCreacion: existing ? existing.FechaCreacion : now,
      FechaActualizacion: now
    };
    upsertObject_('Proveedores', 'ProveedorID', id, row);
    audit_(session.user, existing ? 'MODIFICAR' : 'CREAR', 'PROVEEDOR', id, name);
    return { ok: true, supplier: serializeObject_(row) };
  });
}

/* ========================================================================== */
/* IVA                                                                         */
/* ========================================================================== */

function listVat_() {
  const usage = buildUsage_();
  const rows = readSheetObjects_('IVA').map(function (row) {
    row.Porcentaje = toNumber_(row.Porcentaje);
    row.Activo = toBool_(row.Activo);
    const item = serializeObject_(row);
    item.MotivoUso = usageReason_('IVA', item.IVAID, usage);
    item.EnUso = !!item.MotivoUso;
    return item;
  });
  rows.sort(function (a, b) { return toNumber_(a.Porcentaje) - toNumber_(b.Porcentaje); });
  return rows;
}

function saveVat_(session, payload) {
  return withScriptLock_(function () {
    const now = new Date();
    const ref = resolveRecordId_('IVA', 'IVAID', payload.IVAID, 'tipo de IVA');
    const id = ref.id;
    const existing = ref.existing;
    const percentage = toNumber_(payload.Porcentaje);
    const abbreviation = cleanString_(payload.Abreviado);
    if (!abbreviation) throw new Error('El nombre abreviado del IVA es obligatorio.');
    if (!isFinite(percentage) || percentage < 0 || percentage > 100) throw new Error('El porcentaje de IVA debe estar entre 0 y 100.');

    const row = {
      IVAID: id,
      Porcentaje: percentage,
      Abreviado: abbreviation,
      Descripcion: cleanString_(payload.Descripcion),
      Activo: payload.Activo === undefined ? true : toBool_(payload.Activo),
      FechaCreacion: existing ? existing.FechaCreacion : now,
      FechaActualizacion: now
    };
    upsertObject_('IVA', 'IVAID', id, row);
    recalculateProducts_();
    recalculateAllRecipes_();
    audit_(session.user, existing ? 'MODIFICAR' : 'CREAR', 'IVA', id, abbreviation + ' (' + percentage + '%)');
    return { ok: true, vat: serializeObject_(row) };
  });
}

/* ========================================================================== */
/* PRODUCTOS                                                                   */
/* ========================================================================== */

function listProducts_(options) {
  options = options || {};
  const usage = buildUsage_();
  const supplierMap = indexBy_(readSheetObjects_('Proveedores'), 'ProveedorID');
  const vatMap = indexBy_(readSheetObjects_('IVA'), 'IVAID');
  let rows = readSheetObjects_('Productos').map(function (row) {
    const supplier = supplierMap[row.ProveedorID] || {};
    const vat = vatMap[row.IVAID] || {};
    const item = serializeObject_(row);
    item.BaseImponible = toNumber_(row.BaseImponible);
    item.PVP = toNumber_(row.PVP);
    item.UnidadesPack = toNumber_(row.UnidadesPack);
    item.Raciones = toNumber_(row.Raciones);
    item.PesoGramos = toNumber_(row.PesoGramos);
    item.Activo = toBool_(row.Activo);
    item.NombreProveedor = supplier.Nombre || '';
    item.PorcentajeIVA = toNumber_(vat.Porcentaje);
    item.IVAAbreviado = vat.Abreviado || '';
    item.MotivoUso = usageReason_('PRODUCTO', item.ProductoID, usage);
    item.EnUso = !!item.MotivoUso;
    return item;
  });
  if (toBool_(options.activeOnly)) rows = rows.filter(function (x) { return x.Activo; });
  if (options.supplierId) rows = rows.filter(function (x) { return String(x.ProveedorID) === String(options.supplierId); });
  rows.sort(function (a, b) { return String(a.Nombre).localeCompare(String(b.Nombre), 'es'); });
  return rows;
}

function saveProduct_(session, payload) {
  return withScriptLock_(function () {
    const now = new Date();
    const ref = resolveRecordId_('Productos', 'ProductoID', payload.ProductoID, 'producto', toBool_(payload.NuevoRegistro));
    const id = ref.id;
    const existing = ref.existing;
    const name = cleanString_(payload.Nombre);
    const supplierId = cleanString_(payload.ProveedorID);
    const vatId = cleanString_(payload.IVAID);
    const base = toNumber_(payload.BaseImponible);
    const packUnits = toNumber_(payload.UnidadesPack || 0);
    const portions = toNumber_(payload.Raciones || 0);
    const weight = toNumber_(payload.PesoGramos || 0);

    if (!name) throw new Error('El nombre del producto es obligatorio.');
    if (existing && String(existing.ProveedorID) !== supplierId) {
      const draftIds = new Set(readSheetObjects_('Pedidos').filter(function (o) { return o.Estado === ORDER_STATES.DRAFT; }).map(function (o) { return String(o.PedidoID); }));
      const usedInDraft = readSheetObjects_('PedidoLineas').some(function (line) {
        return draftIds.has(String(line.PedidoID)) && String(line.ProductoID) === String(id);
      });
      if (usedInDraft) throw new Error('No se puede cambiar el proveedor porque el producto está incluido en un pedido sin enviar.');
    }
    if (base < 0) throw new Error('La base imponible no puede ser negativa.');
    if (packUnits < 0 || portions < 0 || weight < 0) throw new Error('Unidades, raciones y peso no pueden ser negativos.');
    const supplier = findByKey_('Proveedores', 'ProveedorID', supplierId);
    if (!supplier) throw new Error('Seleccione un proveedor válido.');
    const vat = findByKey_('IVA', 'IVAID', vatId);
    if (!vat) throw new Error('Seleccione un tipo de IVA válido.');
    validateProductUsage_(id, packUnits, weight);

    const pvp = roundMoney_(base * (1 + toNumber_(vat.Porcentaje) / 100), 4);
    const row = {
      ProductoID: id,
      Nombre: name,
      ProveedorID: supplierId,
      BaseImponible: base,
      IVAID: vatId,
      PVP: pvp,
      UnidadesPack: packUnits,
      Raciones: portions,
      PesoGramos: weight,
      Imagen: normalizeImageUrl_(payload.Imagen),
      Activo: payload.Activo === undefined ? true : toBool_(payload.Activo),
      FechaCreacion: existing ? existing.FechaCreacion : now,
      FechaActualizacion: now
    };
    upsertObject_('Productos', 'ProductoID', id, row);
    syncEscandalloReference_('PRODUCTO', id, name);
    recalculateAllRecipes_();
    audit_(session.user, existing ? 'MODIFICAR' : 'CREAR', 'PRODUCTO', id, name);
    return { ok: true, product: serializeObject_(row) };
  });
}

function validateProductUsage_(productId, unitsPack, weightGrams) {
  if (!productId) return;
  const lines = readSheetObjects_('Escandallos').filter(function (line) {
    return line.TipoElemento === 'PRODUCTO' && String(line.ElementoID) === String(productId);
  });
  if (lines.some(function (line) { return line.UnidadMedida === 'UNIDADES'; }) && unitsPack <= 0) {
    throw new Error('Este producto se usa por unidades en un escandallo; Unidades Pack debe ser mayor que cero.');
  }
  if (lines.some(function (line) { return line.UnidadMedida === 'GRAMOS'; }) && weightGrams <= 0) {
    throw new Error('Este producto se usa por gramos en un escandallo; Peso en gramos debe ser mayor que cero.');
  }
}

function recalculateProducts_() {
  SpreadsheetApp.flush();
  const vatMap = indexBy_(readSheetObjects_('IVA'), 'IVAID');
  const sheet = getSheet_('Productos');
  if (sheet.getLastRow() <= 1) return;
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const idxBase = headers.indexOf('BaseImponible');
  const idxVat = headers.indexOf('IVAID');
  const idxPvp = headers.indexOf('PVP');
  const idxUpdated = headers.indexOf('FechaActualizacion');
  for (let i = 1; i < values.length; i++) {
    const vat = vatMap[values[i][idxVat]] || {};
    values[i][idxPvp] = roundMoney_(toNumber_(values[i][idxBase]) * (1 + toNumber_(vat.Porcentaje) / 100), 4);
    values[i][idxUpdated] = new Date();
  }
  sheet.getRange(1, 1, values.length, values[0].length).setValues(values); invalidateReadCache_(sheet.getName());
}

/* ========================================================================== */
/* RECETAS Y ESCANDALLOS                                                       */
/* ========================================================================== */

function listRecipes_(options) {
  options = options || {};
  const usage = buildUsage_();
  const vatMap = indexBy_(readSheetObjects_('IVA'), 'IVAID');
  let rows = readSheetObjects_('Recetas').map(function (row) {
    const item = serializeObject_(row);
    const storedPricePerPortion = toNumber_(row.PVPRacion);
    [
      'Raciones', 'PVPRacion', 'ProduccionGramos',
      'CosteRacionSinIVA', 'CosteRacionConIVA', 'BaseImponible', 'PVP',
      'MargenCoste', 'MargenPorcentaje'
    ].forEach(function (field) { item[field] = toNumber_(row[field]); });
    item.Activa = toBool_(row.Activa);
    item.Finalizada = toBool_(row.Finalizada);
    item.PorcentajeIVA = toNumber_((vatMap[row.IVAID] || {}).Porcentaje);

    // Un PVP igual a cero se considera no informado. En una elaboración se
    // muestra como PVP/ración automático su propio coste/ración con IVA, pero
    // se conserva el cero en la hoja para que siga recalculándose al cambiar
    // el escandallo.
    item.PVPInformado = storedPricePerPortion > 0;
    item.PVPAutomatico = !item.PVPInformado && String(item.Tipo) === 'ELABORACION';
    if (item.PVPAutomatico) item.PVPRacion = item.CosteRacionConIVA;
    item.MotivoUso = usageReason_('RECETA', item.RecetaID, usage);
    item.EnUso = !!item.MotivoUso;
    return item;
  });
  if (toBool_(options.activeOnly)) rows = rows.filter(function (x) { return x.Activa; });
  if (options.type) rows = rows.filter(function (x) { return x.Tipo === options.type; });
  rows.sort(function (a, b) { return String(a.Nombre).localeCompare(String(b.Nombre), 'es'); });
  return rows;
}

function getRecipeDetail_(recipeId) {
  const recipe = listRecipes_().find(function (r) { return String(r.RecetaID) === String(recipeId); });
  if (!recipe) throw new Error('Receta no encontrada.');
  const products = indexBy_(listProducts_({}), 'ProductoID');
  const recipes = indexBy_(listRecipes_({}), 'RecetaID');
  const lines = readSheetObjects_('Escandallos')
    .filter(function (line) { return String(line.RecetaID) === String(recipeId); })
    .map(function (line) {
      const item = serializeObject_(line);
      item.Cantidad = toNumber_(line.Cantidad);
      item.BaseImponible = toNumber_(line.BaseImponible);
      item.PVP = toNumber_(line.PVP);
      const source = line.TipoElemento === 'PRODUCTO' ? products[line.ElementoID] : recipes[line.ElementoID];
      item.ElementoActivo = source ? (line.TipoElemento === 'PRODUCTO' ? source.Activo : source.Activa) : false;
      return item;
    });
  lines.sort(function (a, b) { return String(a.NombreElemento).localeCompare(String(b.NombreElemento), 'es'); });
  return { recipe: recipe, lines: lines };
}

function saveRecipe_(session, payload) {
  return withScriptLock_(function () {
    const now = new Date();
    const ref = resolveRecordId_('Recetas', 'RecetaID', payload.RecetaID, 'receta', toBool_(payload.NuevoRegistro));
    const id = ref.id;
    const existing = ref.existing;
    const name = cleanString_(payload.Nombre);
    const type = normalizeCode_(payload.Tipo);
    const portions = toNumber_(payload.Raciones);
    const vatId = cleanString_(payload.IVAID);
    const pricePerPortion = toNumber_(payload.PVPRacion);
    const production = toNumber_(payload.ProduccionGramos);

    if (!name) throw new Error('El nombre de la receta es obligatorio.');
    if (VALID_RECIPE_TYPES.indexOf(type) === -1) throw new Error('Tipo de receta no válido.');
    if (existing && String(existing.Tipo) === 'ELABORACION' && type !== 'ELABORACION') {
      const referenced = readSheetObjects_('Escandallos').some(function (line) {
        return line.TipoElemento === 'ELABORACION' && String(line.ElementoID) === String(id);
      });
      if (referenced) throw new Error('No se puede cambiar el tipo: esta elaboración se utiliza en otro escandallo.');
    }
    if (portions <= 0) throw new Error('Las raciones deben ser mayores que cero.');
    if (production < 0) throw new Error('La producción en gramos no puede ser negativa.');
    if (pricePerPortion < 0) throw new Error('El PVP por ración no puede ser negativo.');
    if (!findByKey_('IVA', 'IVAID', vatId)) throw new Error('Seleccione un tipo de IVA válido.');
    validateRecipeUsage_(id, portions, production);

    const row = {
      RecetaID: id,
      Nombre: name,
      Tipo: type,
      Raciones: portions,
      IVAID: vatId,
      PVPRacion: pricePerPortion,
      ProduccionGramos: production,
      Descripcion: cleanString_(payload.Descripcion),
      Imagen: normalizeImageUrl_(payload.Imagen),
      FechaCreacion: existing ? existing.FechaCreacion : now,
      Activa: payload.Activa === undefined ? true : toBool_(payload.Activa),
      Finalizada: toBool_(payload.Finalizada),
      CosteRacionSinIVA: existing ? toNumber_(existing.CosteRacionSinIVA) : 0,
      CosteRacionConIVA: existing ? toNumber_(existing.CosteRacionConIVA) : 0,
      BaseImponible: existing ? toNumber_(existing.BaseImponible) : 0,
      PVP: existing ? toNumber_(existing.PVP) : 0,
      MargenCoste: existing ? toNumber_(existing.MargenCoste) : 0,
      MargenPorcentaje: existing ? toNumber_(existing.MargenPorcentaje) : 0,
      FechaActualizacion: now
    };
    upsertObject_('Recetas', 'RecetaID', id, row);
    syncEscandalloReference_('ELABORACION', id, name);
    recalculateAllRecipes_();
    audit_(session.user, existing ? 'MODIFICAR' : 'CREAR', 'RECETA', id, name);
    return { ok: true, detail: getRecipeDetail_(id) };
  });
}

// Crea una copia de la receta con todo su escandallo. La copia queda "en curso" (no finalizada).
function duplicateRecipe_(session, payload) {
  return withScriptLock_(function () {
    const sourceId = cleanString_(payload.recipeId || payload.RecetaID);
    const source = findByKey_('Recetas', 'RecetaID', sourceId);
    if (!source) throw new Error('Receta no encontrada.');
    const name = cleanString_(payload.Nombre) || (cleanString_(source.Nombre) + ' (copia)');
    const now = new Date();
    const newId = Utilities.getUuid();
    const copy = {};
    SHEETS.Recetas.forEach(function (header) { if (Object.prototype.hasOwnProperty.call(source, header)) copy[header] = source[header]; });
    copy.RecetaID = newId;
    copy.Nombre = name;
    copy.Finalizada = false;
    copy.FechaCreacion = now;
    copy.FechaActualizacion = now;
    appendObject_('Recetas', copy);

    const lines = readSheetObjects_('Escandallos').filter(function (line) { return String(line.RecetaID) === sourceId; });
    appendObjects_('Escandallos', lines.map(function (line) {
      const item = {};
      SHEETS.Escandallos.forEach(function (header) { if (Object.prototype.hasOwnProperty.call(line, header)) item[header] = line[header]; });
      item.LineaID = Utilities.getUuid();
      item.RecetaID = newId;
      item.FechaCreacion = now;
      item.FechaActualizacion = now;
      return item;
    }));
    recalculateAllRecipes_();
    audit_(session.user, 'DUPLICAR', 'RECETA', newId, name + ' (desde ' + source.Nombre + ')');
    return { ok: true, recipeId: newId, detail: getRecipeDetail_(newId) };
  });
}

function validateRecipeUsage_(recipeId, portions, production) {
  if (!recipeId) return;
  const lines = readSheetObjects_('Escandallos').filter(function (line) {
    return line.TipoElemento === 'ELABORACION' && String(line.ElementoID) === String(recipeId);
  });
  if (lines.some(function (line) { return line.UnidadMedida === 'UNIDADES'; }) && portions <= 0) {
    throw new Error('Esta elaboración se utiliza por unidades/raciones y debe tener raciones mayores que cero.');
  }
  if (lines.some(function (line) { return line.UnidadMedida === 'GRAMOS'; }) && production <= 0) {
    throw new Error('Esta elaboración se utiliza por gramos y debe tener producción en gramos mayor que cero.');
  }
}

function saveRecipeLine_(session, payload) {
  return withScriptLock_(function () {
    const now = new Date();
    const lineId = cleanString_(payload.LineaID) || Utilities.getUuid();
    const existing = findByKey_('Escandallos', 'LineaID', lineId);
    const recipeId = cleanString_(payload.RecetaID);
    const elementType = normalizeCode_(payload.TipoElemento);
    const elementId = cleanString_(payload.ElementoID);
    const unit = normalizeCode_(payload.UnidadMedida);
    const quantity = toNumber_(payload.Cantidad);

    if (!findByKey_('Recetas', 'RecetaID', recipeId)) throw new Error('La receta principal no existe.');
    if (['PRODUCTO', 'ELABORACION'].indexOf(elementType) === -1) throw new Error('Tipo de elemento no válido.');
    if (['UNIDADES', 'GRAMOS'].indexOf(unit) === -1) throw new Error('Unidad de medida no válida.');
    if (quantity <= 0) throw new Error('La cantidad debe ser mayor que cero.');

    let source;
    if (elementType === 'PRODUCTO') {
      source = findByKey_('Productos', 'ProductoID', elementId);
      if (!source) throw new Error('Producto no encontrado.');
      if (unit === 'UNIDADES' && toNumber_(source.UnidadesPack) <= 0) throw new Error('El producto no tiene Unidades Pack válidas.');
      if (unit === 'GRAMOS' && toNumber_(source.PesoGramos) <= 0) throw new Error('El producto no tiene Peso en gramos válido.');
    } else {
      source = findByKey_('Recetas', 'RecetaID', elementId);
      if (!source) throw new Error('Elaboración no encontrada.');
      if (String(recipeId) === String(elementId)) throw new Error('Una receta no puede incluirse a sí misma.');
      if (String(source.Tipo) !== 'ELABORACION') throw new Error('Solo las recetas de tipo ELABORACION pueden usarse como elemento de otra receta.');
      if (unit === 'UNIDADES' && toNumber_(source.Raciones) <= 0) throw new Error('La elaboración no tiene raciones válidas.');
      if (unit === 'GRAMOS' && toNumber_(source.ProduccionGramos) <= 0) throw new Error('La elaboración no tiene producción en gramos válida.');
      if (wouldCreateRecipeCycle_(recipeId, elementId, lineId)) throw new Error('La elaboración produciría una dependencia circular entre recetas.');
    }

    const duplicate = readSheetObjects_('Escandallos').find(function (line) {
      return String(line.LineaID) !== String(lineId) && String(line.RecetaID) === String(recipeId) &&
        String(line.TipoElemento) === elementType && String(line.ElementoID) === String(elementId) &&
        String(line.UnidadMedida) === unit;
    });
    if (duplicate) throw new Error('Ese elemento ya está incluido con la misma unidad de medida. Edite la línea existente.');

    const row = {
      LineaID: lineId,
      RecetaID: recipeId,
      TipoElemento: elementType,
      ElementoID: elementId,
      NombreElemento: source.Nombre,
      UnidadMedida: unit,
      Cantidad: quantity,
      BaseImponible: existing ? toNumber_(existing.BaseImponible) : 0,
      PVP: existing ? toNumber_(existing.PVP) : 0,
      FechaCreacion: existing ? existing.FechaCreacion : now,
      FechaActualizacion: now
    };
    upsertObject_('Escandallos', 'LineaID', lineId, row);
    recalculateAllRecipes_();
    audit_(session.user, existing ? 'MODIFICAR' : 'CREAR', 'ESCANDALLO', lineId, source.Nombre + ' x ' + quantity + ' ' + unit);
    return { ok: true, detail: getRecipeDetail_(recipeId) };
  });
}

function deleteRecipeLine_(session, payload) {
  return withScriptLock_(function () {
    const lineId = cleanString_(payload.lineId || payload.LineaID);
    const line = findByKey_('Escandallos', 'LineaID', lineId);
    if (!line && toBool_(payload.__replay)) return { ok: true, detail: payload.RecetaID ? getRecipeDetail_(payload.RecetaID) : null };
    if (!line) throw new Error('Línea de escandallo no encontrada.');
    deleteRowsWhere_('Escandallos', function (row) { return String(row.LineaID) === String(lineId); });
    recalculateAllRecipes_();
    audit_(session.user, 'BORRAR', 'ESCANDALLO', lineId, line.NombreElemento + ' de ' + line.RecetaID);
    return { ok: true, detail: getRecipeDetail_(line.RecetaID) };
  });
}

function wouldCreateRecipeCycle_(parentRecipeId, childRecipeId, ignoredLineId) {
  const lines = readSheetObjects_('Escandallos').filter(function (line) {
    return line.TipoElemento === 'ELABORACION' && String(line.LineaID) !== String(ignoredLineId || '');
  });
  const graph = {};
  lines.forEach(function (line) {
    if (!graph[line.RecetaID]) graph[line.RecetaID] = [];
    graph[line.RecetaID].push(String(line.ElementoID));
  });
  if (!graph[parentRecipeId]) graph[parentRecipeId] = [];
  graph[parentRecipeId].push(String(childRecipeId));

  const visited = {};
  function reaches(node) {
    if (String(node) === String(parentRecipeId)) return true;
    if (visited[node]) return false;
    visited[node] = true;
    return (graph[node] || []).some(reaches);
  }
  return reaches(String(childRecipeId));
}

function recalculateAllRecipes_() {
  SpreadsheetApp.flush();
  const recipes = readSheetObjects_('Recetas');
  if (!recipes.length) return;
  const products = indexBy_(readSheetObjects_('Productos'), 'ProductoID');
  const vat = indexBy_(readSheetObjects_('IVA'), 'IVAID');
  const recipeMap = indexBy_(recipes, 'RecetaID');
  const lines = readSheetObjects_('Escandallos');
  const linesByRecipe = {};
  lines.forEach(function (line) {
    if (!linesByRecipe[line.RecetaID]) linesByRecipe[line.RecetaID] = [];
    linesByRecipe[line.RecetaID].push(line);
  });

  const memo = {};
  const visiting = {};
  const lineCostMap = {};

  function calculate(recipeId) {
    if (memo[recipeId]) return memo[recipeId];
    if (visiting[recipeId]) throw new Error('Se ha detectado una dependencia circular en los escandallos.');
    const recipe = recipeMap[recipeId];
    if (!recipe) return { costEx: 0, costInc: 0, portions: 0, production: 0 };
    visiting[recipeId] = true;
    let costEx = 0;
    let costInc = 0;

    (linesByRecipe[recipeId] || []).forEach(function (line) {
      const quantity = toNumber_(line.Cantidad);
      let lineEx = 0;
      let lineInc = 0;
      if (line.TipoElemento === 'PRODUCTO') {
        const product = products[line.ElementoID];
        if (!product) throw new Error('El escandallo de ' + recipe.Nombre + ' contiene un producto que ya no existe.');
        const base = toNumber_(product.BaseImponible);
        const taxFactor = 1 + toNumber_((vat[product.IVAID] || {}).Porcentaje) / 100;
        if (line.UnidadMedida === 'GRAMOS') {
          const weight = toNumber_(product.PesoGramos);
          if (weight <= 0) throw new Error('El producto ' + product.Nombre + ' necesita un peso mayor que cero para usarse por gramos.');
          lineEx = base / weight * quantity;
        } else {
          const units = toNumber_(product.UnidadesPack);
          if (units <= 0) throw new Error('El producto ' + product.Nombre + ' necesita Unidades Pack mayor que cero.');
          lineEx = base / units * quantity;
        }
        lineInc = lineEx * taxFactor;
      } else if (line.TipoElemento === 'ELABORACION') {
        const child = calculate(String(line.ElementoID));

        // Las elaboraciones se incorporan a otra receta por su COSTE (sin y con IVA),
        // prorrateado por gramos de producción o por raciones. Su PVP no interviene.
        if (line.UnidadMedida === 'GRAMOS') {
          if (child.production <= 0) throw new Error('La elaboración ' + line.NombreElemento + ' necesita producción en gramos mayor que cero.');
          lineEx = child.costEx / child.production * quantity;
          lineInc = child.costInc / child.production * quantity;
        } else {
          if (child.portions <= 0) throw new Error('La elaboración ' + line.NombreElemento + ' necesita raciones mayores que cero.');
          lineEx = child.costEx / child.portions * quantity;
          lineInc = child.costInc / child.portions * quantity;
        }
      }
      lineEx = roundMoney_(lineEx, 6);
      lineInc = roundMoney_(lineInc, 6);
      lineCostMap[line.LineaID] = { ex: lineEx, inc: lineInc };
      costEx += lineEx;
      costInc += lineInc;
    });

    const portions = toNumber_(recipe.Raciones);
    const production = toNumber_(recipe.ProduccionGramos);
    const storedPricePerPortion = toNumber_(recipe.PVPRacion);
    const hasInformedPvp = storedPricePerPortion > 0;
    const outputVatFactor = 1 + toNumber_((vat[recipe.IVAID] || {}).Porcentaje) / 100;
    costEx = roundMoney_(costEx, 4);
    costInc = roundMoney_(costInc, 4);

    let pvp;
    let saleBase;
    if (hasInformedPvp) {
      // Con PVP informado: total por raciones y base imponible retirando IVA.
      pvp = roundMoney_(storedPricePerPortion * portions, 4);
      saleBase = outputVatFactor > 0 ? roundMoney_(pvp / outputVatFactor, 4) : pvp;
    } else {
      // Sin PVP informado: la venta se iguala al coste del escandallo.
      saleBase = costEx;
      pvp = costInc;
    }

    const margin = roundMoney_(saleBase - costEx, 4);
    const marginPct = saleBase ? roundMoney_(margin / saleBase * 100, 2) : 0;

    const result = {
      costEx: costEx,
      costInc: costInc,
      portions: portions,
      production: production,
      costPortionEx: portions > 0 ? roundMoney_(costEx / portions, 4) : 0,
      costPortionInc: portions > 0 ? roundMoney_(costInc / portions, 4) : 0,
      saleBase: saleBase,
      pvp: pvp,
      margin: margin,
      marginPct: marginPct
    };
    delete visiting[recipeId];
    memo[recipeId] = result;
    return result;
  }

  recipes.forEach(function (recipe) { calculate(String(recipe.RecetaID)); });
  updateRecipeCalculationRows_(memo);
  updateRecipeLineCostRows_(lineCostMap);
}

function updateRecipeCalculationRows_(memo) {
  const sheet = getSheet_('Recetas');
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const idx = {};
  headers.forEach(function (h, i) { idx[h] = i; });
  let changed = false;
  for (let row = 1; row < values.length; row++) {
    const result = memo[String(values[row][idx.RecetaID])];
    if (!result) continue;
    const next = [
      ['CosteRacionSinIVA', result.costPortionEx], ['CosteRacionConIVA', result.costPortionInc],
      ['BaseImponible', result.saleBase], ['PVP', result.pvp],
      ['MargenCoste', result.margin], ['MargenPorcentaje', result.marginPct]
    ];
    let rowChanged = false;
    next.forEach(function (pair) {
      if (toNumber_(values[row][idx[pair[0]]]) !== pair[1] || values[row][idx[pair[0]]] === '') { values[row][idx[pair[0]]] = pair[1]; rowChanged = true; }
    });
    if (rowChanged) { values[row][idx.FechaActualizacion] = new Date(); changed = true; }
  }
  if (changed) { sheet.getRange(1, 1, values.length, values[0].length).setValues(values); invalidateReadCache_('Recetas'); }
}

function updateRecipeLineCostRows_(costMap) {
  const sheet = getSheet_('Escandallos');
  if (sheet.getLastRow() <= 1) return;
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const idxId = headers.indexOf('LineaID');
  const idxEx = headers.indexOf('BaseImponible');
  const idxInc = headers.indexOf('PVP');
  const idxUpdated = headers.indexOf('FechaActualizacion');
  let changed = false;
  for (let row = 1; row < values.length; row++) {
    const cost = costMap[String(values[row][idxId])];
    if (!cost) continue;
    if (toNumber_(values[row][idxEx]) === cost.ex && toNumber_(values[row][idxInc]) === cost.inc && values[row][idxEx] !== '') continue;
    values[row][idxEx] = cost.ex;
    values[row][idxInc] = cost.inc;
    values[row][idxUpdated] = new Date();
    changed = true;
  }
  if (changed) { sheet.getRange(1, 1, values.length, values[0].length).setValues(values); invalidateReadCache_('Escandallos'); }
}

/* ========================================================================== */
/* PEDIDOS                                                                     */
/* ========================================================================== */

function listOrders_(options) {
  options = options || {};
  const supplierMap = indexBy_(readSheetObjects_('Proveedores'), 'ProveedorID');
  let rows = readSheetObjects_('Pedidos').map(function (row) {
    const item = serializeObject_(row);
    item.NombreProveedor = (supplierMap[row.ProveedorID] || {}).Nombre || '';
    delete item.TokenProveedor;
    item.ConfirmadoProveedor = !!toDate_(row.FechaConfirmacionProveedor);
    item.BaseImponibleEnviado = toNumber_(row.BaseImponibleEnviado);
    item.TotalEnviado = toNumber_(row.TotalEnviado);
    item.BaseImponibleRecibido = toNumber_(row.BaseImponibleRecibido);
    item.TotalRecibido = toNumber_(row.TotalRecibido);
    return item;
  });
  if (options.state) rows = rows.filter(function (o) { return o.Estado === options.state; });
  if (options.supplierId) rows = rows.filter(function (o) { return String(o.ProveedorID) === String(options.supplierId); });
  rows.sort(function (a, b) { return String(b.FechaCreacion).localeCompare(String(a.FechaCreacion)); });
  const limit = Math.max(0, Math.floor(toNumber_(options.limit || 0)));
  return limit ? rows.slice(0, limit) : rows;
}

function getOrderDetail_(orderId) {
  const order = listOrders_().find(function (o) { return String(o.PedidoID) === String(orderId); });
  if (!order) throw new Error('Pedido no encontrado.');
  const lines = readSheetObjects_('PedidoLineas')
    .filter(function (line) { return String(line.PedidoID) === String(orderId); })
    .map(function (line) {
      const item = serializeObject_(line);
      ['CantidadPedida', 'CantidadRecibida', 'PrecioBaseUnitario', 'PorcentajeIVA', 'BaseEnviada', 'TotalEnviado', 'BaseRecibida', 'TotalRecibido'].forEach(function (field) {
        item[field] = toNumber_(line[field]);
      });
      item.Activo = toBool_(line.Activo);
      return item;
    });
  lines.sort(function (a, b) { return String(a.NombreProducto).localeCompare(String(b.NombreProducto), 'es'); });
  return { order: order, lines: lines };
}

function saveOrder_(session, payload) {
  return withScriptLock_(function () {
    const now = new Date();
    const id = cleanString_(payload.PedidoID) || Utilities.getUuid();
    const existing = findByKey_('Pedidos', 'PedidoID', id);
    if (existing && existing.Estado !== ORDER_STATES.DRAFT) {
      throw new Error('Solo se pueden modificar pedidos sin enviar.');
    }
    const supplierId = cleanString_(payload.ProveedorID);
    if (existing && String(existing.ProveedorID) !== supplierId) {
      throw new Error('El proveedor de un pedido no se puede cambiar. Cree un pedido nuevo para otro proveedor.');
    }
    const supplier = findByKey_('Proveedores', 'ProveedorID', supplierId);
    if (!supplier || !toBool_(supplier.Activo)) throw new Error('Seleccione un proveedor activo.');
    const inputLines = Array.isArray(payload.lines) ? payload.lines : [];
    if (!inputLines.length) throw new Error('Añada al menos un producto al pedido.');

    const productMap = indexBy_(readSheetObjects_('Productos'), 'ProductoID');
    const vatMap = indexBy_(readSheetObjects_('IVA'), 'IVAID');
    const normalizedLines = inputLines.map(function (line) {
      const productId = cleanString_(line.ProductoID || line.productId);
      const product = productMap[productId];
      const quantity = toNumber_(line.CantidadPedida !== undefined ? line.CantidadPedida : line.quantity);
      if (!product || !toBool_(product.Activo)) throw new Error('Producto no válido o inactivo.');
      if (String(product.ProveedorID) !== supplierId) throw new Error('El producto ' + product.Nombre + ' no pertenece al proveedor seleccionado.');
      if (quantity <= 0) throw new Error('La cantidad de ' + product.Nombre + ' debe ser mayor que cero.');
      const baseUnit = toNumber_(product.BaseImponible);
      const vatPct = toNumber_((vatMap[product.IVAID] || {}).Porcentaje);
      const baseSent = roundMoney_(baseUnit * quantity, 4);
      const totalSent = roundMoney_(baseSent * (1 + vatPct / 100), 4);
      return {
        product: product,
        quantity: quantity,
        baseUnit: baseUnit,
        vatPct: vatPct,
        baseSent: baseSent,
        totalSent: totalSent
      };
    });

    const duplicateCodes = {};
    normalizedLines.forEach(function (line) {
      const code = line.product.ProductoID;
      if (duplicateCodes[code]) throw new Error('El producto ' + line.product.Nombre + ' está repetido en el pedido.');
      duplicateCodes[code] = true;
    });

    const number = existing ? existing.NumeroPedido : generateOrderNumber_(supplier);
    const totalBase = roundMoney_(normalizedLines.reduce(function (sum, line) { return sum + line.baseSent; }, 0), 4);
    const totalInc = roundMoney_(normalizedLines.reduce(function (sum, line) { return sum + line.totalSent; }, 0), 4);
    const row = {
      PedidoID: id,
      NumeroPedido: number,
      ProveedorID: supplierId,
      Estado: ORDER_STATES.DRAFT,
      FechaCreacion: existing ? existing.FechaCreacion : now,
      FechaEnvio: existing ? existing.FechaEnvio : '',
      FechaRecepcion: existing ? existing.FechaRecepcion : '',
      CanalEnvio: existing ? existing.CanalEnvio : '',
      Destinatario: existing ? existing.Destinatario : '',
      Observaciones: cleanString_(payload.Observaciones),
      BaseImponibleEnviado: totalBase,
      TotalEnviado: totalInc,
      BaseImponibleRecibido: existing ? toNumber_(existing.BaseImponibleRecibido) : 0,
      TotalRecibido: existing ? toNumber_(existing.TotalRecibido) : 0,
      CreadoPor: existing ? existing.CreadoPor : session.user.Usuario,
      FechaActualizacion: now
    };
    upsertObject_('Pedidos', 'PedidoID', id, row);
    deleteRowsWhere_('PedidoLineas', function (line) { return String(line.PedidoID) === String(id); });
    appendObjects_('PedidoLineas', normalizedLines.map(function (line) {
      return {
        LineaPedidoID: Utilities.getUuid(),
        PedidoID: id,
        ProductoID: line.product.ProductoID,
        NombreProducto: line.product.Nombre,
        CantidadPedida: line.quantity,
        CantidadRecibida: 0,
        PrecioBaseUnitario: line.baseUnit,
        PorcentajeIVA: line.vatPct,
        BaseEnviada: line.baseSent,
        TotalEnviado: line.totalSent,
        BaseRecibida: 0,
        TotalRecibido: 0,
        Activo: true,
        FechaCreacion: now,
        FechaActualizacion: now
      };
    }));
    audit_(session.user, existing ? 'MODIFICAR' : 'CREAR', 'PEDIDO', id, number + ' / ' + supplier.Nombre);
    return { ok: true, detail: getOrderDetail_(id) };
  });
}

function generateOrderNumber_(supplier) {
  // Nombre del proveedor sin acentos ni símbolos, para que el número siga siendo legible.
  const slug = String((supplier && supplier.Nombre) || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/\s+/g, '_').replace(/[^A-Z0-9_]/g, '').substring(0, 20) || 'PROVEEDOR';
  const base = Utilities.formatDate(new Date(), APP.TIMEZONE, 'yyyyMMddHHmmss') + '_' + slug;
  const existing = new Set(readSheetObjects_('Pedidos').map(function (o) { return String(o.NumeroPedido); }));
  if (!existing.has(base)) return base;
  let suffix = 2;
  while (existing.has(base + '_' + suffix)) suffix++;
  return base + '_' + suffix;
}

function refreshDraftOrderPricing_(orderId) {
  const order = findByKey_('Pedidos', 'PedidoID', orderId);
  if (!order || order.Estado !== ORDER_STATES.DRAFT) throw new Error('El pedido sin enviar no está disponible.');

  const products = indexBy_(readSheetObjects_('Productos'), 'ProductoID');
  const vat = indexBy_(readSheetObjects_('IVA'), 'IVAID');
  const sheet = getSheet_('PedidoLineas');
  if (sheet.getLastRow() <= 1) throw new Error('El pedido no tiene líneas.');
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const idx = {};
  headers.forEach(function (header, index) { idx[header] = index; });

  let found = 0;
  let totalBase = 0;
  let totalWithVat = 0;
  for (let row = 1; row < values.length; row++) {
    if (String(values[row][idx.PedidoID]) !== String(orderId)) continue;
    const productId = cleanString_(values[row][idx.ProductoID]);
    const product = products[productId];
    if (!product || !toBool_(product.Activo)) {
      throw new Error('El producto ' + (values[row][idx.NombreProducto] || 'del pedido') + ' ya no existe o está inactivo. Edite el pedido antes de confirmarlo.');
    }
    if (String(product.ProveedorID) !== String(order.ProveedorID)) {
      throw new Error('El producto ' + product.Nombre + ' ya no pertenece al proveedor del pedido. Edite el borrador.');
    }
    const vatRow = vat[product.IVAID];
    if (!vatRow) throw new Error('El producto ' + product.Nombre + ' no tiene un IVA válido.');
    const quantity = toNumber_(values[row][idx.CantidadPedida]);
    if (quantity <= 0) throw new Error('La cantidad de ' + product.Nombre + ' debe ser mayor que cero.');

    const baseUnit = toNumber_(product.BaseImponible);
    const vatPct = toNumber_(vatRow.Porcentaje);
    const baseSent = roundMoney_(baseUnit * quantity, 4);
    const totalSent = roundMoney_(baseSent * (1 + vatPct / 100), 4);
    values[row][idx.NombreProducto] = product.Nombre;
    values[row][idx.PrecioBaseUnitario] = baseUnit;
    values[row][idx.PorcentajeIVA] = vatPct;
    values[row][idx.BaseEnviada] = baseSent;
    values[row][idx.TotalEnviado] = totalSent;
    values[row][idx.Activo] = true;
    values[row][idx.FechaActualizacion] = new Date();
    totalBase += baseSent;
    totalWithVat += totalSent;
    found++;
  }
  if (!found) throw new Error('El pedido no tiene líneas.');

  sheet.getRange(1, 1, values.length, values[0].length).setValues(values); invalidateReadCache_(sheet.getName());
  upsertObject_('Pedidos', 'PedidoID', orderId, {
    BaseImponibleEnviado: roundMoney_(totalBase, 4),
    TotalEnviado: roundMoney_(totalWithVat, 4),
    FechaActualizacion: new Date()
  });
  SpreadsheetApp.flush();
}

function confirmOrder_(session, payload) {
  return withScriptLock_(function () {
    const orderId = cleanString_(payload.orderId || payload.PedidoID);
    const order = findByKey_('Pedidos', 'PedidoID', orderId);
    if (!order) throw new Error('Pedido no encontrado.');
    if (order.Estado !== ORDER_STATES.DRAFT) throw new Error('Solo se pueden confirmar pedidos sin enviar.');
    // Los precios de un borrador no quedan bloqueados hasta su confirmación.
    // Se actualizan con los maestros vigentes para evitar enviar importes obsoletos.
    refreshDraftOrderPricing_(orderId);
    const detail = getOrderDetail_(orderId);
    if (!detail.lines.length) throw new Error('El pedido no tiene líneas.');

    const channel = normalizeCode_(payload.channel || payload.CanalEnvio || 'EMAIL');
    if (['EMAIL', 'WHATSAPP'].indexOf(channel) === -1) throw new Error('Canal de envío no válido.');
    const supplier = findByKey_('Proveedores', 'ProveedorID', order.ProveedorID);
    if (!supplier) throw new Error('Proveedor no encontrado.');
    let recipient = cleanString_(payload.recipient || payload.Destinatario);
    const message = buildOrderMessage_(detail, supplier, supplierConfirmUrl_(ensureSupplierToken_(order)));
    let whatsappUrl = '';
    const chooseInWhatsapp = channel === 'WHATSAPP' && toBool_(payload.whatsappChoose);

    if (chooseInWhatsapp) {
      // Sin número: WhatsApp abre su lista de contactos para elegir a quién enviarlo.
      recipient = 'Elegido en WhatsApp';
      whatsappUrl = 'https://wa.me/?text=' + encodeURIComponent(message.text);
    } else if (channel === 'EMAIL') {
      recipient = recipient || cleanString_(supplier.Email);
      if (!isValidEmail_(recipient)) throw new Error('El proveedor no tiene un correo válido.');
      MailApp.sendEmail({
        to: recipient,
        subject: 'Pedido ' + order.NumeroPedido + ' - ' + (getConfigMap_().NOMBRE_NEGOCIO || APP.NAME),
        body: message.text,
        htmlBody: message.html,
        name: getConfigMap_().NOMBRE_NEGOCIO || APP.NAME
      });
    } else {
      recipient = recipient || cleanString_(supplier.Telefono);
      const phone = normalizePhone_(recipient);
      if (!phone) throw new Error('El proveedor no tiene un teléfono válido para WhatsApp.');
      whatsappUrl = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message.text);
    }

    upsertObject_('Pedidos', 'PedidoID', orderId, {
      Estado: ORDER_STATES.SENT,
      FechaEnvio: new Date(),
      CanalEnvio: channel,
      Destinatario: recipient,
      FechaActualizacion: new Date()
    });
    audit_(session.user, 'CONFIRMAR_ENVIAR', 'PEDIDO', orderId, order.NumeroPedido + ' por ' + channel);
    return { ok: true, detail: getOrderDetail_(orderId), whatsappUrl: whatsappUrl, message: channel === 'EMAIL' ? 'Pedido enviado por correo.' : 'Pedido preparado para abrir en WhatsApp.' };
  });
}


function resendOrder_(session, payload) {
  return withScriptLock_(function () {
    const orderId = cleanString_(payload.orderId || payload.PedidoID);
    const order = findByKey_('Pedidos', 'PedidoID', orderId);
    if (!order) throw new Error('Pedido no encontrado.');
    if ([ORDER_STATES.SENT, ORDER_STATES.RECEIVED].indexOf(order.Estado) === -1) {
      throw new Error('Solo se pueden reenviar pedidos enviados o recibidos.');
    }

    const channel = normalizeCode_(payload.channel || payload.CanalEnvio);
    if (['EMAIL', 'WHATSAPP'].indexOf(channel) === -1) throw new Error('Canal de reenvío no válido.');

    const supplier = findByKey_('Proveedores', 'ProveedorID', order.ProveedorID);
    if (!supplier) throw new Error('Proveedor no encontrado.');
    const detail = getOrderDetail_(orderId);
    if (!detail.lines.length) throw new Error('El pedido no tiene líneas.');

    const originalChannel = normalizeCode_(order.CanalEnvio);
    let recipient = cleanString_(payload.recipient || payload.Destinatario);
    if (!recipient && originalChannel === channel) recipient = cleanString_(order.Destinatario);
    if (!recipient) recipient = channel === 'EMAIL' ? cleanString_(supplier.Email) : cleanString_(supplier.Telefono);

    const message = buildOrderMessage_(detail, supplier, supplierConfirmUrl_(ensureSupplierToken_(order)));
    let whatsappUrl = '';
    const chooseInWhatsapp = channel === 'WHATSAPP' && toBool_(payload.whatsappChoose);

    if (chooseInWhatsapp) {
      recipient = 'elegido en WhatsApp';
      whatsappUrl = 'https://wa.me/?text=' + encodeURIComponent(message.text);
    } else if (channel === 'EMAIL') {
      if (!isValidEmail_(recipient)) throw new Error('Indique un correo electrónico válido para reenviar el pedido.');
      MailApp.sendEmail({
        to: recipient,
        subject: 'Reenvío pedido ' + order.NumeroPedido + ' - ' + (getConfigMap_().NOMBRE_NEGOCIO || APP.NAME),
        body: message.text,
        htmlBody: message.html,
        name: getConfigMap_().NOMBRE_NEGOCIO || APP.NAME
      });
    } else {
      const phone = normalizePhone_(recipient);
      if (!phone) throw new Error('Indique un teléfono válido para reenviar el pedido por WhatsApp.');
      recipient = phone;
      whatsappUrl = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message.text);
    }

    // El reenvío no crea otro pedido, no recalcula precios y no cambia el estado
    // ni las fechas originales. Queda registrado únicamente en Auditoría.
    audit_(session.user, 'REENVIAR', 'PEDIDO', orderId, order.NumeroPedido + ' por ' + channel + ' a ' + recipient);
    return {
      ok: true,
      whatsappUrl: whatsappUrl,
      recipient: recipient,
      message: channel === 'EMAIL'
        ? 'Pedido reenviado por correo electrónico.'
        : 'Pedido preparado de nuevo para abrirlo en WhatsApp.'
    };
  });
}
function cancelOrder_(session, payload) {
  return withScriptLock_(function () {
    const orderId = cleanString_(payload.orderId || payload.PedidoID);
    const order = findByKey_('Pedidos', 'PedidoID', orderId);
    if (!order) throw new Error('Pedido no encontrado.');
    if ([ORDER_STATES.CANCELLED, ORDER_STATES.RECEIVED].indexOf(order.Estado) !== -1) {
      throw new Error('Este pedido ya no se puede cancelar.');
    }
    upsertObject_('Pedidos', 'PedidoID', orderId, {
      Estado: ORDER_STATES.CANCELLED,
      FechaActualizacion: new Date()
    });
    audit_(session.user, 'CANCELAR', 'PEDIDO', orderId, order.NumeroPedido);
    return { ok: true, detail: getOrderDetail_(orderId) };
  });
}

// Borra un pedido y sus líneas. Solo se pueden borrar los pedidos sin enviar y los cancelados:
// los enviados y recibidos son histórico (se pueden cancelar, no borrar).
function deleteOrder_(session, payload) {
  return withScriptLock_(function () {
    const orderId = cleanString_(payload.orderId || payload.PedidoID);
    const order = findByKey_('Pedidos', 'PedidoID', orderId);
    if (!order) throw new Error('Pedido no encontrado.');
    if ([ORDER_STATES.DRAFT, ORDER_STATES.CANCELLED].indexOf(order.Estado) === -1) {
      throw new Error('Solo se pueden borrar pedidos sin enviar o cancelados. Los pedidos enviados o recibidos se conservan como histórico.');
    }
    deleteRowsWhere_('PedidoLineas', function (line) { return String(line.PedidoID) === String(orderId); });
    deleteRowsWhere_('Pedidos', function (row) { return String(row.PedidoID) === String(orderId); });
    audit_(session.user, 'BORRAR', 'PEDIDO', orderId, order.NumeroPedido);
    return { ok: true };
  });
}

function receiveOrder_(session, payload) {
  return withScriptLock_(function () {
    const orderId = cleanString_(payload.orderId || payload.PedidoID);
    const order = findByKey_('Pedidos', 'PedidoID', orderId);
    if (!order) throw new Error('Pedido no encontrado.');
    if (order.Estado === ORDER_STATES.RECEIVED && toBool_(payload.__replay)) return { ok: true, detail: getOrderDetail_(orderId) };
    if (order.Estado !== ORDER_STATES.SENT) throw new Error('Solo se pueden recibir pedidos enviados.');
    const receivedMap = {};
    (Array.isArray(payload.lines) ? payload.lines : []).forEach(function (line) {
      receivedMap[String(line.LineaPedidoID || line.lineId)] = toNumber_(line.CantidadRecibida !== undefined ? line.CantidadRecibida : line.quantity);
    });

    const sheet = getSheet_('PedidoLineas');
    const values = sheet.getDataRange().getValues();
    const headers = values[0];
    const idx = {};
    headers.forEach(function (h, i) { idx[h] = i; });
    let baseReceived = 0;
    let totalReceived = 0;
    let found = 0;
    for (let row = 1; row < values.length; row++) {
      if (String(values[row][idx.PedidoID]) !== String(orderId)) continue;
      const lineId = String(values[row][idx.LineaPedidoID]);
      const quantity = Object.prototype.hasOwnProperty.call(receivedMap, lineId)
        ? toNumber_(receivedMap[lineId])
        : toNumber_(values[row][idx.CantidadPedida]);
      if (quantity < 0) throw new Error('Las cantidades recibidas no pueden ser negativas.');
      const base = roundMoney_(toNumber_(values[row][idx.PrecioBaseUnitario]) * quantity, 4);
      const total = roundMoney_(base * (1 + toNumber_(values[row][idx.PorcentajeIVA]) / 100), 4);
      values[row][idx.CantidadRecibida] = quantity;
      values[row][idx.BaseRecibida] = base;
      values[row][idx.TotalRecibido] = total;
      values[row][idx.Activo] = quantity > 0;
      values[row][idx.FechaActualizacion] = new Date();
      baseReceived += base;
      totalReceived += total;
      found++;
    }
    if (!found) throw new Error('El pedido no tiene líneas.');
    sheet.getRange(1, 1, values.length, values[0].length).setValues(values); invalidateReadCache_(sheet.getName());

    upsertObject_('Pedidos', 'PedidoID', orderId, {
      Estado: ORDER_STATES.RECEIVED,
      FechaRecepcion: payload.receivedAt ? toDate_(payload.receivedAt) : new Date(),
      BaseImponibleRecibido: roundMoney_(baseReceived, 4),
      TotalRecibido: roundMoney_(totalReceived, 4),
      FechaActualizacion: new Date()
    });
    audit_(session.user, 'RECIBIR', 'PEDIDO', orderId, order.NumeroPedido);
    return { ok: true, detail: getOrderDetail_(orderId) };
  });
}

/* ========================================================================== */
/* DATOS PARA TRABAJAR SIN CONEXION                                            */
/* ========================================================================== */

// Todo lo que el dispositivo necesita guardar para seguir trabajando sin red,
// en una sola llamada y limitado a lo que el usuario puede ver.
function getOfflineSnapshot_(session) {
  const isAdmin = String(session.user.Rol) === 'admin';
  const can = function (codes) {
    return isAdmin || codes.some(function (code) {
      return session.permissions.some(function (p) { return p.module === code && p.view; });
    });
  };
  const snapshot = { generatedAt: serializeValue_(new Date()), version: APP.VERSION };
  if (can(['PROVEEDORES', 'PRODUCTOS', 'PEDIDOS'])) snapshot.suppliers = listSuppliers_();
  if (can(['PRODUCTOS', 'RECETAS', 'PEDIDOS'])) snapshot.products = listProducts_({});
  if (can(['IVA', 'PRODUCTOS', 'RECETAS'])) snapshot.vat = listVat_();
  if (can(['RECETAS'])) {
    const recipes = listRecipes_({});
    snapshot.recipes = recipes;
    const products = indexBy_(snapshot.products || listProducts_({}), 'ProductoID');
    const recipeMap = indexBy_(recipes, 'RecetaID');
    const linesByRecipe = {};
    readSheetObjects_('Escandallos').forEach(function (line) {
      const item = serializeObject_(line);
      item.Cantidad = toNumber_(line.Cantidad);
      item.BaseImponible = toNumber_(line.BaseImponible);
      item.PVP = toNumber_(line.PVP);
      const source = line.TipoElemento === 'PRODUCTO' ? products[line.ElementoID] : recipeMap[line.ElementoID];
      item.ElementoActivo = source ? (line.TipoElemento === 'PRODUCTO' ? source.Activo : source.Activa) : false;
      (linesByRecipe[line.RecetaID] = linesByRecipe[line.RecetaID] || []).push(item);
    });
    snapshot.recipeDetails = {};
    recipes.forEach(function (recipe) {
      const lines = (linesByRecipe[recipe.RecetaID] || []).sort(function (a, b) { return String(a.NombreElemento).localeCompare(String(b.NombreElemento), 'es'); });
      snapshot.recipeDetails[recipe.RecetaID] = { recipe: recipe, lines: lines };
    });
  }
  if (can(['PEDIDOS'])) {
    const orders = listOrders_({});
    snapshot.orders = orders;
    const open = {};
    orders.forEach(function (o) { if (o.Estado === ORDER_STATES.DRAFT || o.Estado === ORDER_STATES.SENT) open[o.PedidoID] = o; });
    const linesByOrder = {};
    readSheetObjects_('PedidoLineas').forEach(function (line) {
      if (!open[line.PedidoID]) return;
      const item = serializeObject_(line);
      ['CantidadPedida', 'CantidadRecibida', 'PrecioBaseUnitario', 'PorcentajeIVA', 'BaseEnviada', 'TotalEnviado', 'BaseRecibida', 'TotalRecibido'].forEach(function (field) { item[field] = toNumber_(line[field]); });
      item.Activo = toBool_(line.Activo);
      (linesByOrder[line.PedidoID] = linesByOrder[line.PedidoID] || []).push(item);
    });
    snapshot.orderDetails = {};
    Object.keys(open).forEach(function (id) {
      const lines = (linesByOrder[id] || []).sort(function (a, b) { return String(a.NombreProducto).localeCompare(String(b.NombreProducto), 'es'); });
      snapshot.orderDetails[id] = { order: open[id], lines: lines };
    });
  }
  return snapshot;
}

/* ========================================================================== */
/* BORRADO DE ELEMENTOS QUE NO SE HAN UTILIZADO                                */
/* ========================================================================== */

// Índice de qué se usa dónde (las lecturas van a la caché de la petición).
function buildUsage_() {
  const count = function () { return {}; };
  const add = function (map, key) { key = String(key || ''); if (key) map[key] = (map[key] || 0) + 1; };
  const u = {
    productsBySupplier: count(), ordersBySupplier: count(), productsByVat: count(), recipesByVat: count(),
    recipeLinesByProduct: count(), orderLinesByProduct: count(), recipeLinesByElab: count(), ordersByUser: count(), activeAdmins: 0
  };
  readSheetObjects_('Productos').forEach(function (p) { add(u.productsBySupplier, p.ProveedorID); add(u.productsByVat, p.IVAID); });
  readSheetObjects_('Recetas').forEach(function (r) { add(u.recipesByVat, r.IVAID); });
  readSheetObjects_('Pedidos').forEach(function (o) { add(u.ordersBySupplier, o.ProveedorID); add(u.ordersByUser, cleanString_(o.CreadoPor).toLowerCase()); });
  readSheetObjects_('PedidoLineas').forEach(function (l) { add(u.orderLinesByProduct, l.ProductoID); });
  readSheetObjects_('Escandallos').forEach(function (l) {
    if (l.TipoElemento === 'PRODUCTO') add(u.recipeLinesByProduct, l.ElementoID);
    if (l.TipoElemento === 'ELABORACION') add(u.recipeLinesByElab, l.ElementoID);
  });
  u.users = indexBy_(readSheetObjects_('Usuarios'), 'UsuarioID');
  Object.keys(u.users).forEach(function (id) { if (toBool_(u.users[id].Activo) && String(u.users[id].Rol) === 'admin') u.activeAdmins++; });
  return u;
}

// Devuelve el motivo por el que no se puede borrar ('' si se puede).
function usageReason_(kind, id, u) {
  id = String(id || '');
  const n = function (map) { return map[id] || 0; };
  if (kind === 'PROVEEDOR') {
    if (n(u.productsBySupplier)) return 'Tiene ' + n(u.productsBySupplier) + ' producto(s)';
    if (n(u.ordersBySupplier)) return 'Tiene pedidos';
  } else if (kind === 'IVA') {
    if (n(u.productsByVat)) return 'Lo usan ' + n(u.productsByVat) + ' producto(s)';
    if (n(u.recipesByVat)) return 'Lo usan ' + n(u.recipesByVat) + ' receta(s)';
  } else if (kind === 'PRODUCTO') {
    if (n(u.recipeLinesByProduct)) return 'Se usa en escandallos';
    if (n(u.orderLinesByProduct)) return 'Está en pedidos';
  } else if (kind === 'RECETA') {
    if (n(u.recipeLinesByElab)) return 'Se usa como elaboración en otras recetas';
  } else if (kind === 'USUARIO') {
    const user = u.users[id];
    if (!user) return '';
    if (u.ordersByUser[cleanString_(user.Usuario).toLowerCase()]) return 'Ha creado pedidos';
    if (toBool_(user.Activo) && String(user.Rol) === 'admin' && u.activeAdmins <= 1) return 'Es el único administrador activo';
  }
  return '';
}

function deleteRecord_(session, kind, id) {
  const config = {
    USUARIO: { sheet: 'Usuarios', key: 'UsuarioID', name: 'Usuario' },
    PROVEEDOR: { sheet: 'Proveedores', key: 'ProveedorID', name: 'Nombre' },
    IVA: { sheet: 'IVA', key: 'IVAID', name: 'Abreviado' },
    PRODUCTO: { sheet: 'Productos', key: 'ProductoID', name: 'Nombre' },
    RECETA: { sheet: 'Recetas', key: 'RecetaID', name: 'Nombre' }
  }[kind];
  return withScriptLock_(function () {
    id = cleanString_(id);
    const record = findByKey_(config.sheet, config.key, id);
    if (!record) throw new Error('El elemento ya no existe.');
    if (kind === 'USUARIO' && String(session.user.UsuarioID) === id) throw new Error('No puede borrar su propio usuario.');
    const reason = usageReason_(kind, id, buildUsage_());
    if (reason) throw new Error('No se puede borrar: ' + reason.charAt(0).toLowerCase() + reason.slice(1) + '. Puede desactivarlo en su lugar.');
    if (kind === 'RECETA') deleteRowsWhere_('Escandallos', function (l) { return String(l.RecetaID) === id; });
    if (kind === 'USUARIO') {
      deactivateUserSessions_(id, '');
      deleteRowsWhere_('Permisos', function (p) { return String(p.UsuarioID) === id; });
      deleteRowsWhere_('Sesiones', function (x) { return String(x.UsuarioID) === id; });
      clearAuthCache_(id);
    }
    deleteRowsWhere_(config.sheet, function (row) { return String(row[config.key]) === id; });
    audit_(session.user, 'BORRAR', kind, id, String(record[config.name] || ''));
    return { ok: true };
  });
}

/* ========================================================================== */
/* CONFIRMACION DEL PROVEEDOR (enlace público)                                 */
/* ========================================================================== */

function detectedAppUrl_() {
  try { return ScriptApp.getService().getUrl() || ''; } catch (ignore) { return ''; }
}

function publicAppUrl_() {
  return cleanString_(getConfigMap_().URL_PUBLICA) || detectedAppUrl_();
}

// Cada pedido tiene un código secreto propio; el enlace no revela el identificador interno.
function ensureSupplierToken_(order) {
  const existing = cleanString_(order.TokenProveedor);
  if (existing) return existing;
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  upsertObject_('Pedidos', 'PedidoID', order.PedidoID, { TokenProveedor: token });
  order.TokenProveedor = token;
  return token;
}

function supplierConfirmUrl_(token) {
  const base = publicAppUrl_();
  if (!base || !token) return '';
  return base + (base.indexOf('?') === -1 ? '?' : '&') + 'pedido=' + encodeURIComponent(token);
}

function findOrderBySupplierToken_(token) {
  token = cleanString_(token);
  if (!/^[a-f0-9]{40,80}$/i.test(token)) return null;
  return readSheetObjects_('Pedidos').find(function (o) { return cleanString_(o.TokenProveedor) === token; }) || null;
}

/** Llamada desde la página pública del proveedor (sin inicio de sesión; solo con el código del enlace). */
function confirmarPedidoProveedor(token, name, comment) {
  ensureSetup_();
  return withScriptLock_(function () {
    const order = findOrderBySupplierToken_(token);
    if (!order) throw new Error('El enlace no es válido.');
    if (order.Estado === ORDER_STATES.CANCELLED) throw new Error('Este pedido ha sido cancelado.');
    if (order.Estado === ORDER_STATES.DRAFT) throw new Error('Este pedido todavía no se ha enviado.');
    const already = toDate_(order.FechaConfirmacionProveedor);
    if (already) return { ok: true, already: true, when: formatDateTime_(already) };
    const now = new Date();
    const who = cleanString_(name).substring(0, 80);
    upsertObject_('Pedidos', 'PedidoID', order.PedidoID, {
      FechaConfirmacionProveedor: now,
      ConfirmadoPorProveedor: who,
      ComentarioProveedor: cleanString_(comment).substring(0, 500)
    });
    audit_({ UsuarioID: '', Usuario: 'proveedor' }, 'CONFIRMA_PROVEEDOR', 'PEDIDO', order.PedidoID, order.NumeroPedido + (who ? ' / ' + who : ''));
    return { ok: true, already: false, when: formatDateTime_(now) };
  });
}

function renderSupplierConfirmationPage_(token) {
  const branding = brandingFromConfig_(getConfigMap_());
  const order = findOrderBySupplierToken_(token);
  const h = escapeHtmlServer_;
  let body;
  if (!order || order.Estado === ORDER_STATES.DRAFT) {
    body = '<div class="card"><h2>Enlace no válido</h2><p>No se ha encontrado el pedido. Compruebe que ha copiado el enlace completo.</p></div>';
  } else {
    const detail = getOrderDetail_(order.PedidoID);
    const supplier = findByKey_('Proveedores', 'ProveedorID', order.ProveedorID) || {};
    const rows = detail.lines.map(function (line) {
      return '<tr><td>' + h(line.NombreProducto) + '</td><td class="n">' + h(formatNumber_(line.CantidadPedida)) + '</td></tr>';
    }).join('');
    const confirmedAt = toDate_(order.FechaConfirmacionProveedor);
    let action;
    if (order.Estado === ORDER_STATES.CANCELLED) {
      action = '<div class="status warn">Este pedido ha sido <strong>cancelado</strong>. No es necesario prepararlo.</div>';
    } else if (confirmedAt) {
      action = '<div class="status ok">✓ Pedido confirmado el ' + h(formatDateTime_(confirmedAt)) + (order.ConfirmadoPorProveedor ? ' por ' + h(order.ConfirmadoPorProveedor) : '') + '. ¡Gracias!</div>';
    } else {
      action = '<div id="form">' +
        '<label>Su nombre (opcional)<input id="who" maxlength="80" autocomplete="name"></label>' +
        '<label>Comentario para ' + h(branding.businessName) + ' (opcional)<textarea id="comment" maxlength="500" placeholder="Ej.: El aceite llega el jueves"></textarea></label>' +
        '<button id="btn" onclick="confirmar()">Confirmo que he recibido el pedido y lo vamos a preparar</button>' +
        '<div id="err" class="status warn" hidden></div></div>' +
        '<div id="done" class="status ok" hidden></div>';
    }
    body = '<div class="card">' +
      '<div class="muted">Pedido de ' + h(branding.businessName) + '</div>' +
      '<h2>Pedido ' + h(order.NumeroPedido) + '</h2>' +
      '<p class="muted">Para: <strong>' + h(supplier.Nombre || '') + '</strong> · Enviado el ' + h(formatDateTime_(order.FechaEnvio || order.FechaCreacion)) + '</p>' +
      '<table><thead><tr><th>Producto</th><th class="n">Cantidad</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      (order.Observaciones ? '<p><strong>Observaciones:</strong> ' + h(order.Observaciones) + '</p>' : '') +
      action + '</div>';
  }
  const html = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>' +
    'body{margin:0;font-family:Arial,Helvetica,sans-serif;background:#f3f5fa;color:#172033}' +
    '.wrap{max-width:640px;margin:0 auto;padding:16px}.card{background:#fff;border:1px solid #e3e9f2;border-radius:16px;padding:18px}' +
    'h2{margin:4px 0 6px;font-size:20px}.muted{color:#64748b;font-size:13px}table{width:100%;border-collapse:collapse;margin:14px 0}' +
    'th,td{padding:9px 6px;border-bottom:1px solid #e5e7eb;text-align:left;font-size:14px}th{font-size:11px;text-transform:uppercase;color:#64748b}.n{text-align:right}' +
    'label{display:block;font-size:12px;font-weight:bold;color:#48566a;margin-top:12px}input,textarea{display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:10px;border:1px solid #d8e0ea;border-radius:10px;font-size:16px;font-family:inherit}' +
    'textarea{min-height:70px}button{margin-top:16px;width:100%;padding:14px;border:0;border-radius:12px;background:#6d5dfc;color:#fff;font-size:15px;font-weight:bold;cursor:pointer}button:disabled{opacity:.6}' +
    '.status{margin-top:16px;padding:12px 14px;border-radius:12px;font-size:14px}.ok{background:#e7f8f1;color:#0f6e4a}.warn{background:#fff0f0;color:#a12f2f}' +
    '</style></head><body><div class="wrap">' + body + '</div><script>' +
    'function confirmar(){var b=document.getElementById("btn"),e=document.getElementById("err");b.disabled=true;b.textContent="Enviando…";e.hidden=true;' +
    'google.script.run.withSuccessHandler(function(r){document.getElementById("form").hidden=true;var d=document.getElementById("done");d.hidden=false;' +
    'd.textContent=(r.already?"Este pedido ya estaba confirmado el ":"✓ ¡Gracias! Confirmación registrada el ")+r.when+".";})' +
    '.withFailureHandler(function(err){b.disabled=false;b.textContent="Confirmo que he recibido el pedido y lo vamos a preparar";e.hidden=false;e.textContent=(err&&err.message)||"No se ha podido confirmar. Inténtelo de nuevo.";})' +
    '.confirmarPedidoProveedor(' + JSON.stringify(token) + ',document.getElementById("who").value,document.getElementById("comment").value);}' +
    '</script></body></html>';
  return HtmlService.createHtmlOutput(html)
    .setTitle('Pedido · ' + branding.businessName)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function buildOrderMessage_(detail, supplier, confirmUrl) {
  const order = detail.order;
  const lines = detail.lines;
  const business = getConfigMap_().NOMBRE_NEGOCIO || APP.NAME;
  // Cada línea: cantidad (packs) x precio sin IVA = importe sin IVA. El IVA y el total se dan al final.
  const base = roundMoney_(toNumber_(order.BaseImponibleEnviado), 2);
  const total = roundMoney_(toNumber_(order.TotalEnviado), 2);
  const vat = roundMoney_(total - base, 2);
  const textLines = [
    business,
    'PEDIDO ' + order.NumeroPedido,
    'Proveedor: ' + supplier.Nombre,
    'Fecha: ' + formatDateTime_(order.FechaCreacion),
    '',
    'Productos (precios sin IVA):'
  ];
  lines.forEach(function (line) {
    textLines.push('- ' + line.NombreProducto + ': ' + formatNumber_(line.CantidadPedida) + ' x ' + formatMoneyText_(line.PrecioBaseUnitario) + ' = ' + formatMoneyText_(line.BaseEnviada));
  });
  textLines.push('');
  textLines.push('Base imponible: ' + formatMoneyText_(base));
  textLines.push('IVA: ' + formatMoneyText_(vat));
  textLines.push('Total: ' + formatMoneyText_(total));
  if (order.Observaciones) textLines.push('Observaciones: ' + order.Observaciones);
  if (confirmUrl) {
    textLines.push('');
    textLines.push('Por favor, confirme que ha recibido el pedido y que lo va a preparar:');
    textLines.push(confirmUrl);
  }

  const cell = 'padding:8px;border-bottom:1px solid #e5e7eb';
  const head = 'padding:8px;border-bottom:2px solid #cbd5e1';
  const htmlRows = lines.map(function (line) {
    return '<tr><td style="' + cell + '">' + escapeHtmlServer_(line.NombreProducto) + '</td>' +
      '<td style="' + cell + ';text-align:right">' + escapeHtmlServer_(formatNumber_(line.CantidadPedida)) + '</td>' +
      '<td style="' + cell + ';text-align:right">' + escapeHtmlServer_(formatMoneyText_(line.PrecioBaseUnitario)) + '</td>' +
      '<td style="' + cell + ';text-align:right">' + escapeHtmlServer_(formatMoneyText_(line.BaseEnviada)) + '</td></tr>';
  }).join('');
  const html = '<div style="font-family:Arial,sans-serif;color:#172033;max-width:680px">' +
    '<h2 style="margin-bottom:4px">' + escapeHtmlServer_(business) + '</h2>' +
    '<h3 style="margin-top:0;color:#475569">Pedido ' + escapeHtmlServer_(order.NumeroPedido) + '</h3>' +
    '<p><strong>Proveedor:</strong> ' + escapeHtmlServer_(supplier.Nombre) + '</p>' +
    '<table style="width:100%;border-collapse:collapse"><thead><tr>' +
    '<th style="' + head + ';text-align:left">Producto</th>' +
    '<th style="' + head + ';text-align:right">Cantidad</th>' +
    '<th style="' + head + ';text-align:right">Precio (sin IVA)</th>' +
    '<th style="' + head + ';text-align:right">Importe (sin IVA)</th></tr></thead><tbody>' + htmlRows + '</tbody></table>' +
    '<p style="text-align:right;line-height:1.6"><strong>Base imponible:</strong> ' + escapeHtmlServer_(formatMoneyText_(base)) + '<br>' +
    '<strong>IVA:</strong> ' + escapeHtmlServer_(formatMoneyText_(vat)) + '<br>' +
    '<strong>Total:</strong> ' + escapeHtmlServer_(formatMoneyText_(total)) + '</p>' +
    (order.Observaciones ? '<p><strong>Observaciones:</strong> ' + escapeHtmlServer_(order.Observaciones) + '</p>' : '') +
    (confirmUrl ? '<p style="margin-top:24px">Por favor, confirme que ha recibido el pedido y que lo va a preparar:</p>' +
      '<p><a href="' + escapeHtmlServer_(confirmUrl) + '" style="display:inline-block;background:#6d5dfc;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:bold">Confirmar recepción del pedido</a></p>' +
      '<p style="font-size:12px;color:#64748b">Si el botón no funciona, copie este enlace en el navegador: ' + escapeHtmlServer_(confirmUrl) + '</p>' : '') +
    '</div>';
  return { text: textLines.join('\n'), html: html };
}

/* ========================================================================== */
/* IMAGENES                                                                    */
/* ========================================================================== */

function uploadImage_(session, payload) {
  const dataUrl = String(payload.dataUrl || '');
  const fileName = cleanFileName_(payload.fileName || 'imagen');
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) throw new Error('El archivo no es una imagen compatible.');
  const bytes = Utilities.base64Decode(match[2]);
  if (bytes.length > APP.MAX_IMAGE_BYTES) throw new Error('La imagen supera el límite de 2,5 MB.');
  const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const extension = mime.split('/')[1].replace('jpeg', 'jpg');
  const blob = Utilities.newBlob(bytes, mime, fileName.replace(/\.[^.]+$/, '') + '.' + extension);
  const folder = getImageFolder_();
  const file = folder.createFile(blob);
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (ignore) {}
  const imageUrl = 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1200';
  audit_(session.user, 'SUBIR_IMAGEN', 'DRIVE', file.getId(), file.getName());
  return { ok: true, url: imageUrl, driveUrl: file.getUrl(), fileId: file.getId() };
}

function getImageFolder_() {
  const props = PropertiesService.getScriptProperties();
  const configured = props.getProperty(APP.IMAGE_FOLDER_PROPERTY);
  if (configured) {
    try { return DriveApp.getFolderById(configured); } catch (ignore) {}
  }
  const iterator = DriveApp.getFoldersByName(APP.IMAGE_FOLDER_NAME);
  const folder = iterator.hasNext() ? iterator.next() : DriveApp.createFolder(APP.IMAGE_FOLDER_NAME);
  props.setProperty(APP.IMAGE_FOLDER_PROPERTY, folder.getId());
  return folder;
}

/* ========================================================================== */
/* ACCESO GENERICO A SHEETS                                                    */
/* ========================================================================== */

function getSheet_(sheetName) {
  const sheet = getDatabaseSpreadsheet_().getSheetByName(sheetName);
  if (!sheet) throw new Error('No existe la hoja ' + sheetName + '. Ejecute setupApplication().');
  return sheet;
}

// Caché de lecturas durante una misma petición: cada pestaña se lee de la hoja
// una sola vez y se invalida en cuanto se escribe en ella.
const READ_CACHE_ = {};

function readSheetObjects_(sheetName) {
  if (!READ_CACHE_[sheetName]) READ_CACHE_[sheetName] = readSheetObjectsUncached_(sheetName);
  // Copias, para que quien modifique un objeto no altere la caché.
  return READ_CACHE_[sheetName].map(function (row) { return Object.assign({}, row); });
}

function invalidateReadCache_(sheetName) {
  if (sheetName) { delete READ_CACHE_[sheetName]; return; }
  Object.keys(READ_CACHE_).forEach(function (key) { delete READ_CACHE_[key]; });
}

function readSheetObjectsUncached_(sheetName) {
  const sheet = getSheet_(sheetName);
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow <= 1 || lastColumn === 0) return [];
  const values = sheet.getRange(1, 1, lastRow, lastColumn).getValues();
  const headers = values[0].map(cleanString_);
  return values.slice(1).map(function (row, index) {
    return { row: row, rowNumber: index + 2 };
  }).filter(function (entry) {
    return entry.row.some(function (value) { return value !== '' && value !== null; });
  }).map(function (entry) {
    const obj = { __row: entry.rowNumber };
    headers.forEach(function (header, col) { if (header) obj[header] = entry.row[col]; });
    return obj;
  });
}

function appendObject_(sheetName, object) {
  const sheet = getSheet_(sheetName);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const row = headers.map(function (header) {
    return Object.prototype.hasOwnProperty.call(object, header) ? normalizeCellValue_(object[header]) : '';
  });
  sheet.appendRow(row); invalidateReadCache_(sheet.getName());
}

function upsertObject_(sheetName, keyColumn, keyValue, object) {
  const sheet = getSheet_(sheetName);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const keyIndex = headers.indexOf(keyColumn);
  if (keyIndex === -1) throw new Error('No existe la columna clave ' + keyColumn + ' en ' + sheetName + '.');
  let rowNumber = -1;
  if (sheet.getLastRow() > 1) {
    const keys = sheet.getRange(2, keyIndex + 1, sheet.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i][0]) === String(keyValue)) { rowNumber = i + 2; break; }
    }
  }
  if (rowNumber === -1) {
    const newRow = headers.map(function (header) {
      return Object.prototype.hasOwnProperty.call(object, header) ? normalizeCellValue_(object[header]) : '';
    });
    sheet.appendRow(newRow); invalidateReadCache_(sheet.getName());
  } else {
    const current = sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0];
    const merged = headers.map(function (header, index) {
      return Object.prototype.hasOwnProperty.call(object, header) ? normalizeCellValue_(object[header]) : current[index];
    });
    sheet.getRange(rowNumber, 1, 1, headers.length).setValues([merged]); invalidateReadCache_(sheet.getName());
  }
}

function findByKey_(sheetName, keyColumn, keyValue) {
  return readSheetObjects_(sheetName).find(function (row) {
    return String(row[keyColumn]) === String(keyValue);
  }) || null;
}

function deleteRowsWhere_(sheetName, predicate) {
  const sheet = getSheet_(sheetName);
  // Lectura directa (sin caché) para que los números de fila sean siempre exactos.
  const rowNumbers = readSheetObjectsUncached_(sheetName).filter(predicate).map(function (row) { return row.__row; }).sort(function (x, y) { return y - x; });
  if (!rowNumbers.length) return;
  // Borra de abajo arriba agrupando filas consecutivas (las líneas de un pedido suelen estar juntas).
  let end = rowNumbers[0];
  let start = end;
  for (let i = 1; i <= rowNumbers.length; i++) {
    if (i < rowNumbers.length && rowNumbers[i] === start - 1) { start = rowNumbers[i]; continue; }
    sheet.deleteRows(start, end - start + 1);
    if (i < rowNumbers.length) { end = rowNumbers[i]; start = end; }
  }
  invalidateReadCache_(sheetName);
}

function appendObjects_(sheetName, objects) {
  if (!objects || !objects.length) return;
  const sheet = getSheet_(sheetName);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const rows = objects.map(function (object) {
    return headers.map(function (header) {
      return Object.prototype.hasOwnProperty.call(object, header) ? normalizeCellValue_(object[header]) : '';
    });
  });
  const firstRow = sheet.getLastRow() + 1;
  const missing = firstRow + rows.length - 1 - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing);
  sheet.getRange(firstRow, 1, rows.length, headers.length).setValues(rows);
  invalidateReadCache_(sheetName);
}

function withScriptLock_(callback) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return callback(); } finally { lock.releaseLock(); }
}

function deactivateUserSessions_(userId, exceptTokenHash) {
  const sheet = getSheet_('Sesiones');
  if (sheet.getLastRow() <= 1) return;
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const idxToken = headers.indexOf('TokenHash');
  const idxUser = headers.indexOf('UsuarioID');
  const idxActive = headers.indexOf('Activo');
  const idxAccess = headers.indexOf('UltimoAcceso');
  let changed = false;
  for (let row = 1; row < values.length; row++) {
    const tokenHash = String(values[row][idxToken] || '');
    if (String(values[row][idxUser]) !== String(userId) || tokenHash === String(exceptTokenHash || '')) continue;
    values[row][idxActive] = false;
    values[row][idxAccess] = new Date();
    CacheService.getScriptCache().remove('SESSION_' + tokenHash);
    changed = true;
  }
  if (changed) sheet.getRange(1, 1, values.length, values[0].length).setValues(values); invalidateReadCache_(sheet.getName());
}

function syncEscandalloReference_(type, elementId, name) {
  const sheet = getSheet_('Escandallos');
  if (sheet.getLastRow() <= 1) return;
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const idxType = headers.indexOf('TipoElemento');
  const idxId = headers.indexOf('ElementoID');
  const idxName = headers.indexOf('NombreElemento');
  const idxUpdated = headers.indexOf('FechaActualizacion');
  let changed = false;
  for (let row = 1; row < values.length; row++) {
    if (String(values[row][idxType]) !== String(type) || String(values[row][idxId]) !== String(elementId)) continue;
    values[row][idxName] = name;
    values[row][idxUpdated] = new Date();
    changed = true;
  }
  if (changed) sheet.getRange(1, 1, values.length, values[0].length).setValues(values); invalidateReadCache_(sheet.getName());
}

/* ========================================================================== */
/* AUDITORIA                                                                   */
/* ========================================================================== */

function audit_(user, action, entity, entityId, detail) {
  try {
    appendObject_('Auditoria', {
      AuditoriaID: Utilities.getUuid(),
      Fecha: new Date(),
      UsuarioID: user.UsuarioID || '',
      Usuario: user.Usuario || '',
      Accion: action,
      Entidad: entity,
      EntidadID: entityId || '',
      Detalle: String(detail || '').substring(0, 1000)
    });
  } catch (err) {
    console.error('No se pudo registrar auditoría: ' + err.message);
  }
}

/* ========================================================================== */
/* UTILIDADES                                                                  */
/* ========================================================================== */

function indexBy_(rows, key) {
  const map = {};
  rows.forEach(function (row) { map[String(row[key])] = row; });
  return map;
}

function cleanString_(value) {
  return value === null || value === undefined ? '' : String(value).trim();
}

function normalizeCode_(value) {
  return cleanString_(value).toUpperCase().replace(/\s+/g, '_');
}

function toNumber_(value) {
  if (typeof value === 'number') return isFinite(value) ? value : 0;
  if (value === null || value === undefined || value === '') return 0;
  const normalized = String(value).trim().replace(/\s/g, '').replace(/,(?=\d{1,6}$)/, '.');
  const number = Number(normalized);
  return isFinite(number) ? number : 0;
}

function toBool_(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  return ['TRUE', 'VERDADERO', '1', 'SI', 'SÍ', 'YES', 'ON'].indexOf(cleanString_(value).toUpperCase()) !== -1;
}

function toDate_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return value;
  if (!value) return null;
  const date = new Date(value);
  return isNaN(date.getTime()) ? null : date;
}

function serializeValue_(value) {
  if (value instanceof Date) return Utilities.formatDate(value, APP.TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss");
  return value;
}

function serializeObject_(object) {
  const result = {};
  Object.keys(object || {}).forEach(function (key) {
    if (key !== '__row') result[key] = serializeValue_(object[key]);
  });
  return result;
}

function normalizeCellValue_(value) {
  if (value === undefined || value === null) return '';
  if (Array.isArray(value) || (typeof value === 'object' && !(value instanceof Date))) value = JSON.stringify(value);
  if (typeof value === 'string' && /^=/.test(value)) return "'" + value;
  return value;
}

function roundMoney_(value, decimals) {
  decimals = decimals === undefined ? 2 : decimals;
  const factor = Math.pow(10, decimals);
  return Math.round((toNumber_(value) + Number.EPSILON) * factor) / factor;
}

function validatePassword_(password) {
  if (String(password || '').length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) throw new Error('La contraseña debe contener letras y números.');
}

function isValidEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanString_(email));
}

function sha256_(value) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value), Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function normalizePhone_(value) {
  let phone = cleanString_(value).replace(/[^0-9+]/g, '');
  if (phone.indexOf('00') === 0) phone = '+' + phone.substring(2);
  phone = phone.replace(/\+/g, '');
  const prefix = cleanString_(getConfigMap_().WHATSAPP_PREFIJO || APP.WHATSAPP_DEFAULT_PREFIX).replace(/\D/g, '');
  if (phone.length === 9 && prefix) phone = prefix + phone;
  return /^\d{8,15}$/.test(phone) ? phone : '';
}

function normalizeImageUrl_(value) {
  const url = cleanString_(value);
  if (!url) return '';
  if (!/^https?:\/\/[^\s]+$/i.test(url)) throw new Error('La imagen debe ser una URL http/https o un archivo subido desde la aplicación.');
  return url;
}

function cleanFileName_(value) {
  return cleanString_(value).replace(/[\\/:*?"<>|]+/g, '_').substring(0, 120) || 'imagen';
}

function formatDateTime_(value) {
  const date = toDate_(value);
  return date ? Utilities.formatDate(date, APP.TIMEZONE, 'dd/MM/yyyy HH:mm') : '';
}

function formatNumber_(value) {
  return String(roundMoney_(value, 3)).replace('.', ',');
}

function formatMoneyText_(value) {
  return roundMoney_(value, 2).toFixed(2).replace('.', ',') + ' €';
}

function escapeHtmlServer_(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
