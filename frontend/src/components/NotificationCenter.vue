<template>
  <div class="notification-center">
    <!-- Bell Icon with Badge -->
    <button
      class="relative inline-flex items-center p-2 text-gray-700 hover:text-blue-600 transition-colors"
      @click="showDropdown = !showDropdown"
      aria-label="Notifications"
    >
      <svg
        class="w-6 h-6"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
        />
      </svg>
      <!-- Badge -->
      <span
        v-if="unreadCount > 0"
        class="absolute top-0 right-0 inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-white transform translate-x-1/2 -translate-y-1/2 bg-red-600 rounded-full"
      >
        {{ unreadCount > 99 ? '99+' : unreadCount }}
      </span>
    </button>

    <!-- Dropdown Menu -->
    <transition name="fade">
      <div
        v-if="showDropdown"
        class="absolute right-0 mt-2 w-96 bg-white rounded-lg shadow-xl z-50 max-h-96 overflow-hidden"
      >
        <!-- Header -->
        <div class="bg-gray-50 px-4 py-3 border-b flex justify-between items-center">
          <h3 class="font-semibold text-gray-900">Notifications</h3>
          <button
            v-if="unreadCount > 0"
            @click="markAllAsRead"
            class="text-sm text-blue-600 hover:text-blue-800 font-medium"
          >
            Marquer tout comme lu
          </button>
        </div>

        <!-- Notifications List -->
        <div class="overflow-y-auto max-h-72">
          <div v-if="isLoading" class="p-4 text-center text-gray-500">
            <div class="animate-spin inline-block w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full"></div>
          </div>
          <div v-else-if="notifications.length === 0" class="p-4 text-center text-gray-500">
            Aucune notification
          </div>
          <div v-else>
            <div
              v-for="notification in notifications"
              :key="notification.id"
              class="border-b p-3 hover:bg-gray-50 transition-colors cursor-pointer"
              :class="{ 'bg-blue-50': !notification.read }"
              @click="handleNotificationClick(notification)"
            >
              <div class="flex justify-between items-start">
                <div class="flex-1">
                  <p class="font-medium text-gray-900 text-sm">
                    {{ notification.title }}
                    <span v-if="!notification.read" class="inline-block w-2 h-2 bg-blue-600 rounded-full ml-2"></span>
                  </p>
                  <p class="text-gray-600 text-xs mt-1">{{ notification.message }}</p>
                  <p class="text-gray-400 text-xs mt-2">
                    {{ formatDate(notification.createdAt) }}
                  </p>
                </div>
                <button
                  @click.stop="deleteNotification(notification.id)"
                  class="text-gray-400 hover:text-red-600 ml-2"
                >
                  <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path
                      fill-rule="evenodd"
                      d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                      clip-rule="evenodd"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="bg-gray-50 px-4 py-2 border-t text-center">
          <router-link to="/notifications" class="text-sm text-blue-600 hover:text-blue-800 font-medium">
            Voir toutes les notifications
          </router-link>
        </div>
      </div>
    </transition>

    <!-- Overlay -->
    <div
      v-if="showDropdown"
      class="fixed inset-0 z-40"
      @click="showDropdown = false"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { useNotificationStore } from '@/store/notificationStore';

const notificationStore = useNotificationStore();
const showDropdown = ref(false);
const refreshInterval = ref<number | null>(null);

const notifications = () => notificationStore.notifications;
const unreadCount = () => notificationStore.unreadCount;
const isLoading = () => notificationStore.isLoading;

const formatDate = (date: string) => {
  const d = new Date(date);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'À l\'instant';
  if (minutes < 60) return `Il y a ${minutes}m`;
  if (hours < 24) return `Il y a ${hours}h`;
  if (days < 7) return `Il y a ${days}j`;

  return d.toLocaleDateString('fr-FR');
};

const handleNotificationClick = async (notification: any) => {
  if (!notification.read) {
    await notificationStore.markAsRead(notification.id);
  }
  if (notification.link) {
    // Navigate to the link if present
    // router.push(notification.link);
  }
};

const markAllAsRead = async () => {
  await notificationStore.markAllAsRead();
};

const deleteNotification = (id: number) => {
  notificationStore.deleteNotification(id);
};

onMounted(() => {
  // Load initial notifications
  notificationStore.fetchNotifications();
  notificationStore.fetchUnreadCount();

  // Refresh notifications every 30 seconds
  refreshInterval.value = setInterval(() => {
    notificationStore.fetchUnreadCount();
  }, 30000);
});

onUnmounted(() => {
  if (refreshInterval.value) {
    clearInterval(refreshInterval.value);
  }
});
</script>

<style scoped>
.notification-center {
  position: relative;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
