import type { Metadata } from "next";

import { ConteudoAjuda } from "@/components/ConteudoAjuda";

export const metadata: Metadata = { title: "Ajuda" };

/** Ajuda: por ora, os primeiros passos (sempre a vista aqui) e os atalhos. */
export default function PaginaAjuda() {
  return <ConteudoAjuda />;
}
