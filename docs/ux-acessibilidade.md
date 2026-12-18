# Falange - checklist de acessibilidade (U6)

Passada da etapa U6 de `docs/ux.md`, feita em 18/12/2026 no build da #13,
contra o sandbox (`http://127.0.0.1:3013`, projeto `sandbox`). O que e
medido aqui foi medido por roteiro (Playwright), e diz como; o que pede uma
pessoa com leitor de tela de verdade esta marcado **a fazer**.

## Resumo

| Item | Como foi conferido | Resultado |
|---|---|---|
| Ordem do Tab no board | Tab a partir do topo, cada parada com a posicao na tela | igual a ordem de leitura, 37 paradas |
| Ordem do Tab no painel de detalhe | Tab a partir do menu do painel ate sair dele | igual a ordem de leitura, 14 paradas |
| Foco visivel | outline de 2px (`:focus-visible`, `--anel`) medido em cada parada | presente nas 51 paradas |
| Botao so de icone com nome | regra do `npm run checar-ui` (com autoteste) | nenhum sem `aria-label`/`rotulo` |
| Contraste | `npm run checar-ui` (pares de cor nos dois modos) | todos no minimo |
| Leitor de tela no board e no painel | arvore de acessibilidade (marcos, titulos, nomes) | coerente; **a fazer**: passada com NVDA |
| Celular (390px) | largura da pagina em 12 telas | nenhuma rola para o lado |

## Ordem do Tab

Regra: a ordem de leitura. A barra lateral, o topo da pagina e o conteudo,
de cima para baixo; no board, coluna por coluna, da esquerda para a direita;
o painel de detalhe, que fica a direita, depois do board. Uma parada so pode
"subir" na tela se for para uma coluna a direita (o comeco da proxima
coluna, ou o painel). O roteiro marca como salto qualquer outra subida.

### Board (Tab a partir do topo da pagina)

37 paradas. Saltos para tras na ordem de leitura: nenhum. Paradas sem anel de foco visivel: 0.

| # | Regiao | Papel | Nome | Posicao (x,y) | Anel de foco |
|---|---|---|---|---|---|
| 1 | barra | escolha | Projeto | 12,60 | sim |
| 2 | barra | botao | novo projeto | 12,102 | sim |
| 3 | barra | link | Board | 12,152 | sim |
| 4 | barra | link | War room | 12,192 | sim |
| 5 | barra | link | Evolucao | 12,232 | sim |
| 6 | barra | link | IA e aprendizado | 12,272 | sim |
| 7 | barra | link | Time | 12,312 | sim |
| 8 | barra | link | Ajuda | 12,766 | sim |
| 9 | barra | botao | SL sem login | 12,808 | sim |
| 10 | barra | botao | Recolher barra lateral | 181,850 | sim |
| 11 | topo | botao | Buscar task ou comando Ctrl K | 819,12 | sim |
| 12 | topo | botao | Notas 3 abertas | 1151,12 | sim |
| 13 | topo | botao | Nova task | 1287,12 | sim |
| 14 | main | link | #7 Fixture: segura uma aberta e uma concluida | 429,107 | sim |
| 15 | main | botao | ver outras 2 opcoes | 1251,98 | sim |
| 16 | main | botao | Todas | 256,165 | sim |
| 17 | main | botao | Bloqueadas | 331,165 | sim |
| 18 | main | escolha | Filtrar por bloco | 459,163 | sim |
| 19 | main | escolha | Filtrar por prioridade | 638,163 | sim |
| 20 | main | campo | Filtrar por responsavel | 846,163 | sim |
| 21 | main | botao | Recarregar | 1309,217 | sim |
| 22 | main | link | #2 Fixture: espera a dependencia Depende de #1 prioridade me | 264,305 | sim |
| 23 | main | link | #3 Fixture: marco escolhido pela tela Depende de #7 priorida | 264,435 | sim |
| 24 | main | link | #5 Fixture: nasce na entrega pela tela prioridade media esti | 264,565 | sim |
| 25 | main | link | #6 Fixture: nasce na entrega pela tela (2) prioridade media  | 264,661 | sim |
| 26 | main | link | #7 Fixture: segura uma aberta e uma concluida prioridade med | 264,757 | sim |
| 27 | main | link | #1 Fixture: dependencia que sera concluida prioridade media  | 656,305 | sim |
| 28 | main | link | #4 Fixture: conquista com a pagina aberta Depende de #7 prio | 656,401 | sim |
| 29 | main | link | #13 Fechar acessibilidade e celular e preparar o teste de us | 656,531 | sim |
| 30 | main | link | #8 Criar os componentes base de components/ui e aplicar em t | 1048,305 | sim |
| 31 | main | link | #9 Criar a barra lateral, a paleta de comandos e os atalhos  | 1048,433 | sim |
| 32 | main | link | #10 Enxugar o card e abrir a task num painel de detalhe a di | 1048,561 | sim |
| 33 | main | link | #11 Mostrar primeiros passos em projeto vazio e criar a pagi | 1048,689 | sim |
| 34 | main | link | #12 Aplicar as regras de base em Evolucao, Time e Conectar s | 1048,817 | sim |
| 35 | main | link | #14 Trocar recomendadas e filtros do board por faixa sugerid | 1048,945 | sim |
| 36 | main | link | #15 Completar a pagina de ajuda com glossario e dicas na tel | 1048,1073 | sim |
| 37 | main | link | #16 Reorganizar IA e aprendizado, Login e os controles do wa | 1048,1201 | sim |

