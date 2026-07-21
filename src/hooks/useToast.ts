import { useState, useEffect } from 'react';
import { toastService } from '../services/toastService';
import { ToastMessage } from '../components/Toast';

export const useToast = () => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const unsubscribe = toastService.subscribe(setToasts);
    return unsubscribe;
  }, []);

  return {
    toasts,
    showToast: toastService.show.bind(toastService),
    success: toastService.success.bind(toastService),
    error: toastService.error.bind(toastService),
    warning: toastService.warning.bind(toastService),
    info: toastService.info.bind(toastService),
    removeToast: toastService.remove.bind(toastService),
    clearToasts: toastService.clear.bind(toastService)
  };
};
