const express = require('express');
const path = require('node:path');
const fs = require('node:fs');
const { randomBytes, createHash } = require('node:crypto');
const multer = require('multer');
const { Pool } = require('pg');
const { MIN_PARTICIPANTS, generateAssignment } = require('./lib/assignment');

const app = express();
const PORT = process.env.PORT || 3000;

const TITLE_MAX = 120;
const NAME_MAX = 60;
const WISHLIST_MAX = 1000;
const PHOTO_URL_MAX = 500;
const DEVICE_COOKIE = 'pns_device';
const DEVICE_MAX_AGE = 400 * 24 * 60 * 60 * 1000; // la durée maximale acceptée par les navigateurs

// ---------- Postgres ----------

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL manquante. Voir le README (fichier .env).');
  process.exit(1);
}

// Exemple : DATABASE_URL=postgres://user:pass@host:port/dbname
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false }
});

function query(text, params) {
  return pool.query(text, params);
}

async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Crée les tables et colonnes manquantes.
async function migrate() {
  const schema = fs.readFileSync(path.join(__dirname, 'db', 'schema.sql'), 'utf8');
  await pool.query(schema);
}

// ---------- Helpers ----------

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function randomId(prefix) {
  return `${prefix}_${randomBytes(8).toString('hex')}`;
}

function randomCode() {
  return randomBytes(15).toString('base64url');
}

function parseTitle(title) {
  if (typeof title !== 'string' || !title.trim()) {
    throw new HttpError(400, 'Le nom du tirage est obligatoire.');
  }
  return title.trim().slice(0, TITLE_MAX);
}

function parseBudget(budget) {
  if (budget === undefined || budget === null || budget === '') return null;
  const value = Number(budget);
  if (!Number.isFinite(value) || value < 0 || value > 1_000_000) {
    throw new HttpError(400, 'Budget invalide.');
  }
  return value;
}

// N'accepte que nos propres photos ou des adresses https, pour éviter les URL piégées.
function parsePhotoUrl(url) {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim().slice(0, PHOTO_URL_MAX);
  if (/^\/(photos|uploads)\/[\w.-]+$/.test(trimmed) || /^https:\/\//.test(trimmed)) return trimmed;
  return null;
}

function toNumber(value) {
  return value == null ? null : Number(value);
}

function drawSummary(draw) {
  return {
    id: draw.id,
    title: draw.title,
    budget: toNumber(draw.budget),
    status: draw.status,
    revealed: draw.revealed_at != null,
    year: new Date(draw.created_at).getFullYear()
  };
}

async function getDraw(db, column, code, { lock = false } = {}) {
  const res = await db.query(
    `SELECT * FROM draws WHERE ${column} = $1${lock ? ' FOR UPDATE' : ''}`,
    [code]
  );
  if (res.rows.length === 0) throw new HttpError(404, 'Tirage introuvable.');
  return res.rows[0];
}

const getDrawByAdmin = (db, code, opts) => getDraw(db, 'admin_code', code, opts);
const getDrawByPublic = (db, code, opts) => getDraw(db, 'public_code', code, opts);

async function getParticipants(db, drawId) {
  const res = await db.query(
    'SELECT * FROM participants WHERE draw_id = $1 ORDER BY created_at, name',
    [drawId]
  );
  return res.rows;
}

async function getParticipant(db, drawId, participantId, { lock = false } = {}) {
  const res = await db.query(
    `SELECT * FROM participants WHERE id = $1 AND draw_id = $2${lock ? ' FOR UPDATE' : ''}`,
    [participantId, drawId]
  );
  if (res.rows.length === 0) throw new HttpError(404, 'Participant introuvable.');
  return res.rows[0];
}

function publicParticipant(p) {
  return {
    id: p.id,
    name: p.name,
    photoUrl: p.photo_url,
    hasDrawn: p.has_drawn,
    drawnAt: p.drawn_at
  };
}

function personWithWishlist(p) {
  return { id: p.id, name: p.name, photoUrl: p.photo_url, wishlist: p.wishlist || '' };
}

async function getReceiver(db, participant) {
  const res = await db.query('SELECT * FROM participants WHERE id = $1', [
    participant.assigned_participant_id
  ]);
  if (res.rows.length === 0) throw new HttpError(500, 'Aucune personne assignée à ce participant.');
  return res.rows[0];
}

// ---------- Appareils ----------
// Chaque appareil reçoit un identifiant secret, rangé dans un cookie que les scripts de la page
// ne peuvent pas lire. Au moment du tirage, son empreinte est enregistrée sur le participant :
// l'appareil est ensuite reconnu à chaque visite, sans compte ni mot de passe.

function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}

