const express = require('express');
const path = require('node:path');
const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const multer = require('multer');
const { Pool } = require('pg');
const { MIN_PARTICIPANTS, generateAssignment } = require('./lib/assignment');

const app = express();
const PORT = process.env.PORT || 3000;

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

async function query(text, params) {
  return pool.query(text, params);
}

// Crée les tables si elles n'existent pas encore.
async function migrate() {
  const schema = fs.readFileSync(path.join(__dirname, 'db', 'schema.sql'), 'utf8');
  await pool.query(schema);
}

// ---------- Uploads (stockés en base) ----------

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\/(png|jpeg|webp|gif)$/.test(file.mimetype))
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Helpers: IDs & Codes ----------

function randomId(prefix = 'd') {
  return `${prefix}_${randomBytes(8).toString('hex')}`;
}

function randomCode() {
  return randomBytes(15).toString('base64url');
}

// ---------- API routes ----------

app.get('/api/health', async (req, res) => {
  try {
    await query('SELECT 1');
    res.json({ status: 'ok', db: 'ok', timestamp: new Date().toISOString() });
  } catch (err) {
    console.error('Healthcheck DB error', err);
    res.status(500).json({ status: 'error', db: 'error', error: err.message });
  }
});

// Upload d'une photo (admin)
app.post('/api/upload-photo', upload.single('photo'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Aucune image reçue (PNG, JPEG, WebP ou GIF, 2 Mo max).' });
  }
  const id = randomId('ph');
  try {
    await query('INSERT INTO photos (id, content_type, data) VALUES ($1, $2, $3)', [
      id,
      req.file.mimetype,
      req.file.buffer
    ]);
    res.json({ url: `/photos/${id}` });
  } catch (err) {
    console.error('Error saving photo', err);
    res.status(500).json({ error: "Erreur lors de l'enregistrement de la photo." });
  }
});

// Servir une photo stockée en base
app.get('/photos/:id', async (req, res) => {
  try {
    const result = await query('SELECT content_type, data FROM photos WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).end();
    res.set('Content-Type', result.rows[0].content_type);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(result.rows[0].data);
  } catch (err) {
    console.error('Error reading photo', err);
    res.status(500).end();
  }
});

// Créer un nouveau tirage
app.post('/api/draws', async (req, res) => {
  const { title, budget } = req.body || {};
  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Le titre du tirage est obligatoire.' });
  }

  const id = randomId('draw');
  const adminCode = randomCode();
  const publicCode = randomCode();
  const now = new Date().toISOString();

  try {
    await query(
      `
      INSERT INTO draws (id, title, budget, admin_code, public_code, status, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, 'draft', $6, $6)
    `,
      [id, title.trim(), budget != null && budget !== '' ? Number(budget) : null, adminCode, publicCode, now]
    );

    res.json({
      id,
      title: title.trim(),
      budget: budget != null && budget !== '' ? Number(budget) : null,
      adminCode,
      publicCode
    });
  } catch (err) {
    console.error('Error creating draw', err);
    res.status(500).json({ error: 'Erreur lors de la création du tirage.' });
  }
});

// Récupérer un tirage via adminCode (détails complets)
app.get('/api/draws/by-admin/:adminCode', async (req, res) => {
  const { adminCode } = req.params;
  try {
    const drawRes = await query('SELECT * FROM draws WHERE admin_code = $1', [adminCode]);
    if (drawRes.rows.length === 0) {
      return res.status(404).json({ error: 'Tirage introuvable.' });
    }
    const draw = drawRes.rows[0];

    const participantsRes = await query(
      'SELECT * FROM participants WHERE draw_id = $1 ORDER BY created_at ASC',
      [draw.id]
    );
    const participants = participantsRes.rows;

    res.json({
      id: draw.id,
      title: draw.title,
      budget: draw.budget,
      adminCode: draw.admin_code,
      publicCode: draw.public_code,
      status: draw.status,
      participants: participants.map((p) => ({
        id: p.id,
        name: p.name,
        photoUrl: p.photo_url,
        assignedParticipantId: p.assigned_participant_id,
        hasDrawn: p.has_drawn,
        createdAt: p.created_at,
        updatedAt: p.updated_at
      }))
    });
  } catch (err) {
    console.error('Error get draw by admin', err);
    res.status(500).json({ error: 'Erreur lors de la récupération du tirage.' });
  }
});

