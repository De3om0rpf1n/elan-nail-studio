// Вставьте URL и anon key своего проекта Supabase в config.js (см. README).
const CONFIG = window.ELAN_CONFIG || {};
const supabaseReady = !!(CONFIG.url && CONFIG.anonKey && window.supabase);
const db = supabaseReady ? window.supabase.createClient(CONFIG.url, CONFIG.anonKey) : null;
const $ = id => document.getElementById(id);
const times = ['10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00'];
let selectedTime = '', currentUser = null, mastersCache = [];
const demoMasters = [
{id:'demo-anna',name:'Анна Морозова',role:'Топ-мастер · 5 лет опыта',rating:4.9,review_count:128,bio:'Любит чистый маникюр, нюдовые оттенки и тонкие дизайны.'},
{id:'demo-sofia',name:'София Kim',role:'Мастер маникюра · 3 года опыта',rating:4.8,review_count:94,bio:'Специализируется на стойком покрытии и аккуратном френче.'},
{id:'demo-maria',name:'Мария Белова',role:'Nail-дизайнер · 6 лет опыта',rating:5.0,review_count:156,bio:'Создаёт необычные дизайны и помогает подобрать образ.'}
];
const demoBusy = {'demo-anna':['10:00','13:00','16:00'],'demo-sofia':['11:00','14:00','18:00'],'demo-maria':['12:00','15:00','17:00']};
function notice(id,msg,bad=false){const el=$(id);el.textContent=msg;el.style.display='block';el.style.background=bad?'#fbefeb':'#eef5ef';el.style.color=bad?'#9a5550':'#456b50'}
function today(){const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
$('date').min=today();$('date').value=today();
async function getMasters(){
 if(!db){mastersCache=demoMasters;return}
 const {data,error}=await db.from('masters').select('*').eq('active',true).order('name');
 if(error){console.error(error);mastersCache=demoMasters;notice('bookingMsg','Не удалось загрузить мастеров из базы. Проверьте настройки проекта.',true);return}
 mastersCache=data||[];
}
function drawMasters(){
 $('mastersGrid').innerHTML=mastersCache.map((m,i)=>`<article class="card master"><div class="avatar">${['💅','🌸','✨'][i%3]}</div><h3>${escapeHtml(m.name)}</h3><div class="muted">${escapeHtml(m.role||'Мастер маникюра')}</div><div class="rating">★ ${Number(m.rating||5).toFixed(1)} <span class="small">(${m.review_count||0} отзывов)</span></div><p>${escapeHtml(m.bio||'Индивидуальный подход к каждому клиенту.')}</p><button class="btn" onclick="pickMaster('${m.id}')">Выбрать мастера</button></article>`).join('')||'<p>Пока нет активных мастеров.</p>';
 $('master').innerHTML=mastersCache.map(m=>`<option value="${m.id}">${escapeHtml(m.name)} · ★ ${Number(m.rating||5).toFixed(1)}</option>`).join('');
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
window.pickMaster=id=>{$('master').value=id;drawSlots();$('booking').scrollIntoView({behavior:'smooth'})};
async function busyTimes(){
 const mid=$('master').value,date=$('date').value;
 if(!db)return demoBusy[mid]||[];
 const {data,error}=await db.from('bookings').select('booking_time').eq('master_id',mid).eq('booking_date',date).neq('status','cancelled');
 if(error){console.error(error);return []}
 return (data||[]).map(x=>x.booking_time.slice(0,5));
}
async function drawSlots(){
 selectedTime='';$('slots').innerHTML='Загружаем…';
 const busy=await busyTimes();
 $('slots').innerHTML=times.map(t=>`<button class="slot" data-time="${t}" ${busy.includes(t)?'disabled':''}>${t}</button>`).join('');
 document.querySelectorAll('.slot:not(:disabled)').forEach(b=>b.addEventListener('click',()=>{selectedTime=b.dataset.time;document.querySelectorAll('.slot').forEach(x=>x.classList.remove('selected'));b.classList.add('selected')}));
}
$('master').addEventListener('change',drawSlots);$('date').addEventListener('change',drawSlots);
$('book').addEventListener('click',async()=>{
 const name=$('clientName').value.trim(),phone=$('phone').value.trim(),master=$('master').value,date=$('date').value;
 if(!name||!phone||!master||!date||!selectedTime){notice('bookingMsg','Заполните имя и телефон, выберите мастера, дату и время.',true);return}
 if(!db){notice('bookingMsg','Демо-режим: подключите Supabase по инструкции README, чтобы запись сохранялась в общей базе.',true);return}
 const {data,error}=await db.rpc('create_booking',{p_master_id:master,p_date:date,p_time:selectedTime+':00',p_client_name:name,p_client_phone:phone,p_service:$('service').value});
 if(error){notice('bookingMsg',error.message.includes('slot_taken')?'Это время уже заняли. Выберите другое.':'Не удалось создать запись: '+error.message,true);await drawSlots();return}
 const m=mastersCache.find(x=>x.id===master);notice('bookingMsg',`Запись создана! ${name}, ${m?.name||'мастер'} — ${date}, ${selectedTime}. Сохраните телефон салона для связи.`);
 selectedTime='';await drawSlots();
});
$('login').addEventListener('click',async()=>{
 if(!db){notice('authMsg','Сначала подключите Supabase по инструкции README.',true);return}
 const {data,error}=await db.auth.signInWithPassword({email:$('email').value,password:$('password').value});
 if(error){notice('authMsg','Не удалось войти: '+error.message,true);return}
 currentUser=data.user;await showAdmin();
});
$('logout').addEventListener('click',async()=>{await db.auth.signOut();currentUser=null;$('adminPanel').classList.add('hidden');$('authPanel').classList.remove('hidden')});
async function showAdmin(){
 $('authPanel').classList.add('hidden');$('adminPanel').classList.remove('hidden');
 const {data,error}=await db.from('bookings').select('id,client_name,client_phone,booking_date,booking_time,service,status,masters(name)').order('booking_date').order('booking_time');
 if(error){$('adminContent').textContent='Нет доступа или ошибка загрузки: '+error.message;return}
 $('adminContent').innerHTML=`<p class="muted">Всего записей: ${data.length}</p><table><thead><tr><th>Клиент</th><th>Телефон</th><th>Мастер</th><th>Дата и время</th><th>Услуга</th><th>Статус</th><th></th></tr></thead><tbody>${data.map(b=>`<tr><td>${escapeHtml(b.client_name)}</td><td>${escapeHtml(b.client_phone)}</td><td>${escapeHtml(b.masters?.name||'—')}</td><td>${b.booking_date} ${String(b.booking_time).slice(0,5)}</td><td>${escapeHtml(b.service)}</td><td>${escapeHtml(b.status)}</td><td><button class="btn light" onclick="cancelBooking('${b.id}')">Отменить</button></td></tr>`).join('')}</tbody></table>`;
}
window.cancelBooking=async id=>{const {error}=await db.from('bookings').update({status:'cancelled'}).eq('id',id);if(error)notice('adminMsg',error.message,true);else await showAdmin();await drawSlots()};
$('addMaster').addEventListener('click',async()=>{
 const name=$('newMaster').value.trim(),role=$('newRole').value.trim();if(!name){notice('adminMsg','Введите имя мастера.',true);return}
 const {error}=await db.from('masters').insert({name,role,active:true,rating:5,review_count:0,bio:''});
 if(error){notice('adminMsg','Не удалось добавить мастера: '+error.message,true);return}
 $('newMaster').value='';$('newRole').value='';notice('adminMsg','Мастер добавлен.');await getMasters();drawMasters();await showAdmin();
});
(async()=>{await getMasters();drawMasters();if(mastersCache.length){await drawSlots()}if(db){const {data}=await db.auth.getSession();if(data.session){currentUser=data.session.user;await showAdmin()}}})();
