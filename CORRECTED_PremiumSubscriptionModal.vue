// ✅ FAILLE #9 FIXÉE: Backend recalcule et valide le prix
// File: src/components/PremiumSubscriptionModal.vue

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useAuthStore } from '@/store/authStore';
import { api } from '@/services/api';

const authStore = useAuthStore();
const monthCount = ref(1);
const isLoading = ref(false);
const showSuccess = ref(false);
const showError = ref(false);
const errorMessage = ref('');

// Barème affichage (pour montrer à l'utilisateur)
// IMPORTANT: Ne PAS faire confiance à ces calculs! Le backend recalculera
const basePrice = 99;
const discounts: { [key: number]: number } = {
  1: 1.0,
  3: 0.9,
  6: 0.83,
  12: 0.73,
};

// ✅ FAILLE #9 FIXÉE: Affichage du prix calculé côté client (à titre informatif)
// Le prix réel sera validé et recalculé côté serveur
const getTotalPrice = computed(() => {
  const discount = discounts[monthCount.value] || 1.0;
  return Math.round(basePrice * monthCount.value * discount);
});

const getMonthLabel = computed(() => {
  switch (monthCount.value) {
    case 1:
      return 'Mois';
    case 3:
      return '3 Mois (10% de remise)';
    case 6:
      return '6 Mois (17% de remise)';
    case 12:
      return '12 Mois (27% de remise)';
    default:
      return 'Mois';
  }
});

// ✅ FAILLE #9 FIXÉE: Envoyer SEULEMENT monthCount au serveur
// Le serveur recalculera le prix et le validera
const subscribe = async () => {
  if (monthCount.value <= 0) {
    showErrorMessage('Veuillez sélectionner une durée valide');
    return;
  }

  isLoading.value = true;
  showError.value = false;
  showSuccess.value = false;

  try {
    // Envoyer SEULEMENT monthCount
    const response = await api.post('/subscriptions/subscribe', {
      monthCount: monthCount.value,
    });

    if (response.data.success) {
      showSuccess.value = true;
      showSuccessMessage('Abonnement activé avec succès!');

      // Recharger les données utilisateur après 2 secondes
      setTimeout(() => {
        authStore.fetchUserData();
        // Fermer le modal après succès
        emit('close');
      }, 2000);
    }
  } catch (error: any) {
    console.error('Subscription error:', error);

    if (error.response?.status === 400) {
      showErrorMessage(error.response.data?.message || 'Données invalides');
    } else if (error.response?.status === 401) {
      showErrorMessage('Veuillez vous reconnecter');
    } else {
      showErrorMessage('Erreur lors de l\'activation de l\'abonnement');
    }
  } finally {
    isLoading.value = false;
  }
};

const showErrorMessage = (message: string) => {
  errorMessage.value = message;
  showError.value = true;
};

const showSuccessMessage = (message: string) => {
  errorMessage.value = message;
  showSuccess.value = true;
};

const emit = defineEmits(['close']);

const closeModal = () => {
  emit('close');
};
</script>

