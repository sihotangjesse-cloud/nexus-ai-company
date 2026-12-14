(function (root) {
  'use strict';
  var STORAGE_KEY = 'nexus_agent_history_v1';
  var MAX_MESSAGES = 12;
  var MAX_MESSAGE_CHARS = 1800;
  var MAX_HISTORY_CHARS = 7200;
  var MAX_CONTEXT_MESSAGES = 6;
  var MAX_CONTEXT_CHARS = 1400;
  function cleanText(value) {
    return String(value == null ? '' : value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .slice(0, MAX_MESSAGE_CHARS);
  }
  function normalize(messages) {
    if (!Array.isArray(messages)) return [];
    var rows = messages.filter(function (item) {
      return item && (item.role === 'user' || item.role === 'assistant') &&
        typeof item.text === 'string' && item.text.trim();
    }).map(function (item) {
      return { role: item.role, text: cleanText(item.text) };
    }).filter(function (item) { return item.text.length > 0; }).slice(-MAX_MESSAGES);
    var total = rows.reduce(function (sum, item) { return sum + item.text.length; }, 0);
    while (rows.length > 1 && total > MAX_HISTORY_CHARS) total -= rows.shift().text.length;
    if (rows.length && total > MAX_HISTORY_CHARS) rows[0].text = rows[0].text.slice(0, MAX_HISTORY_CHARS);
    return rows;
  }
  function create(options) {
    options = options || {};
    var storage = null;
    if (Object.prototype.hasOwnProperty.call(options, 'storage')) storage = options.storage;
    else { try { storage = root.localStorage || null; } catch (error) { storage = null; } }
    function load() {
      try {
        if (!storage || typeof storage.getItem !== 'function') return [];
        var raw = storage.getItem(STORAGE_KEY);
        return raw ? normalize(JSON.parse(raw)) : [];
      } catch (error) { return []; }
    }
    function save(messages) {
      var rows = normalize(messages);
      try { if (storage && typeof storage.setItem === 'function') storage.setItem(STORAGE_KEY, JSON.stringify(rows)); }
      catch (error) { /* Keep the current session usable when storage is unavailable or full. */ }
      return rows;
    }
    function clear() {
      try {
        if (!storage) return false;
        if (typeof storage.removeItem === 'function') storage.removeItem(STORAGE_KEY);
        else if (typeof storage.setItem === 'function') storage.setItem(STORAGE_KEY, '[]');
        else return false;
        return true;
      } catch (error) { return false; }
    }
    function context(messages) {
      return normalize(messages).slice(-MAX_CONTEXT_MESSAGES).map(function (item) {
        return (item.role === 'user' ? 'PENGGUNA: ' : 'NEXUS: ') + item.text.slice(0, 420);
      }).join('\n').slice(-MAX_CONTEXT_CHARS);
    }
    return Object.freeze({
      load: load, save: save, clear: clear, context: context,
      available: function () {
        return !!(storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function');
      }
    });
  }
  root.NexusAgentMemory = Object.freeze({
    create: create, storageKey: STORAGE_KEY,
    limits: Object.freeze({
      maxMessages: MAX_MESSAGES, maxMessageChars: MAX_MESSAGE_CHARS,
      maxHistoryChars: MAX_HISTORY_CHARS, maxContextMessages: MAX_CONTEXT_MESSAGES,
      maxContextChars: MAX_CONTEXT_CHARS
    })
  });
})(typeof window !== 'undefined' ? window : globalThis);
