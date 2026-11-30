# Guide d'Intégration Frontend - SpeedShift Nouvelles Fonctionnalités

## 📦 Composants Créés

### 1. **NotificationCenter.vue**
Affiche un centre de notifications avec cloche et dropdown liste.

**Location:** `src/components/NotificationCenter.vue`

**Usage:**
```vue
<template>
  <NotificationCenter />
</template>

<script setup>
import NotificationCenter from '@/components/NotificationCenter.vue';
</script>
```

**Store associé:** `src/store/notificationStore.ts`

**À ajouter dans la navbar:**
```vue
<div class="navbar-right">
  <NotificationCenter />
  <!-- Autres éléments navbar -->
</div>
```

---

### 2. **PremiumSubscriptionModal.vue**
Popup d'abonnement premium au login.

**Location:** `src/components/PremiumSubscriptionModal.vue`

**Usage dans App.vue ou Layout principal:**
```vue
<template>
  <div>
    <!-- Votre app -->
    <PremiumSubscriptionModal
      :isOpen="showSubscriptionModal"
      @close="showSubscriptionModal = false"
      @subscribed="handleSubscribed"
    />
  </div>
</template>

<script setup>
import { ref, watch } from 'vue';
import { useAuthStore } from '@/store/authStore';
import PremiumSubscriptionModal from '@/components/PremiumSubscriptionModal.vue';

const authStore = useAuthStore();
const showSubscriptionModal = ref(false);

// Afficher la popup si:
// 1. L'utilisateur est connecté
// 2. L'utilisateur n'est pas premium
// 3. C'est son premier login
watch(() => authStore.user, (user) => {
  if (user && !user.isPremium && sessionStorage.getItem('firstLogin')) {
    showSubscriptionModal.value = true;
    sessionStorage.removeItem('firstLogin');
  }
});

const handleSubscribed = () => {
  // Rafraîchir les données utilisateur
  authStore.fetchUserData();
};
</script>
```

---

### 3. **ExpiredListingsManager.vue**
Composant pour gérer le renouvellement des annonces expirées.

**Location:** `src/components/ExpiredListingsManager.vue`

**Usage dans la page "Mes Annonces":**
```vue
<template>
  <div>
    <h1>Mes Annonces</h1>
    <ExpiredListingsManager
      :listings="myListings"
      @renewed="handleRenewed"
      @renewedAll="handleRenewedAll"
    />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import ExpiredListingsManager from '@/components/ExpiredListingsManager.vue';
import api from '@/services/api';

const myListings = ref([]);

const handleRenewed = (listingId) => {
  // Mettre à jour la liste
  loadListings();
};

const handleRenewedAll = (count) => {
  console.log(`${count} annonces renouvelées`);
  loadListings();
};

const loadListings = async () => {
  const response = await api.get('/listings/mine');
  myListings.value = response.data;
};

onMounted(() => {
  loadListings();
});
</script>
```

---

### 4. **AdminVisitorsDashboard.vue**
Dashboard admin avec graphique de visiteurs par jour.

**Location:** `src/components/AdminVisitorsDashboard.vue`

**Usage dans la page Admin Dashboard:**
```vue
<template>
  <div class="admin-layout">
    <AdminVisitorsDashboard />
  </div>
</template>

<script setup>
import AdminVisitorsDashboard from '@/components/AdminVisitorsDashboard.vue';
</script>
```

**Dépendances npm requises:**
```bash
npm install chart.js
```

---

## 🔄 Intégration du Store Notifications

**Location:** `src/store/notificationStore.ts`

**Utilisation:**
```typescript
import { useNotificationStore } from '@/store/notificationStore';

const notificationStore = useNotificationStore();

// Charger les notifications
await notificationStore.fetchNotifications();

// Accéder aux notifications
console.log(notificationStore.notifications); // Array
console.log(notificationStore.unreadCount);   // Number

// Marquer comme lue
await notificationStore.markAsRead(id);

// Marquer tous comme lus
await notificationStore.markAllAsRead();
```

