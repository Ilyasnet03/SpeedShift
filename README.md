# SpeedShift

SpeedShift est une marketplace premium pour motos, voitures, jet-skis, quads et équipements associés. Ce dépôt contient une base fonctionnelle complète basée sur une stack React + TypeScript + Vite + Tailwind pour le frontend, et Java Spring Boot + PostgreSQL + Flyway pour le backend.

## Stack

- Frontend: React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Zustand, Framer Motion, Lucide
- Backend: Java 17, Spring Boot 4, Spring Security, JPA/Hibernate, Flyway, PostgreSQL
- Infrastructure: Docker + docker-compose

## Démarrage rapide

1. Copiez le fichier `.env.example` vers `.env` et ajustez selon votre environnement. Renseignez obligatoirement `JWT_SECRET` (au moins 32 caractères aléatoires, par exemple `openssl rand -base64 48`) : sans lui, l'API refuse de démarrer.
2. Démarrez les services de base :
   ```bash
   docker compose up --build
   ```
3. Accédez à :
   - Frontend: http://localhost:5173
   - Backend: http://localhost:8080/api/health
   - Swagger UI: http://localhost:8080/swagger-ui.html (avec `SWAGGER_ENABLED=true`, valeur par défaut de docker-compose ; désactivé en production)

## Développement local

### Frontend

Utilisez Node.js 24.11 ou une version compatible (Vite exige Node.js 20.19+ ou 22.12+).

```bash
cd frontend
npm install
npm run dev
```

### Backend

```bash
cd backend
mvn test
JWT_SECRET="$(openssl rand -base64 48)" SWAGGER_ENABLED=true mvn spring-boot:run
```

Pour lancer aussi les tests sur PostgreSQL (schéma Flyway réel), définissez `SPEEDSHIFT_SCHEMA_TEST_URL=jdbc:postgresql://…` et `SPEEDSHIFT_SCHEMA_TEST_PASSWORD` avant `mvn test`.

Le backend attend PostgreSQL sur `localhost:5432` par défaut. Le profil `test` utilise H2 pour les tests automatisés.

## Déploiement gratuit sur Render avec Neon

Le fichier `render.yaml` configure le frontend comme site statique gratuit et l'API comme service web Docker gratuit. Le frontend appelle l'API publique ; le backend n'autorise que l'origine du frontend configurée.

Le Blueprint conserve une base PostgreSQL Render de secours, mais l'API utilise Neon via `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` et `SPRING_DATASOURCE_PASSWORD`. Ces variables ne sont pas synchronisées depuis le dépôt afin que les identifiants restent configurés dans le tableau de bord Render. La base Render gratuite expire après 30 jours : elle ne doit être supprimée qu'après vérification des données à conserver.

1. Sur Render, sélectionnez **New + → Blueprint** et connectez le dépôt GitHub `Ilyasnet03/SpeedShift`.
2. Vérifiez les ressources, puis sélectionnez **Apply** ou **Deploy Blueprint**. Render génère `JWT_SECRET` et configure sa base de secours.
3. Dans le service `speedshift-api`, ouvrez **Environment** et renseignez les variables suivantes avec les informations de connexion Neon :
   - `SPRING_DATASOURCE_URL` : `jdbc:postgresql://<hôte-pooler-Neon>/neondb?sslmode=require`
   - `SPRING_DATASOURCE_USERNAME` : le rôle Neon indiqué par Neon
   - `SPRING_DATASOURCE_PASSWORD` : le mot de passe de ce rôle
