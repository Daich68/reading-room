(function () {
  'use strict';

  const intervals = [1, 3, 7, 14, 30];
  const reviewLimit = 2;

  function validDay(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const instant = new Date(value + 'T00:00:00Z');
    return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === value;
  }

  function plusDays(day, days) {
    const instant = new Date(day + 'T00:00:00Z');
    instant.setUTCDate(instant.getUTCDate() + days);
    if (instant.getUTCFullYear() > 9999) return '9999-12-31';
    return instant.toISOString().slice(0, 10);
  }

  function validId(id) {
    return typeof id === 'string' && id.trim().length > 0;
  }

  function normalize(state) {
    const records = Object.create(null);
    const input = state?.records;
    if (input && typeof input === 'object' && !Array.isArray(input)) {
      for (const [id, record] of Object.entries(input)) {
        if (!validId(id) || !validDay(record?.completedOn)) continue;
        const completedOn = record.completedOn;
        const reviewedOn = validDay(record.reviewedOn) && record.reviewedOn > completedOn
          ? record.reviewedOn : null;
        const stage = Number.isInteger(record.stage) && record.stage >= 0
          ? Math.min(record.stage, intervals.length - 1) : 0;
        const lastSeen = reviewedOn ?? completedOn;
        const dueOn = validDay(record.dueOn) && record.dueOn > lastSeen
          ? record.dueOn : plusDays(lastSeen, intervals[stage]);
        records[id] = { completedOn, reviewedOn, dueOn, stage };
      }
    }
    return { version: 1, records: { ...records } };
  }

  function remainingReviews(records, date) {
    const done = Object.values(records).filter(record => record.reviewedOn === date).length;
    return Math.max(0, reviewLimit - done);
  }

  function todayPlan(state, lessons, date, issued) {
    if (!validDay(date)) return { lessonId: null, reviewIds: [], completedToday: false };
    const { records } = normalize(state);
    const ids = [...new Set((lessons ?? []).map(lesson => lesson?.id).filter(validId))];
    let lessonId;
    let completedToday;
    if (issued) {
      const previous = new Set(issued.map(entry => entry.id));
      lessonId = issued.find(entry => entry.date === date)?.id ?? ids.find(id => !previous.has(id));
      completedToday = !!lessonId && records[lessonId]?.completedOn === date;
    } else {
      completedToday = Object.values(records).some(record => record.completedOn === date);
      lessonId = completedToday ? ids.find(id => records[id]?.completedOn === date)
        : ids.find(id => !Object.hasOwn(records, id));
    }
    const reviewIds = ids
      .filter(id => records[id]?.dueOn <= date && records[id].reviewedOn !== date)
      .sort((a, b) => records[a].dueOn.localeCompare(records[b].dueOn))
      .slice(0, remainingReviews(records, date));
    return { lessonId: lessonId ?? null, reviewIds, completedToday };
  }

  function validAction(id, date, rating) {
    return validId(id) && validDay(date) && (rating === 'good' || rating === 'hard');
  }

  function finish(state, id, date, rating, issued) {
    const next = normalize(state);
    if (!validAction(id, date, rating) || Object.hasOwn(next.records, id)) return next;
    // A dated issue ledger lets readers finish older portions alongside today's.
    const eligible = issued ? issued.some(entry => entry.id === id && entry.date <= date)
      : !Object.values(next.records).some(record => record.completedOn === date);
    if (!eligible) return next;
    next.records = {
      ...next.records,
      [id]: { completedOn: date, dueOn: plusDays(date, 1), stage: 0, reviewedOn: null }
    };
    return next;
  }

  function review(state, id, date, rating) {
    const next = normalize(state);
    if (!validAction(id, date, rating) || !Object.hasOwn(next.records, id)) return next;
    const record = next.records[id];
    if (!record || record.dueOn > date || record.reviewedOn === date || record.completedOn === date) return next;
    if (remainingReviews(next.records, date) === 0) return next;
    const stage = rating === 'good' ? Math.min(record.stage + 1, intervals.length - 1) : 0;
    next.records[id] = { ...record, stage, reviewedOn: date, dueOn: plusDays(date, intervals[stage]) };
    return next;
  }

  const api = { normalize, todayPlan, finish, review, plusDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.Learning = api;
})();
