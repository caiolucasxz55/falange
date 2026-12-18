// Guarda da interface do Falange (docs/visual.md, Etapa 1, e docs/ux.md,
// "Verificacao automatica"). Node puro.
//
// 1. Falha se algum .ts/.tsx de app/, components/ ou lib/ usa cor crua do
//    Tailwind (gray-500, red-50, white...) ou cor literal (hex, rgb(), hsl()).
// 2. Le os tokens de app/globals.css, resolve var() e color-mix() em cada
//    modo e calcula o contraste WCAG dos pares de texto x fundo. Falha
//    abaixo do minimo.
//
// Pares vem de dois lugares:
//   - do uso: toda string de classes que junta text-<token> e bg-<token>
//     vira um par; text-<token> sem bg na mesma string e conferido contra
//     os fundos de base (fundo, superficie, superficie-2), onde ele cai;
//   - de PARES_DECLARADOS, para o que o uso nao mostra (modo war room antes
//     da tela dele, anel de foco).
//
// 3. Regras de interface (docs/ux.md):
//    - text-[Npx] (ou rem) abaixo de 13px;
//    - text-xs em <Botao>, <BotaoIcone>, <Campo> ou titulo (h1 a h3);
//    - <button>, <input>, <select> ou <textarea> cru fora de components/ui/:
//      toda tela usa os componentes base;
//    - botao so de icone sem nome: <Botao>/<button> sem texto nem aria-label,
//      ou <BotaoIcone> sem rotulo (docs/ux.md, U6).
//    As regras se testam antes de cada rodada (--autoteste roda so isso):
//    um checador que deixou de reprovar passaria calado.
//
// O que mora em components/ui/ e usado nos dois modos (claro e war room):
// os pares de la sao medidos em ambos.
//
// Uso: node scripts/checar-ui.mjs [--verboso | --autoteste]

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const PASTAS = ["app", "components", "lib"];
const CSS = join(RAIZ, "app", "globals.css");
const VERBOSO = process.argv.includes("--verboso");
const AUTOTESTE = process.argv.includes("--autoteste");

// WCAG 2.x: 4.5 texto normal; 3.0 para placeholder/desabilitado e para
// indicador nao textual (anel de foco).
const MIN_TEXTO = 4.5;
const MIN_NAO_TEXTO = 3.0;
// Texto que o doc reserva para placeholder e desabilitado.
const SO_NAO_TEXTO = new Set(["tinta-fraca"]);
const FUNDOS_BASE = ["fundo", "superficie", "superficie-2"];

const PARES_DECLARADOS = [
  // Borda de campo de formulario: componente, 3.0, nos dois modos.
  ...FUNDOS_BASE.map((f) => ({ modo: "claro", texto: "linha-campo", fundo: f, min: MIN_NAO_TEXTO, origem: "borda de campo" })),
  ...["fundo", "superficie"].map((f) => ({ modo: "war-room", texto: "linha-campo", fundo: f, min: MIN_NAO_TEXTO, origem: "borda de campo" })),
  // Anel de foco (2px marca-forte) sobre as superficies de base.
  ...FUNDOS_BASE.map((f) => ({ modo: "claro", texto: "anel", fundo: f, min: MIN_NAO_TEXTO, origem: "anel de foco" })),
  // War room: o doc fixa estes valores e mede a paleta sobre o fundo escuro.
  // Sobre a superficie do modo a brasa-1 cai a 4.37: quem decide o uso e a
  // Etapa 4, que entra aqui com os pares dela.
  ...["tinta", "tinta-suave", "sucesso", "brasa-1", "brasa-2", "brasa-3", "brasa-4"].map((t) => ({
    modo: "war-room",
    texto: t,
    fundo: "fundo",
    min: MIN_TEXTO,
    origem: "doc (Etapa 4)",
  })),
  ...["tinta", "tinta-suave"].map((t) => ({
    modo: "war-room",
    texto: t,
    fundo: "superficie",
    min: MIN_TEXTO,
    origem: "doc (Etapa 4)",
  })),
];

