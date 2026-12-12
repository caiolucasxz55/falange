/**
 * Proxy do backend, executado no servidor do Next.
 *
 * Por que existe: nenhum segredo pode ir para o navegador. Qualquer coisa em
 * NEXT_PUBLIC_ e embutida no bundle e fica visivel para quem abrir a pagina,
 * entao seria ofuscacao, nao autenticacao. Aqui os segredos ficam no processo
 * do servidor e o navegador fala com a mesma origem (/api/...), o que de
 * quebra dispensa CORS.
 *
 * Com login, este arquivo guarda DOIS segredos por pessoa em cookies
 * HttpOnly -- o access e o refresh. O JavaScript da pagina nao os alcanca,
 * entao um XSS na tela nao rouba a sessao. O token compartilhado continua
 * sendo a porta do cliente, e e o que vale para quem ainda nao fez login.
 *
 * O access vence rapido (15 min por padrao). Em vez de empurrar isso para a
 * tela, o 401 e tratado aqui uma vez: renova com o refresh, repete o pedido
 * e grava os cookies novos. A pessoa nao ve.
 */

import { cookies } from "next/headers";

const BACKEND = process.env.FALANGE_BACKEND_URL ?? "http://127.0.0.1:8010";
const TOKEN = process.env.FALANGE_API_TOKEN ?? "";

const COOKIE_ACCESS = "falange_access";
const COOKIE_REFRESH = "falange_refresh";

// Metodos sem corpo; ler req.text() neles devolve "" e quebra o GET.
const SEM_CORPO = new Set(["GET", "HEAD", "DELETE"]);

// O refresh dura mais que o access de proposito: e ele que evita pedir senha
// de novo. O backend tem a palavra final (SESSAO_DIAS) -- isto e so o cookie.
const DIAS_REFRESH = 30;

/** Resposta do backend ao abrir ou renovar sessao. */
interface SessaoAberta {
  access: string;
  refresh: string;
  expira_em_minutos: number;
}

type Cofre = Awaited<ReturnType<typeof cookies>>;

/**
 * `secure` sai do PROTOCOLO da requisicao, nao de NODE_ENV.
 *
 * Amarrado a NODE_ENV, `npm start` sobre http marcava o cookie como Secure
 * e ele nunca voltava: o login respondia 201 e a chamada seguinte dava 401.
 * Em `http://localhost` isso passa despercebido, porque o navegador trata
 * localhost como contexto seguro e manda assim mesmo -- mas num endereco de
 * rede (o "Network" que o Next imprime ao subir) a sessao morria calada.
 *
 * Atras de um proxy que termina TLS, o protocolo real vem no
 * `x-forwarded-proto`; sem ele, vale o esquema da propria URL.
 */
function sobreHttps(requisicao: Request): boolean {
  const encaminhado = requisicao.headers.get("x-forwarded-proto");
  if (encaminhado) return encaminhado.split(",")[0].trim() === "https";
  try {
    return new URL(requisicao.url).protocol === "https:";
  } catch {
    return false;
  }
}

function guardar(
  cofre: Cofre,
  requisicao: Request,
  nome: string,
  valor: string,
  maxAge: number,
): void {
  cofre.set({
    name: nome,
    value: valor,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge,
    secure: sobreHttps(requisicao),
  });
}

function guardarSessao(
  cofre: Cofre,
  requisicao: Request,
  sessao: SessaoAberta,
): void {
  // O cookie do access vive um pouco mais que a validade do token: assim ele
  // chega ao backend, toma 401 e dispara a renovacao, em vez de desaparecer
  // antes e fazer a tela cair para o token compartilhado sem avisar.
  guardar(
    cofre,
    requisicao,
    COOKIE_ACCESS,
    sessao.access,
    sessao.expira_em_minutos * 60 + 60,
  );
  guardar(
    cofre,
    requisicao,
    COOKIE_REFRESH,
    sessao.refresh,
    60 * 60 * 24 * DIAS_REFRESH,
  );
}

function limparSessao(cofre: Cofre): void {
  cofre.delete(COOKIE_ACCESS);
  cofre.delete(COOKIE_REFRESH);
}

/**
 * `compartilhado` so e permitido para quem NAO tem sessao. Deixar o token
 * compartilhado cobrir a falta do access era um escalonamento de privilegio:
 * bastava apagar o cookie no devtools para a chamada sair como o token do
 * servidor, que o backend tratava como admin. Quem tem sessao e so a sessao.
 */
function cabecalhos(
  requisicao: Request,
  access: string | null,
  compartilhado: boolean,
): Headers {
  const saida = new Headers();
  const credencial = access ?? (compartilhado ? TOKEN : "");
  if (credencial) saida.set("Authorization", `Bearer ${credencial}`);
  const tipo = requisicao.headers.get("content-type");
  if (tipo) saida.set("Content-Type", tipo);
  // O projeto escolhido na tela viaja ate o backend. O proxy monta um
  // conjunto novo de headers, entao o que nao for repassado aqui se
  // perde -- e a chamada cairia no projeto padrao sem avisar.
  const projeto = requisicao.headers.get("x-falange-projeto");
  if (projeto) saida.set("X-Falange-Projeto", projeto);
  return saida;
}

