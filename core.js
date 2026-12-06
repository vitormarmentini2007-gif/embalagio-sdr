(function (root) {
  const terms = 'Nesta demonstração, o investimento inicial é de R$ 120.000, incluindo R$ 25.000 de taxa de franquia. Os royalties são de 5% do faturamento bruto. O modelo inclui treinamento inicial, suporte operacional e comercial, auxílio na implantação e acesso à rede de fornecedores. Todos os valores e condições são fictícios.';
  const labels = { name:'Nome', phone:'Telefone', city:'Cidade', state:'Estado', capital:'Capital', months:'Prazo de abertura' };
  const states = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
  const blank = () => ({lead:{name:null,phone:null,city:null,state:null,capital:null,months:null},classification:'Em qualificação',meeting:{status:'não oferecida',at:null},history:[]});
  const normalize = text => text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
  const maskedPhone = '[telefone protegido]';
  const meetingStatuses = ['não oferecida','oferecida','aguardando confirmação','confirmada','recusada','encerrada','cancelada'];
  const meetingIntents = ['offer','propose','confirm','decline','change','cancel'];
  const protect = text => text.replace(/(?<![\d.,])(?:\+?55[ \t.-]*)?(?:\(\s*\d{2}\s*\)|\d{2})[ \t.-]*\d{4,5}[ \t.-]*\d{4}(?!\d)|\b\d{4,5}[- ]\d{4}\b/g, maskedPhone);
  function classify(lead, stopped) {
    if (stopped) return 'Sem interesse';
    const {capital, months} = lead;
    if ((capital !== null && capital < 80000) || (months !== null && months > 6)) return 'Frio';
    if (capital === null || months === null) return 'Em qualificação';
    return capital >= 120000 && months <= 3 ? 'Quente' : 'Morno';
  }
  function meetingDate(text, now, previousSlot, previousDay = '') {
    const local = new Date(now.valueOf() - 3 * 3600000);
    const date = normalize(text);
    const wordDays = ['um','dois','tres','quatro','cinco','seis','sete','oito','nove','dez'];
    const namedHour = date.match(/\b(uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze) da (manha|tarde|noite)\b/);
    const hour = (namedHour ? ['',String(['uma','duas',...wordDays.slice(2),'onze'].indexOf(namedHour[1]) + 1 + (namedHour[2] === 'manha' ? 0 : 12))] : null) ||
      date.match(/(?:\bas\s+|\b)(\d{1,2})(?::(\d{2})|h(\d{2})?\b)/) ||
      (/\bas\s+(?:tres|3)\b/.test(date) ? ['', '15'] : date.match(/\bas\s+(\d{1,2})\b/));
    if (!hour || +hour[1] > 23 || +(hour[2] || hour[3] || 0) > 59) return null;
    const dayPattern = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/;
    const days = ['domingo','segunda','terca','quarta','quinta','sexta','sabado'];
    const relativePattern = /\b(depois de amanha|amanha|hoje)\b/;
    const dayOfMonth = /\bdia\s+(\d{1,2}|um|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)\b/;
    const weekdayOf = value => days.findIndex(day => new RegExp('\\b' + day + '\\b').test(value));
    const dayText = dayPattern.test(date) || relativePattern.test(date) || dayOfMonth.test(date) || weekdayOf(date) >= 0 ? date : normalize(previousDay);
    const explicit = dayText.match(dayPattern);
    const weekday = weekdayOf(dayText);
    const relative = dayText.match(relativePattern);
    const namedDay = dayText.match(dayOfMonth)?.[1];
    if (!explicit && !relative && !namedDay && weekday < 0) {
      return previousSlot ? futureSlot(previousSlot.slice(0,11) + hour[1].padStart(2,'0') + ':' + (hour[2] || hour[3] || '00'), now) : null;
    }
    const offset = relative ? ['hoje','amanha','depois de amanha'].indexOf(relative[0]) : (weekday - local.getUTCDay() + 7) % 7 || 7;
    const year = explicit?.[3] ? +explicit[3] : local.getUTCFullYear();
    const namedDayNumber = Number(namedDay) || wordDays.indexOf(namedDay) + 1;
    const month = explicit ? +explicit[2] - 1 : local.getUTCMonth() + (namedDay && namedDayNumber < local.getUTCDate() ? 1 : 0);
    const day = explicit ? +explicit[1] : namedDay ? namedDayNumber : local.getUTCDate() + offset;
    const parsed = new Date(Date.UTC(year, month, day, +hour[1], +(hour[2] || hour[3] || 0)));
    if (explicit && (parsed.getUTCDate() !== day || parsed.getUTCMonth() !== month)) return null;
    if (namedDay && parsed.getUTCDate() !== day) return null;
    return futureSlot(parsed.toISOString().slice(0,16), now);
  }
  function futureSlot(value, now) {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return null;
    const date = new Date(value + 'Z');
    if (!Number.isFinite(+date) || date.toISOString().slice(0,16) !== value) return null;
    return +new Date(value + '-03:00') > +now ? value : null;
  }
  const formatSlot = at => at.slice(8,10) + '/' + at.slice(5,7) + '/' + at.slice(0,4) + ' às ' + at.slice(11) + ' (Brasília)';
  function extract(text, now, previous) {
    const plain = normalize(text);
    const name = text.match(/(?:me chamo|meu nome [ée]|sou o|sou a|nome:)\s+([\p{L}]+(?:[ -][\p{L}]+)*?)(?=\s+(?:e\b|de\b(?=\s+[^,.]+[,/])|tenho\b|moro\b|estou\b)|[,.;!?]|$)/iu);
    const place = text.match(/(?:moro em|sou de|cidade:|cidade [ée])\s+([\p{L}]+(?: +[\p{L}]+){0,5}?)(?=\s+(?:e (?:tenho|quero|pretendo|meu)|tenho|pretendo)\b|\s*[-,/.;!?]|$)/iu) ||
      text.match(/^([\p{L}]+(?: +[\p{L}]+){0,4})(?=\s*[-/]\s*[A-Z]{2}\b)/u);
    const uf = place && text.slice(place.index + place[0].length).match(/^\s*[-,/]\s*([A-Z]{2})\b/i);
    const lastPrompt = previous.history.at(-1)?.text || '';
    const uncertainCapital = /\b(?:entre|ainda nao sei|nao tenho certeza)\b/.test(plain);
    const money = uncertainCapital ? null : [...plain.matchAll(/(?:r\$\s*)?(\d(?:[\d.,]*\d)?)\s*(mil\b|k\b)?/g)]
      .filter(match => match[2] || match[0].startsWith('r$') || /[.]\d{3}/.test(match[1]) || /(?:capital|tenho|disponho|corrigindo)\s*(?:de|é|e|:)?\s*$/i.test(plain.slice(0,match.index))).at(-1);
    const period = [...plain.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(mes(?:es)?|anos?|semanas?|dias?)\b/g)].at(-1);
    const phone = text.includes(maskedPhone);
    return {
      lead:{
        name:name?.[1], phone:phone ? maskedPhone : undefined,
        city:place?.[1], state:uf?.[1].toUpperCase(),
        capital:money ? Number(money[1].replace(/\.(?=\d{3}(?:[.,]|$))/g,'').replace(',','.')) * (money[2] ? 1000 : 1) : undefined,
        months:period ? Number(period[1].replace(',','.')) * ({a:12,s:7/30,d:1/30}[period[2][0]] || 1) : undefined
      },
      stopped:/\b(desisti|sem interesse|nao tenho interesse|nao quero continuar|encerrar atendimento)\b/.test(plain) &&
        !/\b(?:na|da|em uma) reuniao\b/.test(plain),
      resume:/\b(retomar|voltei|quero continuar)\b/.test(plain) && !/\bnao quero continuar\b/.test(plain),
      at:meetingDate(text, now, previous.meeting.at, lastPrompt === 'Que horário exato seria melhor para você?' ? previous.history.at(-2)?.text : ''),
      question:/[?]|\b(qual|quanto|como funciona|tem|inclui|me fala|queria saber)\b/.test(plain) && /\b(investimento|taxa|royalties|treinamento|suporte|implantacao|fornecedores|custa|valor|preco|capital)\b/.test(plain)
    };
  }
  function run(previous, text, model, now = new Date()) {
    text = protect(text);
    const online = model !== undefined;
    const plain = normalize(text);
    const draft = typeof model?.reply === 'string' ? model.reply.trim() : '';
    const claimsMeetingAction = /\b(?:reuniao|horario|agendamento)\b[^.!?]{0,65}\b(?:confirmad[oa]|agendad[oa]|cancelad[oa]|registrad[oa]|marcad[oa])\b|\b(?:confirmei|agendei|cancelei|reservei|remarquei|marquei)\b/.test(normalize(draft));
    if (online && (!draft || draft.length > 1400 || claimsMeetingAction)) return null;
    const local = online ? null : extract(text, now, previous);
    const fields = online ? model.lead ?? {} : local.lead;
    const lead = {...previous.lead,phone:previous.lead.phone ? maskedPhone : null};
    if (text.includes(maskedPhone)) lead.phone = maskedPhone;
    for (const key of Object.keys(labels)) {
      if (key === 'phone') continue;
      if (key === 'capital' && local?.question && !/\b(tenho|capital|disponivel|disponho)\b/.test(plain)) continue;
      const value = fields[key];
      if (key === 'capital' || key === 'months') {
        if (online && value === null) lead[key] = null;
        if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= (key === 'capital' ? 1e9 : 1200)) lead[key] = value;
      } else if (typeof value === 'string' && value.trim() && value.length <= 80) {
        if (key === 'state' && !states.includes(value)) continue;
        if (key === 'city' && normalize(value) !== normalize(lead.city || '') && !states.includes(fields.state)) lead.state = null;
        lead[key] = protect(value.trim());
      }
    }
    const stopped = (online ? model.stopped === true : local.stopped) ||
      (previous.classification === 'Sem interesse' && !(online ? model.resume === true : local.resume));
    const classification = classify(lead, stopped);
    let meeting = {...previous.meeting};
    let action = '';
    const intent = online && meetingIntents.includes(model.meetingIntent) ? model.meetingIntent : null;
    const modifiesSlot = /\b(?:as|dia)\s+(?:\d|um|uma|dois|duas|tres|quatro)|\b(?:outro|outra|remarcar|cancelar|amanha|semana que vem)\b/.test(plain);
    const agrees = online ? intent === 'confirm' && model.at == null && !modifiesSlot && !/\b(?:nao|talvez|se)\b/.test(plain) :
      /^(?:sim[,.! ]+)?(?:sim|confirmo|pode (?:confirmar|ser)|combinado|fechado|confirmado|perfeito|por mim esta otimo|(?:esse horario )?funciona(?: para mim)?)[!. ]*$/.test(plain);
    const at = online ? (['offer','propose','change'].includes(intent) ? futureSlot(model.at,now) : null) : local.at;
    const cancel = online ? intent === 'cancel' : /\b(cancelar|cancele|cancela|desmarcar|desmarque|desmarca)\b/.test(plain) && !/\b(como|se|nao)\b/.test(plain);
    const change = online ? intent === 'change' : /\b(remarcar|reagendar|outro dia|outro horario|mudar o horario)\b/.test(plain);
    const wantsMeeting = /\b(agendar|marcar|falar com (?:um |o )?especialista|quero avancar)\b/.test(plain) && !/\b(nao|como|quando)\b/.test(plain);
    const ready = online ? ['offer','propose'].includes(intent) : wantsMeeting;
    const rejects = online ? intent === 'decline' : /^(nao|nao quero|prefiro nao|recuso)[!. ]*$/.test(plain) ||
      /\b(?:nao quero|nao tenho interesse na|desisti da) (?:uma )?reuniao\b/.test(plain);
    if (stopped) {
      meeting = {status:'encerrada',at:null};
      action = 'Tudo bem, encerrei este atendimento. Se quiser retomar, é só me avisar.';
    } else if (cancel && ['oferecida','aguardando confirmação','confirmada'].includes(meeting.status)) {
      meeting = {status:'cancelada',at:null};
      action = 'A reunião simulada foi cancelada.';
    } else if (classification !== 'Quente' && meeting.status !== 'confirmada') {
      meeting = {status:'não oferecida',at:null};
    } else if (classification === 'Quente' || meeting.status === 'confirmada') {
      const active = ['oferecida','aguardando confirmação'].includes(meeting.status);
      if (at && (active || ready || ((!online || change) && meeting.status === 'confirmada'))) {
        meeting = {status:'aguardando confirmação',at};
        action = 'Posso registrar a reunião simulada para ' + formatSlot(at) + '?';
      } else if (meeting.status === 'aguardando confirmação' && agrees && futureSlot(meeting.at, now)) {
        meeting.status = 'confirmada';
        action = 'Combinado! Reunião simulada confirmada para ' + formatSlot(meeting.at) + '.';
      } else if (meeting.status === 'aguardando confirmação' && agrees) {
        meeting = {status:'oferecida',at:null};
        action = 'Esse horário já passou. Qual outro dia e horário funcionam para você?';
      } else if (active && rejects) {
        meeting = {status:'recusada',at:null};
        action = 'Tudo bem, seguimos por aqui.';
      } else if (change && (active || meeting.status === 'confirmada')) {
        meeting = {status:'oferecida',at:null};
        action = 'Qual dia e horário funcionam melhor para remarcar?';
      } else if (online && model.at != null && ['offer','propose','change'].includes(intent) && !at) {
        if (meeting.status === 'aguardando confirmação') meeting = {status:'oferecida',at:null};
        action = 'Qual outro horário futuro funcionaria para você?';
      } else if (online && intent === 'propose' && meeting.status === 'aguardando confirmação') {
        meeting = {status:'oferecida',at:null};
      } else if (ready && !active && meeting.status !== 'confirmada') {
        meeting = {status:'oferecida',at:null};
        if (intent !== 'propose') action = 'Se quiser, podemos simular uma reunião com um especialista em expansão. Qual dia e horário funcionariam para você?';
      } else if (meeting.status === 'oferecida' && !online && /\b(manha|tarde|noite)\b/.test(plain)) {
        action = 'Que horário exato seria melhor para você?';
      } else if (meeting.status === 'oferecida' && !online && !local.question) {
        meeting = {status:'oferecida',at:null};
        action = 'Qual dia e horário funcionam para a reunião simulada? Pode dizer, por exemplo, “amanhã às 14h”.';
      } else if (meeting.status === 'aguardando confirmação' && !online && !local.question) {
        if (futureSlot(meeting.at, now)) action = 'Confirma a reunião simulada para ' + formatSlot(meeting.at) + '?';
        else {
          meeting = {status:'oferecida',at:null};
          action = 'Pode sugerir um novo dia e horário para a reunião simulada?';
        }
      }
    }
    const message = online ? [protect(draft),action].filter(Boolean).join('\n\n') :
      offlineReply(plain,local,action);
    const history = [...previous.history.map(entry => ({...entry,text:protect(entry.text)})), {role:'cliente',text}, {role:'assistente',text:message}].slice(-16);
    return {message,lead,classification,meeting,history,mode:online ? 'inteligente' : 'simulacao'};
  }
  function offlineReply(plain, local, action) {
    const greeting = plain.match(/^(oi|ola|bom dia|boa tarde|boa noite)[!. ]*$/)?.[1];
    const answers = [
      [/\b(investimento|valor|custa|taxa|preco|capital)\b/, 'Nesta demonstração, o investimento inicial é de R$ 120.000 e já inclui a taxa de franquia de R$ 25.000.'],
      [/\broyalties\b/, 'Os royalties demonstrativos são de 5% do faturamento bruto.'],
      [/\b(treinamento|suporte|implantacao|fornecedores)\b/, 'Treinamento inicial, suporte comercial e operacional, auxílio na implantação e acesso à rede de fornecedores estão incluídos no modelo fictício.']
    ];
    const info = local.question ? answers.filter(([pattern]) => pattern.test(plain)).map(([,answer]) => answer).join(' ') :
      /\b(lucro|faturamento|retorno|garantia|margem)\b/.test(plain) ? 'Um especialista em expansão poderá esclarecer esse ponto. A demonstração não estima resultados financeiros.' :
      /\b(medo|insegur[oa]|receio|caro)\b/.test(plain)
      ? 'Faz sentido avaliar com calma. O modelo demonstrativo inclui treinamento inicial e suporte na implantação.' : '';
    const institutional = /\b(restaurante\w*|alimentacao|lanchonete\w*)\b/.test(plain)
      ? 'A Embalagio atende empresas e consumidores finais no segmento de embalagens. Negócios de alimentação podem consultar a loja sobre as opções disponíveis.'
      : /\b(empresa|atuacao|segmento|embalage\w*|produtos?)\b/.test(plain)
        ? 'A Embalagio atua no mercado de embalagens, com lojas especializadas que atendem empresas e consumidores finais.'
        : '';
    const welcome = {'oi':'Olá','ola':'Olá','bom dia':'Bom dia','boa tarde':'Boa tarde','boa noite':'Boa noite'};
    const fallback = greeting ? welcome[greeting] + '! Como posso ajudar hoje?' : info || institutional ||
      'Posso ajudar com informações sobre a Embalagio, suas embalagens ou o modelo de franquias.';
    return [action ? info : fallback,action].filter(Boolean).join('\n\n');
  }
  const brasiliaNow = date => new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(date).replace(' ','T');
  root.SDR = {blank, classify, run, labels, terms, formatSlot, futureSlot, protect, maskedPhone, brasiliaNow, meetingStatuses};
})(globalThis);
