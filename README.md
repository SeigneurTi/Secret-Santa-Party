# Secret Santa Party 🎅

Petit site de Secret Santa entre amis :

1. L'organisateur crée un tirage et reçoit un **lien admin** (privé).
2. Il ajoute les participants (avec photo s'il le souhaite) puis lance le tirage.
3. Il partage le **lien public** : chacun clique sur son nom et découvre à qui il offre un cadeau.

## Règles du tirage

Le tirage forme **une seule grande boucle** : A offre à B, B offre à C… et le dernier offre à A.
Conséquences garanties par construction (et vérifiées avant enregistrement) :

- personne ne se tire soi-même ;
- **deux personnes ne peuvent jamais se tirer mutuellement** ;
- il faut donc **au moins 3 participants**.

Le code est dans [`lib/assignment.js`](lib/assignment.js) et testé dans [`test/assignment.test.js`](test/assignment.test.js).

## Lancer en local

Prérequis : Node.js 22 ou plus, et une base Postgres (la plus simple : un projet gratuit sur [Neon](https://neon.tech)).

```bash
npm install
cp .env.example .env   # puis coller la DATABASE_URL dans .env
npm run dev            # http://localhost:3000
npm test               # tests du tirage
```

Les tables sont créées automatiquement au démarrage (voir [`db/schema.sql`](db/schema.sql)).

## Mettre en ligne (gratuit)

GitHub héberge le code, mais pas un serveur Node : on utilise **Render** pour le site et **Neon** pour la base.

1. **Base de données — Neon** : créer un compte sur <https://neon.tech>, créer un projet, copier la *connection string*
   (`postgresql://…`), en remplaçant `sslmode=require` par `sslmode=verify-full` à la fin.
2. **Site — Render** : créer un compte sur <https://render.com> (connexion avec GitHub),
   *New > Blueprint*, choisir ce dépôt. Render lit [`render.yaml`](render.yaml) et demande la valeur de `DATABASE_URL` :
   coller celle de Neon.
3. Chaque `git push` sur `main` redéploie automatiquement le site.

À savoir : sur l'offre gratuite de Render, le site se met en veille après 15 min sans visite ;
la première visite suivante prend environ une minute.

Les photos des participants sont stockées dans la base (table `photos`), pas sur le disque,
car le disque des hébergeurs gratuits est effacé à chaque redéploiement.

## Structure

| Fichier | Rôle |
| --- | --- |
| `server.js` | Serveur Express : API + pages statiques |
| `lib/assignment.js` | Algorithme du tirage |
| `db/schema.sql` | Tables Postgres |
| `public/` | Pages : accueil (`index.html`), admin (`admin.html`), tirage (`draw.html`) |