// --------------------------------------------------------------- 1. varredura

const FAMILIAS =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const PREFIXOS =
  "bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|divide|placeholder|accent|caret|decoration|shadow";
const RE_CRUA = new RegExp(
  `(?<![\\w-])(?:[\\w-]+:)*(?:${PREFIXOS})-(?:(?:${FAMILIAS})-(?:50|[1-9]00|950)|white|black)(?:\\/\\d+)?(?![\\w-])`,
  "g",
);
const RE_LITERAL = /#[0-9a-fA-F]{3,8}(?![\w-])|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/g;

function arquivos(pasta) {
  const saida = [];
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) saida.push(...arquivos(caminho));
    else if (/\.tsx?$/.test(nome)) saida.push(caminho);
  }
  return saida;
}

// So o que e codigo: comentario e texto solto de JSX viram espaco, mantendo
// as quebras de linha (o numero da linha nao muda). Um `<input>` ou um
// "#125" citado num comentario, ou "Task #125" escrito numa <p>, nao e cor
// nem campo. Le como um parser pequeno: string, template (com `${}`), regex,
// comentario, e em .tsx o elemento JSX -- atributos e `{...}` sao codigo, o
// texto entre as tags nao (la um `//` ou um apostrofo e so texto).
const posicao = (texto, i) => `linha ${texto.slice(0, i).split("\n").length}`;

function soCodigo(texto, tsx) {
  const n = texto.length;
  const saida = texto.split("");
  const apagar = (de, ate) => {
    for (let k = de; k < ate; k++) if (saida[k] !== "\n" && saida[k] !== "\r") saida[k] = " ";
  };
  // Ultimo caractere significativo antes de i: decide se `/` e regex e se
  // `<` abre JSX (depois de `(`, `=`, `?`, `return`... e nao depois de nome,
  // onde e generico ou comparacao).
  function antes(i) {
    let k = i - 1;
    while (k >= 0 && /\s/.test(texto[k])) k--;
    if (k < 0) return "";
    if (/[\w$]/.test(texto[k])) {
      let w = k;
      while (w >= 0 && /[\w$]/.test(texto[w])) w--;
      const palavra = texto.slice(w + 1, k + 1);
      return /^(return|yield|await|case|default|typeof|void|in|of)$/.test(palavra) ? "(" : "a";
    }
    return texto[k];
  }
  const abreExpressao = (c) => c === "" || "([{,;=:?!&|~^+-*%<>}".includes(c);
  // `<` abre JSX se vem onde cabe uma expressao e nao e generico de funcao
  // seta (`<T,>(x) =>`, `<T extends U>`).
  const ehJsx = (i) =>
    /[A-Za-z>]/.test(texto[i + 1] ?? "") &&
    abreExpressao(antes(i)) &&
    !/^<\s*[A-Za-z_$][\w$]*\s*(?:,|extends\b)/.test(texto.slice(i, i + 80));

  function stringAte(i, aspas) {
    for (i++; i < n; i++) {
      if (texto[i] === "\\") i++;
      else if (texto[i] === aspas || (aspas !== "`" && texto[i] === "\n")) return i + 1;
    }
    return n;
  }
  // Atributo JSX ("a\n b"): sem escape e atravessando linha.
  function atributo(i, aspas) {
    const f = texto.indexOf(aspas, i + 1);
    return f === -1 ? n : f + 1;
  }
  function template(i) {
    for (i++; i < n; i++) {
      if (texto[i] === "\\") i++;
      else if (texto[i] === "`") return i + 1;
      else if (texto[i] === "$" && texto[i + 1] === "{") i = codigo(i + 2, true) - 1;
    }
    return n;
  }
  function regex(i) {
    let classe = false;
    for (i++; i < n; i++) {
      const c = texto[i];
      if (c === "\\") i++;
      else if (c === "[") classe = true;
      else if (c === "]") classe = false;
      else if (c === "/" && !classe) break;
      else if (c === "\n") return i;
    }
    i++;
    while (i < n && /[a-z]/.test(texto[i])) i++;
    return i;
  }
  // Codigo ate o `}` que fecha (dentro de `{}`/`${}`) ou ate o fim.
  function codigo(i, ateChave) {
    let chaves = 0;
    while (i < n) {
      const c = texto[i];
      const prox = texto[i + 1];
      if (c === '"' || c === "'") i = stringAte(i, c);
      else if (c === "`") i = template(i);
      else if (c === "/" && prox === "*") {
        const f = texto.indexOf("*/", i + 2);
        const ate = f === -1 ? n : f + 2;
        apagar(i, ate);
        i = ate;
      } else if (c === "/" && prox === "/") {
        const f = texto.indexOf("\n", i);
        const ate = f === -1 ? n : f;
        apagar(i, ate);
        i = ate;
      } else if (c === "/" && abreExpressao(antes(i))) i = regex(i);
      else if (tsx && c === "<" && ehJsx(i)) i = elemento(i);
      else if (c === "{") {
        chaves++;
        i++;
      } else if (c === "}") {
        if (ateChave && chaves === 0) return i + 1;
        chaves--;
        i++;
      } else i++;
    }
    return n;
  }
  // A tag de `<` ate `>`: atributos sao codigo. Devolve [fim, autoFechada].
  function tagAte(inicioTag) {
    let i = inicioTag;
    for (i++; i < n; i++) {
      const c = texto[i];
      if (c === '"' || c === "'") i = atributo(i, c) - 1;
      else if (c === "{") i = codigo(i + 1, true) - 1;
      else if (c === ">") return [i + 1, texto[i - 1] === "/"];
    }
    throw new Error(`tag aberta em ${posicao(texto, inicioTag)} nunca fecha`);
  }
  // Elemento inteiro: abertura, filhos (texto apagado, `{}` e elementos
  // filhos como codigo) e fechamento.
  function elemento(inicio) {
    let i = inicio;
    const [fimAbre, autoFechada] = tagAte(i);
    if (autoFechada) return fimAbre;
    i = fimAbre;
    let inicioTexto = i;
    while (i < n) {
      const c = texto[i];
      if (c === "<" && texto[i + 1] === "/") {
        apagar(inicioTexto, i);
        return tagAte(i)[0];
      }
      if (c === "<" || c === "{") {
        apagar(inicioTexto, i);
        i = c === "<" ? elemento(i) : codigo(i + 1, true);
        inicioTexto = i;
      } else i++;
    }
    // Sem fechamento: melhor parar do que apagar o resto do arquivo calado.
    throw new Error(`elemento aberto em ${posicao(texto, inicio)} nunca fecha`);
  }

  codigo(0, false);
  return saida.join("");
}

