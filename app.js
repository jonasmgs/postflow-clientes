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

let db = load();
function load(){
  try { const raw = localStorage.getItem(STORAGE_KEY); if(raw) return normalize(JSON.parse(raw)); } catch(e) {}
  return seed();
}
function normalize(data){
  const base = seed();
  return {clients:data.clients||base.clients,accounts:data.accounts||[],orders:data.orders||[],leads:data.leads||[]};
}
function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); render(); }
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
function renderQueue(){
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
  client:{title:'cliente',fields:[['name','Nome da empresa','text',true],['segment','Segmento','text'],['contact','Responsável','text'],['phone','Telefone/WhatsApp','tel'],['email','E-mail','email'],['status','Status','select',['Ativo','Pausado','Encerrado']],['notes','Observações','textarea']]},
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
function saveDialog(event){
  event.preventDefault();
  const form=document.querySelector('#entityForm');
  if(!form.reportValidity()) return;
  const data=Object.fromEntries(new FormData(form).entries());
  const collection=db[collections[editing.type]];
  if(editing.id){ Object.assign(collection.find(x=>x.id===editing.id),data); }
  else { collection.push({id:uid(),createdAt:new Date().toISOString().slice(0,10),...data}); }
  document.querySelector('#entityDialog').close();
  save(); toast('Registro salvo.');
}

document.addEventListener('click',event=>{
  const nav=event.target.closest('[data-view]'); if(nav){currentView=nav.dataset.view;render();return;}
  const go=event.target.closest('[data-go]'); if(go){currentView=go.dataset.go;render();return;}
  const create=event.target.closest('[data-create]'); if(create){openDialog(create.dataset.create);return;}
  const edit=event.target.closest('[data-edit]'); if(edit){const [type,id]=edit.dataset.edit.split(':');openDialog(type,id);return;}
  const del=event.target.closest('[data-delete]'); if(del){const [type,id]=del.dataset.delete.split(':');if(confirm('Excluir este registro?')){db[collections[type]]=db[collections[type]].filter(x=>x.id!==id);save();toast('Registro excluído.');}return;}
  const filter=event.target.closest('[data-filter]'); if(filter){orderFilter=filter.dataset.filter;renderOrders();return;}
  const publish=event.target.closest('[data-publish]'); if(publish){const order=db.orders.find(o=>o.id===publish.dataset.publish);const url=prompt('Cole o link da publicação já feita:');if(url){order.publishedUrl=url;order.status='Publicado';save();toast('Publicação registrada.');}return;}
});
document.addEventListener('change',event=>{
  if(event.target.matches('[data-order-status]')){db.orders.find(o=>o.id===event.target.dataset.orderStatus).status=event.target.value;save();}
  if(event.target.matches('[data-lead-status]')){db.leads.find(l=>l.id===event.target.dataset.leadStatus).status=event.target.value;save();}
});
document.querySelector('#primaryAction').addEventListener('click',()=>openDialog('order'));
document.querySelector('#globalSearch').addEventListener('input',render);
document.querySelector('#saveEntityBtn').addEventListener('click',saveDialog);
document.querySelector('#captureForm').addEventListener('submit',event=>{
  event.preventDefault();
  const data=Object.fromEntries(new FormData(event.target).entries());
  db.leads.push({id:uid(),...data,source:'Página de captação',status:'Novo',createdAt:new Date().toISOString().slice(0,10)});
  event.target.reset(); save(); toast('Solicitação enviada. Obrigado!');
});
document.querySelector('#exportBtn').addEventListener('click',()=>{
  const blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='postflow-clientes-backup.json';a.click();URL.revokeObjectURL(a.href);
});
document.querySelector('#importInput').addEventListener('change',async event=>{
  const file=event.target.files[0]; if(!file)return;
  try{db=normalize(JSON.parse(await file.text()));save();toast('Dados importados.');}catch(e){alert('Arquivo inválido.');}
});
render();
