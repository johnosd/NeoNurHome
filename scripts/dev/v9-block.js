
<script>
(function (B) {
  // V9 (feature 010, 2026-12-09): catálogo de cuidados conforme o protótipo aprovado em
  // .docs/prototipos/catalogo-cuidados/. Muda só care-catalog e care-template e acrescenta
  // care-history; as demais telas ficam como na V8 (só o item "Cuidados" do menu passa a abrir o
  // catálogo). Os dados são de demonstração e voltam ao recarregar a página.
  B.variant = 'v9';
  const esc = B.esc;
  const user = () => B.state.user || { name: 'Gestor de demonstração', role: 'gestor' };
  const canEdit = () => user().role !== 'cuidador';
  const width = () => document.getElementById('viewport-shell').getBoundingClientRect().width;
  const isMobile = () => width() < 768;
  const isNarrow = () => width() < 1200;

  const style = document.createElement('style');
  style.textContent = __CSS__;
  document.head.appendChild(style);

  const P = {plus:'<path d="M12 5v14M5 12h14"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',more:'<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',grip:'<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',up:'<path d="m6 15 6-6 6 6"/>',down:'<path d="m6 9 6 6 6-6"/>',x:'<path d="m6 6 12 12M6 18 18 6"/>',trash:'<path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13"/>',left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',alert:'<path d="M12 3 2 20h20zM12 10v4m0 3v.5"/>',pause:'<circle cx="12" cy="12" r="9"/><path d="M10 9v6m4-6v6"/>',play:'<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>',history:'<path d="M3 10a9 9 0 1 1 1 8M3 4v6h6M12 7v5l3 2"/>'};
  const ic = (n) => '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + P[n] + '</svg>';
  const TYPES = {text:'Texto curto',textarea:'Texto longo',integer:'Número inteiro',decimal:'Número decimal',single:'Escolha única',multiple:'Múltipla escolha',yesno:'Sim/Não',time:'Horário'};
  const num = (v) => (v == null ? '' : String(v).replace('.', ','));
  const norm = (s) => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const clone = (x) => JSON.parse(JSON.stringify(x));
  let K = 0;
  const F = (label, type, o = {}) => Object.assign({key: 'k' + (K++), label, type, unit: null, group: null, required: false, min: null, max: null, options: []}, o);
  const S = (label, opts, o = {}) => F(label, 'single', Object.assign({options: opts}, o));
  const M = (label, opts, o = {}) => F(label, 'multiple', Object.assign({options: opts}, o));
  const OBS = () => F('Observações', 'textarea');
  const T = [
    {name:'Sinais vitais',description:'Faixas de exemplo; valide com a equipe antes do uso real.',fields:[F('Temperatura','decimal',{unit:'°C',min:35,max:36.9,required:true}),F('Frequência cardíaca (FC)','integer',{unit:'bpm',min:60,max:100,required:true}),F('Frequência respiratória (FR)','integer',{unit:'resp/min',min:12,max:20,required:true}),F('Saturação','integer',{unit:'%',min:91,max:100,required:true}),F('Sistólica','decimal',{unit:'mmHg',group:'Pressão arterial',min:90,max:140,required:true}),F('Diastólica','decimal',{unit:'mmHg',group:'Pressão arterial',min:60,max:90,required:true})]},
    {name:'Mobilidade e auxílio',description:null,fields:[S('Mobilidade',['Deambula','Cadeirante','Andador','Acamado(a)']),S('Auxílio',['Com auxílio','Sozinho(a)']),OBS()]},
    {name:'Higiene, pele e unhas',description:null,fields:[S('Higiene corporal',['Banho de aspersão com auxílio','Banho de aspersão sem auxílio','Banho no leito','Banho na cadeira']),F('Higiene bucal, quantas vezes','integer'),M('Outros cuidados',['Corte de cabelo','Barba','Depilação íntima']),S('Pele',['Íntegra','Com lesão']),F('Local da lesão','text'),F('Material utilizado','text'),M('Unhas',['Corte das unhas das mãos','Corte das unhas dos pés','Esmalte nas mãos e pés']),F('Feridas entre os dedos dos pés','yesno')]},
    {name:'Eliminações',description:null,fields:[M('Forma',['Espontânea','Em fralda','Uripen','SVD','SVA','Cistostomia'],{group:'Urinária'}),M('Alterações',['Sem alteração','Retenção','Incontinência'],{group:'Urinária'}),S('Odor',['Característico','Fétido'],{group:'Urinária'}),M('Características da diurese',['Clara','Turva','Concentrada','Com grumos'],{group:'Urinária'}),M('Local',['Vaso sanitário','Em fralda'],{group:'Fecal'}),S('Odor',['Característico','Fétido'],{group:'Fecal'}),M('Aspecto',['Ausente','Pastosa','Fecaloma','Constipação','Diarreia','Melena'],{group:'Fecal'}),F('Observações e drenagem','textarea')]},
    {name:'Sono e repouso',description:null,fields:[F('Horário em que dormiu','time'),M('Ocorrências',['Insônia','Agitação','Agressividade']),OBS()]},
    {name:'Evolução diária',description:null,fields:[F('Evolução e observações','textarea',{required:true}),F('Intercorrências','textarea')]},
    {name:'Hidratação assistida',description:null,fields:[S('Situação',['Realizada','Não realizada'],{required:true}),F('Volume','integer',{unit:'mL'}),OBS()]},
    {name:'Glicemia',description:'Sem faixa predefinida: a equipe configura os parâmetros.',fields:[F('Glicemia','decimal',{unit:'mg/dL',required:true}),OBS()]},
    {name:'Nutrição',description:null,fields:[S('Via',['Via oral','Via enteral']),F('Fez todas as refeições','yesno'),OBS()]},
    {name:'Controle diário',description:'Colunas da folha mensal de controle da casa.',fields:[F('Sistólica','decimal',{unit:'mmHg',group:'Pressão arterial',min:90,max:140}),F('Diastólica','decimal',{unit:'mmHg',group:'Pressão arterial',min:60,max:90}),F('Frequência cardíaca (FC)','integer',{unit:'bpm',min:60,max:100}),F('Saturação','integer',{unit:'%',min:91,max:100}),F('Temperatura','decimal',{unit:'°C',min:35,max:36.9}),F('Glicemia','decimal',{unit:'mg/dL'}),F('Se alimentou bem','yesno'),F('Evacuou','yesno'),F('Aspecto da evacuação','text'),F('Urina SVD: aspecto, coloração e odor','text'),M('Intercorrências',['Febre','Vômito','Assadura','Lesão','Queda','Removido para P.S.']),F('Observações da intercorrência','textarea')]},
    {name:'Curativo',description:'Troca de curativo e aspecto da ferida.',version:2,builtIn:false,active:false,fields:[F('Local','text',{required:true}),S('Aspecto',['Limpo','Com secreção','Com sangramento']),F('Trocado às','time')]}
  ].map((t, i) => Object.assign({id: 't' + i, version: 1, builtIn: true, active: true}, t));
  const byId = (id) => T.find((t) => t.id === id);
  const sorted = () => T.slice().sort((a, b) => norm(a.name).localeCompare(norm(b.name)));

  // Histórico de demonstração; as edições feitas aqui acrescentam versões.
  const HIST = {};
  const when = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
  function histOf(t) {
    if (!HIST[t.id]) {
      HIST[t.id] = t.version === 2
        ? [{n:2,who:'Bruna Lima',when:'08/12/2026 15:10',sum:'Campos adicionados: Trocado às · Campos alterados: Aspecto · ordem alterada',fields:clone(t.fields)},{n:1,who:'Bruna Lima',when:'08/12/2026 14:52',sum:'Criado',fields:clone(t.fields.slice(0, 2))}]
        : [{n:1,who:'Sistema',when:'08/12/2026 09:00',sum:'Criado',fields:clone(t.fields)}];
    }
    return HIST[t.id];
  }
  function summarize(a, b) {
    const old = new Map(a.fields.map((f) => [f.key, f])), cur = new Map(b.fields.map((f) => [f.key, f]));
    const added = b.fields.filter((f) => !old.has(f.key)).map((f) => f.label), removed = a.fields.filter((f) => !cur.has(f.key)).map((f) => f.label);
    const changed = b.fields.filter((f) => old.has(f.key) && JSON.stringify(old.get(f.key)) !== JSON.stringify(f)).map((f) => f.label);
    const order = (x, y) => x.fields.filter((f) => y.fields.some((g) => g.key === f.key)).map((f) => f.key).join();
    const parts = [];
    if (a.name !== b.name) parts.push('Nome alterado');
    if ((a.description || '') !== (b.description || '')) parts.push('Descrição alterada');
    if (added.length) parts.push('Campos adicionados: ' + added.join(', '));
    if (removed.length) parts.push('Campos removidos: ' + removed.join(', '));
    if (changed.length) parts.push('Campos alterados: ' + changed.join(', '));
    if (order(a, b) !== order(b, a)) parts.push('ordem alterada');
    return parts.length ? parts.join(' · ') : 'Sem alterações de conteúdo';
  }

  function meta(f) {
    const parts = [TYPES[f.type]];
    if (f.min != null || f.max != null) parts.push(f.min != null && f.max != null ? 'faixa ' + num(f.min) + ' a ' + num(f.max) : f.min != null ? 'a partir de ' + num(f.min) : 'até ' + num(f.max));
    if (f.options.length) parts.push(f.options.length + ' alternativas');
    if (f.required) parts.push('obrigatório');
    return parts.join(' · ');
  }
  const fieldItems = (t) => { let last = null; return t.fields.map((f) => { let g = ''; if (f.group && f.group !== last) g = '<li class="grp">' + esc(f.group) + '</li>'; last = f.group; return g + '<li><strong>' + esc(f.label) + (f.unit ? ' (' + esc(f.unit) + ')' : '') + '</strong><span>' + esc(meta(f)) + '</span></li>'; }).join(''); };

  function moduleHead(desc) {
    return '<h1>Cuidados</h1><p class="lead">' + desc + '</p><nav class="ctabs" aria-label="Abas de cuidados"><span aria-disabled="true">Rotina<small>Em breve</small></span><span aria-disabled="true">Residente<small>Em breve</small></span><a href="#care-catalog" aria-current="page">Cuidados</a></nav>';
  }

  /* ---------- lista ---------- */
  const LS = {tab: 'on', q: '', open: new Set(), size: 10, page: 1, many: false};
  // Só para demonstrar a paginação: 50 cuidados a mais, ligados por um botão na própria tela.
  const EXTRA = Array.from({length: 50}, (_, i) => ({id: 'x' + i, name: 'Cuidado de exemplo ' + String(i + 1).padStart(2, '0'), description: null, version: 1, builtIn: false, active: true, fields: [F('Campo A', 'text'), F('Observações', 'textarea')]}));
  let ED = null;
  function catalog() {
    ED = null;
    const edit = canEdit(), list = (LS.many ? T.concat(EXTRA) : T).slice().sort((a, b) => norm(a.name).localeCompare(norm(b.name)));
    const on = list.filter((t) => t.active), off = list.filter((t) => !t.active);
    const matched = (LS.tab === 'on' ? on : off).filter((t) => !LS.q || norm(t.name + ' ' + (t.description || '')).includes(norm(LS.q)));
    const pages = Math.max(1, Math.ceil(matched.length / LS.size)); LS.page = Math.min(Math.max(1, LS.page), pages);
    const from = (LS.page - 1) * LS.size, shown = matched.slice(from, from + LS.size);
    const rows = shown.map((t) => {
      const menu = '<div class="pop" id="v9-pop-' + t.id + '" role="group" aria-label="Ações de ' + esc(t.name) + '">' + (edit ? '<a class="mob" href="#care-template/new/' + t.id + '">' + ic('copy') + 'Duplicar</a>' : '') + '<a href="#care-history/' + t.id + '">' + ic('history') + 'Histórico</a>' + (edit ? '<button type="button" data-v9-toggle="' + t.id + '">' + ic(t.active ? 'pause' : 'play') + (t.active ? 'Desativar' : 'Reativar') + '</button><button type="button" class="danger" data-v9-del="' + t.id + '">' + ic('trash') + 'Excluir</button>' : '') + '</div>';
      const open = LS.open.has(t.id);
      return '<details class="acc" data-v9-acc="' + t.id + '"' + (open ? ' open' : '') + '><summary><span class="acc-t"><strong>' + esc(t.name) + '</strong></span><span class="chev">' + ic('down') + '</span></summary><div class="acc-body"><p class="meta" style="margin:0"><span>' + t.fields.length + (t.fields.length === 1 ? ' campo' : ' campos') + ' · Versão ' + t.version + '</span>' + (t.active ? '' : '<span class="pill off">Indisponível</span>') + '</p>' + (t.description ? '<p class="desc" style="margin:0">' + esc(t.description) + '</p>' : '') + '<ul class="fl" aria-label="Campos de ' + esc(t.name) + '">' + fieldItems(t) + '</ul>' +
        '<div class="acts"><button class="btn sm" type="button" data-v9-pv="' + t.id + '" aria-label="Prévia de ' + esc(t.name) + '">' + ic('eye') + 'Prévia</button>' +
        (edit ? '<a class="btn sm" href="#care-template/' + t.id + '" aria-label="Editar ' + esc(t.name) + '">' + ic('edit') + 'Editar</a><a class="btn sm ghost desk" href="#care-template/new/' + t.id + '" aria-label="Duplicar ' + esc(t.name) + '">' + ic('copy') + 'Duplicar</a>' : '') +
        '<button class="iconbtn" type="button" data-v9-pop="' + t.id + '" aria-haspopup="true" aria-expanded="false" aria-label="Mais ações de ' + esc(t.name) + '">' + ic('more') + '</button>' + menu + '</div></div></details>';
    }).join('');
    let body;
    if (!list.length) body = '<div class="empty"><h3>Nenhum cuidado no catálogo</h3><p>Os modelos criados aparecem aqui para consulta e, depois, para associação aos residentes.</p>' + (edit ? '<a class="btn pri" href="#care-template/new">' + ic('plus') + 'Criar cuidado</a>' : '') + '</div>';
    else if (!matched.length) body = '<div class="empty"><h3>Nenhum cuidado encontrado</h3><p>' + (LS.q ? 'Nada corresponde a “' + esc(LS.q) + '” nesta aba.' : 'Nenhum cuidado nesta aba.') + '</p>' + (LS.q ? '<button class="btn" type="button" id="v9-clearq">Limpar busca</button>' : '') + '</div>';
    else body = rows;
    return '<div class="v9c">' + moduleHead('Modelos de formulário que serão associados aos residentes.') +
      '<section aria-labelledby="v9-sec"><div class="shead"><div><h2 class="sec" id="v9-sec">Modelos de cuidado</h2><p class="lead">Use um modelo pronto ou crie um cuidado com os campos necessários.</p></div>' + (edit ? '<a class="btn pri desk" href="#care-template/new">' + ic('plus') + 'Criar cuidado</a>' : '') + '</div>' +
      '<p class="note">' + ic('info') + '<span>As faixas iniciais são exemplos para revisão. Valide os parâmetros com a equipe antes do uso real.</span></p>' +
      '<div class="findrow"><div class="field"><label for="v9-q">Buscar cuidado</label><input id="v9-q" type="search" placeholder="Nome ou descrição" value="' + esc(LS.q) + '"></div></div>' +
      '<div class="seg" role="tablist" aria-label="Situação"><button role="tab" type="button" data-v9-tab="on" aria-selected="' + (LS.tab === 'on') + '">Disponíveis (' + on.length + ')</button><button role="tab" type="button" data-v9-tab="off" aria-selected="' + (LS.tab === 'off') + '">Indisponíveis (' + off.length + ')</button></div>' +
      '<p class="note"><button class="btn sm ghost" type="button" id="v9-many">' + (LS.many ? 'Demonstração: voltar aos modelos reais' : 'Demonstração: simular 60 cuidados para ver a paginação') + '</button></p>' +
      '<div class="countrow"><p class="count" role="status">' + (matched.length ? 'Mostrando ' + (from + 1) + '–' + (from + shown.length) + ' de ' + matched.length + (matched.length === 1 ? ' cuidado' : ' cuidados') : '0 cuidados na lista') + '</p><div class="ctrl"><div class="field inl"><label for="v9-size">Por página</label><select id="v9-size">' + [10, 30, 50].map((n) => '<option value="' + n + '"' + (n === LS.size ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></div>' + (shown.length ? '<button class="btn sm ghost" type="button" id="v9-toggleall">' + (shown.every((t) => LS.open.has(t.id)) ? 'Recolher todos' : 'Expandir todos') + '</button>' : '') + '</div></div>' + body +
      (matched.length ? '<nav class="pager" aria-label="Paginação dos cuidados"><button class="btn" type="button" id="v9-prev"' + (LS.page <= 1 ? ' disabled' : '') + '>Anterior</button><span class="pager-summary" aria-live="polite">Página ' + LS.page + ' de ' + pages + '</span><button class="btn" type="button" id="v9-next"' + (LS.page >= pages ? ' disabled' : '') + '>Próxima</button></nav>' : '') + '</section>' +
      (edit ? '<a class="fab mob" href="#care-template/new" aria-label="Criar cuidado">' + ic('plus') + '</a>' : '') + '</div>';
  }
  function bindCatalog() {
    const m = document.getElementById('screen-content');
    const q = m.querySelector('#v9-q');
    q.oninput = () => { LS.q = q.value; LS.page = 1; B.reRender(); const i = document.getElementById('v9-q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); };
    m.querySelectorAll('[data-v9-tab]').forEach((b) => { b.onclick = () => { LS.tab = b.dataset.v9Tab; LS.page = 1; B.reRender(); }; });
    m.querySelector('#v9-clearq')?.addEventListener('click', () => { LS.q = ''; LS.page = 1; B.reRender(); });
    m.querySelectorAll('details.acc').forEach((d) => d.addEventListener('toggle', () => { if (d.open) LS.open.add(d.dataset.v9Acc); else LS.open.delete(d.dataset.v9Acc); const all = document.getElementById('v9-toggleall'); if (all) all.textContent = [...m.querySelectorAll('details.acc')].every((x) => LS.open.has(x.dataset.v9Acc)) ? 'Recolher todos' : 'Expandir todos'; }));
    m.querySelector('#v9-toggleall')?.addEventListener('click', () => { const ds = [...m.querySelectorAll('details.acc')], all = !ds.every((d) => d.open); ds.forEach((d) => { d.open = all; }); });
    m.querySelector('#v9-size').onchange = (e) => { LS.size = +e.target.value; LS.page = 1; B.reRender(); document.getElementById('v9-size').focus(); };
    const top = () => document.querySelector('.v9c .countrow')?.scrollIntoView({block: 'start'});
    m.querySelector('#v9-prev')?.addEventListener('click', () => { LS.page -= 1; B.reRender(); top(); });
    m.querySelector('#v9-next')?.addEventListener('click', () => { LS.page += 1; B.reRender(); top(); });
    m.querySelector('#v9-many')?.addEventListener('click', () => { LS.many = !LS.many; LS.page = 1; B.reRender(); });
    m.querySelectorAll('[data-v9-pop]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); const p = document.getElementById('v9-pop-' + b.dataset.v9Pop); const o = p.dataset.open !== 'true'; m.querySelectorAll('.pop').forEach((x) => { x.dataset.open = 'false'; }); p.dataset.open = String(o); b.setAttribute('aria-expanded', o); }; });
    m.querySelectorAll('[data-v9-pv]').forEach((b) => { b.onclick = () => openPreview(byId(b.dataset.v9Pv) || EXTRA.find((x) => x.id === b.dataset.v9Pv)); });
    m.querySelectorAll('[data-v9-toggle]').forEach((b) => { b.onclick = () => { const t = byId(b.dataset.v9Toggle) || EXTRA.find((x) => x.id === b.dataset.v9Toggle); t.active = !t.active; B.toast(t.name + ': ' + (t.active ? 'reativado, voltou para Disponíveis.' : 'desativado, foi para Indisponíveis.')); B.reRender(); }; });
    m.querySelectorAll('[data-v9-del]').forEach((b) => { b.onclick = () => { const t = byId(b.dataset.v9Del) || EXTRA.find((x) => x.id === b.dataset.v9Del); if (!window.confirm('Excluir o cuidado “' + t.name + '”? Essa ação não pode ser desfeita.')) return; if (T.includes(t)) T.splice(T.indexOf(t), 1); else EXTRA.splice(EXTRA.indexOf(t), 1); B.toast(t.name + ': excluído.'); B.reRender(); }; });
  }
  document.addEventListener('click', () => document.querySelectorAll('.v9c .pop').forEach((x) => { x.dataset.open = 'false'; }));

  /* ---------- prévia ---------- */
  function preview(t, prefix) {
    if (!t.fields.length) return '<p class="help">Adicione pelo menos um campo para ver o formulário.</p>';
    let html = '<div class="pv"><p class="info">Teste o preenchimento. Nada desta prévia é gravado.</p>', open = null;
    t.fields.forEach((f, i) => {
      if ((f.group || null) !== open) { if (open) html += '</fieldset>'; open = f.group || null; if (open) html += '<fieldset><legend>' + esc(open) + '</legend>'; }
      const id = prefix + '-' + i, lab = esc(f.label || 'Campo sem nome') + (f.required ? ' <span class="req">*</span>' : '');
      let c;
      if (f.type === 'text') c = '<label for="' + id + '">' + lab + '</label><input type="text" id="' + id + '">';
      else if (f.type === 'textarea') c = '<label for="' + id + '">' + lab + '</label><textarea id="' + id + '" rows="3"></textarea>';
      else if (f.type === 'integer' || f.type === 'decimal') {
        const r = f.min != null && f.max != null ? 'Faixa de referência: ' + num(f.min) + ' a ' + num(f.max) : f.min != null ? 'Faixa de referência: a partir de ' + num(f.min) : f.max != null ? 'Faixa de referência: até ' + num(f.max) : '';
        c = '<label for="' + id + '">' + lab + '</label><div class="unit"><input id="' + id + '" inputmode="' + (f.type === 'integer' ? 'numeric' : 'decimal') + '" data-min="' + (f.min ?? '') + '" data-max="' + (f.max ?? '') + '" aria-describedby="' + id + '-o">' + (f.unit ? '<span>' + esc(f.unit) + '</span>' : '') + '</div>' + (r ? '<span class="range">' + r + '</span>' : '') + '<span id="' + id + '-o" aria-live="polite"></span>';
        if (prefix === 'v9side' && i === 0 && f.min != null) c = c.replace('data-min', 'value="37,8" data-min');
      } else if (f.type === 'single' || f.type === 'multiple') c = '<fieldset class="plain"><legend class="lab">' + lab + (f.type === 'multiple' ? ' <span class="opt">(marque quantas quiser)</span>' : '') + '</legend><div class="choices">' + (f.options.length ? f.options : ['Alternativa 1', 'Alternativa 2']).map((o) => '<label><input type="' + (f.type === 'single' ? 'radio' : 'checkbox') + '" name="' + id + '">' + esc(o) + '</label>').join('') + '</div></fieldset>';
      else if (f.type === 'yesno') c = '<span class="lab">' + lab + '</span><div class="yn" role="group" aria-label="' + esc(f.label) + '"><button type="button" aria-pressed="false">Sim</button><button type="button" aria-pressed="false">Não</button></div>';
      else c = '<label for="' + id + '">' + lab + '</label><input type="time" id="' + id + '" style="max-width:180px">';
      html += '<div class="q">' + c + '</div>';
    });
    if (open) html += '</fieldset>';
    return html + '</div>';
  }
  function bindPreview(root) {
    root.querySelectorAll('input[data-min]').forEach((inp) => {
      const check = () => {
        const o = document.getElementById(inp.getAttribute('aria-describedby')), v = parseFloat(inp.value.replace(',', '.'));
        const mn = inp.dataset.min === '' ? null : +inp.dataset.min, mx = inp.dataset.max === '' ? null : +inp.dataset.max;
        o.innerHTML = isNaN(v) ? '' : (mx != null && v > mx) ? '<span class="out">' + ic('alert') + 'Acima da faixa de referência. O valor pode ser registrado.</span>' : (mn != null && v < mn) ? '<span class="out">' + ic('alert') + 'Abaixo da faixa de referência. O valor pode ser registrado.</span>' : '';
      };
      inp.oninput = check; check();
    });
    root.querySelectorAll('.yn').forEach((g) => g.querySelectorAll('button').forEach((b) => { b.onclick = () => g.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); }));
  }
  function openPreview(t) {
    const d = B.dialog({title: 'Prévia — ' + t.name, body: '<div class="v9c">' + preview(t, 'v9dlg') + '</div>', confirmText: false, cancelText: 'Fechar'});
    bindPreview(d);
  }

  /* ---------- editor ---------- */
  function newEditor(ctx) {
    const isNew = ctx.id === 'new', srcId = isNew ? ctx.extra[0] : ctx.id, src = srcId ? byId(srcId) : null;
    const key = (isNew ? 'new' : 'edit') + '/' + (srcId || '');
    if (ED && ED.key === key) return;
    const copy = clone(src || {name: '', description: '', fields: [F('', 'text')]});
    if (isNew && src) { copy.name = src.name + ' — cópia'; copy.fields.forEach((f) => { f.key = 'f-' + Math.random().toString(16).slice(2, 10); }); }
    ED = {key, mode: isNew ? 'novo' : 'editar', src, data: copy, open: 0, view: 'fields', sheet: null, dirty: isNew && !!src, msg: '', err: ''};
  }
  const groupsOf = (d) => [...new Set(d.fields.map((f) => f.group).filter(Boolean))];
  function fieldBody(f, i, inSheet) {
    const id = 'v9f' + i, isNum = f.type === 'integer' || f.type === 'decimal', isCh = f.type === 'single' || f.type === 'multiple', gs = groupsOf(ED.data);
    let h = '<div class="g2"><div class="field"><label for="' + id + '-l">Nome do campo <span class="req">*</span></label><input id="' + id + '-l" data-p="label" data-i="' + i + '" value="' + esc(f.label) + '" placeholder="Ex.: Temperatura" maxlength="100"></div>' +
      '<div class="field"><label for="' + id + '-t">Tipo de resposta</label><select id="' + id + '-t" data-p="type" data-i="' + i + '">' + Object.entries(TYPES).map(([v, l]) => '<option value="' + v + '"' + (v === f.type ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
      '<div class="field"><label for="' + id + '-u">Unidade <span class="opt">(opcional)</span></label><input id="' + id + '-u" data-p="unit" data-i="' + i + '" value="' + esc(f.unit) + '" placeholder="Ex.: °C, bpm, mmHg" maxlength="30"></div>' +
      '<div class="field"><label for="' + id + '-g">Grupo <span class="opt">(opcional)</span></label><select id="' + id + '-g" data-p="group" data-i="' + i + '"><option value="">Sem grupo</option>' + gs.map((g) => '<option' + (g === f.group ? ' selected' : '') + '>' + esc(g) + '</option>').join('') + '<option value="__new">Novo grupo…</option></select><small>Campos do mesmo grupo aparecem juntos.</small></div></div>';
    if (f._lost) h += '<p class="warn">' + ic('alert') + '<span>Com o tipo “' + TYPES[f.type] + '”, ' + f._lost + ' deste campo ' + (f._lost === 'a faixa' ? 'não será salva' : 'não serão salvas') + '.</span></p>';
    if (isNum) h += '<div class="g2"><div class="field"><label for="' + id + '-mn">Mínimo de referência <span class="opt">(opcional)</span></label><input id="' + id + '-mn" inputmode="decimal" data-p="min" data-i="' + i + '" value="' + num(f.min) + '" placeholder="Sem mínimo"></div><div class="field"><label for="' + id + '-mx">Máximo de referência <span class="opt">(opcional)</span></label><input id="' + id + '-mx" inputmode="decimal" data-p="max" data-i="' + i + '" value="' + num(f.max) + '" placeholder="Sem máximo"></div></div><p class="help" style="margin:0">A faixa só indica valores fora do esperado: o registro nunca é bloqueado e ninguém é notificado.</p>';
    if (isCh) h += '<div class="field"><span class="lab" id="' + id + '-ol">Alternativas <span class="req">*</span></span><div class="chips" role="group" aria-labelledby="' + id + '-ol">' + f.options.map((o, j) => '<span class="chipo">' + esc(o) + '<button type="button" data-mvopt="' + i + ':' + j + ':-1" aria-label="Mover ' + esc(o) + ' para a esquerda"' + (j === 0 ? ' disabled' : '') + '>' + ic('left') + '</button><button type="button" data-mvopt="' + i + ':' + j + ':1" aria-label="Mover ' + esc(o) + ' para a direita"' + (j === f.options.length - 1 ? ' disabled' : '') + '>' + ic('right') + '</button><button type="button" data-rmopt="' + i + ':' + j + '" aria-label="Remover ' + esc(o) + '">' + ic('x') + '</button></span>').join('') + '<input data-addopt="' + i + '" aria-label="Adicionar alternativa" placeholder="Adicionar alternativa e Enter"></div><small>De 2 a 30 alternativas, sem repetir.</small></div>';
    h += '<label class="check"><input type="checkbox" data-p="required" data-i="' + i + '"' + (f.required ? ' checked' : '') + '>Resposta obrigatória para concluir este cuidado</label>';
    if (!inSheet) h += '<div class="fbfoot"><button class="btn sm ghost" type="button" data-rm="' + i + '">' + ic('trash') + 'Remover campo</button></div>';
    return h;
  }
  function fieldList(mobile) {
    const fs = ED.data.fields;
    return '<ul class="flist">' + fs.map((f, i) => {
      const open = !mobile && ED.open === i;
      return '<li class="fi" data-open="' + open + '" data-idx="' + i + '"><div class="fh"><button class="grip" type="button" aria-label="Arrastar ' + esc(f.label || 'campo ' + (i + 1)) + ' para reordenar" data-grip="' + i + '">' + ic('grip') + '</button><span class="num" aria-hidden="true">' + (i + 1) + '</span>' +
        '<button class="fsum" type="button" data-toggle="' + i + '" aria-expanded="' + open + '"><strong>' + esc(f.label || 'Campo sem nome') + '</strong><span>' + esc(meta(f)) + (f.group ? ' · ' + esc(f.group) : '') + '</span></button>' +
        '<span class="mv"><button class="iconbtn" type="button" data-up="' + i + '" aria-label="Subir ' + esc(f.label) + '"' + (i === 0 ? ' disabled' : '') + '>' + ic('up') + '</button><button class="iconbtn" type="button" data-down="' + i + '" aria-label="Descer ' + esc(f.label) + '"' + (i === fs.length - 1 ? ' disabled' : '') + '>' + ic('down') + '</button></span>' +
        (mobile ? ic('right') : '') + '</div>' + (open ? '<div class="fb">' + fieldBody(f, i, false) + '</div>' : '') + '</li>';
    }).join('') + '</ul><button class="btn addf" type="button" id="v9-addf">' + ic('plus') + 'Adicionar campo</button><p class="sr" aria-live="polite" id="v9-live">' + esc(ED.msg) + '</p>';
  }
  function editor() {
    const mobile = isMobile(), narrow = isNarrow(), d = ED.data;
    const title = ED.mode === 'editar' ? 'Editar cuidado' : ED.src ? 'Duplicar cuidado' : 'Novo cuidado';
    if (mobile && ED.sheet != null && d.fields[ED.sheet]) {
      const f = d.fields[ED.sheet];
      return '<div class="v9c"><div class="fsheet" role="group" aria-labelledby="v9-fst"><header><div><strong id="v9-fst">' + esc(f.label || 'Campo sem nome') + '</strong><span>Campo ' + (ED.sheet + 1) + ' de ' + d.fields.length + '</span></div></header><div class="body">' + fieldBody(f, ED.sheet, true) + '</div><footer><button class="btn ghost" type="button" data-rm="' + ED.sheet + '">' + ic('trash') + 'Remover campo</button><button class="btn pri" type="button" id="v9-done">Concluir</button></footer></div></div>';
    }
    const basics = '<div class="basics"><div class="field"><label for="v9-nm">Nome do cuidado <span class="req">*</span></label><input id="v9-nm" value="' + esc(d.name) + '" maxlength="100" placeholder="Ex.: Curativo"></div><div class="field"><label for="v9-ds">Descrição <span class="opt">(opcional)</span></label><textarea id="v9-ds" rows="2" maxlength="500" placeholder="Explique o que será registrado">' + esc(d.description) + '</textarea></div></div>';
    const fields = '<div><div class="flhead"><h3>Campos do formulário</h3><span>' + d.fields.length + ' campos</span></div><p class="help">' + (mobile ? 'Toque num campo para editar. Arraste pela alça ⠿ para mudar a ordem.' : 'Abra um campo para editar. Arraste pela alça ⠿ ou use Subir/Descer para mudar a ordem.') + '</p>' + fieldList(mobile) + '</div>';
    const pv = '<aside class="pvside" aria-labelledby="v9-pvt"><h3 id="v9-pvt">Prévia do formulário</h3><p class="help">Atualiza enquanto você edita.</p><div id="v9-pvbody">' + preview(d, 'v9side') + '</div></aside>';
    let content;
    if (!narrow) content = '<div class="ed wide"><div>' + basics + fields + '</div>' + pv + '</div>';
    else content = '<div role="tablist" class="etabs" aria-label="Editor"><button role="tab" type="button" data-v9-view="fields" aria-selected="' + (ED.view === 'fields') + '">Campos</button><button role="tab" type="button" data-v9-view="pv" aria-selected="' + (ED.view === 'pv') + '">Prévia</button></div>' + (ED.view === 'fields' ? basics + fields : pv);
    const status = ED.dirty ? 'Alterações não salvas' : ED.mode === 'editar' ? 'Versão ' + ED.src.version + ' · sem alterações' : 'Ainda não salvo';
    const sub = ED.mode === 'editar' ? 'Ao salvar, uma nova versão é criada; a anterior fica guardada no histórico.' : 'Comece pelo nome e adicione as respostas que deseja registrar.';
    return '<div class="v9c"><a class="back" href="#care-catalog">' + ic('left') + 'Cuidados</a><h1>' + title + '</h1><p class="lead" style="margin-bottom:20px">' + sub + '</p>' + (ED.err ? '<p class="warn" role="alert">' + ic('alert') + '<span>' + esc(ED.err) + '</span></p>' : '') + content +
      '<div class="savebar"><div class="st"><strong>' + esc(d.name || 'Novo cuidado') + '</strong><span role="status">' + status + '</span></div><div class="bs"><a class="btn ghost" href="#care-catalog">Descartar</a><button class="btn pri" type="button" id="v9-save">Salvar cuidado</button></div></div></div>';
  }
  function save() {
    const d = ED.data;
    if (!d.name.trim()) { ED.err = 'Informe o nome do cuidado.'; B.reRender(); document.getElementById('v9-nm')?.focus(); return; }
    if (!d.fields.length) { ED.err = 'Adicione pelo menos um campo.'; B.reRender(); return; }
    const bad = d.fields.findIndex((f) => !f.label.trim() || ((f.type === 'single' || f.type === 'multiple') && f.options.length < 2));
    if (bad >= 0) { ED.err = 'Confira o campo ' + (bad + 1) + ': nome e, nas escolhas, ao menos 2 alternativas.'; ED.open = bad; if (isMobile()) ED.sheet = bad; B.reRender(); return; }
    if (T.some((t) => t !== ED.src && norm(t.name) === norm(d.name))) { ED.err = 'Já existe um cuidado com este nome. Use outro nome.'; B.reRender(); document.getElementById('v9-nm')?.focus(); return; }
    const data = clone(d);
    data.fields.forEach((f) => { delete f._lost; if (!['integer', 'decimal'].includes(f.type)) { f.min = null; f.max = null; } if (!['single', 'multiple'].includes(f.type)) f.options = []; });
    if (ED.mode === 'editar') {
      const before = {name: ED.src.name, description: ED.src.description, fields: clone(ED.src.fields)};
      const sum = summarize(before, data);
      histOf(ED.src);
      Object.assign(ED.src, {name: data.name, description: data.description || null, fields: data.fields});
      if (sum !== 'Sem alterações de conteúdo') { ED.src.version += 1; HIST[ED.src.id].unshift({n: ED.src.version, who: user().name, when: when(), sum, fields: clone(data.fields)}); B.toast(ED.src.name + ': versão ' + ED.src.version + ' salva.'); } else B.toast(ED.src.name + ': nada mudou, nenhuma versão nova foi criada.');
    } else {
      const t = Object.assign({id: 't' + Date.now(), version: 1, builtIn: false, active: true}, {name: data.name, description: data.description || null, fields: data.fields});
      T.push(t); HIST[t.id] = [{n: 1, who: user().name, when: when(), sum: 'Criado', fields: clone(t.fields)}]; B.toast(t.name + ': cuidado criado.');
    }
    ED = null; B.go('care-catalog');
  }
  function bindEditor() {
    const m = document.getElementById('screen-content');
    const live = () => { ED.dirty = true; const b = document.getElementById('v9-pvbody'); if (b) { b.innerHTML = preview(ED.data, 'v9side'); bindPreview(b); } };
    m.querySelector('#v9-nm')?.addEventListener('input', (e) => { ED.data.name = e.target.value; ED.err = ''; live(); });
    m.querySelector('#v9-ds')?.addEventListener('input', (e) => { ED.data.description = e.target.value; live(); });
    m.querySelectorAll('[data-p]').forEach((el) => {
      const ev = el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        const f = ED.data.fields[+el.dataset.i], p = el.dataset.p;
        if (p === 'required') f.required = el.checked;
        else if (p === 'type') { f.type = el.value; const lost = []; if ((f.min != null || f.max != null) && !['integer', 'decimal'].includes(f.type)) lost.push('a faixa'); if (f.options.length && !['single', 'multiple'].includes(f.type)) lost.push('as alternativas'); f._lost = lost.join(' e '); ED.dirty = true; B.reRender(); return; }
        else if (p === 'group') { if (el.value === '__new') { const g = window.prompt('Nome do novo grupo'); f.group = g || f.group; ED.dirty = true; B.reRender(); return; } f.group = el.value || null; }
        else if (p === 'min' || p === 'max') { const v = el.value.trim(); f[p] = v === '' ? null : +v.replace(',', '.'); }
        else f[p] = el.value;
        live();
        const item = el.closest('.fi'), span = item?.querySelector('.fsum span'), st = item?.querySelector('.fsum strong');
        if (span) span.textContent = meta(f) + (f.group ? ' · ' + f.group : '');
        if (st && p === 'label') st.textContent = f.label || 'Campo sem nome';
      });
    });
    m.querySelectorAll('[data-toggle]').forEach((b) => { b.onclick = () => { const i = +b.dataset.toggle; if (isMobile()) ED.sheet = i; else ED.open = ED.open === i ? null : i; B.reRender(); }; });
    const move = (i, j) => { const fs = ED.data.fields; if (j < 0 || j >= fs.length) return; const [x] = fs.splice(i, 1); fs.splice(j, 0, x); if (ED.open === i) ED.open = j; ED.msg = 'Campo ' + (x.label || 'sem nome') + ' movido para a posição ' + (j + 1) + '.'; ED.dirty = true; B.reRender(); document.querySelector('[data-idx="' + j + '"] .fsum')?.focus(); };
    m.querySelectorAll('[data-up]').forEach((b) => { b.onclick = () => move(+b.dataset.up, +b.dataset.up - 1); });
    m.querySelectorAll('[data-down]').forEach((b) => { b.onclick = () => move(+b.dataset.down, +b.dataset.down + 1); });
    m.querySelectorAll('[data-grip]').forEach((g) => {
      g.onpointerdown = (e) => { const i = +g.dataset.grip, li = g.closest('.fi'); li.dataset.drag = 'true'; g.setPointerCapture(e.pointerId);
        g.onpointerup = (ev) => { li.dataset.drag = 'false'; const items = [...document.querySelectorAll('.v9c .fi')]; let j = items.findIndex((it) => { const r = it.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; }); if (j < 0) j = items.length - 1; else if (j > i) j--; g.onpointerup = null; if (j !== i) move(i, j); }; };
      g.onkeydown = (e) => { const i = +g.dataset.grip; if (e.key === 'ArrowUp') { e.preventDefault(); move(i, i - 1); } if (e.key === 'ArrowDown') { e.preventDefault(); move(i, i + 1); } };
    });
    m.querySelector('#v9-addf')?.addEventListener('click', () => { ED.data.fields.push(F('', 'text')); const i = ED.data.fields.length - 1; if (isMobile()) ED.sheet = i; else ED.open = i; ED.dirty = true; B.reRender(); document.getElementById('v9f' + i + '-l')?.focus(); });
    m.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { ED.data.fields.splice(+b.dataset.rm, 1); ED.sheet = null; ED.open = null; ED.dirty = true; B.reRender(); }; });
    m.querySelectorAll('[data-rmopt]').forEach((b) => { b.onclick = () => { const [i, j] = b.dataset.rmopt.split(':').map(Number); ED.data.fields[i].options.splice(j, 1); ED.dirty = true; B.reRender(); document.querySelector('[data-addopt="' + i + '"]')?.focus(); }; });
    m.querySelectorAll('[data-mvopt]').forEach((b) => { b.onclick = () => { const [i, j, dir] = b.dataset.mvopt.split(':').map(Number), o = ED.data.fields[i].options, [x] = o.splice(j, 1); o.splice(j + dir, 0, x); ED.dirty = true; B.reRender(); }; });
    m.querySelectorAll('[data-addopt]').forEach((inp) => { inp.onkeydown = (e) => { if (e.key !== 'Enter') return; e.preventDefault(); const f = ED.data.fields[+inp.dataset.addopt], v = inp.value.trim().replace(/\s+/g, ' '); if (!v) return; if (f.options.some((o) => norm(o) === norm(v))) { inp.setCustomValidity('Esta alternativa já existe.'); inp.reportValidity(); return; } f.options.push(v); ED.dirty = true; B.reRender(); document.querySelector('[data-addopt="' + inp.dataset.addopt + '"]')?.focus(); }; });
    m.querySelectorAll('[data-v9-view]').forEach((b) => { b.onclick = () => { ED.view = b.dataset.v9View; B.reRender(); }; });
    m.querySelector('#v9-done')?.addEventListener('click', () => { const i = ED.sheet; ED.sheet = null; B.reRender(); document.querySelector('[data-idx="' + i + '"] .fsum')?.focus(); });
    m.querySelector('#v9-save')?.addEventListener('click', save);
    const pvb = document.getElementById('v9-pvbody'); if (pvb) bindPreview(pvb);
  }

  /* ---------- histórico ---------- */
  function history(t) {
    const vs = histOf(t);
    return '<div class="v9c"><a class="back" href="#care-catalog">' + ic('left') + 'Cuidados</a><h1>Histórico</h1><p class="lead" style="margin-bottom:24px">' + esc(t.name) + ' · versões guardadas, da mais recente à mais antiga.</p><ol class="vlist">' +
      vs.map((v, k) => '<li><div class="vrow"><h3>Versão ' + v.n + (k === 0 ? ' <span class="pill">atual</span>' : '') + '</h3><span class="vwho">' + esc(v.who) + ' · ' + v.when + '</span></div><p class="vsum">' + esc(v.sum) + '</p><details class="fields"' + (k === 1 ? ' open' : '') + '><summary>Ver campos desta versão</summary><ul>' + fieldItems({fields: v.fields}) + '</ul></details></li>').join('') + '</ol></div>';
  }

  /* ---------- rotas ---------- */
  const notFound = () => '<div class="v9c"><a class="back" href="#care-catalog">' + ic('left') + 'Cuidados</a><h1>Cuidado não encontrado</h1></div>';
  B.pages['care-catalog'] = {render() { return catalog(); }, bind() { bindCatalog(); }};
  B.pages['care-template'] = {
    render(ctx) {
      const src = ctx.id === 'new' ? ctx.extra[0] : ctx.id;
      if (src && !byId(src)) return notFound();
      if (!canEdit()) return '<div class="v9c"><a class="back" href="#care-catalog">' + ic('left') + 'Cuidados</a><h1>Novo cuidado</h1><p role="alert">Seu perfil pode consultar os cuidados, mas não criar nem editar.</p></div>';
      newEditor(ctx);
      return editor();
    },
    bind() { if (ED && canEdit()) bindEditor(); }
  };
  B.pages['care-history'] = {render(ctx) { const t = byId(ctx.id); return t ? history(t) : notFound(); }, bind() {}};
  B.routeInfo.splice(B.routeInfo.length - 1, 0, ['care-history', 'Histórico do cuidado', 'Cuidados', 'Versões guardadas de um modelo de cuidado.']);
  B.routeInfo.forEach((row) => {
    if (row[0] === 'care-catalog') { row[1] = 'Cuidados'; row[3] = 'Catálogo de modelos de cuidado; abas Rotina e Residente em breve.'; }
    if (row[0] === 'care-template') { row[1] = 'Cadastro de cuidado'; row[3] = 'Campos, grupos, tipos e faixas de referência, com prévia.'; }
  });

  // Moldura da V8 nas telas de cuidados; "Cuidados" do menu abre o catálogo em todas as telas.
  const previousShell = B.shell, CARE = ['care-catalog', 'care-template', 'care-history'];
  B.shell = function (html, route) {
    const care = CARE.includes(route);
    let out = previousShell(html, care ? 'residents' : route);
    if (out == null) return null;
    out = out.replace(/href="#care"/g, 'href="#care-catalog"');
    if (!care) return out;
    out = out.replace(/(<a href="#residents")( aria-current="page")/g, '$1')
      .replace('<a href="#care-catalog">', '<a href="#care-catalog" aria-current="page">')
      .replace('data-action="v8-more">', 'data-action="v8-more" aria-current="page">')
      .replace(/(<div class="context"><strong>[^<]*<\/strong><br><span>)[^<]*(<\/span>)/, '$1Cuidados$2');
    if (route === 'care-template') out = out.replace(/<nav class="app-bottom-nav"[\s\S]*?<\/nav>/, '');
    return out;
  };
  const previousDialog = B.dialog;
  B.dialog = function (opts) {
    if (opts && opts.title === 'Mais opções' && opts.body) opts.body = opts.body.replace(/href="#care"/g, 'href="#care-catalog"');
    return previousDialog(opts);
  };
  const refresh = () => { if (CARE.includes(B.current && B.current.route)) B.reRender(); };
  window.addEventListener('resize', refresh);
  document.getElementById('device-picker')?.addEventListener('change', () => setTimeout(refresh, 0));

  const previousMap = B.pages.map;
  B.pages.map = {
    render(ctx) { return '<section class="review-note" aria-label="Versão 9"><strong>Versão 9 · catálogo de cuidados.</strong> Só as telas Cuidados (catálogo), Cadastro de cuidado e o novo Histórico do cuidado mudam, conforme o protótipo aprovado: abas Rotina e Residente em breve, lista com busca e Disponíveis/Indisponíveis, Prévia, menu ⋯, editor com prévia ao lado e folha do campo no celular. Os dados são de demonstração. Para comparar, abra também o wireframe da versão anterior.</section>' + previousMap.render(ctx); },
    bind(ctx) { previousMap.bind(ctx); }
  };
})(window.Belotti);
</script>
