import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.ADMIN_TOKEN = 'test-admin-token-that-is-long-enough-123';
process.env.CORS_ORIGINS = 'https://allowed.example';

const { createApp } = await import('../server/app.js');
const { openDatabase } = await import('../server/db.js');

const ADMIN = `Bearer ${process.env.ADMIN_TOKEN}`;
const validAppointment = {
  name: 'Camille Laurent',
  email: 'Camille@Example.com',
  phone: '+33 1 23 45 67 89',
  location: 'paris',
  message: 'Bridal fitting',
};

let db;
let app;
before(() => {
  db = openDatabase(':memory:');
  app = createApp(db);
});
after(() => db.close());

describe('health', () => {
  it('reports healthy and ready', async () => {
    await request(app).get('/healthz').expect(200, { status: 'ok' });
    await request(app).get('/readyz').expect(200, { status: 'ready' });
  });
});

describe('POST /api/appointments', () => {
  it('stores a valid appointment', async () => {
    const res = await request(app).post('/api/appointments').send(validAppointment).expect(201);
    assert.equal(res.body.ok, true);
    const [row] = db.listAppointments(10, 0);
    assert.equal(row.email, 'camille@example.com');
    assert.equal(row.status, 'new');
  });

  it('rejects invalid input with field details', async () => {
    const res = await request(app)
      .post('/api/appointments')
      .send({ ...validAppointment, email: 'nope', location: 'mars' })
      .expect(400);
    const fields = res.body.details.map((d) => d.field);
    assert.ok(fields.includes('email'));
    assert.ok(fields.includes('location'));
  });

  it('rejects unknown fields (mass assignment)', async () => {
    await request(app).post('/api/appointments').send({ ...validAppointment, status: 'confirmed' }).expect(400);
  });

  it('silently drops honeypot submissions', async () => {
    const before = db.listAppointments(100, 0).length;
    await request(app).post('/api/appointments').send({ ...validAppointment, website: 'spam.biz' }).expect(201);
    assert.equal(db.listAppointments(100, 0).length, before);
  });

  it('treats SQL-looking input as plain data', async () => {
    const name = "Robert'); DROP TABLE appointments;--";
    await request(app).post('/api/appointments').send({ ...validAppointment, name }).expect(201);
    assert.equal(db.listAppointments(1, 0)[0].name, name);
  });

  it('requires JSON (CSRF protection)', async () => {
    await request(app)
      .post('/api/appointments')
      .type('form')
      .send('name=x&email=a@b.co')
      .expect(415);
  });

  it('rejects malformed and oversized bodies', async () => {
    await request(app).post('/api/appointments').set('Content-Type', 'application/json').send('{bad').expect(400);
    await request(app)
      .post('/api/appointments')
      .send({ ...validAppointment, message: 'x'.repeat(20_000) })
      .expect(413);
  });
});

describe('POST /api/newsletter', () => {
  it('subscribes and is idempotent without revealing existing emails', async () => {
    await request(app).post('/api/newsletter').send({ email: 'vip@example.com' }).expect(201, { ok: true });
    await request(app).post('/api/newsletter').send({ email: 'VIP@example.com' }).expect(201, { ok: true });
    assert.equal(db.listSubscribers(10, 0).filter((s) => s.email === 'vip@example.com').length, 1);
  });
});

describe('admin API', () => {
  it('requires a valid bearer token', async () => {
    await request(app).get('/api/admin/appointments').expect(401);
    await request(app).get('/api/admin/appointments').set('Authorization', 'Bearer wrong').expect(401);
  });

  it('lists and updates appointments', async () => {
    const res = await request(app).get('/api/admin/appointments').set('Authorization', ADMIN).expect(200);
    assert.equal(res.headers['cache-control'], 'no-store');
    const id = res.body.data[0].id;
    await request(app)
      .patch(`/api/admin/appointments/${id}`)
      .set('Authorization', ADMIN)
      .send({ status: 'confirmed' })
      .expect(200);
    await request(app)
      .patch(`/api/admin/appointments/${id}`)
      .set('Authorization', ADMIN)
      .send({ status: 'hacked' })
      .expect(400);
    await request(app)
      .patch('/api/admin/appointments/99999')
      .set('Authorization', ADMIN)
      .send({ status: 'confirmed' })
      .expect(404);
  });

  it('lists and removes subscribers', async () => {
    const res = await request(app).get('/api/admin/subscribers').set('Authorization', ADMIN).expect(200);
    assert.ok(res.body.data.length >= 1);
    await request(app).delete('/api/admin/subscribers?email=vip@example.com').set('Authorization', ADMIN).expect(200);
  });
});

describe('security headers & CORS', () => {
  it('sets hardening headers', async () => {
    const res = await request(app).get('/healthz');
    assert.ok(res.headers['content-security-policy'].includes("frame-ancestors 'none'"));
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  it('only allows configured origins', async () => {
    const ok = await request(app).options('/api/newsletter').set('Origin', 'https://allowed.example');
    assert.equal(ok.headers['access-control-allow-origin'], 'https://allowed.example');
    const bad = await request(app).options('/api/newsletter').set('Origin', 'https://evil.example');
    assert.equal(bad.headers['access-control-allow-origin'], undefined);
  });
});

describe('static files', () => {
  it('serves the site', async () => {
    await request(app).get('/').expect(200).expect('Content-Type', /html/);
    await request(app).get('/Eclat.css').expect(200);
  });

  it('never serves source, config or secrets', async () => {
    for (const path of [
      '/package.json',
      '/server/config.js',
      '/server/app.js',
      '/.env',
      '/.git/config',
      '/data/eclat.db',
      '/node_modules/express/package.json',
      '/Dockerfile',
      '/%2e%2e/%2e%2e/etc/passwd',
    ]) {
      const res = await request(app).get(path);
      assert.equal(res.status, 404, `${path} should be 404, got ${res.status}`);
    }
  });
});
