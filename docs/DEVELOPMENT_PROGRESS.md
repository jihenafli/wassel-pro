# Avancement — état réel

## Fonctionne et est testé (41 tests e2e + 11 tests unitaires)
Inscription / connexion / déconnexion / mot de passe oublié / réinitialisation / changement (Argon2id, limitation de tentatives, CSRF) · multi-tenant avec RLS · rôles et permissions · colis (création, liste filtrée paginée, modification, workflow, historique immuable, affectation, groupée, étiquettes PDF + QR) · import CSV avec aperçu et rejets · suivi public limité par IP · COD, caisse livreur, remise avec écart, règlements partiels/totaux, relevé PDF, journal + contre-écritures · tableau de bord réel · corbeille · journal d'audit · espace boutique · application livreur (PWA) avec idempotence · planning journalier des livreurs (calendrier, bouton « + », historique des ajouts/retraits) · suivi GPS des livreurs (carte, parcours du jour, lieu de chaque changement de statut) · vue boutique avec motif et description d'échec sans identité ni position du livreur · score de risque (règles explicables, « données insuffisantes » sans historique).

## Limites connues (honnêtes)
- **E-mails** : aucun service d'envoi. Le lien de réinitialisation est écrit dans les logs de l'API (`[reset-password]`). Brancher un fournisseur dans `AuthService.forgotPassword`.
- **Lecture d'adresses (IA)** : nécessite `LLM_API_KEY`. Sans clé, l'interface l'indique et ne propose rien. Non testée contre un vrai LLM.
- **Stockage S3 / photo de preuve / logo** : non configuré (table `shipment_proofs` prête, pas d'upload). Le logo s'affiche si `companies.logo_url` est renseigné ; pas encore de téléversement.
- **Export CSV des colis**, **tarifs par zone** (`client_pricing` utilisé au calcul des frais mais sans écran), **super-admin plateforme** et **suppression définitive** (ERASE) : non implémentés.
- **Tests Playwright** (parcours navigateur) : non écrits ; les parcours sont couverts côté API. Le frontend compile (`next build`) et a été exercé via le proxy, mais n'a pas été testé visuellement dans un navigateur.
- Le module financier est un outil de gestion, pas une comptabilité légale certifiée.

## Planning et GPS — points d'attention
- Le GPS n'est envoyé que si le livreur l'active (consentement) **et tant que l'application reste ouverte** : les navigateurs suspendent la géolocalisation en arrière-plan. Un suivi continu en arrière-plan demande une application native.
- Une position est enregistrée au plus toutes les 10 s par livreur ; le journal `driver_locations` est en écriture seule. Aucune purge automatique n'est prévue : à planifier selon votre politique de conservation.
- La carte utilise les tuiles OpenStreetMap (chargées depuis le navigateur ; connexion internet requise).
- Après mise à jour d'une base existante : `npm run db:migrate` applique la migration 003 et ajoute les nouvelles permissions aux rôles existants.

## Version « comptes par profil, service, alertes, responsive »
- **Inscription par profil** (Administration / Livreur / Boutique) avec code de société et validation par l'administration ; page de connexion par société ; logo téléversé (PNG/JPEG/WebP ≤ 200 Ko, type vérifié sur le contenu).
- **Service du livreur** (`driver_shifts`) : le serveur refuse toute position GPS hors service et n'enregistre pas la position d'un changement de statut hors service. Un service oublié ouvert > 16 h est considéré terminé.
- **Bulle de chat de zone** : géocodage inverse de la position (OpenStreetMap Nominatim, appelé au plus toutes les ~90 s) puis rapprochement avec les adresses des colis (`packages/shared/src/zone.ts`, testé). C'est un rapprochement de texte : si l'adresse saisie est très vague ou très différente du nom OSM du quartier, le colis peut ne pas être reconnu. Nominatim limite les volumes : prévoir votre propre service de géocodage en production.
- **Alertes de contrôle** (`/alerts`) : règles explicables sur les données réelles — livreur sans livraison après l'heure limite, service non démarré, GPS silencieux, colis non affectés > 12 h, colis bloqués > 24 h, 2 échecs ou plus, caisse non remise > 24 h, zones à fort taux d'échec, échecs de connexion répétés, demandes d'inscription. Ce ne sont **pas** des prédictions : si `LLM_API_KEY` est configurée, une synthèse en langage naturel est ajoutée, limitée aux alertes calculées.
- **Boutique** : tableau de bord (suivi par code, retours/échecs, COD). La boutique peut toujours créer/importer ses colis (cahier des charges 7.2) ; pour la limiter au suivi, retirer `shipments.create` du rôle CLIENT dans `packages/shared/src/permissions.ts`.
- **Responsive** vérifié par captures à 390 px (téléphone), 820 px (tablette), 1366 px (ordinateur) : menu coulissant / icônes / complet, tableaux en cartes sur téléphone, fenêtres en feuille du bas, navigation basse dans l'application livreur.
