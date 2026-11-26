(function () {
  'use strict';
  const learning = typeof module === 'object' ? require('../learning.js') : window.Learning;
  const firstDay = '2026-11-24';
  function publicDay(lessons, records, date) {
    const elapsed = (Date.parse(date) - Date.parse(firstDay)) / 86400000;
    const issued = lessons.slice(0, Math.max(0, elapsed + 1)).map((lesson, index) => ({
      date: learning.plusDays(firstDay, index), id: lesson.id
    }));
    return {date, lessons, issued, records, ...learning.todayPlan({records}, lessons, date, issued)};
  }
  if (typeof module === 'object') { module.exports = {publicDay}; return; }

  const tg = window.Telegram?.WebApp;
  tg?.ready();
  if (tg?.initData) tg.expand();
  const user = tg?.initData && tg.initDataUnsafe?.user?.id;
  const cloud = user && tg.isVersionAtLeast('6.9') ? tg.CloudStorage : null;
  const prefix = 'reading-room-v1/' + (user || 'browser') + '/';
  const noteKey = 'rr_note_';
  let library;
  function cloudCall(method, ...args) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('Telegram не ответил')), 6000);
      try {
        cloud[method](...args, (err, value) => {
          clearTimeout(timeout);
          if (err) reject(Error(String(err)));
          else resolve(value);
        });
      } catch (error) {
        clearTimeout(timeout);
        reject(error);
      }
    });
  }
  async function readCloudNotes() {
    const keys = (await cloudCall('getKeys')).filter(key => key.startsWith(noteKey));
    if (!keys.length) return {};
    const entries = await cloudCall('getItems', keys);
    return Object.fromEntries(keys.map(key => [key.slice(noteKey.length), entries[key]]));
  }
  function current() {
    const date = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Moscow'}).format(new Date());
    const records = {}, notes = {};
    for (const l of library.lessons) {
      const record = localStorage.getItem(prefix + 'study/' + l.id);
      if (record) records[l.id] = JSON.parse(record);
      if (!cloud) {
        const note = localStorage.getItem(prefix + 'note/' + l.id);
        if (note) notes[l.id] = note;
      }
    }
    return {...publicDay(library.lessons, records, date), catalog:library.catalog, notes};
  }
  async function open() {
    const request = new AbortController();
    const timeout = setTimeout(() => request.abort(), 15000);
    try {
      const response = await fetch('./library.json', {cache:'no-cache', signal:request.signal});
      if (!response.ok) throw Error('Не загрузилась библиотека');
      library = await response.json();
    } finally {
      clearTimeout(timeout);
    }
    return {view:current(), authors:library.authors, glossary:library.glossary};
  }
  async function act(action, id, extra, previous) {
    const view = current();
    if (previous.date !== view.date) throw Error('Сменился день');
    if (cloud) view.notes = {...previous.notes};
    if (action === 'note') {
      if (cloud) {
        if (extra.text) await cloudCall('setItem', noteKey+id, extra.text);
        else await cloudCall('removeItem', noteKey+id);
      } else if (extra.text) localStorage.setItem(prefix+'note/'+id, extra.text);
      else localStorage.removeItem(prefix+'note/'+id);
      view.notes[id] = extra.text;
      return view;
    }
    const next = learning[action](view, id, view.date, extra.rating, view.issued);
    if (next.records[id]) localStorage.setItem(prefix+'study/'+id, JSON.stringify(next.records[id]));
    return {...current(), notes:view.notes};
  }
  window.PocketReader = {open, act, readCloudNotes, cloudNotes:!!cloud};
})();
