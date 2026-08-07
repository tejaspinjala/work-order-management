import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

/** Merges conditional class names and resolves conflicting Tailwind classes. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Renders an API timestamp in the viewer's local date + time format. */
export function formatDateTime(value: string) {
  return new Date(value).toLocaleString()
}

/** Renders an API timestamp as a date only. */
export function formatDate(value: string) {
  return new Date(value).toLocaleDateString()
}