<template>
  <div class="modal-overlay" @click="closeModal">
    <div class="modal-content" @click.stop>
      <div class="modal-header">
        <h2>🎯 Passez au Premium</h2>
        <button @click="closeModal" class="close-btn">✕</button>
      </div>

      <div class="modal-body">
        <!-- Error Message -->
        <div v-if="showError" class="alert alert-error">
          ⚠️ {{ errorMessage }}
        </div>

        <!-- Success Message -->
        <div v-if="showSuccess" class="alert alert-success">
          ✅ {{ errorMessage }}
        </div>

        <!-- Description -->
        <p class="description">
          Obtenez un accès aux fonctionnalités premium:
          <ul class="benefits">
            <li>✨ Mettez vos annonces en avant</li>
            <li>👥 Rejoignez plus de clients</li>
            <li>📊 Meilleure visibilité</li>
            <li>🎁 Avantages exclusifs</li>
          </ul>
        </p>

        <!-- Month Selector -->
        <div class="month-selector">
          <label>Durée d'abonnement:</label>
          <div class="options">
            <button
              v-for="month in [1, 3, 6, 12]"
              :key="month"
              @click="monthCount = month"
              :class="['option', { active: monthCount === month }]"
            >
              {{ month }} mois
            </button>
          </div>
        </div>

        <!-- Pricing -->
        <div class="pricing-box">
          <div class="price-row">
            <span>Tarif:</span>
            <span>{{ basePrice }} DH × {{ monthCount }} mois</span>
          </div>
          <div v-if="discounts[monthCount] < 1" class="price-row">
            <span>Remise:</span>
            <span class="discount">
              -{{ Math.round((1 - discounts[monthCount]) * 100) }}%
            </span>
          </div>
          <div class="price-row total">
            <span>TOTAL:</span>
            <span class="price">{{ getTotalPrice }} DH</span>
          </div>
        </div>

        <!-- Note de sécurité -->
        <p class="security-note">
          💡 Le prix final sera validé côté serveur avant traitement du paiement.
        </p>
      </div>

      <div class="modal-footer">
        <button @click="closeModal" class="btn btn-secondary" :disabled="isLoading">
          Annuler
        </button>
        <button @click="subscribe" class="btn btn-primary" :disabled="isLoading">
          {{ isLoading ? '⏳ Activation...' : '✅ S\'abonner' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  background-color: white;
  border-radius: 12px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
  max-width: 500px;
  width: 90%;
  overflow: hidden;
}

.modal-header {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  padding: 24px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-header h2 {
  margin: 0;
  font-size: 24px;
  font-weight: bold;
}

.close-btn {
  background: none;
  border: none;
  color: white;
  font-size: 24px;
  cursor: pointer;
  padding: 0;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  transition: background-color 0.2s;
}

.close-btn:hover {
  background-color: rgba(255, 255, 255, 0.2);
}

.modal-body {
  padding: 24px;
}

.alert {
  padding: 12px 16px;
  border-radius: 8px;
  margin-bottom: 16px;
  font-weight: 500;
}

.alert-error {
  background-color: #fee;
  color: #c33;
  border: 1px solid #fcc;
}

.alert-success {
  background-color: #efe;
  color: #3c3;
  border: 1px solid #cfc;
}

.description {
  color: #555;
  margin-bottom: 20px;
  line-height: 1.6;
}

.benefits {
  list-style: none;
  padding: 12px 0 0 0;
  margin: 12px 0 0 0;
}

.benefits li {
  padding: 8px 0;
  color: #666;
}

.month-selector {
  margin-bottom: 24px;
}

.month-selector label {
  display: block;
  font-weight: 600;
  margin-bottom: 12px;
  color: #333;
}

.options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.option {
  padding: 12px;
  border: 2px solid #ddd;
  border-radius: 8px;
  background-color: white;
  cursor: pointer;
  font-weight: 500;
  transition: all 0.2s;
}

.option:hover {
  border-color: #667eea;
  background-color: #f9f7ff;
}

.option.active {
  border-color: #667eea;
  background-color: #667eea;
  color: white;
}

.pricing-box {
  background-color: #f9f9f9;
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 16px;
}

.price-row {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  color: #666;
  font-size: 14px;
}

.price-row.total {
  border-top: 2px solid #ddd;
  padding-top: 12px;
  font-weight: 700;
  color: #333;
  font-size: 18px;
}

.price {
  color: #667eea;
  font-weight: bold;
}

.discount {
  color: #22a;
}

.security-note {
  font-size: 12px;
  color: #666;
  text-align: center;
  margin-top: 12px;
  padding: 8px;
  background-color: #f0f0f0;
  border-radius: 4px;
  margin-bottom: 0;
}

.modal-footer {
  display: flex;
  gap: 12px;
  padding: 24px;
  background-color: #f9f9f9;
  border-top: 1px solid #eee;
}

.btn {
  padding: 12px 24px;
  border: none;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  flex: 1;
}

.btn-primary {
  background-color: #667eea;
  color: white;
}

.btn-primary:hover:not(:disabled) {
  background-color: #5568d3;
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
}

.btn-secondary {
  background-color: white;
  color: #667eea;
  border: 2px solid #667eea;
}

.btn-secondary:hover:not(:disabled) {
  background-color: #f9f7ff;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
