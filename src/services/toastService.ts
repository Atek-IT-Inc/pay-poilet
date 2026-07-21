import { ToastMessage, ToastType } from '../components/Toast';

type ToastListener = (toasts: ToastMessage[]) => void;

class ToastService {
  private toasts: ToastMessage[] = [];
  private listeners: ToastListener[] = [];

  subscribe(listener: ToastListener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach(listener => listener([...this.toasts]));
  }

  private generateId(): string {
    return Math.random().toString(36).substr(2, 9);
  }

  show(type: ToastType, title: string, message?: string, duration?: number) {
    const toast: ToastMessage = {
      id: this.generateId(),
      type,
      title,
      message,
      duration: duration || 5000
    };

    this.toasts.push(toast);
    this.notify();

    // Auto-remove after duration
    setTimeout(() => {
      this.remove(toast.id);
    }, toast.duration);
  }

  success(title: string, message?: string, duration?: number) {
    this.show('success', title, message, duration);
  }

  error(title: string, message?: string, duration?: number) {
    this.show('error', title, message, duration);
  }

  warning(title: string, message?: string, duration?: number) {
    this.show('warning', title, message, duration);
  }

  info(title: string, message?: string, duration?: number) {
    this.show('info', title, message, duration);
  }

  remove(id: string) {
    this.toasts = this.toasts.filter(toast => toast.id !== id);
    this.notify();
  }

  clear() {
    this.toasts = [];
    this.notify();
  }
}

export const toastService = new ToastService();
