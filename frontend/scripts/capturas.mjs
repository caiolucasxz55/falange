// Capturas de tela de cada rota, para revisar a interface sem clicar em tudo
// (docs/ux.md, "Verificacao automatica").
//
// Para cada rota, em 1440px e 390px, tira um PNG de pagina inteira em cada
// estado relevante e guarda a lista das ACOES da tela (todo controle
// clicavel ou editavel, com o nome acessivel e a regiao onde esta). A lista
// e o que permite dizer, numa reforma, que nenhuma acao sumiu nem mudou de
// lugar: `--comparar antes depois` confronta duas rodadas.
//
// Estados:
//   com-dados  o projeto CAPTURAS_PROJETO, como esta;
//   vazio      o projeto CAPTURAS_PROJETO_VAZIO (pule deixando-o sem valor);
//   carregando a API presa: a tela fica no estado de espera;
//   erro       a API fora do ar (a chamada falha na rede);
//   login      /api/eu responde 401: a tela de entrada;
//   e as gavetas, o detalhe da task e a edicao, abertos a partir de com-dados.
// Sessao e lista de projetos seguem respondendo em carregando e erro: o que
// se quer ver e a tela de cada rota esperando ou falhando, nao a moldura.
//
// Uso:
//   npm run capturas -- <rotulo>                 -> docs/capturas/<rotulo>/
//   npm run capturas -- --comparar <antes> <depois>
// Ambiente: CAPTURAS_URL (padrao http://127.0.0.1:3010), CAPTURAS_PROJETO,
// CAPTURAS_PROJETO_VAZIO. Usa o Chrome instalado (channel "chrome"): nada de
// navegador baixado.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const RAIZ_REPO = fileURLToPath(new URL("../..", import.meta.url));
const SAIDA = join(RAIZ_REPO, "docs", "capturas");

const URL_BASE = (process.env.CAPTURAS_URL || "http://127.0.0.1:3010").replace(/\/$/, "");
const PROJETO = process.env.CAPTURAS_PROJETO || null;
const PROJETO_VAZIO = process.env.CAPTURAS_PROJETO_VAZIO || null;

const ROTAS = [
  { nome: "board", caminho: "/" },
  { nome: "campanha", caminho: "/campanha" },
  { nome: "evolucao", caminho: "/evolucao" },
  { nome: "aprendizado", caminho: "/aprendizado" },
  { nome: "time", caminho: "/time" },
  { nome: "ajuda", caminho: "/ajuda" },
];

const LARGURAS = [
  { nome: "1440", viewport: { width: 1440, height: 900 } },
  { nome: "390", viewport: { width: 390, height: 844 } },
];

// Chamadas que a moldura precisa para existir; o resto e da rota.
const DA_MOLDURA = [/\/api\/eu$/, /\/api\/projetos$/, /\/api\/projeto$/];

// Interacoes a partir de com-dados, so no board: abrem o que o primeiro
// olhar nao mostra. Cada uma devolve false se nao achou o que abrir.
const ABERTURAS = [
  {
    estado: "nova-task",
    abrir: async (pg) => clicar(pg.getByRole("button", { name: "Nova task", exact: true })),
  },
  {
    estado: "notas",
    abrir: async (pg) => clicar(pg.getByRole("button", { name: /^Notas/ })),
  },
  {
    // O painel de detalhe (U3): o card inteiro e o link que o abre.
    estado: "card-detalhe",
    abrir: async (pg) => abrirDetalhe(pg),
  },
  {
    // Antes da U3 o Editar morava no card; depois, no menu do painel.
    estado: "card-edicao",
    abrir: async (pg) => {
      if (await clicar(pg.locator("[id^='task-']").getByRole("button", { name: /^Editar/ }))) return true;
      if (!(await abrirDetalhe(pg))) return false;
      if (!(await clicar(pg.getByRole("button", { name: /^Mais acoes da task/ })))) return false;
      return clicar(pg.getByRole("menuitem", { name: "Editar tudo" }));
    },
  },
];

/** Abre o primeiro card no painel de detalhe; false se o card nao e link (antes da U3). */
async function abrirDetalhe(pg) {
  const card = pg.locator("a[id^='task-']").first();
  if ((await card.count()) === 0) return false;
  await card.click();
  await pg.getByRole("button", { name: "Fechar detalhe" }).first().waitFor({ timeout: 10000 }).catch(() => {});
  await pg.waitForTimeout(800);
  return true;
}

async function clicar(alvo) {
  const primeiro = alvo.first();
  if ((await primeiro.count()) === 0) return false;
  await primeiro.click();
  return true;
}