function deviceOf(req, res) {
  let token = readCookie(req, DEVICE_COOKIE);
  if (!token || !/^[\w-]{32,64}$/.test(token)) token = randomBytes(24).toString('base64url');
  // Renvoyé à chaque visite pour prolonger sa durée de vie.
  res.cookie(DEVICE_COOKIE, token, {
    httpOnly: true,
    secure: req.secure,
    sameSite: 'lax',
    maxAge: DEVICE_MAX_AGE,
    path: '/'
  });
  return createHash('sha256').update(token).digest('hex');
}

// Un habitué : l'an dernier, cet appareil a pioché pour quelqu'un qui porte le même prénom.
async function suggestFor(device, participants) {
  const res = await query(
    'SELECT name FROM participants WHERE device_hash = $1 ORDER BY drawn_at DESC NULLS LAST LIMIT 1',
    [device]
  );
  if (res.rows.length === 0) return null;
  const known = res.rows[0].name.toLocaleLowerCase('fr');
  const match = participants.find((p) => !p.has_drawn && p.name.toLocaleLowerCase('fr') === known);
  return match ? match.id : null;
}

// Vue organisateur : jamais les attributions, pour que l'organisateur garde la surprise lui aussi.
async function adminView(db, draw) {
  const participants = await getParticipants(db, draw.id);
  return {
    ...drawSummary(draw),
    adminCode: draw.admin_code,
    publicCode: draw.public_code,
    participants: participants.map((p) => ({
      id: p.id,
      name: p.name,
      photoUrl: p.photo_url,
      hasDrawn: p.has_drawn
    }))
  };
}

// ---------- Middlewares ----------

app.disable('x-powered-by');
// Render place un relais HTTPS devant l'application : nécessaire pour savoir si la visite est en https.
app.set('trust proxy', 1);
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Les réponses de l'API dépendent de l'appareil : jamais de cache.
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\/(png|jpeg|webp|gif)$/.test(file.mimetype))
});

// ---------- Santé ----------

app.get('/api/health', async (req, res) => {
  await query('SELECT 1');
  res.json({ status: 'ok', db: 'ok', timestamp: new Date().toISOString() });
});

// ---------- Photos ----------

// Envoi d'une photo : réservé à l'organisateur d'un tirage.
app.post('/api/draws/:adminCode/photos', upload.single('photo'), async (req, res) => {
  await getDrawByAdmin(pool, req.params.adminCode);
  if (!req.file) {
    throw new HttpError(400, 'Aucune image reçue (PNG, JPEG, WebP ou GIF, 2 Mo max).');
  }
  const id = randomId('ph');
  await query('INSERT INTO photos (id, content_type, data) VALUES ($1, $2, $3)', [
    id,
    req.file.mimetype,
    req.file.buffer
  ]);
  res.json({ url: `/photos/${id}` });
});

app.get('/photos/:id', async (req, res) => {
  const result = await query('SELECT content_type, data FROM photos WHERE id = $1', [req.params.id]);
  if (result.rows.length === 0) return res.status(404).end();
  res.set('Content-Type', result.rows[0].content_type);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(result.rows[0].data);
});

// ---------- Organisateur ----------

// Créer un tirage
app.post('/api/draws', async (req, res) => {
  const title = parseTitle(req.body?.title);
  const budget = parseBudget(req.body?.budget);
  const id = randomId('draw');
  const adminCode = randomCode();
  const publicCode = randomCode();

  await query(
    `INSERT INTO draws (id, title, budget, admin_code, public_code, status, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, 'draft', now(), now())`,
    [id, title, budget, adminCode, publicCode]
  );
  res.status(201).json({ id, title, budget, adminCode, publicCode, status: 'draft' });
});

app.get('/api/draws/by-admin/:adminCode', async (req, res) => {
  const draw = await getDrawByAdmin(pool, req.params.adminCode);
  res.json(await adminView(pool, draw));
});

