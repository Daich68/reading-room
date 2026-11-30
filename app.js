(() => {
'use strict';
const main = document.getElementById('main');
const notice = document.getElementById('notice');
const html = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const longDate = day => new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'Europe/Moscow'}).format(new Date(day + 'T12:00:00Z'));
const localLink = path => '/' + path.split(/[\\/]/).map(encodeURIComponent).join('/');
let snapshot, glossary = [], filter = 'lessons', search = '', focus = null, noticeTimer, pending = false, glossaryFailure = false;
const topics = {sword:'Искусство меча', tea:'Чайная церемония', zen:'Дзэн', sources:'Исторические свидетельства'};
const topic = () => location.hash.split('/')[1] || '';
const noteDrafts = new Map();
let authors = {};
let notesState = 'ready';
const getLesson = id => snapshot.lessons.find(item => item.id === id);
const indexed = value => String(value).toLocaleLowerCase('ru').replace(/ё/g,'е');
function say(message) {
  notice.textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {notice.textContent='';},4000);
}
function external(url,label) {
  return /^https?:\/\//.test(url || '') ? `<a href="${html(url)}" target="_blank" rel="noopener noreferrer">${html(label)} ↗</a>` : '';
}
function setTab(name) {
  for(const link of document.querySelectorAll('nav a')){
    if(link.hash === '#' + name) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
}
function sourceBox(l) {
  const scan = l.scan ? `<a class="scan" href="${html(localLink(l.scan))}" target="_blank" rel="noopener"><img loading="lazy" src="${html(localLink(l.scan))}" alt="Страница или фрагмент источника"><span>Рассмотреть скан ↗</span></a>` : '';
  return `<details class="reference"><summary>Сверить с источником</summary><p class="small">${html(l.source || l.work)}. ${html(l.location)}.</p>${scan}<div class="links">${l.path ? `<a href="${html(localLink(l.path))}" target="_blank" rel="noopener">Местная копия</a>` : ''}${external(l.url,'Открыть издание')}</div></details>`;
}
function publishedComments(l) {
  if (!l.commentaries?.length) return '';
  const paragraphs = l.commentaries.map(c =>
    `<section><h3>${html(c.author)}</h3><p>${html(c.body)}</p><p class="links">${external(c.url,c.where)}</p></section>`
  ).join('');
  return `<details class="reference" open><summary>Как читают эту строку</summary>${paragraphs}</details>`;
}
function notesStatus() {
  if (notesState === 'loading') return '<p role="status">Загружаю личные заметки из Telegram…</p>';
  return '<p role="status">Telegram пока не вернул заметки.</p><button data-action="retry-notes">Загрузить заметки ещё раз</button>';
}
function noteBox(l) {
  if (notesState !== 'ready') return `<details class="inline-note"><summary>Моя заметка</summary>${notesStatus()}</details>`;
  const saved = snapshot.notes[l.id] || '';
  const draft = noteDrafts.get(l.id) ?? saved;
  return `<details class="inline-note"${draft ? ' open' : ''}><summary>Моя заметка</summary><label class="sr-only" for="note">Заметка к фрагменту</label><textarea maxlength="4000" id="note" data-id="${html(l.id)}" placeholder="Какая деталь меняет твой перевод?">${html(draft)}</textarea><div class="actions"><button data-action="save-note" data-id="${html(l.id)}">Сохранить заметку</button></div></details>`;
}
function reviews() {
  if(!snapshot.reviewIds.length) return '';
  const first=getLesson(snapshot.reviewIds[0]);
  return `<section class="recall"><p class="label">Повторение · ${snapshot.reviewIds.length}</p><h2>Вспомнить прочитанное</h2><p>${html(first.author)} · ${html(first.work)}</p><button data-id="${html(first.id)}" data-action="review-start">Открыть вопрос</button></section>`;
}
function reading(l,isToday) {
  if(!l) return `<p class="eyebrow">Чтение на сегодня</p><h1>Подборка прочитана</h1><p class="intro">Можно вернуться к выпискам и прежним вопросам.</p><a href="#library">Открыть библиотеку</a>${reviews()}`;
  const record=snapshot.records[l.id];
  const primary=!record&&snapshot.issued.some(item=>item.id===l.id);
  const dayLabel=isToday ? `Чтение на сегодня <span class="dot">/</span> ${longDate(snapshot.date)}` : 'Из библиотеки';
  const ref=l.lang==='zh'?'Классический китайский':l.lang==='kanbun'?'Канбун':'Исторический японский';
  const profile = authors[l.author];
  return `${!isToday?'<a class="back" href="#library">← В библиотеку</a>':''}<p class="eyebrow">${dayLabel}</p><h1>${html(l.title)}</h1><p class="byline">${html(l.author)} <span class="dot">·</span> ${html(l.work)}</p>
  <div class="spread"><div class="reading-col">
  <article class="folio"><span class="label">${ref}</span><blockquote lang="${l.lang==='zh'?'zh-Hant':'ja'}" class="original">${html(l.jp)}</blockquote><p class="location">${html(l.location)}</p>
  <p class="links">${external(l.contextUrl,'Читать в источнике')} ${external(l.volumeUrl,'Полный том')} ${external(l.translationUrl,'Контекст по-русски')}</p>${l.contextNote ? `<p class="small">${html(l.contextNote)}</p>` : ''}
  ${l.gloss ? `<div class="translation"><div class="label">Подстрочник</div>${l.gloss.map(part => `<p>${html(part)}</p>`).join('')}</div>` : ''}
  <div class="translation"><div class="label">Русский · рабочий перевод</div><p class="ru">${html(l.ru)}</p></div>
  <details class="layers"><summary>Сопоставить переводы</summary><div class="layer"><b>Современный японский · рабочее переложение</b><p lang="ja">${html(l.modern)}</p></div><div class="layer"><b>English · рабочий перевод</b><p lang="en">${html(l.en)}</p></div></details></article>
  <section class="practice">${record?`<p class="label">Прочитано ${longDate(record.completedOn)}</p><h2>Вернуться к мысли</h2><p>Следующее плановое повторение — ${longDate(record.dueOn)}.</p>`:`<p class="label">По памяти</p><h2>Закрой текст и перескажи</h2><p>На следующем экране останется только вопрос. Ответ можно произнести вслух.</p>`}
  <button class="btn-main" data-id="${html(l.id)}" data-action="${primary?'learn-start':'practice-start'}">${record?'Вспомнить ещё раз':'Перейти к вопросу'} →</button></section>${isToday?reviews():''}
  </div><aside class="margin"><h2 class="label">Слово в этой строке</h2><span class="glyph" lang="${l.lang==='zh'?'zh-Hant':'ja'}">${html(l.term)}</span><span class="term-reading">${html(l.reading)}</span><p class="senses">${html(l.senses)}</p><p>${html(l.comment)}</p>${publishedComments(l)}
  ${profile ? `<details class="reference" open><summary>Об авторе и его связях</summary><p>${html(profile.bio)}</p><p>${html(profile.relation)}</p><div class="links">${profile.sources.map((url,i)=>external(url,'Источник справки '+(i+1))).join(' ')}</div></details>` : ''}
  <details class="reference"><summary>Сопоставить тексты</summary><p>${html(l.connection)}</p>${l.pair?`<div class="links"><a href="#read/${encodeURIComponent(l.pair)}">Открыть параллельную строку →</a></div>`:''}</details>${sourceBox(l)}${noteBox(l)}</aside></div>`;
}
function exercise() {
  const l=getLesson(focus.id);
  const marked=focus.mode==='review'?'Повторение':focus.mode==='learn'?(focus.id===snapshot.lessonId?'Чтение на сегодня':'Из дневника выдачи'):'Самопроверка';
  return `<section class="focus"><button class="back quiet-btn" data-action="close-focus">← К чтению</button><p class="eyebrow">${marked} / по памяти</p><h1>Вспомни строку</h1><p class="byline">${html(l.author)} · ${html(l.work)}</p><div class="practice"><p class="study-question">${html(l.prompt)}</p>${focus.shown?`<div class="answer"><p class="label">Один возможный ответ</p><p>${html(l.answer)}</p><p class="small" lang="${l.lang==='zh'?'zh-Hant':'ja'}">${html(l.jp)}</p></div>${focus.mode==='practice'?'<button data-action="close-focus">Вернуться к тексту</button>':'<div class="actions"><button class="btn-main" data-action="score" data-rating="good">Вспомнил</button><button data-action="score" data-rating="hard">Было трудно</button></div>'}`:'<div class="actions"><button class="btn-main" data-action="reveal">Сверить ответ</button></div>'}</div></section>`;
}
function libraryResults() {
  const query=indexed(search.trim());
  const matches = arr => arr.some(s=>indexed(s??'').includes(query));
  const inTopic = l => !topics[topic()] || l.topics?.includes(topic());
  const selectedLessons = snapshot.lessons.filter(inTopic);
  if(filter==='glossary'){
    const terms = new Map(glossary.map(w=>[w.term,w]));
    for(const l of selectedLessons) if(!terms.has(l.term)) terms.set(l.term,l);
    const items=[...terms.values()].filter(w=>(!topics[topic()] || selectedLessons.some(l=>l.term===w.term)) && matches([w.term,w.reading,w.senses,w.comment]));
    return rows('Понятия',items,w=>`<h3><span lang="ja">${html(w.term)}</span> · ${html(w.reading)}</h3><p>${html(w.senses)}</p><p class="small">${html(w.comment)}</p>${selectedLessons.filter(l=>l.term===w.term).map(l=>`<a href="#read/${encodeURIComponent(l.id)}">${html(l.title)}</a>`).join(' · ')}`,glossaryFailure?'Словарь не загрузился. Обнови страницу.':'Совпадений нет.');
  }
  if(filter==='lessons'){
    const items=selectedLessons.filter(l=>matches([l.title,l.author,l.work,l.term,l.jp,l.ru]));
    return rows('Фрагменты для чтения',items,l=>`<a class="entry-title" href="#read/${encodeURIComponent(l.id)}">${html(l.title)}</a><p class="small">${html(l.author)} · ${html(l.work)}${snapshot.records[l.id]?' · прочитано':''}</p><span lang="ja">${html(l.term)}</span> · ${html(l.senses)}`);
  }
  const items=snapshot.catalog.filter(s=>(filter!=='local'||s.path)&&
    (!topics[topic()] || s.topics?.includes(topic()) || selectedLessons.some(l=>l.path===s.path || l.url===s.url || l.volumeUrl===s.url))&&matches([s.title,s.author,s.note,s.status]));
  return rows(filter==='local'?'На этом компьютере':'Источники и издания',items,s=>`<h3>${html(s.title)}</h3><p class="small">${html(s.author)} <span class="dot">·</span> <span class="source-status">${html(s.status)}</span></p><p>${html(s.note)}</p><div class="links">${s.path?`<a href="${html(localLink(s.path))}" rel="noopener" target="_blank">Открыть файл</a>`:''}${external(s.url,'Страница издания')}</div>`);
}
function rows(title,items,row,empty='Совпадений нет. Попробуй имя автора или иероглиф.') {
  return `<div class="shelf-head"><h2>${html(title)}</h2><span class="count">${items.length}</span></div>${items.map(x=>`<article class="catalog-row">${row(x)}</article>`).join('')||`<p>${html(empty)}</p>`}`;
}
function library() {
  const shelves = Object.entries(topics).map(([key,label]) => {
    const count=snapshot.lessons.filter(l=>l.topics?.includes(key)).length;
    return `<a href="#library/${key}"${topic()===key?' aria-current="page"':''}>${label}<span>${count}</span></a>`;
  }).join('');
  return `<h1>Библиотека</h1><div class="shelves" aria-label="Темы чтения"><a href="#library"${!topic()?' aria-current="page"':''}>Все темы</a>${shelves}<a href="dao.html">Дао цзан</a></div><label for="search" class="sr-only">Поиск в выбранном разделе</label><input id="search" class="search" type="search" placeholder="Автор, произведение, понятие…" value="${html(search)}"><div class="filters">${Object.entries({lessons:'Фрагменты',catalog:'Все источники',...(window.PocketReader?{}:{local:'Местные копии'}),glossary:'Словарь'}).map(([key,label])=>`<button aria-pressed="${key===filter}" data-action="filter" data-filter="${key}">${label}</button>`).join('')}</div><div id="results">${libraryResults()}</div>`;
}
function notebook() {
  const notes=snapshot.lessons.filter(l=>snapshot.notes[l.id]);
  const issued=[...snapshot.issued].reverse();
  const method = `<details class="reference"><summary>Как устроено повторение</summary><p>Утренний выпуск в чате запланирован на 09:00 по Москве. После чтения закрой текст, попробуй ответить и только затем открой разбор. К отмеченному фрагменту читальня вернётся завтра. Если вспомнишь его снова, интервалы вырастут до 3, 7, 14 и 30 дней. После «Было трудно» вопрос вернётся на следующий день. За день предлагается до двух повторений.</p><div class="links">${external('https://www.makeitstick.com/about-make-it-stick','Принципы Make It Stick')}${external('https://journals.sagepub.com/doi/abs/10.1111/j.1467-9280.2006.01693.x','Исследование воспроизведения по памяти')}</div></details>`;
  const savedNotes = notesState === 'ready'
    ? rows('Мои заметки',notes,l=>`<a class="entry-title" href="#read/${encodeURIComponent(l.id)}">${html(l.title)}</a><p class="note-body">${html(snapshot.notes[l.id])}</p>`,'Здесь появится первая сохранённая заметка. Её можно написать на полях любого фрагмента.')
    : notesStatus();
  return `<p class="eyebrow">Личное чтение</p><h1>Тетрадь</h1><p class="intro">${window.PocketReader?.cloudNotes?'Заметки доступны в Telegram под твоим аккаунтом. Повторения сохраняются на этом устройстве.':'Заметки и повторения сохраняются на этом устройстве.'}</p>${method}${savedNotes}${rows('Дневник выдачи',issued,item=>{const l=getLesson(item.id); return l?`<p class="small">${longDate(item.date)} · ${snapshot.records[item.id]?'прочитано':'выдано'}</p><a class="entry-title" href="#read/${encodeURIComponent(item.id)}">${html(l.title)}</a>`:'';})}`;
}
function render() {
  const [tab,id]=location.hash.slice(1).split('/');
  setTab(tab==='notes'?'notes':tab==='library'||tab==='read'?'library':'today');
  if(focus) main.innerHTML=exercise();
  else if(tab==='library') main.innerHTML=library();
  else if(tab==='notes') main.innerHTML=notebook();
  else if(tab==='read'&&getLesson(id)) main.innerHTML=reading(getLesson(id),id===snapshot.lessonId);
  else main.innerHTML=reading(getLesson(snapshot.lessonId),true);
  document.title=(main.querySelector('h1')?.textContent||'Чтение')+' · Читальня';
}
async function mutate(action,id,extra) {
  if(window.PocketReader){snapshot=await PocketReader.act(action,id,extra,snapshot);return;}
  const res=await fetch('/api/reader',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,date:snapshot.date,...extra})});
  if(!res.ok) throw new Error(String(res.status));
  snapshot=await res.json();
}
function refreshNotes() {
  if (location.hash === '#notes') { render(); return; }
  const box = main.querySelector('details.inline-note');
  if (!box) return;
  const id = location.hash.startsWith('#read/') ? location.hash.slice(6) : snapshot.lessonId;
  const lesson = getLesson(id) || getLesson(snapshot.lessonId);
  if (!lesson) return;
  const wasOpen = box.open;
  box.outerHTML = noteBox(lesson);
  if (wasOpen) main.querySelector('details.inline-note').open = true;
}
async function syncNotes() {
  if (notesState === 'loading') return;
  notesState = 'loading';
  refreshNotes();
  try {
    const notes = await PocketReader.readCloudNotes();
    snapshot.notes = notes;
    notesState = 'ready';
  } catch {
    notesState = 'error';
  }
  refreshNotes();
}
main.addEventListener('click',async event=>{
  const button=event.target.closest('button[data-action]');
  if(!button||pending) return;
  const {action,id,rating}=button.dataset;
  if(action==='retry-notes'){void syncNotes();return;}
  if(action.endsWith('-start')){
    focus={id,mode:action.split('-')[0],shown:false};render();main.focus();window.scrollTo(0,0);return;
  }
  if(action==='reveal'){focus.shown=true;render();main.querySelector('.answer')?.scrollIntoView({block:'nearest'});return;}
  if(action==='close-focus'){focus=null;render();main.focus();return;}
  if(action==='filter'){filter=button.dataset.filter;render();main.querySelector('[aria-pressed="true"]').focus();return;}
  pending=true;button.disabled=true;
  try{
    if(action==='save-note'){
      const text=document.getElementById('note').value;
      await mutate('note',id,{text});noteDrafts.delete(id);say('Заметка сохранена.');
    }else if(action==='score'){
      await mutate(focus.mode==='review'?'review':'finish',focus.id,{rating});
      const date=snapshot.records[focus.id]?.dueOn;focus=null;render();main.focus();window.scrollTo(0,0);
      say(date?'Сохранено. Следующее повторение — '+longDate(date)+'.':'Сохранено.');
    }
  }catch{say('Не удалось сохранить. Проверь, открыта ли читальня, и попробуй ещё раз.');}
  finally{pending=false;button.disabled=false;}
});
main.addEventListener('input',event=>{
  if(event.target.id==='search'){search=event.target.value;document.getElementById('results').innerHTML=libraryResults();}
  if(event.target.id==='note') noteDrafts.set(event.target.dataset.id,event.target.value);
});
window.addEventListener('hashchange',()=>{focus=null;if(snapshot){if(location.hash.startsWith('#library/')) filter='lessons';render();main.focus();window.scrollTo(0,0);}});
async function boot() {
  if (window.PocketReader) {
    try {
      const loaded=await PocketReader.open();
      snapshot=loaded.view; authors=loaded.authors; glossary=loaded.glossary;
      if(!/^#(library|today|read|notes)(\/|$)/.test(location.hash)) {
        const id=new URLSearchParams(location.search).get('lesson');
        history.replaceState(null,'',id&&getLesson(id)?'#read/'+encodeURIComponent(id):'#library');
      }
      render();
      if (PocketReader.cloudNotes) void syncNotes();
    } catch {
      main.innerHTML='<h1>Не удалось открыть читальню</h1><p>Проверь соединение и попробуй ещё раз.</p><button id="reload-reader">Обновить</button>';
      document.getElementById('reload-reader').onclick=boot;
    }
    return;
  }
  try{
    const response=await fetch('/api/reader',{cache:'no-store'});
    if(!response.ok) throw new Error();
    const profiles=await fetch('/sources/reference/authors.json',{cache:'no-store'});
    if(!profiles.ok) throw new Error();
    authors=await profiles.json();
    snapshot=await response.json();render();
    try{
      const terms=await fetch('/glossary.json');
      if(!terms.ok) throw new Error();
      glossary=await terms.json();
    }catch{glossaryFailure=true;}
    if(location.hash.startsWith('#library')&&filter==='glossary')render();
  }catch{
    main.innerHTML='<h1>Открыть читальню</h1><p class="intro">Запусти файл «Открыть читалку.cmd» из папки проекта. Он откроет страницу с библиотекой и твоим прогрессом.</p><a href="http://127.0.0.1:47831/">Перейти в локальную читальню</a>';
  }
}
document.addEventListener('visibilitychange',async()=>{
  if(!document.hidden&&snapshot){
    const now=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Moscow'});
    if(now!==snapshot.date){focus=null;await boot();}
  }
});
boot();
})();
