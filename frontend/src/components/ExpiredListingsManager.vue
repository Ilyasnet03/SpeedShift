<template>
  <div class="expired-listings-container">
    <!-- Renew All Button -->
    <div v-if="expiredListings.length > 0" class="mb-6">
      <button
        @click="renewAll"
        :disabled="isRenewingAll"
        class="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-semibold py-2 px-6 rounded-lg transition-colors inline-flex items-center gap-2"
      >
        <svg v-if="!isRenewingAll" class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
          <path
            fill-rule="evenodd"
            d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 1119.414 4.414l1.414-1.414A9.002 9.002 0 005.414 2.414A7.994 7.994 0 014 2a1 1 0 01-1-1zm11 7a1 1 0 100-2h-3V4a1 1 0 00-2 0v3H7a1 1 0 100 2h3v3a1 1 0 002 0v-3h3z"
            clip-rule="evenodd"
          />
        </svg>
        <span v-if="!isRenewingAll">Renouveler toutes les annonces expirées</span>
        <span v-else>Renouvellement en cours...</span>
      </button>
      <p class="text-sm text-gray-600 mt-2">
        {{ expiredListings.length }} annonce(s) expirée(s) disponible(s) pour renouvellement
      </p>
    </div>

    <!-- Expired Listings List -->
    <div class="space-y-4">
      <div
        v-for="listing in listings"
        :key="listing.id"
        class="border rounded-lg p-4 hover:shadow-md transition-shadow"
        :class="isExpired(listing) ? 'border-red-300 bg-red-50' : 'border-gray-300'"
      >
        <div class="flex gap-4">
          <!-- Thumbnail -->
          <div class="flex-shrink-0 w-24 h-24 bg-gray-200 rounded-lg overflow-hidden">
            <img
              v-if="listing.imageUrl"
              :src="listing.imageUrl"
              alt="Annonce"
              class="w-full h-full object-cover"
            />
          </div>

          <!-- Details -->
          <div class="flex-1">
            <div class="flex justify-between items-start mb-2">
              <h3 class="font-semibold text-lg text-gray-900">{{ listing.title }}</h3>
              <span
                :class="isExpired(listing) ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'"
                class="px-2 py-1 rounded text-xs font-medium"
              >
                {{ getExpirationStatus(listing) }}
              </span>
            </div>

            <p class="text-gray-600 text-sm mb-2">{{ listing.brand }} {{ listing.model }} • {{ listing.year }}</p>
            <p class="text-blue-600 font-semibold text-sm mb-3">{{ listing.price }} DH</p>

            <!-- Actions -->
            <div class="flex gap-2">
              <button
                @click="renew(listing.id)"
                :disabled="isRenewing(listing.id)"
                class="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-1 px-4 rounded text-sm transition-colors inline-flex items-center gap-1"
              >
                <svg v-if="!isRenewing(listing.id)" class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fill-rule="evenodd"
                    d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 1119.414 4.414l1.414-1.414A9.002 9.002 0 005.414 2.414A7.994 7.994 0 014 2a1 1 0 01-1-1zm11 7a1 1 0 100-2h-3V4a1 1 0 00-2 0v3H7a1 1 0 100 2h3v3a1 1 0 002 0v-3h3z"
                    clip-rule="evenodd"
                  />
                </svg>
                {{ isRenewing(listing.id) ? 'Renouvellement...' : 'Renouveler' }}
              </button>
              <router-link
                :to="`/listing/${listing.id}`"
                class="border border-gray-300 hover:border-gray-400 text-gray-700 font-medium py-1 px-4 rounded text-sm transition-colors"
              >
                Voir l'annonce
              </router-link>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-if="listings.length === 0" class="text-center py-8">
      <svg class="w-12 h-12 text-gray-400 mx-auto mb-3" fill="currentColor" viewBox="0 0 20 20">
        <path
          fill-rule="evenodd"
          d="M5 2a1 1 0 011 1v1h1a1 1 0 000-2H6V3a1 1 0 01-1-1zm0 4a1 1 0 011 1v1h1a1 1 0 000-2H6V7a1 1 0 01-1-1zm7-2a1 1 0 100 2h1V3a1 1 0 00-1-1zm2 4a1 1 0 100 2h1V7a1 1 0 00-1-1zm-9 6a1 1 0 011 1v1h1a1 1 0 000-2H6v-1a1 1 0 01-1-1zm0 4a1 1 0 011 1v1h1a1 1 0 000-2H6v-1a1 1 0 01-1-1zm7-2a1 1 0 100 2h1v-1a1 1 0 00-1-1zm2 4a1 1 0 100 2h1v-1a1 1 0 00-1-1zM7 10a1 1 0 100 2h6a1 1 0 100-2H7z"
          clip-rule="evenodd"
        />
      </svg>
      <p class="text-gray-600">Aucune annonce</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import api from '@/services/api';

interface Listing {
  id: number;
  title: string;
  brand?: string;
  model?: string;
  year?: number;
  price: string;
  imageUrl?: string;
  expiresAt?: string;
}

interface Props {
  listings: Listing[];
}

defineProps<Props>();
const emit = defineEmits(['renewed', 'renewedAll']);

const isRenewingAll = ref(false);
const renewingIds = ref<number[]>([]);

const expiredListings = computed(() =>
  props.listings.filter(l => isExpired(l))
);

const isExpired = (listing: Listing): boolean => {
  if (!listing.expiresAt) return false;
  return new Date(listing.expiresAt) < new Date();
};

const isRenewing = (id: number): boolean => renewingIds.value.includes(id);

const getExpirationStatus = (listing: Listing): string => {
  if (!listing.expiresAt) return 'Statut inconnu';

  const expiryDate = new Date(listing.expiresAt);
  const now = new Date();
  const daysLeft = Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  if (daysLeft < 0) {
    return 'Expiré depuis ' + Math.abs(daysLeft) + 'j';
  }
  return 'Expire dans ' + daysLeft + 'j';
};

const renew = async (id: number) => {
  renewingIds.value.push(id);
  try {
    await api.post(`/listings/${id}/renew`);
    emit('renewed', id);
  } catch (error) {
    console.error('Failed to renew listing:', error);
    alert('Erreur lors du renouvellement de l\'annonce.');
  } finally {
    renewingIds.value = renewingIds.value.filter(rid => rid !== id);
  }
};

const renewAll = async () => {
  isRenewingAll.value = true;
  try {
    const response = await api.post('/listings/renew-all');
    emit('renewedAll', response.data.renewedCount);
    alert(`${response.data.renewedCount} annonce(s) renouvelée(s) avec succès !`);
  } catch (error) {
    console.error('Failed to renew all listings:', error);
    alert('Erreur lors du renouvellement des annonces.');
  } finally {
    isRenewingAll.value = false;
  }
};
</script>

<style scoped>
/* Add smooth transitions */
.transition-shadow {
  transition: box-shadow 0.2s ease-in-out;
}
</style>
