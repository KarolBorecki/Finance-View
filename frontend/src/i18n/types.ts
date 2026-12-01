/** Kształt tłumaczenia na podstawie polskiego wzorca: te same klucze, wartości dowolne.
 * Formy liczby mnogiej _few/_many istnieją tylko w językach, które ich potrzebują (np. polski). */
export type Shape<T> = {
  [K in keyof T as K extends `${string}_few` | `${string}_many` ? never : K]: T[K] extends string
    ? string
    : T[K] extends readonly string[]
      ? string[]
      : Shape<T[K]>
}
