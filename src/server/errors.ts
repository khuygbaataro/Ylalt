/** Хэрэглэгчид шууд харуулж болох алдаа. Бусад алдааг «Манай талд саатал гарлаа» гэж нууцална. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    /** Аль талбар буруу вэ: { price: 'Үнээ оруулна уу' } */
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const notFound = (what = 'Зар') => new AppError(`${what} олдсонгүй.`, 404);
export const forbidden = () => new AppError('Танд энэ үйлдлийн эрх алга.', 403);
export const tooMany = () => new AppError('Хэт олон удаа оролдлоо. Түр хүлээгээд дахин үзнэ үү.', 429);