// ------------------------------------------------------- regras de interface

const UI = "components/ui/";
// px, rem e em (em contado sobre 16px), com ou sem o `length:` do Tailwind.
const RE_PX = /(?<![\w-])(?:[\w-]+:)*text-\[(?:length:)?(\d*\.?\d+)(px|r?em)\]/g;
const RE_XS = /(?<![\w-])(?:[\w-]+:)*text-xs(?![\w-])/;
const MIN_PX = 13;

// `texto` ja passou por soCodigo: comentario e texto de JSX nao contam.
// `bruto` e o fonte como esta, para a regra que precisa do texto do botao.
function regrasUi({ caminho, texto, bruto = texto }) {
  const saida = [];
  const linha = (i) => texto.slice(0, i).split("\n").length;
  for (const m of texto.matchAll(RE_PX)) {
    const px = m[2] === "px" ? Number(m[1]) : Number(m[1]) * 16;
    if (px < MIN_PX) saida.push(`${caminho}:${linha(m.index)}: ${m[0]} abaixo de ${MIN_PX}px`);
  }
  for (const m of texto.matchAll(/<(Botao|BotaoIcone|Campo|h[1-3])\b/g)) {
    // A tag inteira (com os ramos de um ternario) e as constantes simples
    // que ela cita em className.
    const t = tag(texto, m.index);
    const refs = [...t.matchAll(/className=\{(\w+)\}|\$\{(\w+)\}/g)].map((r) => r[1] ?? r[2]);
    const valor = [t, ...refs.map((r) => constante(texto, r, m.index) ?? "")].join(" ");
    if (RE_XS.test(valor)) saida.push(`${caminho}:${linha(m.index)}: text-xs em <${m[1]}> (13px e so metadado)`);
  }
  saida.push(...botoesSoDeIcone(caminho, texto, bruto, linha));
  if (!caminho.startsWith(UI)) {
    // So a tag JSX: um "<input>" dentro de string e texto, nao controle.
    const semStrings = texto.replace(/"[^"\n]*"|'[^'\n]*'|`[^`]*`/g, (m) => m.replace(/[^\n]/g, " "));
    for (const m of semStrings.matchAll(/<(button|input|select|textarea)\b/g)) {
      saida.push(`${caminho}:${linha(m.index)}: <${m[1]}> cru fora de ${UI} (use o componente base)`);
    }
  }
  return saida;
}

