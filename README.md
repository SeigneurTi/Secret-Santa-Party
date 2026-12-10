# Secret Santa Party 🎅

Le site de Père Noël Secret des copinous : <https://secret-santa-party.onrender.com>

## Ce que fait le site

- **Organiser un tirage** (page d'accueil) : un nom, un budget, et l'organisateur reçoit un lien d'organisation privé.
- **L'atelier du Père Noël** (lien d'organisation) :
  - participants avec photo, recadrée directement dans le navigateur ;
  - lancement du tirage et suivi de qui a déjà découvert sa personne ;
  - déblocage d'un participant qui veut piocher à nouveau depuis un autre appareil (sa personne à gâter ne change pas) ;
  - lien vers le village de Noël du tirage ;
  - dévoilement des résultats dans les archives.
- **La page de tirage** (lien à partager) : chacun touche son prénom, ouvre son cadeau et découvre la personne à gâter. Il voit aussi sa liste d'envies et peut écrire la sienne. L'appareil s'en souvient : en rouvrant le lien, on arrive directement au village.
- **Le village de Noël** : chaque participant qui a pioché y apparaît en petit personnage, avec sa photo à la place de la tête. Le premier à piocher est seul au village, puis les autres le rejoignent au fil des tirages ; la page se met à jour toute seule. On peut y promener son personnage, revoir sa personne secrète et modifier sa liste d'envies.
- **Les archives** : une fois les résultats dévoilés par l'organisateur, tout le monde peut retourner les cadeaux pour découvrir qui était le Père Noël secret de chacun, et voir « la ronde des cadeaux ».

Le tout dans un décor de Noël : neige (désactivable avec le bouton ❄️), guirlande, boules, traîneau, sapin et compte à rebours.

## Règles du tirage

Le tirage forme **une seule grande boucle** : A offre à B, B offre à C… et le dernier offre à A.
C'est garanti par construction, et vérifié avant l'enregistrement :

- personne ne se tire soi-même ;
- **deux personnes ne peuvent jamais se tirer mutuellement** ;
- il faut donc **au moins 3 participants**.

Le code est dans [`lib/assignment.js`](lib/assignment.js) et testé dans [`test/assignment.test.js`](test/assignment.test.js).

Une fois le tirage lancé, on peut encore corriger les prénoms et les photos sans changer les résultats. Pour ajouter ou retirer quelqu'un, il faut réinitialiser le tirage.

## Reconnaissance de l'appareil

À la première visite, le serveur dépose un cookie aléatoire `pns_device` (HttpOnly, valable 400 jours). Quand quelqu'un pioche, l'empreinte SHA-256 de ce cookie est enregistrée avec son prénom. Ensuite :

- cet appareil retrouve directement son résultat et le village ;
- un autre appareil ne peut pas voir ce résultat : l'organisateur doit d'abord débloquer la personne ;
- un même appareil ne peut pas piocher pour deux prénoms ;
- au tirage suivant, l'appareil propose « C'est toi ? » sur le même prénom.

Le cookie est propre à chaque navigateur : le navigateur intégré de Messenger ou d'Instagram ne partage pas celui de Safari ou de Chrome. En cas de souci, l'organisateur débloque la personne, qui pioche à nouveau et retrouve la même personne à gâter.

## Lancer en local

Prérequis : Node.js 22 ou plus, et une base Postgres (par exemple un projet gratuit sur [Neon](https://neon.tech)).

```bash
npm install
cp .env.example .env   # puis coller la DATABASE_URL dans .env
npm run dev            # http://localhost:3000
npm test               # tests du tirage
```

Les tables et colonnes manquantes sont créées automatiquement au démarrage (voir [`db/schema.sql`](db/schema.sql)).

## Mise en ligne

- **Site** : [Render](https://render.com), offre gratuite, configuré par [`render.yaml`](render.yaml). Chaque `git push` sur `main` redéploie le site.
- **Base de données** : [Neon](https://neon.tech), offre gratuite. La variable `DATABASE_URL` de Render contient sa chaîne de connexion (terminée par `sslmode=verify-full`).

Sur l'offre gratuite de Render, le site se met en veille après 15 minutes sans visite ; la visite suivante prend environ une minute.

Les photos sont stockées dans la base (table `photos`), car le disque des hébergeurs gratuits est effacé à chaque redéploiement.

## Structure

| Fichier | Rôle |
| --- | --- |
| `server.js` | Serveur Express : API + pages |
| `lib/assignment.js` | Algorithme du tirage |
| `db/schema.sql` | Tables Postgres |
| `public/index.html` | Accueil : présentation, compte à rebours, création d'un tirage |
| `public/admin.html` | L'atelier de l'organisateur |
| `public/draw.html` | La page de tirage des participants |
| `public/village.html` | Le village de Noël des participants qui ont pioché |
| `public/archives.html` | Les résultats dévoilés des années passées |
| `public/js/festive.js` | Décor de Noël et outils communs à toutes les pages |
| `public/js/village.js` | Le village : arrivées, promenades, mise à jour en direct |
| `public/js/village-art.js` | Dessins du village et des personnages |
| `public/js/secret.js` | La carte « ta personne secrète » et la liste d'envies |
| `public/styles.css` | Le thème |

## Crédits

Polices hébergées avec le site, licences incluses dans [`public/fonts`](public/fonts) :
[Fredoka](https://fonts.google.com/specimen/Fredoka) (SIL Open Font License 1.1) et
[Mountains of Christmas](https://fonts.google.com/specimen/Mountains+of+Christmas) (Apache 2.0).
