/** As iniciais de um nome ("Caio Lucas" -> "CL", "caio@x.dev" -> "C"). */
export function iniciais(nome: string): string {
  const partes = nome.split("@")[0].split(/[\s._-]+/).filter(Boolean);
  const letras = partes.length > 1 ? partes[0][0] + partes[partes.length - 1][0] : (partes[0]?.[0] ?? "?");
  return letras.toUpperCase();
}

/**
 * Circulo com as iniciais. O nome inteiro vai no title e para o leitor de
 * tela: as iniciais sozinhas nao dizem quem e. Com `decorativo`, o nome ja
 * esta escrito ao lado, e repetir faria o leitor de tela dizer duas vezes.
 */
export function Avatar({
  nome,
  decorativo = false,
  className = "",
}: {
  nome: string;
  decorativo?: boolean;
  className?: string;
}) {
  if (decorativo) {
    return (
      <span
        aria-hidden
        className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-linha text-xs font-medium text-tinta ${className}`}
      >
        {iniciais(nome)}
      </span>
    );
  }
  return (
    <span
      title={nome}
      className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-linha text-xs font-medium text-tinta ${className}`}
    >
      <span aria-hidden>{iniciais(nome)}</span>
      <span className="sr-only">{nome}</span>
    </span>
  );
}
