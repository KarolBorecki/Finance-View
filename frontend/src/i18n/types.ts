/** Kształt tłumaczenia na podstawie polskiego wzorca: te same klucze, wartości dowolne.
 * Formy liczby mnogiej _few/_many istnieją tylko w językach, które ich potrzebują (np. polski). */
export type Shape<T> = {
  [K in keyof T as K extends `${string}_few` | `${string}_many` ? never : K]: T[K] extends string
    ? string
    : T[K] extends readonly string[]
      ? string[]
      : Shape<T[K]>
}

/** Jak Shape, ale do każdego klucza z formą _other wolno dodać _few i _many — dla języków z trzema formami
 * liczby mnogiej (np. ukraiński: 1 день, 2 дні, 5 днів). Brakująca forma = i18next użyje _other. */
export type ShapeWithPlurals<T> = {
  [K in keyof T as K extends `${string}_few` | `${string}_many` ? never : K]: T[K] extends string
    ? string
    : T[K] extends readonly string[]
      ? string[]
      : ShapeWithPlurals<T[K]>
} & {
  [K in keyof T as K extends `${infer B}_other` ? `${B}_few` | `${B}_many` : never]?: string
}
