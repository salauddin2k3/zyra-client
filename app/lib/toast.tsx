'use client';

import toast from 'react-hot-toast';

export type ToastType = 'success' | 'error' | 'info';

export { toast };
export default toast;

export function useToast() {
  return {
    toast: (message: string, type: ToastType = 'info', opts?: { id?: string }) => {
      if (type === 'success') {
        return toast.success(message, opts);
      }
      if (type === 'error') {
        return toast.error(message, opts);
      }
      return toast(message, opts);
    },
  };
}
