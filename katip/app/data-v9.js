'use strict';

// Pure data migration helpers shared by Node checks and the offline browser app.
const STORAGE_KEY = 'katip-takip-v9-migration-v1';
const SETTINGS_KEYS = ['basvurma','maktuHarc','nispiOran','tebligat','avansEk','kesif','vekaletAsliye','vekaletTuketici'];

function parseFileNo(input) {
  if (typeof input !== 'string') return null;
  const s = input.trim();
  let m = /^(\d{4})\/(\d{1,7})\s*(.*)$/.exec(s);
  if (!m) m = /^(\d{4})(\d{1,7})\s*(.*)$/.exec(s);
  if (!m) m = /^(\d{2})\/(\d{1,7})\s*(.*)$/.exec(s);
  if (!m) return null;
  const year = m[1].length === 2 ? `20${m[1]}` : m[1];
  return { year, no: String(Number(m[2])), type: m[3].trim() || 'Esas' };
}

function isoDate(value) {
  if (typeof value !== 'string' || !value) return null;
  const datePart = /^(\d{4}-\d{2}-\d{2})(?:T.*)?$/.exec(value)?.[1];
  if (datePart) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
    const d = new Date(Date.UTC(+m[1], +m[2]-1, +m[3]));
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2]-1 || d.getUTCDate() !== +m[3]) return null;
    if (value !== datePart && !Number.isFinite(Date.parse(value))) return null;
    return datePart;
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return null;
  const d = new Date(parsed);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function validSettings(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  return SETTINGS_KEYS.every(k => typeof raw[k] === 'number' && Number.isFinite(raw[k]) && raw[k] >= 0 && raw[k] <= 1e12);
}
function taskIdentity(t) { return [t.year,t.no,t.type,t.text.trim(),t.due || '',t.legalDue || ''].join('\u001f'); }
function validSnippet(raw) {
  return raw && typeof raw === 'object' && typeof raw.id === 'string' && raw.id.length > 0 &&
    typeof (raw.name ?? raw.ad) === 'string' && (raw.name ?? raw.ad).trim().length > 0 && (raw.name ?? raw.ad).length <= 100 &&
    typeof (raw.body ?? raw.metin) === 'string' && (raw.body ?? raw.metin).trim().length > 0 && (raw.body ?? raw.metin).length <= 5000;
}

