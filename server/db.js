import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS appointments (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT NOT NULL,
      email      TEXT NOT NULL,
      phone      TEXT NOT NULL,
      location   TEXT NOT NULL,
      message    TEXT,
      status     TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS subscribers (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      email      TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
  `);

  // Every query is a prepared statement with bound parameters: no SQL is built from user input.
  const stmts = {
    insertAppointment: db.prepare(
      'INSERT INTO appointments (name, email, phone, location, message) VALUES (?, ?, ?, ?, ?)'
    ),
    listAppointments: db.prepare('SELECT * FROM appointments ORDER BY id DESC LIMIT ? OFFSET ?'),
    updateAppointmentStatus: db.prepare('UPDATE appointments SET status = ? WHERE id = ?'),
    insertSubscriber: db.prepare('INSERT OR IGNORE INTO subscribers (email) VALUES (?)'),
    listSubscribers: db.prepare('SELECT * FROM subscribers ORDER BY id DESC LIMIT ? OFFSET ?'),
    deleteSubscriber: db.prepare('DELETE FROM subscribers WHERE email = ?'),
    ping: db.prepare('SELECT 1 AS ok'),
  };

  return {
    createAppointment: (a) =>
      Number(
        stmts.insertAppointment.run(a.name, a.email, a.phone, a.location, a.message || null).lastInsertRowid
      ),
    listAppointments: (limit, offset) => stmts.listAppointments.all(limit, offset),
    setAppointmentStatus: (id, status) => stmts.updateAppointmentStatus.run(status, id).changes > 0,
    subscribe: (email) => stmts.insertSubscriber.run(email).changes > 0,
    listSubscribers: (limit, offset) => stmts.listSubscribers.all(limit, offset),
    unsubscribe: (email) => stmts.deleteSubscriber.run(email).changes > 0,
    ping: () => stmts.ping.get().ok === 1,
    close: () => db.close(),
  };
}
