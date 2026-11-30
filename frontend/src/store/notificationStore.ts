import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import api from '@/services/api';

export const useNotificationStore = defineStore('notifications', () => {
  const notifications = ref<any[]>([]);
  const unreadCount = ref(0);
  const isLoading = ref(false);

  const unreadNotifications = computed(() =>
    notifications.value.filter(n => !n.read)
  );

  const fetchNotifications = async (limit = 50) => {
    isLoading.value = true;
    try {
      const response = await api.get(`/notifications?limit=${limit}`);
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

  const markAsRead = async (notificationId: number) => {
    try {
      await api.patch(`/notifications/${notificationId}/read`);
      const notification = notifications.value.find(n => n.id === notificationId);
      if (notification) {
        notification.read = true;
        unreadCount.value = Math.max(0, unreadCount.value - 1);
      }
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
    }
  };

  const markAllAsRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      notifications.value.forEach(n => {
        n.read = true;
      });
      unreadCount.value = 0;
    } catch (error) {
      console.error('Failed to mark all notifications as read:', error);
    }
  };

  const deleteNotification = (notificationId: number) => {
    notifications.value = notifications.value.filter(n => n.id !== notificationId);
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
