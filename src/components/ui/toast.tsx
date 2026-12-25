'use client';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

type Toast = { id: number; text: string; bad?: boolean; action?: { label: string; href: string } };
const Ctx = createContext<(text: string, options?: Omit<Toast, 'id' | 'text'>) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((text: string, options = {}) => {
    clearTimeout(timer.current);
    setToast({ id: Date.now(), text, ...options });
    timer.current = setTimeout(() => setToast(null), 4500);
  }, []);
  return (
    <Ctx value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center">
        {toast && (
          <p key={toast.id} className={`rise pointer-events-auto flex max-w-lg items-center gap-4 rounded-box px-4 py-3 font-medium text-white shadow-lg ${toast.bad ? 'bg-stop' : 'bg-ink'}`}>
            {toast.text}
            {toast.action && <a href={toast.action.href} className="shrink-0 underline underline-offset-4">{toast.action.label}</a>}
          </p>
        )}
      </div>
    </Ctx>
  );
}
