# ✅ CHECKLIST COMPLÈTE D'INTÉGRATION

**Projet:** SpeedShift - Sécurité & Dashboard  
**Date:** 30 Nov 2024  
**Priorité:** 🔴 CRITIQUE - Failles de sécurité  

---

## 📋 Phase 1: Préparation (30 minutes)

- [ ] **Lire la documentation** (15 min)
  - [ ] SECURITY_AUDIT_COMPLETE.md
  - [ ] SECURITY_FIXES.md  
  - [ ] DASHBOARD_REORGANIZED.md

- [ ] **Sauvegarder** (5 min)
  - [ ] Backup complet du projet: `git commit -m "Backup avant sécurité"`
  - [ ] Créer une branche: `git checkout -b feature/security-fixes`

- [ ] **Vérifier l'environnement** (10 min)
  - [ ] Maven installé: `mvn -v`
  - [ ] Node.js installé: `node -v`
  - [ ] npm installé: `npm -v`
  - [ ] Git configuré: `git config --global user.name`

---

## 🔧 Phase 2: Intégration Backend (45 minutes)

### **Étape 1: Copier les fichiers Java (10 min)**

- [ ] **Controllers**
  ```bash
  cp CORRECTED_NotificationController.java backend/src/main/java/com/speedshift/api/controller/
  cp CORRECTED_AdminController.java backend/src/main/java/com/speedshift/api/controller/
  cp CORRECTED_ListingController.java backend/src/main/java/com/speedshift/api/controller/
  ```

- [ ] **Services**
  ```bash
  cp CORRECTED_NotificationService.java backend/src/main/java/com/speedshift/api/service/
  cp CORRECTED_SubscriptionService.java backend/src/main/java/com/speedshift/api/service/
  ```

- [ ] **Security**
  ```bash
  cp CORRECTED_RateLimit.java backend/src/main/java/com/speedshift/api/security/
  cp CORRECTED_RateLimitInterceptor.java backend/src/main/java/com/speedshift/api/security/
  ```

- [ ] **Repository**
  ```bash
  cp CORRECTED_NotificationRepository.java backend/src/main/java/com/speedshift/api/repository/
  ```

- [ ] **DTO**
  ```bash
  cp CORRECTED_AuthDtos.java backend/src/main/java/com/speedshift/api/dto/
  ```

### **Étape 2: Mettre à jour AuthenticationService (10 min)**

- [ ] Ouvrir `backend/src/main/java/com/speedshift/api/service/AuthenticationService.java`

- [ ] Localiser la méthode `issueTokens()` (chercher "issueTokens")

- [ ] **REMPLACER** la création du AuthResponse:
  ```java
  // ❌ AVANT
  return new AuthResponse(
      accessToken,
      refreshToken,
      user.getEmail(),
      user.getFirstName(),
      user.getLastName(),
      user.getRole().name(),
      isPremium,
      user.getPremiumUntil(),  // ← À RETIRER
      unreadCount              // ← À RETIRER
  );
  
  // ✅ APRÈS
  return new AuthResponse(
      accessToken,
      refreshToken,
      user.getEmail(),
      user.getFirstName(),
      user.getLastName(),
      user.getRole().name(),
      isPremium
  );
  ```

- [ ] **Supprimer** les lignes:
  ```java
  long unreadCount = notificationService.getUnreadCount(user.getId());
  ```

### **Étape 3: Créer WebMvcConfig (10 min)**

- [ ] Créer nouveau fichier:
  ```bash
  touch backend/src/main/java/com/speedshift/api/config/WebMvcConfig.java
  ```

- [ ] **Ajouter le contenu:**
  ```java
  package com.speedshift.api.config;

  import com.speedshift.api.security.RateLimitInterceptor;
  import org.springframework.context.annotation.Configuration;
  import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
  import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

  @Configuration
  public class WebMvcConfig implements WebMvcConfigurer {

      private final RateLimitInterceptor rateLimitInterceptor;

      public WebMvcConfig(RateLimitInterceptor rateLimitInterceptor) {
          this.rateLimitInterceptor = rateLimitInterceptor;
      }

      @Override
      public void addInterceptors(InterceptorRegistry registry) {
          registry.addInterceptor(rateLimitInterceptor);
      }
  }
  ```

### **Étape 4: Compiler Backend (15 min)**

- [ ] Compiler: `mvn clean install -DskipTests`

