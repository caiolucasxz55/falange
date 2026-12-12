# Falange - identidade visual e war room

Especificacao da reforma visual e do modo war room. Os outros temas ficam
para depois, em `docs/temas.md`.

Principio: a tela e coadjuvante, mas e a parte que o time ve todo dia. Ela
tem de ser bonita SEM esconder informacao. Cor nunca e o unico portador de
significado: todo estado tem rotulo ou icone tambem.

## Paleta principal: "Brasa"

| Token | Hex | Proporcao no motivo |
|---|---|---|
| `brasa-1` | `#e35252` | 41% |
| `brasa-2` | `#ec5f4a` | 26% |
| `brasa-3` | `#fb7b52` | 18% |
| `brasa-4` | `#fca042` | 15% |

### Contraste medido (WCAG; AA pede 4.5 em texto normal e 3.0 em texto grande)

| Cor | Texto branco | Texto `tinta` (#1c1412) | Sobre fundo escuro (#1a1110) |
|---|---|---|---|
| brasa-1 | 3.75 | 4.83 | 4.94 |
| brasa-2 | 3.33 | 5.44 | 5.57 |
| brasa-3 | 2.61 | 6.96 | 7.12 |
| brasa-4 | 2.05 | 8.85 | 9.05 |

Consequencias, todas obrigatorias:
- No tema claro, NENHUMA cor da paleta leva texto branco em tamanho
  normal. Fundo da paleta leva texto `tinta`.
- Texto colorido sobre fundo claro (link, destaque) usa `marca-forte`
  `#b83a3a` (5.47 no fundo), derivada da paleta, nunca brasa-1..4.
- No fundo escuro (war room), as quatro passam como texto. Por isso o
  war room e escuro.

### Neutros quentes (tema claro)

| Token | Hex | Uso |
|---|---|---|
| `fundo` | `#fffaf5` | pagina |
| `superficie` | `#ffffff` | cards e paineis |
| `superficie-2` | `#fdf3ec` | areas secundarias, hover |
| `linha` | `#f0e2d8` | bordas |
| `tinta` | `#1c1412` | texto principal (17.5) |
| `tinta-suave` | `#6b5a52` | texto secundario (6.3) |
| `tinta-fraca` | `#8c7a70` | so placeholder e desabilitado (3.9: nunca em texto de leitura) |
| `linha-campo` | = `tinta-fraca` | borda de controle: input, select, textarea e a caixa de criterio do card (4.09; a WCAG 1.4.11 pede 3.0, e `linha` da 1.2) |

### Semantica

- `marca` = brasa-2 (acao primaria, com texto `tinta`); `marca-hover` =
  brasa-1; `marca-forte` = `#b83a3a`.
- Prioridade: alta = brasa-1, media = brasa-3, baixa = brasa-4. "Mais
  quente, mais urgente". Aparece como barra lateral do card, SEMPRE com o
  rotulo escrito.
- Bloqueada = `pedra`: cinza quente com textura listrada e icone de
  cadeado. NAO e vermelho: com uma paleta vermelha, bloqueio vermelho se
  confunde com prioridade alta. Pedra tambem e a "fortaleza" do war room.
- Erro (formulario, API) = `perigo` `#9e2f2f` sobre `#fdecea` (6.33; 6.98
  sobre o `fundo`), com icone.
- Sucesso, concluida, evidencia = `sucesso` `#256b5c` (6.1). E a unica cor
  fria do sistema, de proposito: ela so aparece quando algo deu certo.
- Aviso (parada, inversao, marco em risco) = fundo brasa-4 com texto
  `tinta`.

### Motivo da marca
A faixa de quatro bandas da paleta, nas proporcoes 41/26/18/15, e o
elemento de assinatura: 4px no topo do cabecalho, no favicon
(`app/icon.svg`) e na tela de login. Nenhum outro uso decorativo.

---------------------------------------------------------------------------
## Etapa 1 - fundacao: tokens, sem mudar layout

- Tokens como variaveis CSS em `:root` e expostos ao Tailwind v4 via
  `@theme` em `app/globals.css` (`bg-superficie`, `text-tinta`,
  `border-linha`, `bg-marca`...). Componente nunca usa hex nem cor crua do
  Tailwind.
- Os modos e os temas futuros sobrescrevem as MESMAS variaveis num
  seletor (`[data-modo="war-room"]` agora, `[data-tema="..."]` em
  `docs/temas.md`). Nada de `dark:` espalhado pelos componentes.
- Migrar os ~460 usos de cor crua (`gray-*`, `red-*`, `amber-*`, `sky-*`,
  `green-*`, `white`) para os tokens semanticos. A mudanca e mecanica: nao
  mexer em layout nesta etapa.
- `scripts/checar-cores.mjs` (Node puro, sem dependencia) e
  `npm run checar-cores`:
  1. falha se algum `.tsx` usa cor crua do Tailwind ou hex;
  2. calcula o contraste WCAG dos pares declarados (texto x fundo de cada
     modo) e falha abaixo do minimo.
- Faixa da marca no cabecalho, `app/icon.svg` e `metadata` com o titulo
  "Falange" (hoje ainda diz "tela de teste").
- Foco visivel em todo elemento interativo: anel de 2px em `marca-forte`
  com deslocamento.
- Criterio de aceite: `checar-cores`, `lint` e `build` passando; nenhuma
  funcionalidade muda.

---------------------------------------------------------------------------
## Etapa 2 - layout e navegacao

Hoje sao 7 paineis empilhados numa barra lateral. A reforma separa por
assunto, sem remover nenhuma funcao.

- Rotas (leia `node_modules/next/dist/docs/` antes, como manda o
  `frontend/AGENTS.md`):
  - `/` board;
  - `/evolucao` evolucao + marcos;
  - `/campanha` war room (Etapa 4);
  - `/aprendizado` aprendizado + autonomia;
  - `/time` usuarios + conectar IA.
- Cabecalho: seletor de projeto, navegacao, alternador "Board / War room",
  usuario. Notas viram uma gaveta lateral acessivel de qualquer rota, com
  contador de abertas. "Nova task" vira botao que abre a gaveta do
  formulario.
- Card da task:
  - barra lateral de prioridade com rotulo;
  - chips de bloco, estimativa e responsavel;
  - progresso de criterios ("2/3");
  - selo de evidencia em `sucesso`;
  - bloqueada em `pedra`, com "travada por #x";
  - "concluida sem evidencia" visivel.
- `components/icones.tsx`: um punhado de icones em SVG inline (cadeado,
  check, alerta, relogio, fogo, escudo). Sem biblioteca.
- Estados vazios com uma frase util, esqueleto no carregamento, erro com
  acao ("tentar de novo").
- Celular: as colunas do board rolam na horizontal e as gavetas ocupam a
  tela.
- Criterio de aceite: o relatorio traz a lista de TODAS as acoes que a
  tela tinha antes, e onde cada uma esta agora. Nenhuma sumiu.

---------------------------------------------------------------------------
## Etapa 3 - war room: o calculo (backend)

O war room e o modo coletivo de ver a campanha. O objetivo do Falange
continua valendo: sintonia, nao quantidade. Por isso:
- **Sem ranking individual, sem pontos por pessoa.** Quem conquista e o
  time.
- **Sem prova, sem conquista plena.** Task concluida sem evidencia aparece
  como "conquistada sem prova" e e contada a parte.
- **Territorio e trabalho, nao contagem.** Quebrar uma task em cinco nao
  aumenta o mapa.
- **Reabrir devolve o territorio.**

### `dominio/campanha.py` (puro)
- Entrada: as tasks da campanha (as do marco escolhido; sem marco, as do
  projeto) e as medianas da calibracao.
- Regioes = os 4 blocos. Cada task vira N hexagonos: `N = round(mediana da
  classe / mediana de PP)`, de 1 a 8. Sem amostra, a proporcao nominal
  PP 1, P 2, M 4, G 8.
- Estado de cada hexagono: `livre`, `em_combate` (em_andamento),
  `fortaleza` (bloqueada), `conquistado` (concluida com evidencia em todos
  os criterios) ou `sem_prova` (concluida sem isso).
- Posicao: coordenadas axiais deterministicas. Cada regiao cresce em
  espiral a partir do seu centro, na ordem do id da task. A posicao NUNCA
  depende do estado: mudar o status muda a cor, nao move o hexagono.
- Por regiao: `% conquistado` (trabalho conquistado / trabalho total),
  `% sem prova`, frentes paradas (em_combate ha mais de `DIAS_PARADA`) e
  as fortalezas que mais travam (o `travando` do grafo).
- `GET /campanha?marco_id=`. Nenhuma tabela nova.

### Testes
`tests/test_campanha.py`:
- posicao estavel quando o status muda;
- quebrar uma G em quatro P deixa o % igual dentro de uma tolerancia;
- reabrir devolve o territorio;
- sem_prova nao entra no % conquistado;
- regiao vazia;
- fallback nominal sem calibracao.

---------------------------------------------------------------------------
## Etapa 4 - war room: a tela

- `/campanha` com `data-modo="war-room"`. Os tokens do modo escuro:
  - `fundo` `#1a1110`, `superficie` `#2a1c1a`, `linha` `#3d2a26`;
  - `tinta` `#f5e9e2`, `tinta-suave` `#b8a59b`;
  - `sucesso` `#4fb3a0`;
  - paleta igual (todas passam no escuro).
- Cada regiao tem uma cor da paleta: frontend brasa-4, backend brasa-3,
  infra brasa-2, seguranca brasa-1. Os nomes das regioes ficam em Geist Mono,
  caixa alta.
- Hexagonos em SVG (mesma tecnica sem biblioteca da aba Evolucao):
  - `livre`: contorno da cor da regiao a 20%;
  - `em_combate`: borda da cor da regiao, pulsando devagar;
  - `fortaleza`: pedra listrada com cadeado;
  - `conquistado`: preenchido com a cor da regiao;
  - `sem_prova`: preenchido com hachura por cima.
- Clique no hexagono abre o resumo da task (titulo, criterios, link para o
  card).
- Painel lateral: barra por regiao, previsao do marco (fase G1), frentes
  paradas e fortalezas que mais travam.
- Conquista desde a ultima visita (ultimo evento visto guardado no
  navegador ate existir a tabela `visto` da V3, Fase 7):
  - os hexagonos novos "acendem" em sequencia (escala + brilho, 600ms,
    escalonados);
  - um aviso por conquista ("BACKEND: setor conquistado - #42 ...");
  - regiao que chega a 100% ganha a faixa "Regiao conquistada".
- `prefers-reduced-motion`: sem animacao, so destaque estatico.
- Polling de 15s pausado com a aba oculta, no padrao do board.
- MCP: resource `falange://campanha` e o prompt `boletim`, onde o Claude
  narra a situacao em tom de boletim de guerra, a partir dos dados de
  `/campanha` e sem inventar numero. Se os prompts MCP (V3, Fase 2) ainda
  nao existirem, entra como tool de leitura `situacao_da_campanha`.

---------------------------------------------------------------------------
## Fora deste documento

Outros temas e paletas, modo good vibes, tema escuro do board, sons:
`docs/temas.md`.
