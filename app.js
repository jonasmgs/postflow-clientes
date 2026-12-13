const STORAGE_KEY = 'postflow-clientes-v1';
const ORDER_STATUSES = ['Novo','Em produção','Aguardando aprovação','Aprovado','Publicado','Cancelado'];
const LEAD_STATUSES = ['Novo','Em atendimento','Proposta enviada','Fechado','Perdido'];
const titles = {dashboard:'Visão geral',clients:'Clientes',accounts:'Contas sociais',orders:'Pedidos de posts',leads:'Leads',queue:'Fila do Muse',capture:'Captação pública'};
let currentView = 'dashboard';
let orderFilter = 'Todos';
let editing = null;

const seed = () => ({
  clients:[
    {id:'cliente-piloto',name:'Cliente Piloto',segment:'Comércio local',contact:'Responsável da empresa',phone:'',email:'',notes:'Primeiro cliente para validar o fluxo.',status:'Ativo'},
    {id:'empresa-exemplo',name:'Empresa Exemplo',segment:'Serviços',contact:'Equipe comercial',phone:'',email:'',notes:'Dados de demonstração editáveis.',status:'Ativo'}
  ],
  accounts:[
    {id:'conta-1',clientId:'cliente-piloto',platform:'Instagram',handle:'@cliente.piloto',url:'',access:'Convite de administrador',status:'Pendente'},
    {id:'conta-2',clientId:'cliente-piloto',platform:'Facebook',handle:'Página Cliente Piloto',url:'',access:'Convite de administrador',status:'Pendente'}
  ],
  orders:[
    {id:'pedido-1',clientId:'cliente-piloto',title:'Apresentação da empresa',platform:'Instagram + Facebook',format:'Post com arte',objective:'Gerar reconhecimento e mensagens',brief:'Mostrar diferenciais e chamar para o WhatsApp.',due:'2026-12-16',status:'Aguardando aprovação',caption:'',publishedUrl:''},
    {id:'pedido-2',clientId:'empresa-exemplo',title:'Oferta da semana',platform:'Instagram',format:'Reels',objective:'Gerar leads',brief:'Vídeo curto com benefício principal e chamada para contato.',due:'2026-12-18',status:'Novo',caption:'',publishedUrl:''}
  ],
  leads:[
    {id:'lead-1',clientId:'cliente-piloto',name:'Interessado de exemplo',phone:'(51) 99999-0000',interest:'Quer saber preço e prazo.',source:'Post de apresentação',status:'Novo',createdAt:'2026-12-12'}
  ]
});

const remote = Boolean(window.PostFlowSupabase && window.PostFlowSupabase.isConfigured());
const captureSlug = new URLSearchParams(location.search).get('capture') || '';
let session = null;
let queueJobs = [];
let db = remote ? {clients:[],accounts:[],orders:[],leads:[]} : load();
function load(){
  try { const raw = localStorage.getItem(STORAGE_KEY); if(raw) return normalize(JSON.parse(raw)); } catch(e) {}
  return seed();
}
function normalize(data){
  const base = seed();
  return {clients:data.clients||base.clients,accounts:data.accounts||[],orders:data.orders||[],leads:data.leads||[]};
}
function save(){ if(!remote) localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); render(); }
async function refreshRemote(){
  if(!remote || !session) return;
  const [data, jobs] = await Promise.all([window.PostFlowSupabase.loadAll(), window.PostFlowSupabase.listQueue()]);
  db = normalize(data); queueJobs = jobs || []; render();
}
async function remoteWrite(fn, okMessage){
  try { await fn(); await refreshRemote(); if(okMessage) toast(okMessage); }
  catch(e){ console.error(e); toast('Erro: '+(e.message||e)); await refreshRemote().catch(()=>{}); }
}
function uid(){ return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)+Math.random().toString(36).slice(2); }
function esc(value=''){ return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function clientName(id){ return db.clients.find(c=>c.id===id)?.name || 'Cliente removido'; }
function query(){ return document.querySelector('#globalSearch').value.trim().toLowerCase(); }
function matches(obj){ const q=query(); return !q || JSON.stringify(obj).toLowerCase().includes(q) || clientName(obj.clientId).toLowerCase().includes(q); }
function badgeClass(status){ if(['Publicado','Fechado','Ativo','Conectada'].includes(status)) return 'green'; if(['Aguardando aprovação','Pendente','Em produção','Em atendimento'].includes(status)) return 'amber'; if(['Cancelado','Perdido'].includes(status)) return 'red'; return ''; }
function toast(message){ const el=document.querySelector('#toast'); el.textContent=message; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),2800); }
function empty(text){ return `<div class="empty">${esc(text)}</div>`; }
function formatDate(value){ if(!value) return 'Sem prazo'; const d=new Date(value+'T12:00:00'); return Number.isNaN(d) ? value : d.toLocaleDateString('pt-BR'); }