- [ ] ✅ **SUCCÈS SI:**
  - `BUILD SUCCESS` à la fin
  - Aucune erreur dans le log

- [ ] ❌ **ERREUR SI:**
  - `BUILD FAILURE` - Vérifier les imports
  - `cannot find symbol` - Vérifier les packages
  - Solution: Lire le log complet

---

## 🎨 Phase 3: Intégration Frontend (45 minutes)

### **Étape 1: Copier les fichiers Vue/TypeScript (5 min)**

- [ ] **Components**
  ```bash
  cp CORRECTED_AdminVisitorsDashboard.vue src/components/
  cp CORRECTED_PremiumSubscriptionModal.vue src/components/
  ```

- [ ] **Store**
  ```bash
  cp CORRECTED_notificationStore.ts src/store/
  ```

- [ ] **Services**
  ```bash
  cp CORRECTED_api.ts src/services/
  ```

### **Étape 2: Installer Chart.js (5 min)**

```bash
npm install chart.js
```

- [ ] ✅ Vérifier l'installation: `npm list chart.js`

### **Étape 3: Mettre à jour authStore.ts (10 min)**

- [ ] Ouvrir `src/store/authStore.ts`

- [ ] **AJOUTER une action pour récupérer les non-lues:**
  ```typescript
  const fetchUnreadNotifications = async () => {
    if (!isAuthenticated.value) return;
    try {
      const response = await api.get('/notifications/unread/count');
      unreadNotificationsCount.value = response.data.unreadCount;
    } catch (error) {
      console.error('Failed to fetch unread notifications:', error);
    }
  };
  ```

- [ ] **AJOUTER à l'export:**
  ```typescript
  return {
    // ... autres exports ...
    fetchUnreadNotifications,
  };
  ```

### **Étape 4: Mettre à jour App.vue (10 min)**

- [ ] Ouvrir `src/App.vue`

- [ ] **AJOUTER dans onMounted():**
  ```typescript
  import { useAuthStore } from '@/store/authStore';
  
  const authStore = useAuthStore();
  
  onMounted(() => {
    if (authStore.isAuthenticated) {
      // Récupérer le compteur de notifications après login
      authStore.fetchUnreadNotifications();
    }
  });
  ```

### **Étape 5: Compiler Frontend (15 min)**

- [ ] Compiler: `npm run build`

- [ ] ✅ **SUCCÈS SI:**
  - `dist/` créé avec les fichiers compilés
  - Aucune erreur de compilation

- [ ] ❌ **ERREUR SI:**
  - `error TS` - Erreur TypeScript
  - Solution: Vérifier les imports dans les fichiers copiés

---

## 🗄️ Phase 4: Base de Données (10 minutes)

- [ ] **Si la table `notifications` n'existe pas:**
  ```bash
  # Exécuter la migration Flyway/Liquibase
  # Ou exécuter directement le SQL depuis DATABASE_MIGRATION.md
  ```

- [ ] **Vérifier la colonne `renewal_count` dans `listings`:**
  ```sql
  ALTER TABLE listings ADD COLUMN renewal_count INTEGER NOT NULL DEFAULT 0;
  ```

- [ ] **Vérifier les indexes:**
  ```sql
  CREATE INDEX idx_notification_user_id ON notifications(user_id);
  CREATE INDEX idx_notification_read ON notifications(user_id, read);
  ```

---

## 🧪 Phase 5: Tests (60 minutes)

### **Test 1: Backend compilation (5 min)**
- [ ] `mvn clean compile` - ✅ Pas d'erreur

### **Test 2: Frontend build (5 min)**
- [ ] `npm run build` - ✅ Pas d'erreur

### **Test 3: Lancer le backend (5 min)**
- [ ] `mvn spring-boot:run` OU depuis IDE
- [ ] ✅ Application démarre sans erreur
- [ ] ✅ Port 8080 (ou configuré) est disponible

### **Test 4: Lancer le frontend (5 min)**
- [ ] `npm run dev`
- [ ] ✅ Application démarre sur http://localhost:5173

### **Test 5: Admin Dashboard (15 min)**

**Avec utilisateur NON-ADMIN:**
- [ ] Accéder à `/admin/dashboard`
- [ ] ✅ Doit afficher "Accès refusé" ou rediriger