// Roda no navegador: cada controle visivel, na ordem do documento.
function inventariar() {
  const SELETOR = [
    "button", "a[href]", "input:not([type=hidden])", "select", "textarea", "summary",
    "[role=button]", "[role=tab]", "[role=menuitem]", "[role=switch]", "[role=checkbox]",
    "[tabindex]:not([tabindex='-1'])",
  ].join(",");
  const visivel = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };
  const texto = (el) => (el?.textContent || "").replace(/\s+/g, " ").trim();
  const nomeDe = (el) => {
    const rotulado = el.getAttribute("aria-labelledby");
    if (rotulado) {
      const t = rotulado.split(/\s+/).map((id) => texto(document.getElementById(id))).join(" ").trim();
      if (t) return t;
    }
    if (el.getAttribute("aria-label")) return el.getAttribute("aria-label").trim();
    // O rotulo sem o texto do proprio controle: um <label> que envolve o
    // campo de escolha traria junto o texto de todas as opcoes.
    if (el.labels && el.labels.length) {
      const copia = el.labels[0].cloneNode(true);
      copia.querySelectorAll("select, textarea, option").forEach((n) => n.remove());
      const t = texto(copia);
      if (t) return t;
    }
    const t = texto(el);
    if (t) return t;
    return (el.getAttribute("placeholder") || el.getAttribute("title") || el.getAttribute("name") || "").trim();
  };
  // Regiao: a cadeia de marcos com nome acima do controle (cabecalho,
  // navegacao, secao com titulo, card da task, dialogo).
  const marco = (el) => {
    const tag = el.tagName.toLowerCase();
    if (el.id && /^task-\d+$/.test(el.id)) return `#${el.id}`;
    if (el.getAttribute("role") === "dialog" || tag === "dialog") {
      return `dialogo:${el.getAttribute("aria-label") || texto(el.querySelector("h1,h2,h3")) || "?"}`;
    }
    if (["header", "nav", "main", "aside", "footer"].includes(tag)) {
      return el.getAttribute("aria-label") ? `${tag}:${el.getAttribute("aria-label")}` : tag;
    }
    if (tag === "section" || el.getAttribute("role") === "region") {
      const titulo = el.getAttribute("aria-label") || texto(el.querySelector("h1,h2,h3"));
      return titulo ? `secao:${titulo.slice(0, 40)}` : null;
    }
    if (tag === "form") return `form:${el.getAttribute("aria-label") || "?"}`;
    return null;
  };
  const regiaoDe = (el) => {
    const cadeia = [];
    for (let p = el.parentElement; p; p = p.parentElement) {
      const m = marco(p);
      if (m) cadeia.unshift(m);
    }
    return cadeia.join(" > ") || "corpo";
  };
  const papelDe = (el) => {
    const role = el.getAttribute("role");
    if (role) return role;
    const tag = el.tagName.toLowerCase();
    if (tag === "a") return "link";
    if (tag === "input") {
      const tipo = el.getAttribute("type") || "text";
      return ["checkbox", "radio"].includes(tipo) ? tipo : "campo";
    }
    if (tag === "select") return "escolha";
    if (tag === "textarea") return "campo";
    return tag;
  };
  const vistos = new Set();
  const acoes = [];
  for (const el of document.querySelectorAll(SELETOR)) {
    if (vistos.has(el) || !visivel(el)) continue;
    // Um controle dentro de outro (span com tabindex dentro de botao) conta uma vez.
    if (el.parentElement?.closest(SELETOR) && vistos.has(el.parentElement.closest(SELETOR))) continue;
    vistos.add(el);
    acoes.push({ papel: papelDe(el), nome: nomeDe(el).slice(0, 80), regiao: regiaoDe(el) });
  }
  return acoes;
}

async function esperarAssentar(pg) {
  await pg.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  await pg.waitForTimeout(700);
}

async function novaPagina(navegador, largura, projeto) {
  const contexto = await navegador.newContext({
    viewport: largura.viewport,
    reducedMotion: "reduce",
    locale: "pt-BR",
  });
  if (projeto) {
    await contexto.addInitScript((slug) => {
      try {
        window.localStorage.setItem("falange_projeto", slug);
      } catch {}
    }, projeto);
  }
  return { contexto, pg: await contexto.newPage() };
}

async function prenderApi(pg, como) {
  await pg.route("**/api/**", async (rota) => {
    const url = rota.request().url().split("?")[0];
    if (DA_MOLDURA.some((re) => re.test(url))) return rota.continue();
    if (como === "erro") return rota.abort("failed");
    // carregando: nunca responde.
  });
}

