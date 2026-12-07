const {labels, protect, maskedPhone, formatSlot} = SDR;
const select = selector => document.querySelector(selector);
const url = select('meta[name="webhook"]').content;
const log = select('#log');
const input = select('#message');
const send = select('#send');
const reset = select('#reset');
const error = select('#error');
const typing = select('#typing');
const classification = select('#classification');
const meetingStatus = select('#meeting-status');
const meetingDate = select('#meeting-date');
const money = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'});
const fields = new Map();
let sessionId;
let failedMessage;

function bubble(text, kind) {
  const paragraph = document.createElement('p');
  paragraph.className = 'bubble ' + kind;
  paragraph.textContent = text;
  const time = document.createElement('time');
  time.textContent = new Date().toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'});
  paragraph.append(time);
  log.append(paragraph);
  log.scrollTop = log.scrollHeight;
}

function start() {
  sessionId = crypto.randomUUID();
  failedMessage = null;
  input.value = '';
  log.replaceChildren();
  error.textContent = '';
  error.hidden = true;
  typing.hidden = true;
  send.disabled = input.disabled = false;
  for (const field of fields.values()) field.textContent = '—';
  classification.textContent = '';
  delete classification.dataset.status;
  classification.hidden = true;
  meetingStatus.textContent = '—';
  meetingDate.textContent = '';
  meetingDate.hidden = true;
}

function updateProfile({lead, classification: status, meeting}) {
  for (const [key, field] of fields) {
    const value = lead?.[key];
    if (key === 'capital' || key === 'months') {
      if (Number.isFinite(value)) {
        field.textContent = key === 'capital' ? money.format(value) : value + (value === 1 ? ' mês' : ' meses');
      }
    } else if (typeof value === 'string' && value.trim()) {
      field.textContent = key === 'phone' && /^\(00\) 9\d{4}-\d{4}$/.test(value) ? value : protect(value);
    }
  }
  if (typeof status === 'string' && status.trim()) {
    classification.textContent = status;
    classification.dataset.status = status;
    classification.hidden = false;
  }
  if (typeof meeting?.status === 'string' && meeting.status.trim()) {
    meetingStatus.textContent = meeting.status;
  }
  if (meeting?.date === null) {
    meetingDate.textContent = '';
    meetingDate.hidden = true;
  } else if (typeof meeting?.date === 'string' && meeting.date.trim()) {
    const date = meeting.date;
    meetingDate.textContent = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(date) ? formatSlot(date) : date;
    meetingDate.hidden = false;
  }
}

async function submit(message) {
  if (!message || send.disabled) return;
  const chatInput = protect(message);
  const requestSession = sessionId;
  if (chatInput !== failedMessage) bubble(chatInput, 'customer');
  failedMessage = null;
  error.textContent = '';
  error.hidden = true;
  typing.hidden = false;
  send.disabled = input.disabled = true;
  input.value = '';

  try {
    const response = await fetch(url, {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'sendMessage', sessionId:requestSession, chatInput}),
      signal:AbortSignal.timeout(60000),
      credentials:'omit'
    });

    if (requestSession !== sessionId) return;
    if (!response.ok) {
      error.textContent = response.status === 404
        ? 'Chat do n8n indisponível (HTTP 404). Verifique se o workflow está publicado.'
        : 'O n8n retornou um erro (HTTP ' + response.status + '). Você pode tentar novamente.';
      return;
    }

    const result = await response.json().catch(() => null);
    if (requestSession !== sessionId) return;
    const item = Array.isArray(result) ? result[0] : result;
    const reply = item?.message;
    if (typeof reply !== 'string' || !reply.trim()) {
      error.textContent = 'O n8n retornou uma resposta sem texto de chat.';
      return;
    }
    if (item.sessionId !== requestSession) {
      error.textContent = 'O n8n retornou uma resposta de outra sessão.';
      return;
    }

    bubble(protect(reply), 'assistant');
    updateProfile(item);
  } catch (problem) {
    if (requestSession === sessionId) {
      error.textContent = problem.name === 'TimeoutError'
        ? 'O n8n demorou demais para responder. Você pode tentar novamente.'
        : 'Falha de conexão com o chat do n8n. Você pode tentar novamente.';
    }
  } finally {
    if (requestSession === sessionId) {
      error.hidden = !error.textContent;
      if (!error.hidden) {
        failedMessage = chatInput;
        input.value = chatInput;
      }
      typing.hidden = true;
      send.disabled = input.disabled = false;
      input.focus();
    }
  }
}

const rows = Object.entries(labels).filter(([key]) => key !== 'state').map(([key, label]) => {
  const row = document.createElement('div');
  const title = document.createElement('dt');
  const value = document.createElement('dd');
  title.textContent = label;
  fields.set(key, value);
  row.append(title, value);
  return row;
});
select('#lead').replaceChildren(...rows);
reset.addEventListener('click', start);
select('form').addEventListener('submit', event => {
  event.preventDefault();
  submit(input.value.trim());
});
start();
