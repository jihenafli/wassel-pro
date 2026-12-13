# Avancement — état réel

## Fonctionne et est testé (28 tests e2e + 6 tests unitaires)
Inscription / connexion / déconnexion / mot de passe oublié / réinitialisation / changement (Argon2id, limitation de tentatives, CSRF) · multi-tenant avec RLS · rôles et permissions · colis (création, liste filtrée paginée, modification, workflow, historique immuable, affectation, groupée, étiquettes PDF + QR) · import CSV avec aperçu et rejets · suivi public limité par IP · COD, caisse livreur, remise avec écart, règlements partiels/totaux, relevé PDF, journal + contre-écritures · tableau de bord réel · corbeille · journal d'audit · espace boutique · application livreur (PWA) avec idempotence · score de risque (règles explicables, « données insuffisantes » sans historique).

## Limites connues (honnêtes)
- **E-mails** : aucun service d'envoi. Le lien de réinitialisation est écrit dans les logs de l'API (`[reset-password]`). Brancher un fournisseur dans `AuthService.forgotPassword`.
- **Lecture d'adresses (IA)** : nécessite `LLM_API_KEY`. Sans clé, l'interface l'indique et ne propose rien. Non testée contre un vrai LLM.
- **Stockage S3 / photo de preuve / logo** : non configuré (table `shipment_proofs` prête, pas d'upload). Le logo s'affiche si `companies.logo_url` est renseigné ; pas encore de téléversement.
- **Export CSV des colis**, **tarifs par zone** (`client_pricing` utilisé au calcul des frais mais sans écran), **super-admin plateforme** et **suppression définitive** (ERASE) : non implémentés.
- **Tests Playwright** (parcours navigateur) : non écrits ; les parcours sont couverts côté API. Le frontend compile (`next build`) et a été exercé via le proxy, mais n'a pas été testé visuellement dans un navigateur.
- Le module financier est un outil de gestion, pas une comptabilité légale certifiée.