async function capturar(rotulo) {
  const pasta = join(SAIDA, rotulo);
  mkdirSync(pasta, { recursive: true });
  const navegador = await chromium.launch({ channel: "chrome", headless: true });
  const inventario = {};
  let arquivos = 0;

  const guardar = async (pg, nome) => {
    await pg.screenshot({ path: join(pasta, `${nome}.png`), fullPage: true });
    inventario[nome] = await pg.evaluate(inventariar);
    arquivos += 1;
    console.log(`  ${nome}.png  (${inventario[nome].length} acoes)`);
  };

  try {
    for (const largura of LARGURAS) {
      for (const rota of ROTAS) {
        const estados = [
          { estado: "com-dados", projeto: PROJETO },
          ...(PROJETO_VAZIO ? [{ estado: "vazio", projeto: PROJETO_VAZIO }] : []),
          { estado: "carregando", projeto: PROJETO, api: "carregando" },
          { estado: "erro", projeto: PROJETO, api: "erro" },
        ];
        for (const { estado, projeto, api } of estados) {
          const { contexto, pg } = await novaPagina(navegador, largura, projeto);
          if (api) await prenderApi(pg, api);
          await pg.goto(URL_BASE + rota.caminho, { waitUntil: "domcontentloaded" });
          if (api === "carregando") await pg.waitForTimeout(1500);
          else await esperarAssentar(pg);
          await guardar(pg, `${rota.nome}-${estado}-${largura.nome}`);

          if (estado === "com-dados" && rota.nome === "board") {
            for (const abertura of ABERTURAS) {
              await pg.goto(URL_BASE + rota.caminho, { waitUntil: "domcontentloaded" });
              await esperarAssentar(pg);
              if (await abertura.abrir(pg)) {
                await pg.waitForTimeout(500);
                await guardar(pg, `${rota.nome}-${abertura.estado}-${largura.nome}`);
              } else {
                console.log(`  (sem ${abertura.estado} em ${largura.nome}px)`);
              }
            }
          }
          await contexto.close();
        }
      }
      // Tela de entrada: a sessao responde 401.
      const { contexto, pg } = await novaPagina(navegador, largura, PROJETO);
      await pg.route("**/api/eu", (rota) =>
        rota.fulfill({ status: 401, contentType: "application/json", body: '{"detail":"faca login"}' }),
      );
      await pg.goto(URL_BASE + "/", { waitUntil: "domcontentloaded" });
      await esperarAssentar(pg);
      await guardar(pg, `login-${largura.nome}`);
      await contexto.close();
    }
  } finally {
    await navegador.close();
  }

  writeFileSync(join(pasta, "acoes.json"), JSON.stringify(inventario, null, 1) + "\n");
  console.log(`${arquivos} capturas em ${pasta}`);
}

// ------------------------------------------------------------- comparacao

function chave(acao) {
  return `${acao.regiao} | ${acao.papel} | ${acao.nome}`;
}

function comparar(antes, depois) {
  const ler = (r) => {
    const arq = join(SAIDA, r, "acoes.json");
    if (!existsSync(arq)) throw new Error(`sem ${arq}: rode npm run capturas -- ${r}`);
    return JSON.parse(readFileSync(arq, "utf-8"));
  };
  const numerar = (chaves) => {
    const vistas = new Map();
    return chaves.map((k) => {
      const n = (vistas.get(k) ?? 0) + 1;
      vistas.set(k, n);
      return n === 1 ? k : `${k} (${n}a)`;
    });
  };
  const a = ler(antes);
  const d = ler(depois);
  let problemas = 0;
  for (const tela of Object.keys(a)) {
    if (!(tela in d)) {
      console.log(`${tela}: nao foi capturada em ${depois}`);
      problemas += 1;
      continue;
    }
    // Com a ocorrencia na chave: tres "Resolver" onde havia dois e uma
    // acao nova, nao a mesma repetida.
    const ka = numerar(a[tela].map(chave));
    const kd = numerar(d[tela].map(chave));
    const sumiram = ka.filter((k) => !kd.includes(k));
    const novas = kd.filter((k) => !ka.includes(k));
    // Ordem: das acoes presentes nas duas, a sequencia tem de ser a mesma.
    const comunsA = ka.filter((k) => kd.includes(k));
    const comunsD = kd.filter((k) => ka.includes(k));
    const foraDeOrdem = comunsA.findIndex((k, i) => k !== comunsD[i]);
    if (sumiram.length || novas.length || foraDeOrdem >= 0) {
      problemas += 1;
      console.log(`${tela}:`);
      for (const k of sumiram) console.log(`  - sumiu   ${k}`);
      for (const k of novas) console.log(`  + nova    ${k}`);
      if (foraDeOrdem >= 0) console.log(`  ~ ordem muda a partir de: ${comunsA[foraDeOrdem]}`);
    }
  }
  for (const tela of Object.keys(d)) {
    if (!(tela in a)) console.log(`${tela}: so existe em ${depois}`);
  }
  console.log(problemas ? `${problemas} tela(s) com diferenca` : `mesmas acoes, na mesma ordem e regiao, em ${Object.keys(a).length} telas`);
  return problemas ? 1 : 0;
}

const args = process.argv.slice(2);
if (args[0] === "--comparar") {
  if (args.length !== 3) {
    console.error("uso: npm run capturas -- --comparar <antes> <depois>");
    process.exit(2);
  }
  process.exit(comparar(args[1], args[2]));
}
if (args.length !== 1 || args[0].startsWith("-")) {
  console.error("uso: npm run capturas -- <rotulo>   (ex.: antes, depois)");
  process.exit(2);
}
await capturar(args[0]);