function render(){
  document.querySelector('#pageTitle').textContent = titles[currentView];
  document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active', v.id===`view-${currentView}`));
  document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active', b.dataset.view===currentView));
  renderStats(); renderDashboard(); renderClients(); renderAccounts(); renderOrders(); renderLeads(); renderQueue(); renderCaptureClients();
}
function renderStats(){
  const approved=db.orders.filter(o=>o.status==='Aprovado').length;
  const waiting=db.orders.filter(o=>o.status==='Aguardando aprovação').length;
  const newLeads=db.leads.filter(l=>l.status==='Novo').length;
  document.querySelector('#stats').innerHTML = [
    ['Clientes ativos',db.clients.filter(c=>c.status==='Ativo').length,'empresas cadastradas'],
    ['Pedidos abertos',db.orders.filter(o=>!['Publicado','Cancelado'].includes(o.status)).length,`${waiting} aguardando aprovação`],
    ['Prontos p/ publicar',approved,'aprovados pelo cliente'],
    ['Leads novos',newLeads,'aguardando atendimento']
  ].map(([label,value,small])=>`<article class="stat"><span>${label}</span><strong>${value}</strong><small>${small}</small></article>`).join('');
}
function orderCard(order, queue=false){
  return `<article class="row-card">
    <div><h3>${esc(order.title)}</h3><p><strong>${esc(clientName(order.clientId))}</strong> · ${esc(order.platform)} · ${esc(order.format)}</p>
    <p>${esc(order.objective)}</p><p>${esc(order.brief)}</p>
    <div class="meta"><span class="badge ${badgeClass(order.status)}">${esc(order.status)}</span><span class="badge gray">Prazo: ${formatDate(order.due)}</span>${order.publishedUrl?`<a class="badge green" href="${esc(order.publishedUrl)}" target="_blank" rel="noopener">Ver publicação</a>`:''}</div></div>
    <div>
      <select class="status-select" data-order-status="${order.id}" aria-label="Status do pedido">${ORDER_STATUSES.map(s=>`<option ${s===order.status?'selected':''}>${s}</option>`).join('')}</select>
      <div class="actions"><button class="btn small ghost" data-edit="order:${order.id}">Editar</button>${queue?`<button class="btn small primary" data-publish="${order.id}">Registrar publicação</button>`:''}<button class="btn small danger" data-delete="order:${order.id}">Excluir</button></div>
    </div></article>`;
}
function leadCard(lead){
  return `<article class="row-card"><div><h3>${esc(lead.name)}</h3><p><strong>${esc(clientName(lead.clientId))}</strong> · ${esc(lead.phone)}</p><p>${esc(lead.interest)}</p>
  <div class="meta"><span class="badge ${badgeClass(lead.status)}">${esc(lead.status)}</span><span class="badge gray">Origem: ${esc(lead.source||'Manual')}</span><span class="badge gray">${formatDate(lead.createdAt)}</span></div></div>
  <div><select class="status-select" data-lead-status="${lead.id}">${LEAD_STATUSES.map(s=>`<option ${s===lead.status?'selected':''}>${s}</option>`).join('')}</select>
  <div class="actions"><button class="btn small ghost" data-edit="lead:${lead.id}">Editar</button><button class="btn small danger" data-delete="lead:${lead.id}">Excluir</button></div></div></article>`;
}
function renderDashboard(){
  const upcoming=db.orders.filter(o=>matches(o)&&!['Publicado','Cancelado'].includes(o.status)).slice(0,4);
  document.querySelector('#upcomingOrders').innerHTML = upcoming.length ? upcoming.map(o=>orderCard(o)).join('') : empty('Nenhum pedido aberto.');
  const leads=db.leads.filter(matches).slice(-4).reverse();
  document.querySelector('#recentLeads').innerHTML = leads.length ? leads.map(leadCard).join('') : empty('Nenhum lead ainda.');
}
function renderClients(){
  const items=db.clients.filter(matches);
  document.querySelector('#clientsGrid').innerHTML = items.length ? items.map(c=>{
    const accounts=db.accounts.filter(a=>a.clientId===c.id).length, orders=db.orders.filter(o=>o.clientId===c.id).length, leads=db.leads.filter(l=>l.clientId===c.id).length;
    return `<article class="card entity-card"><h3>${esc(c.name)}</h3><p>${esc(c.segment)} · ${esc(c.contact)}</p><p>${esc(c.phone||'Sem telefone')} ${c.email?'· '+esc(c.email):''}</p><p>${esc(c.notes)}</p>
    <div class="meta"><span class="badge ${badgeClass(c.status)}">${esc(c.status)}</span><span class="badge gray">${accounts} contas</span><span class="badge gray">${orders} pedidos</span><span class="badge gray">${leads} leads</span></div>
    <div class="actions"><button class="btn small ghost" data-edit="client:${c.id}">Editar</button><button class="btn small danger" data-delete="client:${c.id}">Excluir</button></div></article>`;
  }).join('') : empty('Nenhum cliente encontrado.');
}
function renderAccounts(){
  const items=db.accounts.filter(matches);
  document.querySelector('#accountsGrid').innerHTML = items.length ? items.map(a=>`<article class="card entity-card"><h3>${esc(a.platform)}</h3><p><strong>${esc(clientName(a.clientId))}</strong></p><p>${esc(a.handle)}</p><p>Acesso: ${esc(a.access)}</p>
  <div class="meta"><span class="badge ${badgeClass(a.status)}">${esc(a.status)}</span>${a.url?`<a class="badge" href="${esc(a.url)}" target="_blank" rel="noopener">Abrir perfil</a>`:''}</div>
  <div class="actions"><button class="btn small ghost" data-edit="account:${a.id}">Editar</button><button class="btn small danger" data-delete="account:${a.id}">Excluir</button></div></article>`).join('') : empty('Nenhuma conta cadastrada.');
}
function renderOrders(){
  document.querySelector('#orderFilters').innerHTML=['Todos',...ORDER_STATUSES].map(s=>`<button class="filter ${s===orderFilter?'active':''}" data-filter="${s}">${s}</button>`).join('');
  const items=db.orders.filter(o=>matches(o)&&(orderFilter==='Todos'||o.status===orderFilter));
  document.querySelector('#ordersList').innerHTML=items.length?items.map(o=>orderCard(o)).join(''):empty('Nenhum pedido neste filtro.');
}
function renderLeads(){
  const items=db.leads.filter(matches).slice().reverse();
  document.querySelector('#leadsList').innerHTML=items.length?items.map(leadCard).join(''):empty('Nenhum lead encontrado.');
}
const JOB_LABELS={produce_post:'Produzir post',publish_post:'Publicar post aprovado',capture_leads:'Captar leads',custom:'Tarefa'};
const JOB_STATUS={queued:'Na fila',claimed:'Pego pelo Muse',running:'Executando',waiting_approval:'Aguardando aprovação'};
function renderQueue(){
  if(remote){
    const jobs=queueJobs.filter(j=>matches(j));
    document.querySelector('#queueList').innerHTML=jobs.length?jobs.map(j=>{
      const order=db.orders.find(o=>o.id===j.post_order_id);
      return `<article class="row-card"><div><h3>${esc(JOB_LABELS[j.job_type]||j.job_type)}: ${esc(order?order.title:(j.payload&&j.payload.title)||'')}</h3>
      <p><strong>${esc(clientName(j.client_id))}</strong>${order?' · '+esc(order.platform)+' · '+esc(order.format):''}</p>
      <div class="meta"><span class="badge amber">${esc(JOB_STATUS[j.status]||j.status)}</span><span class="badge gray">Tentativas: ${j.attempts||0}</span>${order?`<span class="badge gray">Pedido: ${esc(order.status)}</span>`:''}</div></div></article>`;
    }).join(''):empty('Fila vazia. Pedido novo gera job de produção; aprovado gera job de publicação.');
    return;
  }
  const items=db.orders.filter(o=>matches(o)&&o.status==='Aprovado');
  document.querySelector('#queueList').innerHTML=items.length?items.map(o=>orderCard(o,true)).join(''):empty('Nenhum pedido aprovado aguardando publicação.');
}
function renderCaptureClients(){
  const select=document.querySelector('#captureForm select[name=clientId]');
  const current=select.value;
  select.innerHTML=db.clients.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('');
  if(current) select.value=current;
}