/**
 * Botao so de icone sem nome: o leitor de tela diz "botao" e nada mais.
 * `<Botao>` ou `<button>` cujo conteudo, tirando as tags, nao tem texto nem
 * expressao, precisa de aria-label; `<BotaoIcone>` precisa de `rotulo`.
 * Texto so para leitor de tela (`<span className="sr-only">`) conta como nome.
 * A posicao vem de `texto` (sem comentario); o conteudo, de `bruto`.
 */
function botoesSoDeIcone(caminho, texto, bruto, linha) {
  const saida = [];
  for (const m of texto.matchAll(/<(Botao|BotaoIcone|button)\b/g)) {
    const abertura = tag(bruto, m.index);
    if (m[1] === "BotaoIcone") {
      if (!/\brotulo=/.test(abertura)) saida.push(`${caminho}:${linha(m.index)}: <BotaoIcone> sem rotulo (o leitor de tela nao tem o que dizer)`);
      continue;
    }
    if (/\baria-label(ledby)?=/.test(abertura)) continue;
    let conteudo = "";
    if (!abertura.endsWith("/>")) {
      const fim = bruto.indexOf(`</${m[1]}>`, m.index + abertura.length);
      conteudo = fim < 0 ? "" : bruto.slice(m.index + abertura.length, fim);
    }
    // Tira as tags (o icone) e os comentarios de JSX; sobra texto ou {expressao}.
    const sobra = conteudo.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/<[^>]*>/g, "").trim();
    if (sobra === "") saida.push(`${caminho}:${linha(m.index)}: <${m[1]}> so de icone sem aria-label`);
  }
  return saida;
}