// Modifier le nom et le budget
app.patch('/api/draws/:adminCode', async (req, res) => {
  const title = parseTitle(req.body?.title);
  const budget = parseBudget(req.body?.budget);
  const draw = await getDrawByAdmin(pool, req.params.adminCode);
  const updated = await query(
    'UPDATE draws SET title = $1, budget = $2, updated_at = now() WHERE id = $3 RETURNING *',
    [title, budget, draw.id]
  );
  res.json(await adminView(pool, updated.rows[0]));
});

// Enregistrer les participants.
// Ceux qui ont un id existant sont mis à jour (nom, photo) sans toucher au tirage ;
// ajouter ou retirer quelqu'un n'est possible que tant que le tirage n'est pas lancé.
app.post('/api/draws/:adminCode/participants', async (req, res) => {
  const list = req.body?.participants;
  if (!Array.isArray(list)) throw new HttpError(400, 'Liste de participants manquante.');

  const seenIds = new Set();
  const cleaned = list
    .map((p) => ({
      id: typeof p?.id === 'string' ? p.id : null,
      name: String(p?.name ?? '').trim().slice(0, NAME_MAX),
      photoUrl: parsePhotoUrl(p?.photoUrl)
    }))
    .filter((p) => p.name.length > 0)
    .map((p) => {
      if (p.id && seenIds.has(p.id)) return { ...p, id: null };
      if (p.id) seenIds.add(p.id);
      return p;
    });

  if (cleaned.length < MIN_PARTICIPANTS) {
    throw new HttpError(400, `Il faut au moins ${MIN_PARTICIPANTS} participants avec un nom.`);
  }
  const names = new Set();
  for (const p of cleaned) {
    const key = p.name.toLocaleLowerCase('fr');
    if (names.has(key)) throw new HttpError(400, `Deux participants s'appellent « ${p.name} ».`);
    names.add(key);
  }

  const view = await withTransaction(async (client) => {
    const draw = await getDrawByAdmin(client, req.params.adminCode, { lock: true });
    const existing = (await getParticipants(client, draw.id)).map((p) => p.id);
    const existingIds = new Set(existing);

    const kept = cleaned.filter((p) => p.id && existingIds.has(p.id));
    const added = cleaned.filter((p) => !p.id || !existingIds.has(p.id));
    const keptIds = new Set(kept.map((p) => p.id));
    const removed = existing.filter((id) => !keptIds.has(id));

    if (draw.status !== 'draft' && (added.length > 0 || removed.length > 0)) {
      throw new HttpError(
        409,
        'Le tirage est déjà lancé : réinitialise-le pour ajouter ou retirer des participants.'
      );
    }

    for (const p of kept) {
      await client.query(
        'UPDATE participants SET name = $1, photo_url = $2, updated_at = now() WHERE id = $3',
        [p.name, p.photoUrl, p.id]
      );
    }
    if (removed.length > 0) {
      await client.query('DELETE FROM participants WHERE id = ANY($1)', [removed]);
    }
    for (const p of added) {
      await client.query(
        `INSERT INTO participants (id, draw_id, name, photo_url, has_drawn, created_at, updated_at)
         VALUES ($1, $2, $3, $4, FALSE, clock_timestamp(), clock_timestamp())`,
        [randomId('p'), draw.id, p.name, p.photoUrl]
      );
    }
    await client.query('UPDATE draws SET updated_at = now() WHERE id = $1', [draw.id]);
    return adminView(client, draw);
  });

  res.json(view);
});

// Lancer le tirage
app.post('/api/draws/:adminCode/start', async (req, res) => {
  const view = await withTransaction(async (client) => {
    const draw = await getDrawByAdmin(client, req.params.adminCode, { lock: true });
    if (draw.status === 'ready') {
      throw new HttpError(409, 'Le tirage est déjà lancé. Réinitialise-le pour recommencer.');
    }
    const ids = (await getParticipants(client, draw.id)).map((p) => p.id);
    if (ids.length < MIN_PARTICIPANTS) {
      throw new HttpError(400, `Il faut au moins ${MIN_PARTICIPANTS} participants pour lancer le tirage.`);
    }

    const assignment = generateAssignment(ids);
    for (const id of ids) {
      await client.query(
        `UPDATE participants
         SET assigned_participant_id = $1, has_drawn = FALSE, device_hash = NULL, drawn_at = NULL,
             updated_at = now()
         WHERE id = $2`,
        [assignment[id], id]
      );
    }
    const updated = await client.query(
      `UPDATE draws SET status = 'ready', revealed_at = NULL, updated_at = now()
       WHERE id = $1 RETURNING *`,
      [draw.id]
    );
    return adminView(client, updated.rows[0]);
  });
  res.json(view);
});

