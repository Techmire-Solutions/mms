import type * as React from "react";
import { toast as sonner, type ExternalToast } from "sonner";

const TOAST_LIMIT = 5;
const TOAST_REMOVE_DELAY = 1000;

export type ToastVariant = "default" | "destructive" | "success" | "warning" | "info";

/** A sonner-rendered action button (label + handler); the toast closes on click. */
export interface ToastActionObject {
  label: React.ReactNode;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

export interface ToastItem {
  id: string;
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode | ToastActionObject;
  variant?: ToastVariant;
  duration?: number;
  open?: boolean;
}

type Action =
  | { type: "ADD_TOAST"; toast: ToastItem }
  | { type: "UPDATE_TOAST"; toast: Partial<ToastItem> }
  | { type: "DISMISS_TOAST"; toastId?: string }
  | { type: "REMOVE_TOAST"; toastId?: string };

interface State {
  toasts: ToastItem[];
}

const toastTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

const addToRemoveQueue = (toastId: string) => {
  if (toastTimeouts.has(toastId)) return;

  const timeout = setTimeout(() => {
    toastTimeouts.delete(toastId);
    dispatch({ type: "REMOVE_TOAST", toastId });
  }, TOAST_REMOVE_DELAY);

  toastTimeouts.set(toastId, timeout);
};

let memoryState: State = { toasts: [] };
const listeners: Array<(state: State) => void> = [];

function dispatch(action: Action) {
  memoryState = reducer(memoryState, action);
  listeners.forEach((listener) => listener(memoryState));
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "ADD_TOAST":
      return {
        ...state,
        toasts: [action.toast, ...state.toasts].slice(0, TOAST_LIMIT),
      };

    case "UPDATE_TOAST":
      return {
        ...state,
        toasts: state.toasts.map((t) => (t.id === action.toast.id ? { ...t, ...action.toast } : t)),
      };

    case "DISMISS_TOAST": {
      const { toastId } = action;

      if (toastId) {
        addToRemoveQueue(toastId);
      } else {
        state.toasts.forEach((t) => addToRemoveQueue(t.id));
      }

      return {
        ...state,
        toasts: state.toasts.map((t) =>
          t.id === toastId || toastId === undefined ? { ...t, open: false } : t,
        ),
      };
    }
    case "REMOVE_TOAST":
      if (action.toastId === undefined) {
        return { ...state, toasts: [] };
      }
      return {
        ...state,
        toasts: state.toasts.filter((t) => t.id !== action.toastId),
      };
  }
}

/**
 * Renders (or updates, by id) the toast through sonner. The store above stays the
 * framework-free record of active toasts; sonner owns rendering, stacking,
 * swipe and pause-on-hover.
 */
function showInSonner(item: ToastItem): void {
  const options: ExternalToast = {
    id: item.id,
    description: item.description,
    action: item.action,
    duration: item.duration ?? 5000,
    onDismiss: () => dispatch({ type: "DISMISS_TOAST", toastId: item.id }),
    onAutoClose: () => dispatch({ type: "DISMISS_TOAST", toastId: item.id }),
  };
  const title = item.title ?? "";
  switch (item.variant) {
    case "success":
      sonner.success(title, options);
      return;
    case "destructive":
      sonner.error(title, options);
      return;
    case "warning":
      sonner.warning(title, options);
      return;
    case "info":
      sonner.info(title, options);
      return;
    default:
      sonner(title, options);
  }
}

let count = 0;
function genId() {
  count = (count + 1) % Number.MAX_SAFE_INTEGER;
  return `toast-${count}-${Date.now()}`;
}

export function toast(props: Omit<ToastItem, "id" | "open">): {
  id: string;
  dismiss: () => void;
  update: (props: Partial<ToastItem>) => void;
} {
  const id = genId();

  const update = (props: Partial<ToastItem>) => {
    dispatch({ type: "UPDATE_TOAST", toast: { ...props, id } });
    const current = memoryState.toasts.find((t) => t.id === id);
    if (current?.open) showInSonner(current);
  };
  const dismiss = () => {
    dispatch({ type: "DISMISS_TOAST", toastId: id });
    sonner.dismiss(id);
  };

  dispatch({
    type: "ADD_TOAST",
    toast: {
      ...props,
      id,
      open: true,
    },
  });
  showInSonner({ ...props, id, open: true });

  const duration = props.duration ?? 5000;
  if (duration !== Infinity) {
    setTimeout(() => {
      dismiss();
    }, duration);
  }

  return { id, dismiss, update };
}

export function subscribeToToasts(listener: (state: State) => void): () => void {
  listeners.push(listener);
  return () => {
    const index = listeners.indexOf(listener);
    if (index > -1) listeners.splice(index, 1);
  };
}

export function getToastState(): State {
  return memoryState;
}

export function dismissToast(toastId?: string): void {
  dispatch({ type: "DISMISS_TOAST", toastId });
  sonner.dismiss(toastId);
}

export { reducer };
export const getToastMemoryState = getToastState;
export const genToastId = genId;
export type ToasterToast = ToastItem;
