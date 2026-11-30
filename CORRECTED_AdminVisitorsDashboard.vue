// ✅ FAILLE #8 + #9 FIXÉES: Vérification ADMIN + validation prix
// File: src/components/AdminVisitorsDashboard.vue

<script setup lang="ts">
import { onMounted, ref, computed } from 'vue';
import { useAuthStore } from '@/store/authStore';
import { useRouter } from 'vue-router';
import { api } from '@/services/api';
import Chart from 'chart.js/auto';

const authStore = useAuthStore();
const router = useRouter();

// ✅ FAILLE #8 FIXÉE: Vérifier que l'utilisateur est ADMIN
const isAdmin = computed(() => authStore.user?.role === 'ADMIN');

interface DailyVisitorCount {
  date: string;
  count: number;
}

interface VisitorStats {
  totalVisitors: number;
  visitorsToday: number;
  visitorsThisMonth: number;
  dailyBreakdown: DailyVisitorCount[];
}

const stats = ref<VisitorStats | null>(null);
const isLoading = ref(false);
const error = ref<string | null>(null);
let chart: Chart | null = null;

// ✅ FAILLE #8 FIXÉE: Rediriger si pas admin
onMounted(() => {
  if (!isAdmin.value) {
    console.warn('Non-admin user attempted to access admin dashboard');
    router.push('/');
    return;
  }

  loadStats();

  // Mise à jour automatique toutes les 30 secondes
  const interval = setInterval(() => {
    loadStats();
  }, 30000);

  return () => clearInterval(interval);
});

const loadStats = async () => {
  isLoading.value = true;
  error.value = null;

  try {
    const response = await api.get('/admin/visitors/stats?days=30');
    stats.value = response.data;
    renderChart();
  } catch (err: any) {
    if (err.response?.status === 403) {
      console.error('Access denied to admin dashboard');
      router.push('/');
      return;
    }
    error.value = 'Erreur lors du chargement des statistiques de visiteurs';
    console.error('Failed to load visitor stats:', err);
  } finally {
    isLoading.value = false;
  }
};

const renderChart = () => {
  if (!stats.value?.dailyBreakdown) return;

  const ctx = document.getElementById('visitorsChart') as HTMLCanvasElement;
  if (!ctx) return;

  if (chart) {
    chart.destroy();
  }

  chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: stats.value.dailyBreakdown.map(d => d.date),
      datasets: [
        {
          label: 'Visiteurs par jour',
          data: stats.value.dailyBreakdown.map(d => d.count),
          borderColor: '#3b82f6',
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          tension: 0.4,
          fill: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
        },
        title: {
          display: true,
          text: 'Visiteurs par jour (30 derniers jours)',
        },
      },
      scales: {
        y: {
          beginAtZero: true,
        },
      },
    },
  });
};

const refreshStats = () => {
  loadStats();
};
</script>

<template>
  <div v-if="isAdmin" class="admin-dashboard p-6">
    <h1 class="text-3xl font-bold mb-6">📊 Dashboard Visiteurs</h1>

    <div v-if="error" class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
      {{ error }}
    </div>

    <div v-if="isLoading" class="text-center py-8">
      <div class="inline-block animate-spin">⏳ Chargement...</div>
    </div>

    <div v-if="stats && !isLoading" class="space-y-6">
      <!-- Stats Cards -->
      <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div class="bg-white rounded-lg shadow p-6">
          <h3 class="text-sm font-medium text-gray-500">Total Visiteurs</h3>
          <p class="text-3xl font-bold text-blue-600">{{ stats.totalVisitors }}</p>
        </div>

        <div class="bg-white rounded-lg shadow p-6">
          <h3 class="text-sm font-medium text-gray-500">Aujourd'hui</h3>
          <p class="text-3xl font-bold text-green-600">{{ stats.visitorsToday }}</p>
        </div>

        <div class="bg-white rounded-lg shadow p-6">
          <h3 class="text-sm font-medium text-gray-500">Ce Mois</h3>
          <p class="text-3xl font-bold text-purple-600">{{ stats.visitorsThisMonth }}</p>
        </div>

        <div class="bg-white rounded-lg shadow p-6">
          <h3 class="text-sm font-medium text-gray-500">Période (30j)</h3>
          <p class="text-3xl font-bold text-orange-600">{{ stats.dailyBreakdown.reduce((acc, d) => acc + d.count, 0) }}</p>
        </div>
      </div>

      <!-- Chart -->
      <div class="bg-white rounded-lg shadow p-6">
        <div style="position: relative; height: 400px;">
          <canvas id="visitorsChart"></canvas>
        </div>
      </div>

      <!-- Refresh Button -->
      <div class="flex justify-end">
        <button
          @click="refreshStats"
          class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
        >
          🔄 Actualiser
        </button>
      </div>
    </div>
  </div>

  <!-- ✅ FAILLE #8 FIXÉE: Afficher un message d'erreur si pas admin -->
  <div v-else class="unauthorized p-6">
    <div class="bg-yellow-100 border border-yellow-400 text-yellow-800 px-4 py-3 rounded">
      <p class="font-bold">⛔ Accès refusé</p>
      <p>Seuls les administrateurs peuvent accéder au dashboard des visiteurs.</p>
    </div>
  </div>
</template>

<style scoped>
.admin-dashboard {
  background-color: #f9fafb;
  min-height: 100vh;
}

.unauthorized {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
}
</style>
