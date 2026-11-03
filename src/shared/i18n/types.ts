// Shapes of a message catalog. A message is plain text with `{name}` placeholders, or plural
// forms keyed by the CLDR categories of Intl.PluralRules (`other` is always required).

export type PluralCategory = Intl.LDMLPluralRule;

export type PluralForms = Readonly<
  { other: string } & Partial<Record<Exclude<PluralCategory, 'other'>, string>>
>;

export type MessageValue = string | PluralForms;

export type MessageCatalog = Readonly<Record<string, MessageValue>>;

/** The catalog type other locales must satisfy: same keys, same kind of message per key. */
export type CatalogShape<C extends MessageCatalog> = {
  readonly [K in keyof C]: C[K] extends string ? string : PluralForms;
};