function chamar(
  destino: string,
  metodo: string,
  enviados: Headers,
  corpo: string | undefined,
): Promise<Response> {
  return fetch(destino, {
    method: metodo,
    headers: enviados,
    body: corpo,
    cache: "no-store",
  });
}

/** Troca o refresh por um par novo. null quando o refresh ja nao vale. */
async function renovar(refresh: string): Promise<SessaoAberta | null> {
  const porta = new Headers({ "Content-Type": "application/json" });
  if (TOKEN) porta.set("Authorization", `Bearer ${TOKEN}`);
  try {
    const resposta = await fetch(`${BACKEND}/sessao/renovar`, {
      method: "POST",
      headers: porta,
      body: JSON.stringify({ refresh }),
      cache: "no-store",
    });
    if (!resposta.ok) return null;
    return (await resposta.json()) as SessaoAberta;
  } catch {
    return null;
  }
}

function repassar(resposta: Response, corpo: string): Response {
  const tipo = resposta.headers.get("content-type") ?? "application/json";
  // 204 nao pode ter corpo; repassar um aqui vira erro no navegador.
  if (resposta.status === 204) return new Response(null, { status: 204 });
  return new Response(corpo, {
    status: resposta.status,
    headers: { "content-type": tipo },
  });
}

async function encaminhar(
  requisicao: Request,
  contexto: { params: Promise<{ caminho: string[] }> },
): Promise<Response> {
  const { caminho } = await contexto.params;
  const rota = caminho.join("/");
  const busca = new URL(requisicao.url).search;
  const destino = `${BACKEND}/${rota}${busca}`;
  const corpo = SEM_CORPO.has(requisicao.method) ? undefined : await requisicao.text();

  const eLogin = rota === "sessao" && requisicao.method === "POST";
  const eLogout = rota === "sessao" && requisicao.method === "DELETE";

  const cofre = await cookies();
  let access = cofre.get(COOKIE_ACCESS)?.value ?? null;
  const refresh = cofre.get(COOKIE_REFRESH)?.value ?? null;

  // Ter refresh e ser uma pessoa logada, mesmo sem access: o cookie do access
  // vive pouco e desaparece sozinho numa aba parada. Renovar ANTES de chamar
  // evita duas coisas: o 401 inutil, e cair na credencial compartilhada --
  // que, com EXIGIR_LOGIN=false, mudaria quem a pessoa e no meio da sessao.
  if (!access && refresh && !eLogin) {
    const nova = await renovar(refresh);
    if (nova) {
      guardarSessao(cofre, requisicao, nova);
      access = nova.access;
    } else {
      limparSessao(cofre);
    }
  }

  // Sem sessao nenhuma, a chamada sai com o token compartilhado -- e o modo
  // de bootstrap, e o backend so o aceita como admin enquanto nao existe
  // nenhuma conta humana.
  const temSessao = access !== null || refresh !== null;

  let resposta: Response;
  try {
    // No login, nunca mande o access velho: o backend precisa so da porta.
    resposta = await chamar(
      destino,
      requisicao.method,
      cabecalhos(requisicao, eLogin ? null : access, eLogin || !temSessao),
      corpo,
    );
  } catch {
    return Response.json({ detail: `backend inacessivel em ${BACKEND}` }, { status: 502 });
  }

  let texto = resposta.status === 204 ? "" : await resposta.text();

  // Sessao revogada ou expirada no meio do caminho: tenta renovar uma vez.
  if (resposta.status === 401 && access && refresh && !eLogin) {
    const nova = await renovar(refresh);
    if (nova) {
      guardarSessao(cofre, requisicao, nova);
      const repetida = await chamar(
        destino,
        requisicao.method,
        cabecalhos(requisicao, nova.access, false),
        corpo,
      );
      // O logout tambem passa por aqui: sem esta limpeza, sair com o access
      // vencido revogaria no backend e deixaria os cookies no navegador.
      if (eLogout) limparSessao(cofre);
      return repassar(repetida, repetida.status === 204 ? "" : await repetida.text());
    }
    // O refresh tambem morreu: limpa para a tela pedir login de novo.
    limparSessao(cofre);
    return repassar(resposta, texto);
  }

  if (eLogin && resposta.ok) {
    const sessao = JSON.parse(texto) as SessaoAberta;
    guardarSessao(cofre, requisicao, sessao);
    // Os tokens ficam nos cookies e NAO voltam para o navegador; a tela so
    // precisa saber quem entrou.
    // Copia e tira as duas chaves: o resto que o backend mandar segue igual.
    const publico: Record<string, unknown> = { ...sessao };
    delete publico.access;
    delete publico.refresh;
    texto = JSON.stringify(publico);
  }

  if (eLogout) limparSessao(cofre);

  return repassar(resposta, texto);
}

export const GET = encaminhar;
export const POST = encaminhar;
export const PATCH = encaminhar;
export const PUT = encaminhar;
export const DELETE = encaminhar;
