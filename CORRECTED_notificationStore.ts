// ✅ FAILLE #7 FIXÉE: Validation existence notification avant appel API
// File: src/store/notificationStore.ts

import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { api } from '@/services/api';

interface Notification {
  id: number;
  type: string;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  createdAt: string;
  readAt: string | null;
}

export const useNotificationStore = defineStore('notifications', () => {
  const notifications = ref<Notification[]>([]);
  const unreadCount = ref<number>(0);
  const isLoading = ref<boolean>(false);

  // Computed
  const unreadNotifications = computed(() => 
    notifications.value.filter(n => !n.read)
  );

  // Actions
  const fetchNotifications = async () => {
    isLoading.value = true;
    try {
      const response = await api.get('/notifications?limit=50');
      notifications.value = response.data;
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    } finally {
      isLoading.value = false;
    }
  };

  const fetchUnreadCount = async () => {
    try {
      const response = await api.get('/notifications/unread/count');
      unreadCount.value = response.data.unreadCount;
    } catch (error) {
      console.error('Failed to fetch unread count:', error);
    }
  };

  // ✅ FAILLE #7 FIXÉE: Vérifier que la notification existe avant d'appeler l'API
  const markAsRead = async (notificationId: number) => {
    try {
      // Valider que la notification appartient à l'utilisateur (est dans la liste locale)
      const notification = notifications.value.find(n => n.id === notificationId);
      
      if (!notification) {
        console.warn(`Notification ${notificationId} not found in local store`);
        throw new Error('Notification introuvable');
      }

      // Appeler l'API (backend va aussi valider)
      await api.patch(`/notifications/${notificationId}/read`);

      // Mettre à jour l'état local
      notification.read = true;
      unreadCount.value = Math.max(0, unreadCount.value - 1);
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
      // Ne pas mettre à jour l'état si ça échoue
    }
  };

  const markAllAsRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      notifications.value.forEach(n => n.read = true);
      unreadCount.value = 0;
    } catch (error) {
      console.error('Failed to mark all as read:', error);
    }
  };

  // ✅ FAILLE #7 FIXÉE: Validation existence avant suppression
  const deleteNotification = async (notificationId: number) => {
    try {
      // Vérifier que la notification existe
      const notification = notifications.value.find(n => n.id === notificationId);
      
      if (!notification) {
        console.warn(`Notification ${notificationId} not found`);
        return;
      }

      await api.delete(`/notifications/${notificationId}`);
      notifications.value = notifications.value.filter(n => n.id !== notificationId);
      
      if (!notification.read) {
        unreadCount.value = Math.max(0, unreadCount.value - 1);
      }
    } catch (error) {
      console.error('Failed to delete notification:', error);
    }
  };

  return {
    notifications,
    unreadCount,
    unreadNotifications,
    isLoading,
    fetchNotifications,
    fetchUnreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  };
});
