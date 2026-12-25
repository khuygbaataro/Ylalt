import type { Card } from './listing';

/** AI зөвлөхийн серверээс дэлгэц рүү мөр мөрөөр (NDJSON) ирэх үйл явдлууд. */
export type AdvisorEvent =
  | { type: 'thread'; id: string }
  /** "34 зар шүүж байна" гэх мэт түр төлөв. */
  | { type: 'status'; text: string }
  /** Хариуны дараагийн хэсэг. */
  | { type: 'text'; text: string }
  | { type: 'cars'; block: AdvisorCars }
  /** Нэг товшоод илгээх боломжит хариултууд. */
  | { type: 'replies'; items: string[] }
  | { type: 'error'; message: string }
  | { type: 'done' };

/** Машины карт, үнэ нь ямагт сангаас ирнэ: AI зөвхөн дугаар, шалтгааныг нь өгнө. */
export type AdvisorCars = {
  title: string;
  items: { card: Card; note: string }[];
  /** Таарсан бүх зарын тоо, жагсаалтын хаяг. */
  total: number;
  href: string;
};

export type AdvisorMessage = {
  role: 'user' | 'assistant';
  text: string;
  cars: AdvisorCars[];
  replies: string[];
};