// Cada caso: o arquivo, o codigo e quantas violacoes ele tem de dar.
const CASOS = [
  { caminho: "components/A.tsx", codigo: `export const A = () => <p className="text-[11px]">a</p>;`, esperado: 1 },
  { caminho: "components/A.tsx", codigo: `export const A = () => <p className="md:text-[0.7rem]">a</p>;`, esperado: 1 },
  { caminho: "components/A.tsx", codigo: `export const A = () => <p className="text-[.7rem]">a</p>;`, esperado: 1 },
  { caminho: "components/A.tsx", codigo: `export const A = () => <p className="text-[length:11px]">a</p>;`, esperado: 1 },
  { caminho: "components/A.tsx", codigo: `export const A = () => <p className="text-[0.6em]">a</p>;`, esperado: 1 },
  { caminho: "components/A.tsx", codigo: `export const A = () => <p className="text-[13px] text-xs">a</p>;`, esperado: 0 },
  { caminho: "components/A.tsx", codigo: `export const A = () => <button type="button">a</button>;`, esperado: 1 },
  { caminho: "components/A.tsx", codigo: `export const A = () => (\n  <select\n    value="x">\n  </select>\n);`, esperado: 1 },
  { caminho: "components/A.tsx", codigo: `// um <input> citado no comentario\nexport const A = () => <p>{"um <textarea> numa string"}</p>;`, esperado: 0 },
  { caminho: "components/ui/Campo.tsx", codigo: `export const C = () => <input className="text-base" />;`, esperado: 0 },
  { caminho: "components/A.tsx", codigo: `export const A = () => <Botao className="text-xs">a</Botao>;`, esperado: 1 },
  { caminho: "components/A.tsx", codigo: `export const A = (p) => <h2 className={p ? "text-xs" : "text-sm"}>a</h2>;`, esperado: 1 },
  { caminho: "components/A.tsx", codigo: `const estilo = "font-medium text-xs";\nexport const A = () => <h3 className={estilo}>a</h3>;`, esperado: 1 },
  { caminho: "components/A.tsx", codigo: `export const A = () => <Etiqueta className="text-xs">a</Etiqueta>;`, esperado: 0 },
  { caminho: "components/A.tsx", codigo: `export const A = (f) => <Botao onClick={f}><Mais /></Botao>;`, esperado: 1 },
  { caminho: "components/A.tsx", codigo: `export const A = (f) => <Botao aria-label="Nova task" onClick={f}><Mais /></Botao>;`, esperado: 0 },
  { caminho: "components/A.tsx", codigo: `export const A = (f) => (\n  <Botao onClick={f}>\n    <Mais />\n    Nova task\n  </Botao>\n);`, esperado: 0 },
  { caminho: "components/A.tsx", codigo: `export const A = () => <Botao><Ajuda /><span className="sr-only">Ajuda</span></Botao>;`, esperado: 0 },
  { caminho: "components/A.tsx", codigo: `export const A = (r) => <Botao>{r ? "abrir" : "fechar"}</Botao>;`, esperado: 0 },
  { caminho: "components/A.tsx", codigo: `export const A = (f) => <BotaoIcone onClick={f}><X /></BotaoIcone>;`, esperado: 1 },
  { caminho: "components/ui/B.tsx", codigo: `export const B = () => <button type="button"><X /></button>;`, esperado: 1 },
];

function autoteste() {
  const falhas = [];
  for (const caso of CASOS) {
    const achadas = regrasUi({ caminho: caso.caminho, texto: soCodigo(caso.codigo, true), bruto: caso.codigo });
    if (achadas.length !== caso.esperado) {
      falhas.push(`esperava ${caso.esperado}, veio ${achadas.length}: ${caso.codigo.replace(/\n/g, " ")}`);
    }
  }
  return falhas;
}

const falhasAutoteste = autoteste();
if (AUTOTESTE || falhasAutoteste.length) {
  if (falhasAutoteste.length) {
    console.log(`autoteste das regras de interface falhou (${falhasAutoteste.length}):`);
    for (const f of falhasAutoteste) console.log(`  ${f}`);
    process.exit(1);
  }
  console.log(`autoteste: ${CASOS.length} casos, as regras de interface reprovam o que devem`);
  process.exit(0);
}

// Arquivo que o leitor nao entende vira violacao: um checker que pula o que
// nao leu diria "ok" sem ter olhado.
const errosDeLeitura = [];
const fontes = PASTAS.flatMap((p) => arquivos(join(RAIZ, p))).map((caminho) => {
  const nome = relative(RAIZ, caminho).replaceAll("\\", "/");
  const texto = readFileSync(caminho, "utf8");
  try {
    return { caminho: nome, texto: soCodigo(texto, caminho.endsWith(".tsx")), bruto: texto };
  } catch (e) {
    errosDeLeitura.push(`${nome}: nao consegui ler (${e.message})`);
    return { caminho: nome, texto: "" };
  }
});

const violacoes = [...errosDeLeitura];
for (const { caminho, texto } of fontes) {
  // `texto` ja vem sem comentario e sem texto de JSX (soCodigo).
  texto.split(/\r?\n/).forEach((linha, i) => {
    for (const re of [RE_CRUA, RE_LITERAL]) {
      for (const m of linha.matchAll(re)) violacoes.push(`${caminho}:${i + 1}: ${m[0]}`);
    }
  });
}