### Painel de detalhe da task #7 (a partir do menu do painel)

14 paradas. Saltos para tras na ordem de leitura: nenhum. Paradas sem anel de foco visivel: 0.

| # | Regiao | Papel | Nome | Posicao (x,y) | Anel de foco |
|---|---|---|---|---|---|
| 1 | painel | botao | Mais acoes da task #7 | 1311,108 | sim |
| 2 | painel | botao | Fechar detalhe | 1357,108 | sim |
| 3 | painel | radio | Aberta | 1000,241 | sim |
| 4 | painel | botao | ninguem , editar responsavel | 1109,294 | sim |
| 5 | painel | botao | media , editar prioridade | 1109,336 | sim |
| 6 | painel | botao | PP - ate 0,5 dias (sem amostra neste projeto ainda) , editar | 1109,378 | sim |
| 7 | painel | botao | infra , editar bloco | 1109,422 | sim |
| 8 | painel | botao | sem marco , editar marco | 1109,464 | sim |
| 9 | painel | botao | O que e criterio de aceite? | 1220,602 | sim |
| 10 | painel | link | #3 Fixture: marco escolhido pela tela | 1054,736 | sim |
| 11 | painel | link | #4 Fixture: conquista com a pagina aberta | 1086,736 | sim |
| 12 | painel | botao | + Depende de... | 985,760 | sim |
| 13 | painel | tab | Notas (0) | 997,814 | sim |
| 14 | painel | tabpanel | Nenhuma nota aberta nesta task. Notas novas nascem em Notas, | 997,852 | sim |

Observacoes:

- O status no painel e um grupo de radio: uma parada so, e as setas andam
  entre Aberta, Em andamento e Concluida (escolher pede Enter, Espaco ou
  clique). Por isso aparece uma linha so, "Aberta".
- **Sugestao (nao feita):** sao 10 paradas na barra lateral antes do
  conteudo. Um link "Pular para o conteudo", visivel so no foco, encurtaria
  o caminho de quem navega so pelo teclado.

## Foco visivel

A regra global de `app/globals.css` desenha um contorno de 2px na cor
`--anel` em todo controle com `:focus-visible`, fora de `@layer` para nenhum
utilitario apagar. Elementos com `tabindex="-1"` (o titulo do painel, que
recebe o foco ao abrir) ficam de fora: nao sao controle. Nas 51 paradas
acima, o contorno estava presente.

## Botao so de icone

`npm run checar-ui` reprova `<Botao>` ou `<button>` sem texto e sem
`aria-label`, e `<BotaoIcone>` sem `rotulo`. A regra tem casos no autoteste
(roda antes de cada checagem) e, no codigo de hoje, nao acha nenhum.

## Leitor de tela

Conferido pela arvore de acessibilidade do navegador (`ariaSnapshot` do
Playwright), nao por um leitor de tela:

- marcos: `complementary "Barra lateral"` com `navigation "Principal"`,
  `banner` com o titulo da pagina (h1), `main`, e o painel de detalhe como
  `complementary` com o nome da task;
- titulos: h1 da pagina, h2 "Tasks (N)", h3 por coluna ("Aberta (5)") e por
  card; no painel, h2 com o titulo da task e h3 por secao (Criterios de
  aceite, Dependencias);
- cada card e um link com o nome da task ("#2 Fixture: espera a
  dependencia"); a faixa "Depende de #x" e os metadados vem como descricao;
- no painel, os campos editaveis sao botoes com o valor e "editar <campo>"
  ("media, editar prioridade").

Corrigido nesta passada: o numero colado no titulo ("#2Fixture", "Tasks(16)",
"Aberta(5)"), porque o espaco era margem de CSS, que o leitor nao le.

**A fazer:** uma passada com NVDA (ou o leitor de quem for testar) no board
e no painel de detalhe, ouvindo a ordem e os nomes de verdade.

## Celular (390px)

| Tela a 390px | Largura da pagina | Largura da tela | Rola para o lado? |
|---|---|---|---|
| board | 390 | 390 | nao |
| war room | 390 | 390 | nao |
| evolucao | 390 | 390 | nao |
| IA e aprendizado | 390 | 390 | nao |
| time | 390 | 390 | nao |
| ajuda | 390 | 390 | nao |
| painel de detalhe | 390 | 390 | nao |
| board vazio (primeiros passos) | 390 | 390 | nao |
| menu aberto | 390 | 390 | nao |
| gaveta Nova task | 390 | 390 | nao |
| paleta Ctrl K | 390 | 390 | nao |
| login | 390 | 390 | nao |

As capturas de 390px de cada rota estao em `docs/capturas/u13-depois/`
(`npm run capturas`).
