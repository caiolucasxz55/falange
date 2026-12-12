# Acoes da tela, por papel

O que a tela deixa cada papel fazer, e onde. A reforma visual
(`docs/visual.md`, Etapa 2) tira os paineis da barra lateral e espalha por
rota; esta lista e o inventario de antes, com o lugar de cada acao depois.
Nenhuma pode sumir. Quem recusa de fato e a API (`dominio/papeis.py`): a tela
so esconde o que daria 403.

Papeis: **A** admin, **L** lead, **D** dev, **R** leitor. "D (sua)" = so o
que a propria pessoa criou.

## Cabecalho (toda rota)

| Acao | Papeis | Antes | Depois |
|---|---|---|---|
| Trocar de projeto (seletor) | A | cabecalho | cabecalho |
| Criar projeto ("novo projeto") | A | cabecalho | cabecalho |
| Trocar senha | A L D R | cabecalho | cabecalho |
| Sair | A L D R | cabecalho | cabecalho |
| Entrar com uma conta (modo sem login) | sem login | cabecalho | cabecalho; o login ganhou "voltar sem entrar" |
| Ir para Board, War room, Evolucao, Aprendizado, Time | A L D R | (nao existia) | navegacao do cabecalho |

## Board (`/`)

| Acao | Papeis | Antes | Depois |
|---|---|---|---|
| Criar task (titulo, descricao, estimativa, bloco) | A L D | barra lateral | botao "Nova task" do cabecalho, gaveta, toda rota (#125) |
| ... definir prioridade ao criar | A L | idem | idem |
| ... atribuir responsavel ao criar | A L; D so a si | idem | idem |
| Ver notas abertas / resolvidas | A L D R | barra lateral | botao "Notas" (com contador de abertas) do cabecalho, gaveta, toda rota (#125) |
| Registrar nota | A L D | idem | idem |
| Resolver / reabrir nota, editar nota | A L D | idem | idem |
| Apagar nota | A L; D (sua) | idem | idem |
| Ver proximas recomendadas e alertas | A L D R | coluna principal | `/` |
| "a IA pergunta antes de decidir": mudar | A (os outros leem o estado escrito) | coluna principal, checkbox para todos | `/`, checkbox so para A |
| Filtrar por bloco, prioridade, responsavel | A L D R | coluna principal | `/` |
| Recarregar o board | A L D R | coluna principal | `/` |
| Card: ver notas da task | A L D R | board | `/` |
| Card: mover para a coluna ao lado | A L D | board | `/` |
| Card: editar (titulo, descricao, estimativa, bloco) | A L D | board | `/` |
| Card: mudar prioridade / responsavel na edicao | A L (D a si) | board | `/` |
| Card: "Depende de..." e soltar dependencia | A L D | board | `/` |
| Card: apagar | A L; D (sua) | board | `/` |

## Evolucao (`/evolucao`)

| Acao | Papeis | Antes | Depois |
|---|---|---|---|
| Ver concluidas por semana, ciclo e previsao dos marcos | A L D R | coluna principal | `/evolucao` |
| Ver a lista de marcos | A L D R | barra lateral | `/evolucao` |
| Criar marco, fechar / reabrir, apagar | A L | barra lateral | `/evolucao` |

## Aprendizado (`/aprendizado`)

| Acao | Papeis | Antes | Depois |
|---|---|---|---|
| Ver calibracao, correcoes, candidatos e preferencias | A L D R | barra lateral | `/aprendizado` |
| Ativar preferencia candidata | A L | barra lateral | `/aprendizado` |
| Descartar candidata / desativar preferencia | A L D | barra lateral | `/aprendizado` |
| Ver autonomia da IA | A L D R | barra lateral | `/aprendizado` |
| Promover autonomia | A L | barra lateral | `/aprendizado` |
| Rebaixar autonomia | A L D | barra lateral | `/aprendizado` |

## Time (`/time`)

| Acao | Papeis | Antes | Depois |
|---|---|---|---|
| Listar pessoas, mudar papel, desativar / ativar, cortar sessoes | A | barra lateral, fechado | `/time`, aberto |
| Criar conta | A | idem | idem |
| Gerar token de conexao, copiar token e config, revogar | A L D R | barra lateral | `/time` |

## Login

| Acao | Papeis | Antes | Depois |
|---|---|---|---|
| Entrar | todos | tela de login | tela de login |
| Copiar / usar conta de acesso (`NEXT_PUBLIC_CONTAS_ACESSO`) | todos | tela de login | tela de login |

## Como foi conferido

Um roteiro em Playwright entrou com cada papel e listou os botoes e campos
visiveis: antes, so em `/`; depois, nas cinco rotas. Para nenhum dos quatro
papeis sumiu botao ou campo. A unica troca foi o rotulo "Time abrir" do
admin, que virou "Time fechar" porque o painel agora abre aberto; os
controles que ficavam escondidos atras dele passaram a aparecer.
