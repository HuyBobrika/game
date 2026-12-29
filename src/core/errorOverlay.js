const messages = [];
let overlayEl = null;
let logEl = null;
let installed = false;

function formatError(err) {
  if (!err) return 'Неизвестная ошибка';
  if (typeof err === 'string') return err;
  const parts = [];
  if (err.name) parts.push(err.name);
  if (err.message) parts.push(err.message);
  if (err.stack) parts.push(err.stack);
  return parts.join('\n') || String(err);
}

export function showError(title, detail) {
  const stamp = new Date().toLocaleTimeString('ru-RU');
  const entry = `[${stamp}] ${title}\n${formatError(detail)}`;
  messages.push(entry);
  if (messages.length > 20) messages.shift();

  if (!overlayEl) overlayEl = document.getElementById('error-overlay');
  if (!logEl) logEl = document.getElementById('error-log');

  if (logEl) logEl.textContent = messages.join('\n\n────────────────────────\n\n');
  if (overlayEl) overlayEl.hidden = false;
  console.error(title, detail);
}

export function showWarning(title, detail) {
  const stamp = new Date().toLocaleTimeString('ru-RU');
  console.warn(`[${stamp}] ${title}`, detail);
}

export function installErrorHandlers() {
  if (installed) return;
  installed = true;

  overlayEl = document.getElementById('error-overlay');
  logEl = document.getElementById('error-log');

  const btnCopy = document.getElementById('btn-copy-error');
  const btnClose = document.getElementById('btn-close-error');

  btnCopy?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(logEl?.textContent || '');
      btnCopy.textContent = 'Скопировано';
      setTimeout(() => { btnCopy.textContent = 'Копировать'; }, 1200);
    } catch {
      btnCopy.textContent = 'Выделите текст';
    }
  });

  btnClose?.addEventListener('click', () => {
    if (overlayEl) overlayEl.hidden = true;
  });

  window.addEventListener('error', (event) => {
    const loc = event.filename ? `\n${event.filename}:${event.lineno}:${event.colno}` : '';
    showError('JS Error', (event.error || event.message) + loc);
  });

  window.addEventListener('unhandledrejection', (event) => {
    showError('Unhandled Promise Rejection', event.reason);
  });
}

export function attachWebGLErrorHandlers(renderer) {
  const canvas = renderer.domElement;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    showError('WebGL Context Lost', 'Видеодрайвер сбросил контекст WebGL2. Перезагрузите страницу или снизьте качество.');
  });

  // Перехват ошибок компиляции шейдеров из Three.js
  renderer.debug.onShaderError = (gl, program, vertexShader, fragmentShader) => {
    const glVert = gl.getShaderInfoLog(vertexShader) || '';
    const glFrag = gl.getShaderInfoLog(fragmentShader) || '';
    const progLog = gl.getProgramInfoLog(program) || '';
    showError(
      'Shader Compile/Link Error',
      `PROGRAM:\n${progLog}\n\nVERTEX:\n${glVert}\n\nFRAGMENT:\n${glFrag}`
    );
  };
}
