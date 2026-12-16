# WASSEL PRO — MVP

SaaS multi-tenant de gestion de livraison (Tunisie) : colis, livreurs, COD, caisse, règlements des boutiques.
**Promesse : savoir à tout moment où est chaque colis et où est chaque dinar.**

Monorepo : `apps/web` (Next.js) · `apps/api` (NestJS) · `packages/database` (migrations SQL, seed) · `packages/shared` (règles COD, workflow, permissions, schémas Zod).

## Démarrage (copier-coller)

Prérequis : Node 20+, Docker (ou un PostgreSQL 14+).

```bash
# 1. Variables d'environnement
cp .env.example .env
#    puis remplacez SESSION_SECRET :
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

# 2. Base PostgreSQL
docker compose up -d postgres

# 3. Dépendances + packages partagés
npm run setup

# 4. Tables, sécurité (RLS), référentiels, puis données de démonstration
npm run db:migrate
npm run db:seed

# 5. Lancer l'API (http://localhost:4000, Swagger : /api/docs) et le web (http://localhost:3000)
npm run dev
```

Ouvrez http://localhost:3000. Mot de passe de tous les comptes démo : `Demo@Wassel2026`

| Rôle | E-mail |
|---|---|
| Administrateur | admin@wassel-demo.tn |
| Dispatcher | dispatcher@wassel-demo.tn |
| Finance | finance@wassel-demo.tn |
| Livreur (app mobile) | livreur@wassel-demo.tn |
| Boutique | boutique@wassel-demo.tn |
| Seconde société (isolation) | admin@atlas-express.tn |

## Comptes et connexion

`/register` commence par **le choix du profil** :

| Profil | Ce qui se passe |
|---|---|
| **Administration** | Crée une nouvelle société + son compte administrateur (accès immédiat). |
| **Livreur** | Rejoint une société avec son **code** (affiché dans Paramètres). Le compte est **en attente** jusqu'à validation. |
| **Boutique** | Idem : crée sa fiche boutique avec le code de la société, validation par l'administration. |

L'administration valide ou refuse les demandes dans **Utilisateurs → Demandes d'inscription**.
Chaque société a **sa page de connexion** `/c/<code>/login` (son logo, ses couleurs). Le logo se téléverse dans **Paramètres**.

## Tableaux de bord par rôle
- **Livreur** : bouton **En service / Hors service** (le GPS n'est actif que pendant le service), tournée, planning (calendrier + « + »), bulle de chat qui prévient en arrivant dans une zone (« 3 colis à Sahloul »).
- **Boutique** : saisie du code d'un colis pour le suivre, retours/échecs avec motif, COD.
- **Administration / dispatch** : alertes de contrôle, plannings, carte GPS, finance. L'alerte « livreur sans livraison » se déclenche après l'heure réglée dans Paramètres (13 h par défaut).

Vous pouvez aussi créer votre propre société sur `/register?type=admin`.

## Tests

```bash
npm test -w @wassel/shared                     # règles COD, workflow, conversions
createdb wassel_pro_test 2>/dev/null; npm test -w @wassel/api   # 41 tests e2e sur PostgreSQL réel
```
Les tests e2e créent/recréent la base `wassel_pro_test` (hôte : `TEST_DB_HOST`, `localhost` par défaut) : l'utilisateur PostgreSQL `wassel` doit pouvoir créer une base.
Ils couvrent : deux sociétés, accès croisés refusés (lecture, modification, suppression, références), RLS, workflow valide/invalide, COD selon `feePayer`, idempotence, remise de caisse avec écart, immuabilité, règlements partiels/totaux, contre-écriture, corbeille, permissions par rôle, suivi public (aucune donnée sensible + limitation de débit).

## Réinitialiser la base (développement uniquement)
```bash
npm run db:reset
```

## Documentation
- [Architecture](docs/ARCHITECTURE.md) · [Base de données](docs/DATABASE.md) · [Avancement et limites](docs/DEVELOPMENT_PROGRESS.md)
