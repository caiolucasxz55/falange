import { Alerta } from "@/components/icones";
import { Botao } from "@/components/ui/Botao";

/**
 * Busca que falhou: a mensagem e o que fazer. Sem o botao, a unica saida era
 * recarregar a pagina inteira -- e perder o que estava aberto nela.
 */
export function ErroDeCarga({
  mensagem,
  onTentar,
  className = "mt-2",
}: {
  /** O texto inteiro, ja com o contexto ("Nao foi possivel carregar ..."). */
  mensagem: string;
  onTentar: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center gap-2 rounded-lg border border-perigo-linha bg-perigo-fundo py-1 pr-1 pl-3 text-sm text-perigo ${className}`}
    >
      <Alerta className="shrink-0" tamanho={16} />
      <p className="min-w-0 flex-1">{mensagem}</p>
      <Botao variante="secundario" tamanho="sm" onClick={onTentar}>
        tentar de novo
      </Botao>
    </div>
  );
}

/**
 * Primeira busca (ou "tentar de novo") ainda sem resposta. So aparece sem
 * dado nenhum: a recarga do polling mantem o que ja estava na tela.
 */
export function Carregando({ className = "mt-2" }: { className?: string }) {
  return (
    <p role="status" className={`text-sm text-tinta-suave ${className}`}>
      Carregando...
    </p>
  );
}
