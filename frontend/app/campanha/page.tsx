import type { Metadata } from "next";

export const metadata: Metadata = { title: "War room" };

/** Lugar do war room. O mapa da campanha entra na Etapa 4 (#129). */
export default function PaginaCampanha() {
  return (
    <section className="rounded border border-linha bg-superficie p-4">
      <h2 className="text-lg font-semibold text-tinta">War room</h2>
      <p className="mt-1 text-sm text-tinta-suave">
        O mapa da campanha ainda nao chegou. Enquanto isso, o andamento do
        time esta no Board e em Evolucao.
      </p>
    </section>
  );
}