const schemas={
  client:{title:'cliente',fields:[['name','Nome da empresa','text',true],['segment','Segmento','text'],['contact','Responsável','text'],['phone','Telefone/WhatsApp','tel'],['email','E-mail','email'],['status','Status','select',['Ativo','Pausado','Encerrado']],['slug','Slug da captação pública','text'],['captureEnabled','Captação pública ativa','select',['false','true']],['notes','Observações','textarea']]},
  account:{title:'conta social',fields:[['clientId','Cliente','client',true],['platform','Plataforma','select',['Instagram','Facebook','TikTok','Google Perfil da Empresa','YouTube','Outra']],['handle','Perfil ou página','text',true],['url','Link do perfil','url'],['access','Método de acesso','select',['Convite de administrador','Acesso assistido','Conexão oficial','A definir']],['status','Status','select',['Pendente','Conectada','Pausada']]]},
  order:{title:'pedido de post',fields:[['clientId','Cliente','client',true],['title','Título do pedido','text',true],['platform','Canal','select',['Instagram','Facebook','Instagram + Facebook','TikTok','Google Perfil da Empresa','Outro']],['format','Formato','select',['Post com arte','Carrossel','Reels','Story','Vídeo','Texto']],['objective','Objetivo','text'],['due','Prazo','date'],['status','Status','select',ORDER_STATUSES],['brief','Briefing','textarea'],['caption','Legenda aprovada','textarea'],['publishedUrl','Link da publicação','url']]},
  lead:{title:'lead',fields:[['clientId','Cliente','client',true],['name','Nome','text',true],['phone','WhatsApp','tel',true],['source','Origem','text'],['status','Status','select',LEAD_STATUSES],['interest','Interesse','textarea']]}
};
const collections={client:'clients',account:'accounts',order:'orders',lead:'leads'};
function openDialog(type,id=null){
  editing={type,id};
  const schema=schemas[type];
  const item=id?db[collections[type]].find(x=>x.id===id):{};
  document.querySelector('#dialogTitle').textContent=`${id?'Editar':'Novo'} ${schema.title}`;
  document.querySelector('#dialogFields').innerHTML=schema.fields.map(([name,label,kind,optionsOrRequired])=>{
    const required=optionsOrRequired===true?'required':'';
    const wide=kind==='textarea'?'wide':'';
    let control='';
    if(kind==='select') control=`<select name="${name}">${optionsOrRequired.map(o=>`<option ${item[name]===o?'selected':''}>${o}</option>`).join('')}</select>`;
    else if(kind==='client') control=`<select name="${name}" required>${db.clients.map(c=>`<option value="${c.id}" ${item[name]===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select>`;
    else if(kind==='textarea') control=`<textarea name="${name}" rows="4">${esc(item[name]||'')}</textarea>`;
    else control=`<input name="${name}" type="${kind}" value="${esc(item[name]||'')}" ${required}>`;
    return `<label class="${wide}">${label}${control}</label>`;
  }).join('');
  document.querySelector('#entityDialog').showModal();
}
async function saveDialog(event){
  event.preventDefault();
  const form=document.querySelector('#entityForm');
  if(!form.reportValidity()) return;
  const data=Object.fromEntries(new FormData(form).entries());
  if('captureEnabled' in data) data.captureEnabled = data.captureEnabled==='true';
  document.querySelector('#entityDialog').close();
  if(remote){
    const kind=collections[editing.type];
    await remoteWrite(()=> editing.id
      ? window.PostFlowSupabase.update(kind,editing.id,data)
      : window.PostFlowSupabase.create(kind,data), 'Registro salvo no banco.');
    return;
  }
  const collection=db[collections[editing.type]];
  if(editing.id){ Object.assign(collection.find(x=>x.id===editing.id),data); }
  else { collection.push({id:uid(),createdAt:new Date().toISOString().slice(0,10),...data}); }
  save(); toast('Registro salvo.');
}

document.addEventListener('click',event=>{
  const nav=event.target.closest('[data-view]'); if(nav){currentView=nav.dataset.view;render();return;}
  const go=event.target.closest('[data-go]'); if(go){currentView=go.dataset.go;render();return;}
  const create=event.target.closest('[data-create]'); if(create){openDialog(create.dataset.create);return;}
  const edit=event.target.closest('[data-edit]'); if(edit){const [type,id]=edit.dataset.edit.split(':');openDialog(type,id);return;}
  const del=event.target.closest('[data-delete]'); if(del){const [type,id]=del.dataset.delete.split(':');if(confirm('Excluir este registro?')){if(remote){remoteWrite(()=>window.PostFlowSupabase.remove(collections[type],id),'Registro excluído.');}else{db[collections[type]]=db[collections[type]].filter(x=>x.id!==id);save();toast('Registro excluído.');}}return;}
  const filter=event.target.closest('[data-filter]'); if(filter){orderFilter=filter.dataset.filter;renderOrders();return;}
  const publish=event.target.closest('[data-publish]'); if(publish){const order=db.orders.find(o=>o.id===publish.dataset.publish);const url=prompt('Cole o link da publicação já feita:');if(url){if(remote){remoteWrite(()=>window.PostFlowSupabase.update('orders',order.id,{publishedUrl:url,status:'Publicado'}),'Publicação registrada.');}else{order.publishedUrl=url;order.status='Publicado';save();toast('Publicação registrada.');}}return;}
});
document.addEventListener('change',event=>{
  if(event.target.matches('[data-order-status]')){
    const id=event.target.dataset.orderStatus, status=event.target.value;
    if(remote) remoteWrite(()=>window.PostFlowSupabase.update('orders',id,{status}),'Status atualizado.');
    else {db.orders.find(o=>o.id===id).status=status;save();}
  }
  if(event.target.matches('[data-lead-status]')){
    const id=event.target.dataset.leadStatus, status=event.target.value;
    if(remote) remoteWrite(()=>window.PostFlowSupabase.update('leads',id,{status}),'Status atualizado.');
    else {db.leads.find(l=>l.id===id).status=status;save();}
  }
});
document.querySelector('#primaryAction').addEventListener('click',()=>openDialog('order'));
document.querySelector('#globalSearch').addEventListener('input',render);
document.querySelector('#saveEntityBtn').addEventListener('click',saveDialog);
document.querySelector('#captureForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const data=Object.fromEntries(new FormData(event.target).entries());
  if(remote){
    const client=db.clients.find(c=>c.id===data.clientId);
    const slug=captureSlug || (client && client.slug);
    try{
      if(slug) await window.PostFlowSupabase.submitPublicLead(slug,data.name,data.phone,data.interest);
      else await window.PostFlowSupabase.create('leads',{...data,source:'Página de captação',status:'Novo'});
      event.target.reset(); toast('Solicitação enviada. Obrigado!');
      if(session) await refreshRemote();
    }catch(e){ console.error(e); toast('Não foi possível enviar: '+(e.message||e)); }
    return;
  }
  db.leads.push({id:uid(),...data,source:'Página de captação',status:'Novo',createdAt:new Date().toISOString().slice(0,10)});
  event.target.reset(); save(); toast('Solicitação enviada. Obrigado!');
});
document.querySelector('#exportBtn').addEventListener('click',()=>{
  const blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='postflow-clientes-backup.json';a.click();URL.revokeObjectURL(a.href);
});
document.querySelector('#importInput').addEventListener('change',async event=>{
  if(remote){ toast('Importação desligada no modo banco (evita duplicar). Use Exportar para backup.'); event.target.value=''; return; }
  const file=event.target.files[0]; if(!file)return;
  try{db=normalize(JSON.parse(await file.text()));save();toast('Dados importados.');}catch(e){alert('Arquivo inválido.');}
});
document.querySelector('#refreshQueueBtn').addEventListener('click',()=>{
  if(remote) remoteWrite(async()=>{},'Fila atualizada.'); else renderQueue();
});
document.querySelector('#logoutBtn').addEventListener('click',async()=>{
  await window.PostFlowSupabase.signOut(); session=null; location.reload();
});
// Modos da tela de acesso: login, cadastro e definir senha (convite/recuperação).
let authMode='login';
function setAuthMode(mode,info=''){
  authMode=mode;
  const setPassword=mode==='set-password';
  document.querySelector('#loginTitle').textContent=
    setPassword?'Definir senha':mode==='signup'?'Criar conta':'Entrar';
  document.querySelector('#loginHint').textContent=
    setPassword?'Você chegou pelo link do convite/e-mail. Crie a senha da sua conta para entrar.'
    :mode==='signup'?'Cadastre e-mail e senha. A conta só enxerga a empresa depois que o administrador ligar seu acesso.'
    :'Use a conta do sistema criada por convite. Cliente só vê a própria empresa.';
  document.querySelector('#loginEmailLabel').hidden=setPassword;
  document.querySelector('#loginEmailLabel input').required=!setPassword;
  document.querySelector('#loginPasswordLabel').firstChild.textContent=setPassword||mode==='signup'?'Nova senha':'Senha';
  document.querySelector('#loginPasswordLabel input').autocomplete=setPassword||mode==='signup'?'new-password':'current-password';
  document.querySelector('#loginConfirmLabel').hidden=!setPassword&&mode!=='signup';
  document.querySelector('#loginConfirmLabel input').required=setPassword||mode==='signup';
  document.querySelector('#loginSubmit').textContent=
    setPassword?'Salvar senha e entrar':mode==='signup'?'Cadastrar':'Entrar';
  document.querySelector('#authModeToggle').textContent=mode==='signup'?'Já tenho conta':'Criar conta';
  document.querySelector('#forgotPasswordBtn').hidden=setPassword;
  document.querySelector('#authModeToggle').hidden=setPassword;
  document.querySelector('#loginError').textContent='';
  document.querySelector('#loginInfo').textContent=info;
  document.querySelector('#loginOverlay').hidden=false;
}
function friendlyAuthError(e){
  const msg=String((e&&e.message)||e||'');
  if(/invalid login credentials/i.test(msg))
    return 'E-mail ou senha inválidos. Se você foi convidado e ainda não definiu a senha, toque em “Primeiro acesso / esqueci a senha”.';
  if(/email not confirmed/i.test(msg))
    return 'E-mail ainda não confirmado. Abra o link enviado para seu e-mail ou toque em “Primeiro acesso / esqueci a senha”.';
  if(/signups? not allowed|signup.*disabled/i.test(msg))
    return 'Cadastro fechado no momento: a entrada é por convite. Use “Primeiro acesso / esqueci a senha” com o e-mail convidado.';
  if(/password.*(at least|6|weak|short)/i.test(msg))
    return 'Senha fraca ou curta: use pelo menos 6 caracteres, misturando letras e números.';
  if(/rate limit|too many/i.test(msg))
    return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.';
  return msg;
}
document.querySelector('#authModeToggle').addEventListener('click',()=>{
  setAuthMode(authMode==='signup'?'login':'signup');
});
document.querySelector('#forgotPasswordBtn').addEventListener('click',async()=>{
  const email=document.querySelector('#loginEmailLabel input').value.trim();
  const err=document.querySelector('#loginError'), info=document.querySelector('#loginInfo');
  err.textContent=''; info.textContent='';
  if(!email){ err.textContent='Digite seu e-mail acima primeiro.'; return; }
  try{
    await window.PostFlowSupabase.requestPasswordReset(email);
    info.textContent='Enviamos um link para '+email+'. Abra o e-mail, toque no link e defina sua senha aqui. Confira também o spam.';
  }catch(e){ err.textContent=friendlyAuthError(e); }
});
document.querySelector('#loginForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const data=Object.fromEntries(new FormData(event.target).entries());
  const err=document.querySelector('#loginError'), info=document.querySelector('#loginInfo');
  err.textContent=''; info.textContent='';
  const submit=document.querySelector('#loginSubmit'); submit.disabled=true;
  try{
    if(authMode==='set-password'){
      if(data.password!==data.confirmPassword) throw new Error('As senhas não conferem.');
      await window.PostFlowSupabase.updatePassword(data.password);
      session=await window.PostFlowSupabase.getSession();
      document.querySelector('#loginOverlay').hidden=true;
      toast('Senha definida. Bem-vindo!');
      await afterLogin();
    }else if(authMode==='signup'){
      if(data.password!==data.confirmPassword) throw new Error('As senhas não conferem.');
      const result=await window.PostFlowSupabase.signUp(data.email.trim(),data.password);
      const identities=result&&result.user&&result.user.identities;
      if(result&&result.user&&Array.isArray(identities)&&identities.length===0){
        // E-mail já convidado/cadastrado: não cria outra conta nem senha.
        setAuthMode('login');
        document.querySelector('#loginEmailLabel input').value=data.email.trim();
        info.textContent='Este e-mail já tem convite/conta. Toque em “Primeiro acesso / esqueci a senha” para receber o link e definir sua senha.';
      }else if(result&&result.session){
        session=result.session;
        document.querySelector('#loginOverlay').hidden=true;
        await afterLogin();
      }else{
        setAuthMode('login');
        document.querySelector('#loginEmailLabel input').value=data.email.trim();
        info.textContent='Conta criada! Confirme pelo link enviado para '+data.email.trim()+' e depois entre aqui.';
      }
    }else{
      const result=await window.PostFlowSupabase.signIn(data.email.trim(),data.password);
      session=result.session;
      document.querySelector('#loginOverlay').hidden=true;
      await afterLogin();
    }
  }catch(e){ err.textContent=friendlyAuthError(e); }
  finally{ submit.disabled=false; }
});
async function afterLogin(){
  const badge=document.querySelector('#modeBadge');
  badge.textContent='Banco conectado (Supabase)'; badge.className='badge green';
  document.querySelector('#userEmail').textContent=session&&session.user?session.user.email:'';
  document.querySelector('#logoutBtn').hidden=false;
  await refreshRemote();
  try{ window.PostFlowSupabase.subscribeChanges(()=>refreshRemote().catch(()=>{})); }catch(e){}
}
async function init(){
  render();
  if(!remote) return;
  if(captureSlug){
    currentView='capture'; render();
    const select=document.querySelector('#captureForm select[name=clientId]');
    select.innerHTML=`<option value="">${esc(captureSlug)}</option>`; select.disabled=true;
    return;
  }
  try{
    window.PostFlowSupabase.onAuthChange((newSession,event)=>{
      if(event==='PASSWORD_RECOVERY'&&newSession){ session=newSession; setAuthMode('set-password'); }
    });
    const callback=window.PostFlowSupabase.authCallback();
    session=await window.PostFlowSupabase.getSession();
    // Tira token/erro do hash da barra de endereço depois de consumido.
    if(callback) history.replaceState(null,'',location.pathname+location.search);
    if(callback&&callback.error){
      setAuthMode('login');
      document.querySelector('#loginError').textContent=
        'O link do e-mail expirou ou já foi usado. Toque em “Primeiro acesso / esqueci a senha” para receber um novo.';
      return;
    }
    if(callback&&(callback.type==='invite'||callback.type==='recovery')&&session){
      // Convidado/recuperação: já tem sessão do link, falta definir a senha.
      setAuthMode('set-password');
      return;
    }
    if(session) await afterLogin();
    else setAuthMode('login');
  }catch(e){
    console.error(e);
    setAuthMode('login');
    document.querySelector('#loginError').textContent='Erro ao conectar no banco: '+(e.message||e);
  }
}
init();