// Réinitialiser : on garde les participants, on efface les attributions
app.post('/api/draws/:adminCode/reset', async (req, res) => {
  const view = await withTransaction(async (client) => {
    const draw = await getDrawByAdmin(client, req.params.adminCode, { lock: true });
    await client.query(
      `UPDATE participants
       SET assigned_participant_id = NULL, has_drawn = FALSE, device_hash = NULL, drawn_at = NULL,
           updated_at = now()
       WHERE draw_id = $1`,
      [draw.id]
    );
    const updated = await client.query(
      `UPDATE draws SET status = 'draft', revealed_at = NULL, updated_at = now()
       WHERE id = $1 RETURNING *`,
      [draw.id]
    );
    return adminView(client, updated.rows[0]);
  });
  res.json(view);
});

// Rendre les résultats publics dans les archives (ou les masquer à nouveau)
app.post('/api/draws/:adminCode/reveal', async (req, res) => {
  const revealed = req.body?.revealed !== false;
  const draw = await getDrawByAdmin(pool, req.params.adminCode);
  if (revealed && draw.status !== 'ready') {
    throw new HttpError(409, 'Lance le tirage avant de dévoiler les résultats.');
  }
  const updated = await query(
    `UPDATE draws SET revealed_at = ${revealed ? 'now()' : 'NULL'}, updated_at = now()
     WHERE id = $1 RETURNING *`,
    [draw.id]
  );
  res.json(await adminView(pool, updated.rows[0]));
});

// Permettre à quelqu'un de piocher à nouveau depuis un autre appareil (la personne à gâter ne change pas)
app.post('/api/draws/:adminCode/participants/:participantId/unlock', async (req, res) => {
  const draw = await getDrawByAdmin(pool, req.params.adminCode);
  await getParticipant(pool, draw.id, req.params.participantId);
  await query(
    `UPDATE participants SET has_drawn = FALSE, device_hash = NULL, drawn_at = NULL, updated_at = now()
     WHERE id = $1`,
    [req.params.participantId]
  );
  res.json(await adminView(pool, draw));
});

// ---------- Participants ----------

// État du tirage, tel que le voit cet appareil (meId : la personne pour qui il a pioché)
app.get('/api/draws/by-public/:publicCode', async (req, res) => {
  const device = deviceOf(req, res);
  const draw = await getDrawByPublic(pool, req.params.publicCode);
  const participants = await getParticipants(pool, draw.id);
  const me = participants.find((p) => p.has_drawn && p.device_hash === device);
  res.json({
    ...drawSummary(draw),
    meId: me ? me.id : null,
    suggestedId: me || draw.status !== 'ready' ? null : await suggestFor(device, participants),
    participants: participants.map(publicParticipant)
  });
});

// Piocher : l'appareil est associé au prénom choisi, et lui seul pourra revoir le résultat.
app.post('/api/draws/:publicCode/draw', async (req, res) => {
  const participantId = req.body?.participantId;
  if (typeof participantId !== 'string') throw new HttpError(400, 'participantId est obligatoire.');
  const device = deviceOf(req, res);

  const result = await withTransaction(async (client) => {
    // Verrou sur le tirage : un appareil ne peut pas piocher deux prénoms en même temps.
    const draw = await getDrawByPublic(client, req.params.publicCode, { lock: true });
    if (draw.status !== 'ready') {
      throw new HttpError(409, "Le tirage n'a pas encore été lancé par l'organisateur.");
    }
    const participants = await getParticipants(client, draw.id);
    const participant = participants.find((p) => p.id === participantId);
    if (!participant) throw new HttpError(404, 'Participant introuvable.');

    const mine = participants.find((p) => p.has_drawn && p.device_hash === device);
    if (mine && mine.id !== participant.id) {
      throw new HttpError(409, `Cet appareil a déjà servi à piocher pour ${mine.name}.`);
    }
    if (participant.has_drawn && participant.device_hash !== device) {
      throw new HttpError(
        403,
        `${participant.name} a déjà pioché sur un autre appareil. Si c'est toi, demande à l'organisateur de te débloquer.`
      );
    }

    const receiver = await getReceiver(client, participant);
    if (!participant.has_drawn) {
      await client.query(
        `UPDATE participants SET has_drawn = TRUE, device_hash = $1, drawn_at = now(), updated_at = now()
         WHERE id = $2`,
        [device, participant.id]
      );
    }
    return {
      alreadyDrawn: participant.has_drawn,
      participant: personWithWishlist(participant),
      receiver: personWithWishlist(receiver)
    };
  });
  res.json(result);
});