// Campo de formulario precisa de borda que se veja (WCAG 1.4.11, 3.0): a
// `linha` serve para divisoria, nao para dizer onde o campo comeca.

// A tag inteira a partir do `<`, ate o `>` que a fecha fora de chave e de
// string. E so nela que se procura o className do campo.
function tag(texto, inicio) {
  let chaves = 0;
  let aspas = null;
  for (let i = inicio + 1; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === aspas) aspas = null;
    } else if (c === '"' || c === "'" || c === "`") aspas = c;
    else if (c === "{") chaves++;
    else if (c === "}") chaves--;
    else if (c === ">" && chaves === 0) return texto.slice(inicio, i + 1);
  }
  return texto.slice(inicio);
}

// A definicao de `nome` mais proxima ANTES do campo: arquivos com varios
// componentes repetem `campo` e `estilo`, cada um no seu escopo.
function constante(texto, nome, ate) {
  let achada = null;
  for (const d of texto.matchAll(new RegExp(`const ${nome}\\s*=\\s*("[^"]*"|\`[^\`]*\`)`, "g"))) {
    if (d.index < ate) achada = d[1];
  }
  return achada;
}

for (const fonte of fontes) violacoes.push(...regrasUi(fonte));

const RE_LINHA = /(?<![\w:-])border-linha(?![\w-])/;
for (const { caminho, texto } of fontes) {
  // Os componentes de campo tambem: a borda que o chamador passar soma a deles.
  for (const m of texto.matchAll(/<(input|select|textarea|Entrada|AreaTexto|Escolha)\b/g)) {
    const onde = `${caminho}:${texto.slice(0, m.index).split("\n").length}: <${m[1]}>`;
    const classe = tag(texto, m.index).match(/className=(\{`[^`]*`\}|"[^"]*"|\{[^}]*\})/);
    if (!classe) continue; // campo nativo, sem classe: borda do navegador
    let valor = classe[1];
    // className={estilo} ou `${estilo} w-40`: segue a constante do arquivo.
    // O que nao da para ler (ternario, cn(...), concatenacao) e reprovado:
    // passar calado seria dizer "borda visivel" sem ter olhado.
    const refs = [...valor.matchAll(/\$\{([^}]*)\}|^\{([^}]*)\}$/g)].map((r) => (r[1] ?? r[2]).trim());
    for (const ref of refs) {
      // Dentro de components/ui/, o `className` e o extra de quem chama (e
      // medido la, na chamada do componente) e `largura` e so w-full ou nada.
      if (["className", "largura"].includes(ref) && caminho.startsWith(UI)) continue;
      const def = /^\w+$/.test(ref) ? constante(texto, ref, m.index) : null;
      if (def === null) {
        violacoes.push(`${onde} className com \`${ref}\`, que o checador nao sabe ler (use string ou constante simples)`);
      } else valor += ` ${def}`;
    }
    if (RE_LINHA.test(valor)) violacoes.push(`${onde} com border-linha (use border-linha-campo)`);
  }
}

// ------------------------------------------------------------- 2. os tokens

function blocos(css) {
  const limpo = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const saida = [];
  for (const m of limpo.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const seletores = m[1].split(";").pop().trim().split(",").map((s) => s.trim());
    const decls = {};
    for (const d of m[2].matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) decls[d[1]] = d[2].trim();
    saida.push({ seletores, decls });
  }
  return saida;
}

const todosBlocos = blocos(readFileSync(CSS, "utf8"));
// Um modo e o elemento com data-modo: ele declara o que casa com
// [data-modo] ou [data-modo="x"]; o resto ele herda, JA calculado, do :root.
const MODOS = { claro: null, "war-room": 'war-room' };

function declaracoes(modo) {
  const casa = (s) =>
    modo === null ? s === ":root" : s === "[data-modo]" || s === `[data-modo="${modo}"]`;
  const decls = {};
  for (const b of todosBlocos) if (b.seletores.some(casa)) Object.assign(decls, b.decls);
  return decls;
}

const DECL_RAIZ = declaracoes(null);

