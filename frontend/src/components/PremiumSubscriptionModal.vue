<template>
  <transition name="modal">
    <div v-if="isOpen" class="fixed inset-0 z-50 overflow-y-auto">
      <!-- Overlay -->
      <div class="fixed inset-0 bg-black bg-opacity-50 transition-opacity" @click="close" />

      <!-- Modal -->
      <div class="flex items-center justify-center min-h-screen p-4">
        <div class="bg-white rounded-lg shadow-xl max-w-md w-full p-8 relative z-10">
          <!-- Close Button -->
          <button
            @click="close"
            class="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg class="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
              <path
                fill-rule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clip-rule="evenodd"
              />
            </svg>
          </button>

          <!-- Header -->
          <div class="text-center mb-6">
            <div class="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full mb-4">
              <svg class="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 20 20">
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
            </div>
            <h2 class="text-2xl font-bold text-gray-900 mb-2">Passez au Premium</h2>
            <p class="text-gray-600">Augmentez la visibilité de vos annonces</p>
          </div>

          <!-- Price -->
          <div class="bg-gradient-to-r from-blue-50 to-blue-100 rounded-lg p-4 mb-6 text-center">
            <div class="text-sm text-gray-600 mb-1">À partir de</div>
            <div class="text-4xl font-bold text-blue-600">99 DH</div>
            <div class="text-sm text-gray-600 mt-1">par mois</div>
          </div>

          <!-- Benefits -->
          <div class="space-y-3 mb-6">
            <div class="flex items-start">
              <svg class="w-5 h-5 text-green-500 mr-3 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fill-rule="evenodd"
                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                  clip-rule="evenodd"
                />
              </svg>
              <span class="text-sm text-gray-700">Afficher vos annonces en premier</span>
            </div>
            <div class="flex items-start">
              <svg class="w-5 h-5 text-green-500 mr-3 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fill-rule="evenodd"
                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                  clip-rule="evenodd"
                />
              </svg>
              <span class="text-sm text-gray-700">Atteindre plus de clients potentiels</span>
            </div>
            <div class="flex items-start">
              <svg class="w-5 h-5 text-green-500 mr-3 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fill-rule="evenodd"
                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                  clip-rule="evenodd"
                />
              </svg>
              <span class="text-sm text-gray-700">Accès aux statistiques détaillées</span>
            </div>
            <div class="flex items-start">
              <svg class="w-5 h-5 text-green-500 mr-3 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fill-rule="evenodd"
                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                  clip-rule="evenodd"
                />
              </svg>
              <span class="text-sm text-gray-700">Support prioritaire</span>
            </div>
          </div>

          <!-- Duration Selector -->
          <div class="mb-6">
            <label class="block text-sm font-medium text-gray-900 mb-2">Durée</label>
            <select
              v-model.number="monthCount"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900"
            >
              <option value="1">1 mois - 99 DH</option>
              <option value="3">3 mois - 270 DH (10% remise)</option>
              <option value="6">6 mois - 495 DH (17% remise)</option>
              <option value="12">12 mois - 870 DH (27% remise)</option>
            </select>
          </div>

          <!-- Buttons -->
          <div class="space-y-3">
            <button
              @click="subscribe"
              :disabled="isLoading"
              class="w-full bg-gradient-to-r from-blue-600 to-blue-700 text-white font-semibold py-3 px-4 rounded-lg hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span v-if="isLoading" class="inline-block animate-spin mr-2">⏳</span>
              {{ isLoading ? 'Traitement...' : `S'abonner - ${getTotalPrice()} DH` }}
            </button>
            <button
              @click="close"
              :disabled="isLoading"
              class="w-full bg-gray-200 text-gray-900 font-semibold py-3 px-4 rounded-lg hover:bg-gray-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Plus tard
            </button>
          </div>

          <!-- Disclaimer -->
          <p class="text-xs text-gray-500 text-center mt-4">
            Vous pouvez annuler votre abonnement à tout moment
          </p>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import api from '@/services/api';

interface Props {
  isOpen: boolean;
}

interface Emits {
  (e: 'close'): void;
  (e: 'subscribed'): void;
}

defineProps<Props>();
const emit = defineEmits<Emits>();

const monthCount = ref(1);
const isLoading = ref(false);

const getTotalPrice = computed(() => {
  const basePrice = 99;
  switch (monthCount.value) {
    case 1:
      return basePrice;
    case 3:
      return basePrice * 3 * 0.9; // 10% discount
    case 6:
      return basePrice * 6 * 0.83; // 17% discount
    case 12:
      return basePrice * 12 * 0.73; // 27% discount
    default:
      return basePrice;
  }
});

const close = () => {
  emit('close');
};

const subscribe = async () => {
  isLoading.value = true;
  try {
    await api.post('/subscriptions/subscribe', {
      monthCount: monthCount.value,
    });

    emit('subscribed');
    close();
  } catch (error) {
    console.error('Failed to subscribe:', error);
    alert('Une erreur s\'est produite lors de l\'abonnement. Veuillez réessayer.');
  } finally {
    isLoading.value = false;
  }
};
</script>

<style scoped>
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.3s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-active > div:nth-child(2) {
  animation: slideUp 0.3s ease;
}

.modal-leave-active > div:nth-child(2) {
  animation: slideUp 0.3s ease reverse;
}

@keyframes slideUp {
  from {
    transform: translateY(10px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}
</style>
