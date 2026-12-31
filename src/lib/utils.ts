import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** « jeudi 31 décembre » → « Jeudi 31 décembre ». */
export const capitalize = (text: string): string =>
  text.charAt(0).toLocaleUpperCase("fr-FR") + text.slice(1);