function hexParaRgb(hex) {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

// Separa argumentos na virgula de primeiro nivel.
function argumentos(s) {
  const saida = [];
  let nivel = 0;
  let atual = "";
  for (const c of s) {
    if (c === "(") nivel++;
    if (c === ")") nivel--;
    if (c === "," && nivel === 0) {
      saida.push(atual.trim());
      atual = "";
    } else atual += c;
  }
  saida.push(atual.trim());
  return saida;
}

function avaliar(expr, nome, modo) {
  expr = expr.trim();
  if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(expr)) return hexParaRgb(expr);
  let m = expr.match(/^var\(--([\w-]+)\)$/);
  if (m) return resolver(m[1], modo);
  m = expr.match(/^color-mix\(\s*in srgb\s*,([\s\S]*)\)$/);
  if (m) {
    const [a, b] = argumentos(m[1]).map((arg) => {
      const p = arg.match(/^(.*?)\s+(\d+(?:\.\d+)?)%$/);
      return p ? { cor: p[1], pct: Number(p[2]) } : { cor: arg, pct: null };
    });
    const pa = a.pct ?? (b.pct === null ? 50 : 100 - b.pct);
    const ca = avaliar(a.cor, nome, modo);
    const cb = avaliar(b.cor, nome, modo);
    return ca.map((v, i) => (v * pa + cb[i] * (100 - pa)) / 100);
  }
  throw new Error(`--${nome}: nao sei resolver "${expr}" (use hex, var() ou color-mix in srgb)`);
}

function resolver(nome, modo) {
  const decl = modo === null ? DECL_RAIZ : declaracoes(modo);
  if (nome in decl) return avaliar(decl[nome], nome, modo);
  if (modo !== null) return resolver(nome, null);
  throw new Error(`token --${nome} nao existe em app/globals.css`);
}

