# Plan d'Implémentation des Nouvelles Fonctionnalités SpeedShift

## 1. Renouvellement des Annonces Expirées (3 mois)

### Backend
- **Modifier l'entité Listing** : Ajouter un champ `renewalCount` pour tracker les renouvellements
- **Créer un endpoint** : `POST /api/listings/{id}/renew` - renouveler une annonce individuelle
- **Créer un endpoint** : `POST /api/listings/renew-all` - renouveler toutes les annonces expirées de l'utilisateur
- **Mettre à jour la constante** : Changer `LISTING_LIFETIME_DAYS = 30` à 90 jours (3 mois)
- **Ajouter logique** : Vérifier que l'annonce a expiré, puis la renouveler
- **Notification** : Envoyer une notification in-app quand une annonce expire

### Frontend
- **Dashboard utilisateur** : Afficher les annonces expirées avec bouton "Renouveler"
- **Bouton global** : Ajouter un bouton "Renouveler toutes les annonces" dans la section "Mes annonces"
- **UI** : Afficher le statut de l'annonce (Expire dans X jours / Expiré)

---

## 2. Dashboard Admin - Analytics Visiteurs

### Backend
- **Entité SiteVisit** : Déjà existe mais améliorer les queries
- **Créer endpoint** : `GET /api/admin/visitors/count` - Nombre total de visiteurs uniques
- **Créer endpoint** : `GET /api/admin/visitors/daily` - Visiteurs par jour (derniers 30 jours)
- **Créer endpoint** : `GET /api/admin/visitors/stats` - Statistiques générales (total, aujourd'hui, ce mois, etc.)
- **Service** : Créer `VisitorAnalyticsService` pour les requêtes optimisées

### Frontend
- **Dashboard Admin** : Afficher :
  - Nombre total de visiteurs uniques (grand chiffre)
  - Graph des visiteurs par jour (Chart.js ou similar)
  - Statistiques : Aujourd'hui, Ce mois, Total
- **UI Components** : Créer des cartes stats et un graphique interactif

---

## 3. Système de Notifications In-App

### Backend
- **Créer entité** : `Notification` (id, userId, type, title, message, link, read, createdAt)
- **Créer repository** : `NotificationRepository`
- **Créer service** : `NotificationService` avec méthodes :
  - `notifyListingExpired(listing, user)`
  - `notifyListingRenewed(listing, user)`
  - `notifySubscription(user, message)`
  - `markAsRead(notificationId, userId)`
  - `getUnread(userId)`
- **Créer endpoint** : 
  - `GET /api/notifications` - Liste des notifications
  - `PATCH /api/notifications/{id}/read` - Marquer comme lue
  - `GET /api/notifications/unread/count` - Nombre de non-lues
- **WebSocket** : Envoyer les notifications en temps réel via WebSocket (déjà configuré)

### Frontend
- **Créer store** : `notificationStore.ts` (Pinia)
- **Créer composant** : NotificationCenter (cloche + dropdown liste)
- **UI** : Afficher les notifications avec:
  - Icône selon le type
  - Message court
  - Timestamp
  - Option de suppression

---

## 4. Popup Abonnement Premium au Login

### Backend
- **Modifier User** : Ajouter/vérifier champ `premiumUntil: Instant` (déjà existe)
- **Créer DTO** : `SubscriptionInfo` (isPremium, expiresAt, price: 99 DH)
- **Créer endpoint** : `GET /api/subscriptions/info` - Info abonnement utilisateur
- **Créer endpoint** : `POST /api/subscriptions/checkout` - Initier achat (Stripe/paiement local)
- **Job** : Vérifier et expirer les abonnements premium automatiquement

### Frontend
- **Créer composant** : `PremiumSubscriptionModal`
- **Store** : Vérifier `premiumUntil` après login
- **Logic** : Afficher la popup si l'utilisateur n'est pas premium
- **UI** : Design attrayant avec :
  - Titre engageant
  - Avantages listés (Afficher les annonces en premier, plus de visibilité)
  - Price: 99 DH / mois
  - Bouton "S'abonner" et "Plus tard"
  - Option paiement (Stripe, carte bancaire, etc.)

---

## Dépendances à Ajouter

### Backend (pom.xml)
```xml
<!-- Si utilisation de Stripe -->
<dependency>
    <groupId>com.stripe</groupId>
    <artifactId>stripe-java</artifactId>
    <version>22.0.0</version>
</dependency>
```

### Frontend (package.json)
```json
"chart.js": "^4.4.0",
"vue-chartjs": "^5.3.0"
```

---

## Ordre d'Implémentation (Recommandé)

1. **Renouvellement des annonces** (moins complexe, dépendance faible)
2. **Notifications in-app** (fondation pour d'autres features)
3. **Analytics visiteurs** (backend indépendant)
4. **Popup abonnement** (utilise les notifications et la structure User existante)

---

## Tests à Effectuer

- [ ] Vérification de l'expiration après 90 jours
- [ ] Renouvellement d'une annonce (compteur de renouvellement)
- [ ] Renouvellement en masse
- [ ] Réception des notifications
- [ ] Dashboard admin affiche le bon nombre de visiteurs
- [ ] Graph des visiteurs par jour correct
- [ ] Popup s'affiche au login (non-premium)
- [ ] Abonnement fonctionne (paiement local ou Stripe)