4. Utilisez l'hôte de connexion **pooled** de Neon et conservez `sslmode=require`. Saisissez les secrets uniquement dans Render, jamais dans Git ou dans le chat. Render redéploie l'API après l'enregistrement.
5. Renseignez également `ADMIN_EMAIL` avec l'adresse du compte qui doit gérer la modération. Ce compte obtient le rôle administrateur lors de sa prochaine connexion ; les inscriptions ordinaires restent des comptes client.
6. Vérifiez `https://speedshift.ma/api/status` (doit afficher `SPEEDSHIFT_UP` ; tant que le relais `/api` n'est pas actif sur le site, utilisez `https://speedshift-api.onrender.com/api/status`), puis ouvrez `https://speedshift.ma`.

### Surveillance (UptimeRobot)

- Moniteur **Keyword** sur `https://speedshift-api.onrender.com/api/status` (à passer sur `https://speedshift.ma/api/status` une fois le relais `/api` actif), mot-clé `SPEEDSHIFT_UP` (alerte si absent), toutes les 5 minutes. Il passe en panne si le site, le relais `/api`, l'API ou la base de données ne répondent plus.
- Moniteur **HTTP(s)** sur `https://speedshift.ma/` pour le site lui-même (`www` redirige vers ce domaine).
- Alertes sur téléphone : application UptimeRobot (iOS / Android), contact d'alerte « Mobile app » coché sur les deux moniteurs.
- Ne pas surveiller `/api/health` : il répond même quand la base est en panne (Render l'utilise pour redémarrer le service).

Les services web gratuits Render peuvent se mettre en veille après une période d'inactivité. Le premier appel à l'API peut donc prendre un moment. `FRONTEND_URL` dans `render.yaml` doit correspondre au domaine du site (`https://www.speedshift.ma`) pour que l'API accepte les requêtes du navigateur ; `VITE_API_BASE_URL` vaut `https://www.speedshift.ma/api` : le site statique relaie `/api/*` et `/uploads/*` vers le serveur Render (règles `routes` de `render.yaml`). Après un changement, redéployez les services concernés.

La page d'accueil de l'API Render redirige vers `https://www.speedshift.ma` ; les routes `/api/` restent disponibles pour le site. Les pages de l'ancien frontend `speedshift-web.onrender.com` redirigent également vers le nouveau domaine en conservant le chemin et les paramètres ; cette redirection nécessite JavaScript.

## Fonctionnalités de démonstration incluses

- Page d'accueil premium avec hero et catégories
- Catalogue avec recherche, tri et filtres
- Accès au marché réservé aux utilisateurs connectés ; modération des annonces réservée aux administrateurs
- Publication d'annonces avec validation avant affichage sur le marché
- Fiche annonce détaillée
- Formulaire de publication
- Back-office admin avec statistiques, gestion des utilisateurs (rôles, suspension, premium et certification) et modération/suppression des annonces
- Espace « Mes annonces » avec suppression limitée aux annonces du compte connecté
- Numéros de téléphone marocains (+212) et prix affichés en dirhams (DH)
- Thème clair/sombre mémorisé et navigation adaptée au mobile
- Catalogue trié par défaut des annonces les plus récentes aux plus anciennes, après les annonces des comptes premium actifs
- Messagerie avec recherche, filtres non lus/achats/ventes et statut de lecture ; les informations de l'annonce sont fournies par l'API
- Ajout de jusqu’à 5 photos depuis l’appareil, avec redimensionnement avant envoi
- Location : inscription dédiée aux nouvelles agences, configuration de leur magasin, gestion de véhicules et catalogue public filtrable par ville, prix journalier et boîte de vitesses
- API REST avec données de démonstration
- Dockerisation complète

## Notes

Les migrations Flyway `V4` et `V5` localisent les annonces de démonstration au Maroc, convertissent leurs prix en DH selon un taux fixe d’exemple de 1 EUR = 10,8 DH, et relient les annonces à leur propriétaire. Elles ne convertissent pas les prix saisis par les utilisateurs. Les utilisateurs peuvent supprimer uniquement leurs annonces ; un administrateur peut supprimer n’importe quelle annonce. Si les sections admin retournent une erreur 403, reconnectez-vous avec le compte configuré dans `ADMIN_EMAIL` pour renouveler son rôle dans le jeton.

La migration `V4` élargit également le stockage des photos : celles envoyées depuis le téléphone sont redimensionnées et enregistrées avec l’annonce dans PostgreSQL, où elles restent disponibles après redémarrage du service.

Dans **Administration → Utilisateurs**, un administrateur peut activer ou retirer le premium d'un compte et choisir une date et une heure d'expiration (dans son fuseau horaire local). Jusqu'à cette échéance, les annonces du compte sont prioritaires dans tous les tris ; le tri choisi s'applique à l'intérieur de chaque groupe. La certification SpeedShift est gérée séparément et son badge apparaît sur les annonces et leur fiche, même après expiration du premium. La migration Flyway `V16` ajoute ces paramètres aux comptes existants sans les activer par défaut.

Depuis **Compte → Abonnement Premium**, les utilisateurs peuvent contacter l'équipe pour souscrire. Le paiement est effectué hors plateforme et l'activation est manuelle par un administrateur ; aucun paiement en ligne n'est intégré. La cloche affiche les notifications du compte, notamment pour les nouveaux messages et les activations premium.

L'expiration des annonces est désactivée pour le moment : les annonces publiées, réservées ou vendues restent visibles, y compris celles dont l'ancienne date d'expiration est dépassée. Les annonces en attente, refusées ou archivées conservent leur statut. Les anciennes dates restent enregistrées mais ne sont pas appliquées ; aucun rappel d'expiration d'annonce n'est envoyé. Les échéances des abonnements et des boosts restent inchangées.

L'application utilise le mode sombre par défaut ; le choix du mode clair ou sombre est conservé dans le navigateur.

Une offre Boost est proposée aux comptes sans abonnement Premium ou Pro actif lors de l'ouverture ou du retour sur le site, au plus une fois par heure et par compte dans le même navigateur. Elle figure également dans la bannière défilante du Market. Le bouton ouvre WhatsApp avec un message prérempli contenant le prénom et l'adresse e-mail du compte ; l'utilisateur peut le modifier avant de l'envoyer. Il ne déclenche ni paiement ni activation automatique.

Grille des offres (source : `backend/.../service/SubscriptionPlans.java` et `frontend/src/lib/subscriptionOffers.tsx`) :

| Offre | Prix | Annonces actives |
|---|---|---|
| Gratuit | 0 | 3 |
| Premium | 99 DH/mois ou 990 DH/an | 10 |
| Pro | 249 DH/mois ou 2 490 DH/an, essai 7 jours | 30 |
| Pro+ | 499 DH/mois ou 4 990 DH/an, essai 7 jours | illimité |
| Location | sur devis | selon le quota de l'agence |

Les offres payantes mettent les annonces en avant et ajoutent un badge et les statistiques. Pro et Pro+ ajoutent une boutique personnalisable, une remontée automatique par jour et un rapport mensuel (notification au début du mois et carte dans « Ma boutique »). Options à l'unité, activées par un administrateur après paiement : « Remonter en tête » (10 DH), badge « Urgent » (15 DH / 7 j), « Vitrine accueil » (49 DH / 7 j). Son lien d'assistance préremplit une demande identifiée comme prioritaire ; son traitement reste manuel. Les annonces mises en avant, y compris les boosts individuels, portent un contour doré et une étoile.

Un rappel apparaît dans les notifications de l'application au cours des trois jours précédant l'expiration de chaque abonnement Premium ou Pro actif. Le serveur vérifie les échéances au démarrage puis toutes les heures et envoie un seul rappel par échéance ; un renouvellement avec une nouvelle échéance peut générer un nouveau rappel. Si le serveur est indisponible jusqu'à l'expiration, aucun rappel rétroactif n'est envoyé.

Dans **Administration → Visiteurs**, les visites brutes sont conservées pendant 90 jours calendaires, puis supprimées. Le graphique de visiteurs uniques du dashboard couvre par défaut ces 90 jours, selon les données disponibles ; les visites supprimées auparavant ne peuvent pas être récupérées. Les visiteurs uniques sont comptés par identifiant de navigateur, pas par personne : un même utilisateur peut compter plusieurs fois s'il change d'appareil ou efface ses données. Le temps moyen est une estimation du temps pendant lequel l'onglet est visible, divisée par tous les visiteurs uniques de la période conservée. Les fermetures inattendues, onglets multiples et anciennes mesures peuvent affecter cette estimation. Les listes et graphiques explicitement indiqués comme récents portent sur les 500 dernières pages vues ; les totaux et le graphique des visiteurs uniques ne sont pas limités à cet échantillon.

Dans **Administration → Consultations**, un administrateur peut ajouter un ajustement aux vues affichées au propriétaire de n'importe quelle annonce. Cet ajustement est enregistré dans le journal d'audit et reste distinct des consultations réelles et des statistiques globales. Les compteurs ne sont pas exposés dans les réponses publiques des annonces. La migration Flyway `V24` initialise les ajustements à zéro.

L'administrateur peut aussi programmer un total cible et une durée de 1 à 8 760 heures. L'ajout nécessaire est calculé à partir du total affiché au démarrage puis réparti progressivement, en vues entières, avec une vérification environ chaque minute. Les nouvelles vues réelles s'y ajoutent et peuvent porter le total final au-dessus de l'objectif. Une programmation peut être remplacée ou arrêtée depuis la même page. Après une interruption ou une mise en veille du serveur, la progression est rattrapée dès la prochaine consultation des statistiques ou au passage de la tâche planifiée. Les programmations et arrêts sont journalisés et la migration `V25` conserve leur progression.

Les statistiques d'une annonce comptent aussi ses consultations par les visiteurs non connectés. Chaque chargement de la fiche compte comme une vue, sauf lorsque le propriétaire connecté consulte sa propre annonce. La liste nominative des consultations dans l'administration ne comprend que les utilisateurs connectés.

Pour un vendeur sans abonnement Premium ni Pro actif, les statistiques affichées multiplient par trois toutes les vues réelles, anciennes comme nouvelles ; les ajustements administratifs sont ajoutés sans multiplication. Le coefficient s'adapte au statut actuel de l'abonnement. Les vues réelles restent distinctes dans l'administration et les statistiques globales.

## Location et agences

Lors de l'inscription, les nouvelles agences sélectionnent « Je m'inscris en tant qu'agence de location » et valident leur adresse e-mail. Après connexion, elles configurent leur magasin dans **Mon agence**, puis ajoutent jusqu'à cinq photos par véhicule. Les annonces actives sont immédiatement visibles dans **Location** ; les véhicules loués ou en pause restent visibles uniquement par leur agence. Les visiteurs peuvent contacter l'agence directement par téléphone ou e-mail : aucune réservation ni aucun paiement ne sont gérés par la plateforme.

Le catalogue Location propose une recherche par mots-clés et une vue au choix par véhicule ou par agence. La vue par agence inclut les magasins actifs sans véhicule disponible ; les filtres de prix et de boîte ne conservent que les agences ayant au moins un véhicule disponible correspondant. Chaque véhicule peut être demandé sur WhatsApp avec des dates facultatives : le message est adressé au numéro de contact de l'agence et ne constitue pas une réservation confirmée.

La migration Flyway `V17` crée des tables distinctes des annonces de vente. La suspension d'un compte agence masque sa vitrine et ses véhicules ; la suppression du compte supprime aussi son magasin et ses locations. Les images utilisent le service d'upload existant.

Dans **Administration → Agences**, l’administrateur consulte les comptes, vitrines et véhicules, suspend ou réactive un compte et peut le supprimer. Il définit également un plafond individuel de véhicules : la migration `V18` fixe cinq véhicules par défaut pour les comptes existants et futurs. Tous les véhicules comptent, même loués ou en pause. Si un plafond est réduit sous le nombre existant, aucun véhicule n’est supprimé, mais les ajouts restent bloqués tant que le nombre n’est pas inférieur au plafond.

## Sécurité

- **Secret JWT obligatoire** : l'API refuse de démarrer si `JWT_SECRET` est absent, fait moins de 32 octets ou reprend l'ancienne valeur par défaut. Sur Render, le Blueprint le génère automatiquement.
- **Swagger désactivé par défaut** : `/swagger-ui.html` et `/v3/api-docs` répondent 404 sauf si `SWAGGER_ENABLED=true`.
- **Limites de tentatives** (par adresse IP, réponse `429` avec l'en-tête `Retry-After`) :

  | Route (POST) | Limite |
  |---|---|
  | `/api/auth/login` | 10 / 15 min (et 8 / 15 min par compte) |
  | `/api/auth/register`, `/api/auth/resend-code`, `/api/auth/forgot-password` | 5 / heure |
  | `/api/auth/verify-email`, `/api/auth/reset-password` | 10 / 15 min |
  | `/api/uploads` | 60 / heure |
  | `/api/public/visits` · `/api/public/heartbeat` · `/api/listings/{id}/events` | 600 · 2 400 · 30 / heure, au-delà rien n'est enregistré (réponse 204) |

  Par compte connecté : 30 messages, 10 nouvelles conversations, 10 signalements, 10 avis et 10 demandes (boost, option, abonnement) par heure.
  Une vue d'annonce est comptée une fois par visiteur toutes les 10 minutes, un clic WhatsApp / appel / partage une fois toutes les 30 minutes.
  L'adresse du client est lue dans `CF-Connecting-IP` puis `X-Forwarded-For` (Render + Cloudflare). Sans proxy qui réécrit ces en-têtes, mettez `TRUST_PROXY_HEADERS=false`.

  Les compteurs sont en mémoire : ils conviennent à une seule instance de l'API et repartent de zéro à chaque redémarrage. Avec plusieurs instances, il faudra un stockage partagé (Redis). `RATE_LIMIT_ENABLED=false` les désactive (utilisé par les tests).

## Catalogue paginé

`GET /api/listings` renvoie une page : `{ content, page, size, totalElements, totalPages, recentCount }`. Les filtres, le tri (vendeurs Premium/Pro et boosts d'abord) et la pagination sont faits par PostgreSQL.

Paramètres : `category`, `city`, `query`, `sort` (`featured`, `newest`, `price_asc`, `price_desc`, `popular`), `priceMin`, `priceMax`, `yearMin`, `yearMax`, `mileageMax`, `fuel`, `transmission`, `availability`, `ids` (100 au plus, pour les favoris), `page` (à partir de 0) et `size` (24 par défaut, 60 au plus). La migration `V26` ajoute les index correspondants. Le Market charge 24 annonces puis propose « Voir plus ».

## Notifications de nouveaux messages (Web Push)

Quand un message arrive, l'API prévient les navigateurs du destinataire, même site fermé. Rien n'interroge la base régulièrement.

1. Générez les clés une seule fois : `node scripts/generate-vapid-keys.mjs`.
2. Renseignez `VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY` sur le service `speedshift-api` (Render → Environment). Ne les commitez jamais.
3. Déployez l'API, puis le site.

Sans ces clés, les notifications sont désactivées et le site ne les propose pas. L'utilisateur les active depuis la carte « Ne ratez aucune réponse » ou en ouvrant ses messages. Sur iPhone et iPad, elles ne fonctionnent qu'une fois le site ajouté à l'écran d'accueil (iOS 16.4 ou plus récent). En local, il faut le site compilé (`npm run build` puis `npm run preview`) : le service worker n'est pas installé par `npm run dev`.

## Rédaction des annonces par IA

Dans le formulaire d'annonce, les abonnés Pro et Pro+ (et les administrateurs) peuvent faire rédiger un titre et une description dans la ou les langues choisies (français, arabe, darija), à partir des champs remplis et des 2 premières photos. Un prix est aussi proposé si la marque, le modèle et l'année sont remplis (sauf pour les pièces) : d'après au moins 3 annonces du même modèle à 2 ans près, sinon d'après l'IA. Le vendeur relit et choisit la version à insérer.

- Créez une clé sur https://console.groq.com/keys, puis renseignez `GROQ_API_KEY` sur le service `speedshift-api` (Render → Environment). Sans clé, le bouton n'apparaît pas.
- Limite : 10 rédactions par compte et par jour (compteur remis à zéro au redémarrage de l'API).
- L'offre gratuite de Groq accepte 8 000 jetons par minute et 100 demandes par jour et par modèle, tous vendeurs confondus : environ une rédaction avec photos par minute. Au-delà, passez à l'offre Developer.
- Le modèle par défaut est `qwen/qwen3.8-27b`, le seul en libre accès chez Groq qui lit les photos. Groq le classe « preview » : il peut être retiré sans long préavis (`GROQ_MODEL` pour en changer).
- S'il ne répond pas en 20 secondes, est saturé ou retiré, `openai/gpt-oss-120b` (`GROQ_TEXT_MODEL`) rédige sans les photos, si un titre, une marque ou un modèle est rempli.
- Groq ne conserve pas les demandes par défaut, sauf en cas de panne ou d'abus (30 jours au plus, aux États-Unis). L'option « Zero Data Retention » se règle sur https://console.groq.com/settings/data-controls.

## Pages légales et cookies

Les pages `/cgu`, `/confidentialite` et `/mentions-legales` sont liées depuis le pied de page, et l'inscription demande d'accepter les CGU. **Avant la mise en ligne, complétez `frontend/src/lib/legal.ts`** (raison sociale, adresse, RC, ICE, numéro CNDP) : les champs vides s'affichent « [à compléter] ». Ces textes sont un modèle de départ à faire relire par un juriste.

Google Analytics n'est chargé qu'après acceptation dans le bandeau cookies ; le choix peut être modifié via « Gérer les cookies ». Les statistiques de visite internes (identifiant aléatoire `speedshift-visitor`) restent actives et sont décrites dans la politique de confidentialité.

## Structure du frontend

- `src/App.tsx` : routes et coque de l'application
- `src/pages/` : une page par fichier (`admin/` pour l'administration, chargée à la demande)
- `src/components/` : mise en page (`layout/`), cartes d'annonce (`listing/`), graphiques, bandeau cookies…
- `src/lib/` : utilitaires (annonces, boost, contact, consentement, informations légales), `src/hooks/`, `src/services/api.ts`, `src/store/`