function luminancia(rgb) {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a, b) {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

// --------------------------------------------------- 3. pares a partir do uso

const TOKENS = new Set(Object.keys(DECL_RAIZ).concat(Object.keys(declaracoes("war-room"))));

// Toda string literal (aspas ou crase) dos fontes: e onde moram as classes.
// Dentro de um template, cada ramo entre aspas (`${x ? "a" : "b"}`) conta
// como string propria, para nao cruzar o texto de um ramo com o fundo do
// outro; o que sobra do template e a parte comum.
function strings(texto) {
  const saida = [];
  for (const m of texto.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`]*)`/g)) {
    if (m[3] === undefined) {
      saida.push(m[1] ?? m[2]);
      continue;
    }
    const ramos = [...m[3].matchAll(/"([^"\n]*)"|'([^'\n]*)'/g)].map((r) => r[1] ?? r[2]);
    saida.push(...ramos, m[3].replace(/"[^"\n]*"|'[^'\n]*'/g, " "));
  }
  return saida;
}

function classe(c) {
  const partes = c.split(":");
  const util = partes.pop();
  const variante = partes.join(":");
  const m = util.match(/^(text|bg)-([\w-]+?)(?:\/(\d+))?$/);
  if (!m || !TOKENS.has(m[2])) return null;
  return { tipo: m[1], token: m[2], alfa: m[3] ? Number(m[3]) : 100, variante };
}

const usados = new Map();
function anotar(par) {
  const chave = `${par.modo}|${par.texto}|${par.fundo}|${par.alfa ?? 100}`;
  const atual = usados.get(chave);
  if (atual) atual.onde.add(par.onde);
  else usados.set(chave, { ...par, onde: new Set([par.onde]) });
}

// O war room (/campanha) pinta com `data-modo="war-room"`: la os tokens sao
// os do escuro, e os pares de uso de la so valem medidos nesse modo. Vale
// para o que mora em components/campanha/ e para quem declara o atributo.
// No escuro nao ha `superficie-2`: texto sem fundo e medido contra
// `fundo` e `superficie`.
const ehWarRoom = (caminho, texto) =>
  caminho.startsWith("components/campanha/") || /data-modo=["']war-room["']/.test(texto);
const FUNDOS_WAR_ROOM = ["fundo", "superficie"];

for (const { caminho, texto } of fontes) {
  const modos = caminho.startsWith(UI) ? ["claro", "war-room"] : [ehWarRoom(caminho, texto) ? "war-room" : "claro"];
  for (const modoDoArquivo of modos) {
  const fundosBase = modoDoArquivo === "war-room" ? FUNDOS_WAR_ROOM : FUNDOS_BASE;
  for (const s of strings(texto)) {
    const classes = s.split(/[^\w:/.\-[\]%]+/).map(classe).filter(Boolean);
    const textos = classes.filter((c) => c.tipo === "text");
    // backdrop: e o veu atras de um <dialog>, nao fundo de texto nenhum.
    const fundos = classes.filter((c) => c.tipo === "bg" && !c.variante.split(":").includes("backdrop"));
    for (const t of textos) {
      const min = SO_NAO_TEXTO.has(t.token) || t.variante.includes("placeholder") ? MIN_NAO_TEXTO : MIN_TEXTO;
      const compat = fundos.filter((f) => f.variante === t.variante || f.variante === "" || t.variante === "");
      const alvos = compat.length ? compat : fundosBase.map((f) => ({ token: f, alfa: 100 }));
      for (const f of alvos) {
        anotar({ modo: modoDoArquivo, texto: t.token, fundo: f.token, alfa: f.alfa, min, onde: caminho, origem: "uso" });
      }
    }
  }
  }
}

// --------------------------------------------------------------- 4. relatorio

const linhasPares = [];
const reprovados = [];
const todos = [...usados.values(), ...PARES_DECLARADOS.map((p) => ({ ...p, onde: new Set([p.origem]) }))];
for (const p of todos) {
  const modo = MODOS[p.modo];
  const corTexto = resolver(p.texto, modo);
  let corFundo = resolver(p.fundo, modo);
  // bg-x/NN: a cor a NN% sobre a superficie em que o elemento esta.
  if ((p.alfa ?? 100) < 100) {
    const base = resolver("superficie", modo);
    corFundo = corFundo.map((v, i) => (v * p.alfa + base[i] * (100 - p.alfa)) / 100);
  }
  const razao = contraste(corTexto, corFundo);
  const ok = razao >= p.min;
  const fundo = (p.alfa ?? 100) < 100 ? `${p.fundo}/${p.alfa}` : p.fundo;
  const linha = { modo: p.modo, par: `${p.texto} / ${fundo}`, razao, min: p.min, ok, onde: [...p.onde] };
  linhasPares.push(linha);
  if (!ok) reprovados.push(linha);
}

linhasPares.sort((a, b) => a.modo.localeCompare(b.modo) || a.razao - b.razao);

console.log(`checar-ui: ${fontes.length} arquivos, ${linhasPares.length} pares\n`);
if (violacoes.length) {
  console.log(`Cor crua, borda de campo fraca, texto pequeno ou controle cru (${violacoes.length}):`);
  for (const v of violacoes) console.log(`  ${v}`);
  console.log("");
}

const larg = Math.max(...linhasPares.map((l) => l.par.length));
console.log(`${"modo".padEnd(9)} ${"texto / fundo".padEnd(larg)}  razao   min  `);
for (const l of linhasPares) {
  const onde = VERBOSO ? `  ${l.onde.join(", ")}` : "";
  console.log(
    `${l.modo.padEnd(9)} ${l.par.padEnd(larg)}  ${l.razao.toFixed(2).padStart(5)}  ${l.min.toFixed(1)}  ${l.ok ? "ok" : "REPROVADO"}${onde}`,
  );
}

if (violacoes.length || reprovados.length) {
  console.log(`\nfalhou: ${violacoes.length} uso(s) proibido(s), ${reprovados.length} par(es) abaixo do minimo`);
  process.exit(1);
}
console.log("\nok: nenhuma cor crua, campos com borda visivel, todos os pares no minimo, nada abaixo de 13px, nenhum controle cru, nenhum botao de icone sem nome");
