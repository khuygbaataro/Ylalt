import type { Photo } from '@/db/schema';

/** Ботоос гарах нэг мессеж. Facebook болон туршилтын чат хоёул үүнийг зурна. */
export type OutMessage = {
  text?: string;
  /** Мессежийн доторх товч: 3 хүртэл. */
  buttons?: { title: string; url?: string; payload?: string }[];
  /** Хөндлөн гүйдэг картууд: 10 хүртэл. */
  cards?: { title: string; subtitle: string; image?: string; url: string }[];
  /** Чатын доор гарах хурдан хариулт. Дарсны дараа алга болно. */
  replies?: { title: string; payload: string }[];
};

export type InEvent = {
  psid: string;
  mid?: string;
  text?: string;
  /** Товч дарсан бол түүний утга. */
  payload?: string;
  /** Facebook-ийн түр хаягууд: ирмэгц татаж авна. */
  images?: string[];
  /** Туршилтын чатаас ирсэн, хадгалсан зургууд. */
  photos?: Photo[];
  /** Дуу, бичлэг, наалт гэх мэт ойлгохгүй зүйл. */
  other?: boolean;
};
