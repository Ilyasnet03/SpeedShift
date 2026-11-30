// ✅ FAILLE #11 FIXÉE: Validation HTTPS forcée en production
// File: src/services/api.ts

import axios, { AxiosInstance } from 'axios';

// Récupérer l'URL de base depuis les variables d'environnement
const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

// ✅ FAILLE #11 FIXÉE: Valider HTTPS en production
if (import.meta.env.PROD) {
  if (!API_BASE.startsWith('https://')) {
    console.error('⛔ SÉCURITÉ CRITIQUE: API_BASE ne utilise pas HTTPS en production!');
    console.error('API_BASE:', API_BASE);
    throw new Error(
      'API_BASE doit utiliser HTTPS en production. ' +
      'Vérifiez la variable d\'environnement VITE_API_BASE_URL'
    );
  }
}

// Avertir en développement si pas HTTPS
if (import.meta.env.DEV && API_BASE.startsWith('http://')) {
  console.warn(
    '⚠️ En développement, l\'API n\'utilise pas HTTPS. ' +
    'C\'est OK pour le développement local, mais assurez-vous d\'utiliser HTTPS en production.'
  );
}

// Créer l'instance axios avec configuration sécurisée
export const api: AxiosInstance = axios.create({
  baseURL: API_BASE,
  withCredentials: true,  // Inclure les cookies dans les requêtes cross-origin
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',  // Protection contre les attaques CSRF
  },
  timeout: 30000,  // Timeout 30 secondes
});

// Interceptor pour ajouter le token JWT au header Authorization
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Interceptor pour gérer les erreurs de réponse
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Si token expiré (401), rediriger vers login
    if (error.response?.status === 401) {
      console.warn('Token d\'authentification expiré');
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      window.location.href = '/login';
      return Promise.reject(error);
    }

    // Si accès refusé (403)
    if (error.response?.status === 403) {
      console.warn('Accès refusé à la ressource');
      return Promise.reject(error);
    }

    // Si trop de requêtes (429)
    if (error.response?.status === 429) {
      console.warn('Trop de requêtes. Veuillez réessayer plus tard.');
      return Promise.reject(error);
    }

    return Promise.reject(error);
  }
);

export default api;
