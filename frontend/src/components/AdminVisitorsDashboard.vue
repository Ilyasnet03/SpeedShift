<template>
  <div class="admin-visitors-dashboard">
    <h1 class="text-3xl font-bold text-gray-900 mb-6">Analytics Visiteurs</h1>

    <!-- Stats Cards -->
    <div class="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
      <!-- Total Unique Visitors -->
      <div class="bg-white rounded-lg shadow p-6">
        <div class="flex justify-between items-start">
          <div>
            <p class="text-gray-600 text-sm font-medium">Total Visiteurs (All time)</p>
            <p class="text-3xl font-bold text-gray-900 mt-2">{{ stats?.allTimeUniqueVisitors || 0 }}</p>
          </div>
          <div class="bg-blue-100 rounded-lg p-3">
            <svg class="w-6 h-6 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
              <path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM9 12a6 6 0 11-12 0 6 6 0 0112 0z" />
            </svg>
          </div>
        </div>
      </div>

      <!-- Today's Visitors -->
      <div class="bg-white rounded-lg shadow p-6">
        <div class="flex justify-between items-start">
          <div>
            <p class="text-gray-600 text-sm font-medium">Visiteurs Aujourd'hui</p>
            <p class="text-3xl font-bold text-gray-900 mt-2">{{ stats?.todayVisitors || 0 }}</p>
          </div>
          <div class="bg-green-100 rounded-lg p-3">
            <svg class="w-6 h-6 text-green-600" fill="currentColor" viewBox="0 0 20 20">
              <path
                fill-rule="evenodd"
                d="M12 7a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0V9.414l-4.293 4.293a1 1 0 01-1.414-1.414L13.586 8H12z"
                clip-rule="evenodd"
              />
            </svg>
          </div>
        </div>
      </div>

      <!-- This Month's Visitors -->
      <div class="bg-white rounded-lg shadow p-6">
        <div class="flex justify-between items-start">
          <div>
            <p class="text-gray-600 text-sm font-medium">Visiteurs Ce Mois</p>
            <p class="text-3xl font-bold text-gray-900 mt-2">{{ stats?.thisMonthVisitors || 0 }}</p>
          </div>
          <div class="bg-purple-100 rounded-lg p-3">
            <svg class="w-6 h-6 text-purple-600" fill="currentColor" viewBox="0 0 20 20">
              <path
                d="M5.5 13a3.5 3.5 0 01-.369-6.98 4 4 0 117.753-1.3A4.5 4.5 0 1113.5 13H11V9.413l1.293 1.293a1 1 0 001.414-1.414l-3-3a1 1 0 00-1.414 0l-3 3a1 1 0 001.414 1.414L9 9.414V13H5.5z"
              />
            </svg>
          </div>
        </div>
      </div>

      <!-- Period Visitors -->
      <div class="bg-white rounded-lg shadow p-6">
        <div class="flex justify-between items-start">
          <div>
            <p class="text-gray-600 text-sm font-medium">Visiteurs (30 derniers jours)</p>
            <p class="text-3xl font-bold text-gray-900 mt-2">{{ stats?.periodUniqueVisitors || 0 }}</p>
          </div>
          <div class="bg-orange-100 rounded-lg p-3">
            <svg class="w-6 h-6 text-orange-600" fill="currentColor" viewBox="0 0 20 20">
              <path
                fill-rule="evenodd"
                d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z"
                clip-rule="evenodd"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>

    <!-- Chart -->
    <div class="bg-white rounded-lg shadow p-6">
      <div class="mb-6">
        <h2 class="text-xl font-semibold text-gray-900">Visiteurs par Jour (Derniers 30 jours)</h2>
        <p class="text-gray-600 text-sm">Nombre de visiteurs uniques chaque jour</p>
      </div>

      <div v-if="isLoading" class="h-80 flex items-center justify-center">
        <div class="text-center">
          <div class="animate-spin inline-block w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full mb-3"></div>
          <p class="text-gray-600">Chargement des données...</p>
        </div>
      </div>

      <div v-else-if="chartData" class="h-80">
        <canvas ref="chartCanvas"></canvas>
      </div>

      <div v-else class="h-80 flex items-center justify-center text-gray-500">
        <p>Aucune donnée disponible</p>
      </div>
    </div>

    <!-- Reload Button -->
    <div class="mt-6 flex justify-center">
      <button
        @click="loadStats"
        :disabled="isLoading"
        class="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-semibold py-2 px-6 rounded-lg transition-colors inline-flex items-center gap-2"
      >
        <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
          <path
            fill-rule="evenodd"
            d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 1119.414 4.414l1.414-1.414A9.002 9.002 0 005.414 2.414A7.994 7.994 0 014 2a1 1 0 01-1-1zm11 7a1 1 0 100-2h-3V4a1 1 0 00-2 0v3H7a1 1 0 100 2h3v3a1 1 0 002 0v-3h3z"
            clip-rule="evenodd"
          />
        </svg>
        {{ isLoading ? 'Chargement...' : 'Actualiser' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import api from '@/services/api';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

interface DailyVisitorCount {
  date: string;
  visitorCount: number;
}

interface VisitorStats {
  periodUniqueVisitors: number;
  allTimeUniqueVisitors: number;
  todayVisitors: number;
  thisMonthVisitors: number;
  dailyData: DailyVisitorCount[];
}

const stats = ref<VisitorStats | null>(null);
const isLoading = ref(false);
const chartCanvas = ref<HTMLCanvasElement | null>(null);
let chart: Chart | null = null;

const loadStats = async () => {
  isLoading.value = true;
  try {
    const response = await api.get('/admin/visitors/stats?days=30');
    stats.value = response.data;
    renderChart();
  } catch (error) {
    console.error('Failed to load visitor stats:', error);
    alert('Erreur lors du chargement des statistiques de visiteurs');
  } finally {
    isLoading.value = false;
  }
};

const renderChart = () => {
  if (!chartCanvas.value || !stats.value) return;

  // Destroy existing chart if any
  if (chart) {
    chart.destroy();
  }

  const ctx = chartCanvas.value.getContext('2d');
  if (!ctx) return;

  const labels = stats.value.dailyData.map(d => {
    const date = new Date(d.date);
    return date.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' });
  });

  const data = stats.value.dailyData.map(d => d.visitorCount);

  chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Visiteurs Uniques',
          data,
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.1)',
          borderWidth: 2,
          tension: 0.4,
          fill: true,
          pointRadius: 4,
          pointBackgroundColor: '#2563eb',
          pointBorderColor: '#fff',
          pointBorderWidth: 2,
          pointHoverRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: 'top',
          labels: {
            usePointStyle: true,
            padding: 15,
            font: {
              size: 12,
              weight: 'bold',
            },
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            font: {
              size: 11,
            },
          },
          title: {
            display: true,
            text: 'Nombre de Visiteurs',
            font: {
              size: 12,
              weight: 'bold',
            },
          },
        },
        x: {
          ticks: {
            font: {
              size: 11,
            },
          },
        },
      },
    },
  });
};

onMounted(() => {
  loadStats();
});
</script>

<style scoped>
.admin-visitors-dashboard {
  padding: 2rem;
}
</style>