---

## 🔐 Modifications du Store Auth

**Location:** `src/store/authStore.ts`

Vous devez ajouter les champs suivants à la réponse de login:

```typescript
interface User {
  // ... champs existants
  isPremium: boolean;
  premiumUntil: string | null;
  unreadNotifications: number;
}

// Dans la réponse login
const handleLogin = async (email: string, password: string) => {
  const response = await api.post('/auth/login', { email, password });
  
  // La réponse inclut maintenant:
  // - isPremium
  // - premiumUntil
  // - unreadNotifications
  
  user.value = response.data;
};
```

---

## 🎯 Points d'Intégration Clés

### **Dans App.vue/Layout Principal:**

1. **Après le login réussi**, afficher le modal subscription:
```typescript
watch(() => authStore.isAuthenticated, (isAuth) => {
  if (isAuth && !authStore.user.isPremium) {
    showSubscriptionModal.value = true;
  }
});
```

2. **Charger les notifications** au démarrage:
```typescript
onMounted(async () => {
  if (authStore.isAuthenticated) {
    await notificationStore.fetchUnreadCount();
    await notificationStore.fetchNotifications();
  }
});
```

3. **Ajouter NotificationCenter à la navbar**

---

### **Dans la page "Mes Annonces":**

1. **Afficher le composant ExpiredListingsManager**
2. Passer les annonces avec le champ `expiresAt`
3. Écouter les événements `@renewed` et `@renewedAll`

---

### **Dans la page Admin:**

1. **Importer et afficher AdminVisitorsDashboard**
2. Le composant gère le chargement des données automatiquement

---

## 📡 Endpoints API à Consommer

### **Notifications**
```
GET    /api/notifications?limit=50
GET    /api/notifications/unread
GET    /api/notifications/unread/count
PATCH  /api/notifications/{id}/read
PATCH  /api/notifications/read-all
```

### **Renouvellement Annonces**
```
POST  /api/listings/{id}/renew
POST  /api/listings/renew-all
```

### **Abonnements**
```
GET  /api/subscriptions/info
POST /api/subscriptions/subscribe
     Payload: {"monthCount": 1}
```

### **Analytics Visiteurs (Admin)**
```
GET  /api/admin/visitors/count
GET  /api/admin/visitors/stats?days=30
```

---

## 🎨 Styles & Tailwind

Tous les composants utilisent **Tailwind CSS**. Assurez-vous que Tailwind est configuré dans votre `tailwind.config.js`.

**Classes utilisées:**
- `bg-gradient-to-r`, `from-blue-500`, `to-blue-600`
- `hover:`, `disabled:`, `transition-`
- `animate-spin`
- `flex`, `grid`, `space-y-`, `gap-`

---

## 🚀 Déploiement Checklist

- [ ] Compiler le backend (Maven)
- [ ] Créer la migration BDD pour ajouter la table `notifications`
- [ ] Installer `chart.js` dans le frontend
- [ ] Ajouter les composants à votre projet
- [ ] Mettre à jour le store auth avec les nouveaux champs
- [ ] Intégrer NotificationCenter dans la navbar
- [ ] Intégrer PremiumSubscriptionModal dans App.vue
- [ ] Tester le renouvellement des annonces
- [ ] Tester le dashboard admin analytics
- [ ] Tester le système de notifications

---

## 🐛 Dépannage

**Les notifications ne s'affichent pas:**
- Vérifier que le NotificationService est injecté dans AuthenticationService
- Vérifier que la migration BDD a créé la table notifications

**Le dashboard admin est vide:**
- Vérifier que des visiteurs sont enregistrés dans la table site_visits
- Vérifier que l'utilisateur est ADMIN

**Le modal subscription ne s'affiche pas au login:**
- Vérifier que `isPremium` est false dans la réponse auth
- Vérifier que le modal est bien rendu dans App.vue

---

## 📞 Support

Pour plus d'informations sur les endpoints API, consultez le fichier `IMPLEMENTATION_SUMMARY.md`.