**Avec utilisateur ADMIN:**
- [ ] Accéder à `/admin/dashboard`
- [ ] ✅ Doit afficher les 4 cartes de stats
- [ ] ✅ Doit afficher le graphique Chart.js
- [ ] ✅ Bouton "Actualiser" fonctionne

### **Test 6: Notifications (10 min)**

**Marquer comme lue:**
- [ ] Cliquer sur cloche
- [ ] Cliquer sur notification
- [ ] ✅ La notification passe en gris (lue)
- [ ] ✅ Compteur diminue

**Essayer manipulation (sécurité):**
- [ ] Ouvrir DevTools (F12)
- [ ] Console: `fetch('/api/notifications/999/read', {method: 'PATCH'})`
- [ ] ✅ Doit retourner 404 ou 403

### **Test 7: Rate Limiting (10 min)**

**Sur /listings/renew-all:**
- [ ] Appeler l'endpoint 5 fois rapidement
- [ ] ✅ Les 5 premiers OK
- [ ] Appeler une 6ème fois
- [ ] ✅ Doit retourner 429 Too Many Requests

### **Test 8: Validation Prix (10 min)**

**Envoyer monthCount invalide:**
```bash
curl -X POST http://localhost:8080/api/subscriptions/subscribe \
  -H "Content-Type: application/json" \
  -d '{"monthCount": 100}'
```
- [ ] ✅ Doit retourner 400 Bad Request

### **Test 9: HTTPS Validation (5 min)**

**En développement:**
- [ ] `npm run dev` doit fonctionner (avertissement ok)
- [ ] ✅ Affiche avertissement console

**En production:**
- [ ] Modifier `.env.production`: `VITE_API_BASE_URL=http://localhost:8080` (intentionnellement http)
- [ ] `npm run build`
- [ ] ✅ Doit lever erreur: "API_BASE doit utiliser HTTPS"

---

## 🔐 Phase 6: Vérification de Sécurité (30 minutes)

### **Checklist de Sécurité Finale**

- [ ] **Faille #1-2**: Propriété notification
  ```bash
  # Vérifier que userId = current user
  curl -H "Authorization: Bearer TOKEN" \
    http://localhost:8080/api/notifications/1/read
  # ✅ Doit vérifier la propriété
  ```

- [ ] **Faille #3-8**: @PreAuthorize ADMIN
  ```bash
  # Avec utilisateur normal
  curl http://localhost:8080/api/admin/visitors/count
  # ✅ Doit retourner 403 Forbidden
  ```

- [ ] **Faille #4**: Validation monthCount
  ```bash
  # Envoyer 100 mois
  curl -X POST http://localhost:8080/api/subscriptions/subscribe \
    -H "Content-Type: application/json" \
    -d '{"monthCount": 100}'
  # ✅ Doit retourner 400
  ```

- [ ] **Faille #5**: Rate limiting
  ```bash
  # Boucle 6 fois en < 1 minute
  for i in {1..6}; do
    curl -X POST http://localhost:8080/api/listings/renew-all
  done
  # ✅ 6ème retourne 429
  ```

- [ ] **Faille #6**: AuthResponse sans données sensibles
  ```bash
  curl http://localhost:8080/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"user@test.com","password":"pass"}'
  # ✅ Response ne contient pas premiumUntil ni unreadCount
  ```

- [ ] **Faille #7**: Validation notification store
  - [ ] Ouvrir DevTools
  - [ ] Essayer: `notificationStore.markAsRead(999)`
  - [ ] ✅ Doit vérifier l'existence

- [ ] **Faille #9**: Validation prix serveur
  - [ ] Modifier le prix en DevTools
  - [ ] Cliquer "S'abonner"
  - [ ] ✅ Serveur recalcule et envoie le vrai prix

- [ ] **Faille #10**: Validation LIMIT
  ```bash
  curl 'http://localhost:8080/api/notifications?limit=1000'
  # ✅ Doit retourner 400 (max=500)
  ```

- [ ] **Faille #11**: HTTPS
  - [ ] Production: `.env.production` utilise https://
  - [ ] Development: Peut être http://

---

## 📊 Phase 7: Documentation (15 minutes)

