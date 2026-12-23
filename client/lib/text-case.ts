// Changing how one text is written (UPPERCASE, lowercase, Capitalize Each Word) in the admin's
// editors. The letters themselves change, so each text in each language has its own style and the
// website, emails and previews all show it. Georgian capitals are the Mtavruli letters.

export type TextCase = "upper" | "lower" | "capitalize";

const LETTER = /\p{L}/u;
/** Characters that continue a word: letters, marks, digits and apostrophes (don't → Don't). */
const IN_WORD = /[\p{L}\p{M}\p{N}'’]/u;

/** Whether the text has letters with capital forms (Hebrew and numbers don't). */
export const hasCase = (text: string) => text.toUpperCase() !== text.toLowerCase();

/**
 * `text` written in `style`, by the rules of `lang`. Capitalize raises each word's first letter and
 * leaves the rest (WhatsApp, MANI), unless the whole text is in capitals. `before`: the character
 * the text follows, when it is part of a longer one; `allCaps`: whether that longer text is in capitals.
 */
export function toCase(text: string, style: TextCase, lang?: string, { before = "", allCaps = isAllCaps(text) } = {}): string {
  if (style === "upper") return text.toLocaleUpperCase(lang);
  if (style === "lower") return text.toLocaleLowerCase(lang);
  let inWord = before !== "" && IN_WORD.test(before);
  let out = "";
  for (const char of allCaps ? text.toLocaleLowerCase(lang) : text) {
    out += !inWord && LETTER.test(char) ? char.toLocaleUpperCase(lang) : char;
    inWord = IN_WORD.test(char);
  }
  return out;
}

/** Whether every letter that has a capital form is a capital. */
export const isAllCaps = (text: string) => hasCase(text) && text === text.toUpperCase();
