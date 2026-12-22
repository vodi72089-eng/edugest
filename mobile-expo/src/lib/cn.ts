import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Fusion de classes (même API que le `cn()` du web, indispensable pour que les
 * composants UI acceptent un `className` de surcharge sans doublon de style).
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
