"use client";

import { createContext, useContext } from "react";

/**
 * The added language being edited in place (Hebrew), or null in Georgian, English and Russian. The
 * page is then drawn as its stand-in (lib/added-language.ts), whose "English" is this language's
 * text; what names or marks the language reads it from here.
 */
const AddedLanguageContext = createContext<{ code: string; name: string } | null>(null);

export const AddedLanguageProvider = AddedLanguageContext.Provider;
export const useAddedLanguage = () => useContext(AddedLanguageContext);