- [ ] **Créer un changelog:**
  ```markdown
  # Changelog - Sécurité
  
  ## 30/11/2024 - Audit Sécurité Complet
  
  ### Fixed
  - [#1] Vérification propriété notification dans /read
  - [#2] Contrôle userId dans markAllAsRead
  - [#3] @PreAuthorize("hasRole('ADMIN')") sur endpoints admin
  - [#4] Limitation monthCount à 36
  - [#5] Rate limiting sur /renew-all
  - [#6] Retiré premiumUntil et unreadCount de AuthResponse
  - [#7] Validation existence notification en store
  - [#8] Vérification ADMIN côté client
  - [#9] Validation prix côté serveur
  - [#10] Validation LIMIT min/max
  - [#11] HTTPS forcé en production
  ```

- [ ] **Mettre à jour README.md:**
  - [ ] Ajouter section "Sécurité"
  - [ ] Mentionner les améliorations

- [ ] **Faire un commit:**
  ```bash
  git add .
  git commit -m "Security audit: Fix 11 vulnerabilities (7 HIGH, 4 MEDIUM)"
  git log --oneline -5  # Vérifier
  ```

---

## 🚀 Phase 8: Déploiement (Variables d'env)

### **Fichiers de Configuration**

- [ ] **Backend - application-prod.properties**
  ```properties
  server.servlet.context-path=/api
  server.port=8080
  spring.jpa.hibernate.ddl-auto=validate
  ```

- [ ] **Frontend - .env.production**
  ```env
  VITE_API_BASE_URL=https://api.speedshift.com/api
  NODE_ENV=production
  ```

- [ ] **Headers de sécurité** (nginx/Apache)
  ```nginx
  add_header Strict-Transport-Security "max-age=31536000" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header X-Frame-Options "DENY" always;
  ```

---

## ✅ Validation Finale

### **Avant de Pousser en Production:**

- [ ] ✅ Tous les tests passent (Phase 5)
- [ ] ✅ Toutes les vérifications de sécurité passent (Phase 6)
- [ ] ✅ Documentation à jour (Phase 7)
- [ ] ✅ Configuration production (Phase 8)
- [ ] ✅ Backup effectué
- [ ] ✅ Branche créée: `feature/security-fixes`

### **Prêt pour le Déploiement?**

```bash
# Vérifier tout
git status  # Doit être clean
mvn clean install  # Pas d'erreur
npm run build  # Pas d'erreur

# Merger la branche
git checkout main
git merge feature/security-fixes
git push origin main
```

---

## 🆘 Troubleshooting

| Problème | Solution |
|----------|----------|
| `BUILD FAILURE` | Vérifier les imports, relancer `mvn clean install` |
| `Module not found` chart.js | `npm install chart.js` |
| Dashboard affiche "Accès refusé" | Vérifier que l'utilisateur a role=ADMIN en BDD |
| Rate limit bloque trop | Augmenter `requestsPerMinute` dans @RateLimit |
| HTTPS error en production | Vérifier `VITE_API_BASE_URL` commence par https:// |
| TypeScript error | Vérifier les fichiers .ts sont bien copiés avec le bon encoding |

---

## 📞 Résumé des Fichiers à Copier

**Backend (9 fichiers):**
1. CORRECTED_NotificationController.java
2. CORRECTED_NotificationService.java
3. CORRECTED_AdminController.java
4. CORRECTED_SubscriptionService.java
5. CORRECTED_ListingController.java
6. CORRECTED_RateLimit.java
7. CORRECTED_RateLimitInterceptor.java
8. CORRECTED_AuthDtos.java
9. CORRECTED_NotificationRepository.java

**Frontend (3 fichiers):**
1. CORRECTED_AdminVisitorsDashboard.vue
2. CORRECTED_PremiumSubscriptionModal.vue
3. CORRECTED_notificationStore.ts
4. CORRECTED_api.ts

**À Créer (1 fichier):**
1. WebMvcConfig.java

**À Modifier (2 fichiers):**
1. AuthenticationService.java (issueTokens)
2. authStore.ts (fetchUnreadNotifications)
3. App.vue (onMounted)

---

## ✨ Estimation Temps Total

| Phase | Durée |
|-------|-------|
| Phase 1: Préparation | 30 min |
| Phase 2: Backend | 45 min |
| Phase 3: Frontend | 45 min |
| Phase 4: BDD | 10 min |
| Phase 5: Tests | 60 min |
| Phase 6: Sécurité | 30 min |
| Phase 7: Documentation | 15 min |
| Phase 8: Déploiement | 20 min |
| **TOTAL** | **~4-5 heures** |

---

**Status:** ✅ **PRÊT À INTÉGRER**

**Dernière mise à jour:** 30/11/2024