// Ajouter / remplacer les participants via adminCode
app.post('/api/draws/:adminCode/participants', async (req, res) => {
  const { adminCode } = req.params;
  const { participants } = req.body || {};

  if (!Array.isArray(participants) || participants.length < MIN_PARTICIPANTS) {
    return res.status(400).json({
      error: `Merci de fournir au moins ${MIN_PARTICIPANTS} participants.`
    });
  }

  const cleaned = participants
    .map((p) => ({
      name: (p.name || '').toString().trim(),
      photoUrl: (p.photoUrl || '').toString().trim()
    }))
    .filter((p) => p.name.length > 0);

  if (cleaned.length < MIN_PARTICIPANTS) {
    return res.status(400).json({
      error: `Merci de fournir au moins ${MIN_PARTICIPANTS} participants avec un nom non vide.`
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const drawRes = await client.query('SELECT * FROM draws WHERE admin_code = $1 FOR UPDATE', [
      adminCode
    ]);
    if (drawRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Tirage introuvable.' });
    }
    const draw = drawRes.rows[0];

    // Supprimer les participants existants
    await client.query('DELETE FROM participants WHERE draw_id = $1', [draw.id]);

    const now = new Date().toISOString();

    // Insérer les nouveaux participants
    const inserted = [];
    for (const p of cleaned) {
      const pid = randomId('p');
      await client.query(
        `
        INSERT INTO participants (id, draw_id, name, photo_url, has_drawn, created_at, updated_at)
        VALUES ($1, $2, $3, $4, FALSE, $5, $5)
      `,
        [pid, draw.id, p.name, p.photoUrl || null, now]
      );
      inserted.push({
        id: pid,
        name: p.name,
        photoUrl: p.photoUrl || null,
        assignedParticipantId: null,
        hasDrawn: false,
        createdAt: now,
        updatedAt: now
      });
    }

    // Repasse le tirage en draft
    await client.query(
      'UPDATE draws SET status = $1, updated_at = $2 WHERE id = $3',
      ['draft', now, draw.id]
    );

    await client.query('COMMIT');

    res.json({
      id: draw.id,
      title: draw.title,
      budget: draw.budget,
      status: 'draft',
      participants: inserted
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error set participants', err);
    res.status(500).json({ error: "Erreur lors de l'enregistrement des participants." });
  } finally {
    client.release();
  }
});

// Lancer le tirage (générer le dérangement)
app.post('/api/draws/:adminCode/start', async (req, res) => {
  const { adminCode } = req.params;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const drawRes = await client.query('SELECT * FROM draws WHERE admin_code = $1 FOR UPDATE', [
      adminCode
    ]);
    if (drawRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Tirage introuvable.' });
    }
    const draw = drawRes.rows[0];

    const participantsRes = await client.query(
      'SELECT id FROM participants WHERE draw_id = $1 ORDER BY created_at ASC',
      [draw.id]
    );
    const ids = participantsRes.rows.map((r) => r.id);

    if (ids.length < MIN_PARTICIPANTS) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: `Il faut au moins ${MIN_PARTICIPANTS} participants pour lancer le tirage.`
      });
    }

    const derangementMap = generateAssignment(ids);
    const now = new Date().toISOString();

    // Appliquer les attributions
    for (const pid of ids) {
      const assignedId = derangementMap[pid] || null;
      await client.query(
        `
        UPDATE participants
        SET assigned_participant_id = $1,
            has_drawn = FALSE,
            updated_at = $2
        WHERE id = $3
      `,
        [assignedId, now, pid]
      );
    }

    await client.query(
      'UPDATE draws SET status = $1, updated_at = $2 WHERE id = $3',
      ['ready', now, draw.id]
    );

    await client.query('COMMIT');

    res.json({
      id: draw.id,
      title: draw.title,
      budget: draw.budget,
      status: 'ready',
      publicCode: draw.public_code
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error start draw', err);
    res.status(500).json({ error: err.message || 'Erreur lors du tirage.' });
  } finally {
    client.release();
  }
});

// Réinitialiser le tirage (garder les participants mais enlever les attributions)
app.post('/api/draws/:adminCode/reset', async (req, res) => {
  const { adminCode } = req.params;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const drawRes = await client.query('SELECT * FROM draws WHERE admin_code = $1 FOR UPDATE', [
      adminCode
    ]);
    if (drawRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Tirage introuvable.' });
    }
    const draw = drawRes.rows[0];

    const participantsCountRes = await client.query(
      'SELECT COUNT(*) FROM participants WHERE draw_id = $1',
      [draw.id]
    );
    const count = Number(participantsCountRes.rows[0].count || 0);
    if (count < 2) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: 'Il faut au moins 2 participants pour réinitialiser le tirage.'
      });
    }

    const now = new Date().toISOString();

    await client.query(
      `
      UPDATE participants
      SET assigned_participant_id = NULL,
          has_drawn = FALSE,
          updated_at = $1
      WHERE draw_id = $2
    `,
      [now, draw.id]
    );

    await client.query(
      'UPDATE draws SET status = $1, updated_at = $2 WHERE id = $3',
      ['draft', now, draw.id]
    );

    await client.query('COMMIT');

    res.json({
      id: draw.id,
      title: draw.title,
      budget: draw.budget,
      status: 'draft'
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error reset draw', err);
    res.status(500).json({ error: 'Erreur lors de la réinitialisation du tirage.' });
  } finally {
    client.release();
  }
});

