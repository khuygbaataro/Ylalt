import { z } from 'zod';

const NAMES: Record<string, string> = { string: 'бичвэр', number: 'тоо', int: 'бүхэл тоо', boolean: 'true эсвэл false', array: 'жагсаалт', object: 'объект', date: 'огноо' };
const UNITS: Record<string, string> = { string: ' тэмдэгт', array: ' ширхэг', file: ' байт' };

/** Схемд өөрийн тайлбаргүй алдааг англиар биш, монголоор хэлнэ. Ихэвчлэн API-аар холбогдсон хөгжүүлэгч уншина. */
z.config({
  customError: (i) => {
    switch (i.code) {
      case 'invalid_type': return i.input === undefined || i.input === null ? 'Заавал бөглөнө.' : `Энд ${NAMES[i.expected] ?? i.expected} байх ёстой.`;
      case 'invalid_value': return `Зөвшөөрөх утга: ${i.values.join(', ')}.`;
      case 'too_small': return `Доод тал нь ${i.minimum}${UNITS[i.origin] ?? ''}.`;
      case 'too_big': return `Дээд тал нь ${i.maximum}${UNITS[i.origin] ?? ''}.`;
      case 'unrecognized_keys': return `Танихгүй талбар: ${i.keys.join(', ')}.`;
      case 'invalid_format': return 'Бичиглэл нь буруу байна.';
      default: return 'Утга нь буруу байна.';
    }
  },
});
