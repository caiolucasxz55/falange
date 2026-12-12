import type { Metadata } from "next";

import { WarRoom } from "@/components/campanha/WarRoom";

export const metadata: Metadata = { title: "War room" };

/** A campanha do time como mapa: o modo coletivo de ver o trabalho. */
export default function PaginaCampanha() {
  return <WarRoom />;
}