// Revoir son secret, depuis l'appareil qui a pioché
app.get('/api/draws/:publicCode/me', async (req, res) => {
  const device = deviceOf(req, res);
  const draw = await getDrawByPublic(pool, req.params.publicCode);
  const mine = await query(
    'SELECT * FROM participants WHERE draw_id = $1 AND device_hash = $2 AND has_drawn',
    [draw.id, device]
  );
  if (mine.rows.length === 0) {
    throw new HttpError(404, "Cet appareil n'a pas encore pioché pour ce tirage.");
  }
  const participant = mine.rows[0];
  const receiver = await getReceiver(pool, participant);
  res.json({
    alreadyDrawn: true,
    participant: personWithWishlist(participant),
    receiver: personWithWishlist(receiver)
  });
});

// Écrire sa liste d'envies (seulement la sienne : celle de la personne qui a pioché sur cet appareil)
app.put('/api/draws/:publicCode/wishlist', async (req, res) => {
  const wishlist = req.body?.wishlist;
  if (typeof wishlist !== 'string') throw new HttpError(400, "Liste d'envies invalide.");
  const text = wishlist.trim();
  if (text.length > WISHLIST_MAX) {
    throw new HttpError(400, `La liste d'envies est limitée à ${WISHLIST_MAX} caractères.`);
  }

  const device = deviceOf(req, res);
  const draw = await getDrawByPublic(pool, req.params.publicCode);
  const updated = await query(
    `UPDATE participants SET wishlist = $1, updated_at = now()
     WHERE draw_id = $2 AND device_hash = $3 AND has_drawn`,
    [text || null, draw.id, device]
  );
  if (updated.rowCount === 0) {
    throw new HttpError(403, "Pioche d'abord ton prénom pour écrire ta liste d'envies.");
  }
  res.json({ wishlist: text });
});

// ---------- Archives publiques ----------

app.get('/api/archives', async (req, res) => {
  const draws = (
    await query(
      `SELECT * FROM draws
       WHERE revealed_at IS NOT NULL AND status = 'ready'
       ORDER BY created_at DESC`
    )
  ).rows;
  if (draws.length === 0) return res.json([]);

  const participants = (
    await query(
      `SELECT id, draw_id, name, photo_url, assigned_participant_id FROM participants
       WHERE draw_id = ANY($1) ORDER BY created_at, name`,
      [draws.map((d) => d.id)]
    )
  ).rows;

  res.json(
    draws.map((draw) => ({
      ...drawSummary(draw),
      participants: participants
        .filter((p) => p.draw_id === draw.id)
        .map((p) => ({
          id: p.id,
          name: p.name,
          photoUrl: p.photo_url,
          giftTo: p.assigned_participant_id
        }))
    }))
  );
});

// ---------- Fin de chaîne ----------

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Route inconnue.' });
});

// Les autres adresses renvoient vers l'accueil
app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Erreurs : message lisible pour l'utilisateur, détail technique dans les logs.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE' ? 'Image trop lourde (2 Mo maximum).' : "Envoi d'image invalide.";
    return res.status(400).json({ error: message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Requête invalide.' });
  }
  console.error(`${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: 'Erreur du serveur, réessaie dans un instant.' });
});

migrate()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Secret Santa app listening on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Impossible de préparer la base de données :', err.message);
    process.exit(1);
  });