function migrateToV9({ storage = {}, backup = null, now = new Date().toISOString() } = {}) {
  const quarantine = [], archived = {}, counts = { source:0, transferred:0, quarantined:0, merged:0 };
  const source = (sourceKey, index, value, reason, alreadyCounted = false) => {
    if (!alreadyCounted) counts.source++;
    quarantine.push({ sourceKey, index, reason, raw:value });
    counts.quarantined++;
  };
  const tasks = [], snippets = [], favorites = [];
  let settings = null, lastBackupAttemptAt = null;
  const taskIds = new Map(), taskIdentities = new Map(), snippetIds = new Map(), favoriteIds = new Set();
  const present = (object,key) => Object.prototype.hasOwnProperty.call(object,key);
  const addTasks = (rows, key) => {
    if (!Array.isArray(rows)) { source(key,null,rows,'Kayıt listesi dizi değil'); return; }
    rows.forEach((raw,index) => {
      counts.source++;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return source(key,index,raw,'Kayıt nesne değil',true);
      const file = parseFileNo(raw.dosyaNo);
      const dueValue = isoDate(raw.bitisTarihi ?? raw.due);
      if (!file) return source(key,index,raw,'Dosya numarası çözümlenemedi',true);
      if ((raw.bitisTarihi || raw.due) && !dueValue) return source(key,index,raw,'Geçersiz bitiş tarihi',true);
      const text = raw.text ?? raw.aciklama ?? '(açıklama yok)';
      if (typeof text !== 'string' || text.length > 600) return source(key,index,raw,'Açıklama geçersiz veya 600 karakterden uzun',true);
      const originalType = raw.tur || (raw.isIK ? 'hmk150' : 'kontrol');
      if (!['kontrol','hukuki','hmk150'].includes(originalType)) return source(key,index,raw,'Bilinmeyen iş türü',true);
      const isLegal = originalType === 'hukuki';
      const createdInput = raw.created ?? raw.olusturulma;
      const created = createdInput == null || createdInput === '' ? 0 : (Number.isFinite(Number(createdInput)) ? Number(createdInput) : Date.parse(createdInput));
      if (!Number.isFinite(created)) return source(key,index,raw,'Oluşturulma tarihi çözümlenemedi',true);
      let legalNote = typeof raw.legalNote === 'string' ? raw.legalNote : '';
      if (originalType === 'hmk150') legalNote = [legalNote,'Eski uygulama HMK 150 tarihini otomatik hesaplamıştı; doğrulanmadı'].filter(Boolean).join(' · ');
      if (raw.uyari) legalNote = [legalNote,raw.uyari].filter(Boolean).join(' · ');
      const id = raw.id == null ? `${key}:${index}` : String(raw.id);
      const task = { id, year:file.year, no:file.no, type:file.type, text, due:isLegal ? '' : (dueValue || ''),
        legalDue:isLegal ? (dueValue || '') : '', legalNote:legalNote.slice(0,250), done:raw.done === true || raw.tamamlandi === true,
        doneAt:raw.doneAt || raw.tamamlanma || null, created,
        kaynak:{ id, dosyaNo:raw.dosyaNo ?? '', tur:originalType, uyari:typeof raw.uyari === 'string' ? raw.uyari : '' } };
      const identity = taskIdentity(task);
      const sameId = taskIds.get(id), sameIdentity = taskIdentities.get(identity);
      const mergeTask = existing => {
        const notes = [...new Set([existing.legalNote,task.legalNote].filter(Boolean))];
        existing.legalNote = notes.join(' · ').slice(0,250);
        existing.kaynak.birlesen = existing.kaynak.birlesen || [];
        existing.kaynak.birlesen.push(task.kaynak);
      };
      if (sameId) {
        const fields = ['year','no','type','text','due','legalDue','done','doneAt','created'];
        if (fields.some(field => sameId[field] !== task[field])) return source(key,index,raw,'Aynı kimlikli işin içeriği çakışıyor',true);
        mergeTask(sameId);
        counts.merged++; return;
      }
      if (sameIdentity) {
        if (sameIdentity.done !== task.done) return source(key,index,raw,'Aynı iş için tamamlanma durumu çakışıyor',true);
        mergeTask(sameIdentity);
        counts.merged++; return;
      }
      tasks.push(task); taskIds.set(id,task); taskIdentities.set(identity,task); counts.transferred++;
    });
  };
  const addSnippets = (rows,key) => {
    if (!Array.isArray(rows)) { source(key,null,rows,'Metin listesi dizi değil'); return; }
    rows.forEach((raw,index) => {
      counts.source++;
      if (!validSnippet(raw)) return source(key,index,raw,'Hazır metin biçimi geçersiz',true);
      const snippet={id:raw.id,name:raw.name ?? raw.ad,body:raw.body ?? raw.metin};
      const existing=snippetIds.get(raw.id);
      if (existing) {
        if (existing.name !== snippet.name || existing.body !== snippet.body) return source(key,index,raw,'Aynı kimlikli hazır metnin içeriği çakışıyor',true);
        counts.merged++; return;
      }
      snippets.push(snippet);
      snippetIds.set(raw.id,snippet); counts.transferred++;
    });
  };
  const addFavorites = (rows,key) => {
    if (!Array.isArray(rows)) { source(key,null,rows,'Favori listesi dizi değil'); return; }
    rows.forEach((raw,index) => {
      counts.source++;
      if (typeof raw !== 'string') return source(key,index,raw,'Favori kimliği metin değil',true);
      if (favoriteIds.has(raw)) { counts.merged++; return; }
      favorites.push(raw); favoriteIds.add(raw); counts.transferred++;
    });
  };

  // Every present legacy key is processed; duplicates merge, malformed/conflicting values quarantine.
  for (const key of ['katipTakipV3','kalemIslerV2']) if (present(storage,key)) addTasks(storage[key],key);
  const addSettings = (value,key) => {
    if (!validSettings(value)) {
      if (!present(archived,'ayarlar')) archived.ayarlar=value;
      else { archived.ayarlarEk=archived.ayarlarEk || []; archived.ayarlarEk.push({sourceKey:key,raw:value}); }
      source(key,null,value,'Tarife ayarlarından en az biri geçersiz'); return;
    }
    const normalized=Object.fromEntries(SETTINGS_KEYS.map(k=>[k,value[k]]));
    if (!settings) { settings=normalized; counts.source++; counts.transferred++; return; }
    if (SETTINGS_KEYS.every(k=>settings[k]===normalized[k])) { counts.source++; counts.merged++; return; }
    source(key,null,value,'Tarife ayarları diğer kaynakla çakışıyor');
  };
  if (backup && present(backup,'ayarlar')) addSettings(backup.ayarlar,'backup.ayarlar');
  if (present(storage,'kalemTarifeAyar')) addSettings(storage.kalemTarifeAyar,'kalemTarifeAyar');
  if (backup && present(backup,'metinler')) addSnippets(backup.metinler,'backup.metinler');
  if (present(storage,'katipTakipMetinlerV1')) addSnippets(storage.katipTakipMetinlerV1,'katipTakipMetinlerV1');
  if (backup && present(backup,'favoriler')) addFavorites(backup.favoriler,'backup.favoriler');
  if (present(storage,'katipTakipFavorilerV1')) addFavorites(storage.katipTakipFavorilerV1,'katipTakipFavorilerV1');
  if (present(storage,'katipTakipSonIndirmeV1')) {
    counts.source++;
    const parsed = isoDate(storage.katipTakipSonIndirmeV1);
    if (parsed) {
      const raw=storage.katipTakipSonIndirmeV1;
      lastBackupAttemptAt=/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(raw) ? raw : parsed;
      counts.transferred++;
    }
    else source('katipTakipSonIndirmeV1',null,storage.katipTakipSonIndirmeV1,'Yedek deneme tarihi çözümlenemedi',true);
  }
  if (backup) {
    if (backup.surum !== 4 || !Array.isArray(backup.isler)) throw new Error('Yedek yapısı desteklenmiyor');
    counts.source++; counts.transferred++;
    const unknownKeys=Object.keys(backup).filter(k=>!['surum','olusturulma','isler','ayarlar','metinler','favoriler'].includes(k));
    for (const key of unknownKeys) source(`backup.${key}`,null,backup[key],'Bilinmeyen yedek alanı');
    if (present(backup,'olusturulma')) { counts.source++; counts.transferred++; }
    addTasks(backup.isler,'backup.isler');
  }
  const migrationSource=backup ? {format:'surum:4',olusturulma:backup.olusturulma ?? null} : 'yerel';
  const v9 = { version:9,tasks,snippets,favorites,settings,meta:{lastBackupAttemptAt,migration:{kaynak:migrationSource,zaman:now,sayilar:counts},karantina:quarantine,arsiv:archived},revision:1 };
  return v9;
}

function writeV9(storage, value) {
  if (!value || value.version !== 9) throw new Error('Yalnız version 9 yazılabilir');
  storage.setItem(STORAGE_KEY,JSON.stringify(value));
}

const api = { STORAGE_KEY, migrateToV9, parseFileNo, writeV9 };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.KatipMigrationV9 = api;
