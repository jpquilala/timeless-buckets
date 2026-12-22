import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
export const uid = () => randomUUID();
export function createStore(dir) {
 fs.mkdirSync(dir,{recursive:true});
 const db=new Database(path.join(dir,'courtvault.sqlite'));
 db.pragma('journal_mode = WAL');
 db.exec('CREATE TABLE IF NOT EXISTS records (kind TEXT, id TEXT, value TEXT NOT NULL, PRIMARY KEY(kind,id)); CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, value TEXT, expires INTEGER)');
 return {db, dir, all:kind=>db.prepare('SELECT value FROM records WHERE kind=?').all(kind).map(x=>JSON.parse(x.value)),get:(kind,id)=>{const r=db.prepare('SELECT value FROM records WHERE kind=? AND id=?').get(kind,id);return r?JSON.parse(r.value):null},put:(kind,v)=>{db.prepare('INSERT OR REPLACE INTO records VALUES (?,?,?)').run(kind,v.id,JSON.stringify(v));return v},del:(kind,id)=>db.prepare('DELETE FROM records WHERE kind=? AND id=?').run(kind,id),transaction:fn=>db.transaction(fn)()};
}