// Récupérer le tirage pour les participants via publicCode (données limitées)
app.get('/api/draws/by-public/:publicCode', async (req, res) => {
  const { publicCode } = req.params;
  try {
    const drawRes = await query('SELECT * FROM draws WHERE public_code = $1', [publicCode]);
    if (drawRes.rows.length === 0) {
      return res.status(404).json({ error: 'Tirage introuvable.' });
    }
    const draw = drawRes.rows[0];

    const participantsRes = await query(
      'SELECT * FROM participants WHERE draw_id = $1 ORDER BY created_at ASC',
      [draw.id]
    );
    const participants = participantsRes.rows.map((p) => ({
      id: p.id,
      name: p.name,
      photoUrl: p.photo_url,
      hasDrawn: p.has_drawn
    }));

    res.json({
      id: draw.id,
      title: draw.title,
      budget: draw.budget,
      status: draw.status,
      participants
    });
  } catch (err) {
    console.error('Error get draw by public', err);
    res.status(500).json({ error: 'Erreur lors du chargement du tirage.' });
  }
});

// Faire / revoir le tirage pour un participant via publicCode
app.post('/api/draws/:publicCode/draw', async (req, res) => {
  const { publicCode } = req.params;
  const { participantId } = req.body || {};

  if (!participantId) {
    return res.status(400).json({ error: 'participantId est obligatoire.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const drawRes = await client.query('SELECT * FROM draws WHERE public_code = $1 FOR UPDATE', [
      publicCode
    ]);
    if (drawRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Tirage introuvable.' });
    }
    const draw = drawRes.rows[0];

    if (draw.status !== 'ready') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Le tirage n’est pas encore prêt.' });
    }

    const participantRes = await client.query(
      'SELECT * FROM participants WHERE id = $1 AND draw_id = $2 FOR UPDATE',
      [participantId, draw.id]
    );
    if (participantRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Participant introuvable.' });
    }
    const participant = participantRes.rows[0];

    const receiverRes = await client.query(
      'SELECT * FROM participants WHERE id = $1',
      [participant.assigned_participant_id]
    );
    if (receiverRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(500).json({ error: 'Aucune personne assignée à ce participant.' });
    }
    const receiver = receiverRes.rows[0];

    const alreadyDrawn = participant.has_drawn;

    if (!alreadyDrawn) {
      const now = new Date().toISOString();
      await client.query(
        'UPDATE participants SET has_drawn = TRUE, updated_at = $1 WHERE id = $2',
        [now, participant.id]
      );
      await client.query('UPDATE draws SET updated_at = $1 WHERE id = $2', [now, draw.id]);
    }

    await client.query('COMMIT');

    res.json({
      alreadyDrawn,
      participant: {
        id: participant.id,
        name: participant.name,
        photoUrl: participant.photo_url
      },
      receiver: {
        id: receiver.id,
        name: receiver.name,
        photoUrl: receiver.photo_url
      }
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error participant draw', err);
    res.status(500).json({ error: 'Erreur lors du tirage.' });
  } finally {
    client.release();
  }
});

// Fallback: renvoyer index.html
app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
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
