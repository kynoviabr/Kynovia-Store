"use client";

import { createContext, useContext } from "react";

// Estado da casca compartilhado com o menu: recolhida = barra lateral só com ícones.
export const ContextoCasca = createContext<{ recolhida: boolean }>({ recolhida: false });
export const useCasca = () => useContext(ContextoCasca);
