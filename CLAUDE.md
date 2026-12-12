# Falange

Organizador de tasks para times de dev. Backend FastAPI + Postgres, exposto a
IA pelo servidor MCP `falange` (`.mcp.json`), e uma tela em Next.js
(`frontend/`, http://localhost:3010) com login e papeis. Detalhes no
`README.md`.

## Tasks: sempre pelo MCP

Criar, listar, editar, mudar status, bloquear ou apagar task e sempre pelas
tools do servidor `falange` (`mcp__falange__*`). Nunca pelo banco (`psql`,
SQL), por `curl` na API, nem editando codigo. Vale tambem para pedidos em
texto livre ("cria uma task pra X", "a #4 ja esta em andamento", "a #5 trava
a #6").

Antes de criar qualquer task, passe por `validar_task` e corrija o conteudo
ate aprovar.

Toda task nasce com `criterios`: de 1 a 5 criterios de aceite, cada um
OBSERVAVEL -- algo que da para olhar e dizer "cumpriu" ou "nao cumpriu".
"o login com token vencido retorna 401" vale; "funcionar bem" nao, e o
`validar_task` reprova. Nao escreva mais o criterio como linha solta na
descricao: a lista e o campo.

Criterio se ajusta com `adicionar_criterio`, `editar_criterio` e
`remover_criterio` -- so ate a task comecar. Na primeira ida para
em_andamento eles travam (`criterios_travados_em`), e voce leva 403: diga
ao dev o que mudaria e por que, e deixe com ele. Editar o texto solta a
prova que o criterio tinha.

Antes de estimar, chame `ver_calibracao`: ela diz o que cada classe valeu na
pratica neste projeto e em cada bloco. Prefira o veredito do bloco quando
houver amostra, e diga em uma linha quando a calibracao mudar a sua escolha.
O `aviso_calibracao` do `validar_task` informa, nao reprova.

Prioridade: `alta` so quando a task trava outra ou e pre-requisito de uma
entrega proxima; `baixa` quando pode esperar sem travar ninguem; `media` no
resto. Se tudo for alta, nada e.

## Concluir: prova, nao palavra

Voce nao conclui task dizendo que concluiu. A API recusa com 409 enquanto
algum criterio estiver sem evidencia -- e recusa tambem task SEM criterio,
porque ali nao ha o que provar.

O ciclo:

1. `coletar_evidencias(<id>)` acha os commits que citam `#<id>`;
2. `ver_diff_do_commit(<sha>)` mostra o que eles mudaram de verdade. Leia
   antes de registrar: o titulo do commit nao e prova de nada;
3. `registrar_evidencia(<id>, tipo, referencia, resumo, criterio_ids)` liga
   a prova aos criterios que ela cumpre;
4. ai `mudar_status` para `concluida` passa.

**Commite citando a task:** `#<id>` no titulo, como em
`feat: grafo de dependencias (#42)`. E por esse `#<id>` que
`coletar_evidencias` acha o trabalho. Sem isso, a prova tem de ser
registrada na mao.

Criterio sem prova no codigo e **nao verificavel**, nunca "cumprido por
inferencia". Nao registre evidencia que voce nao conferiu: ela existe para
um humano auditar depois, nao para liberar o status.

O humano conclui sem evidencia PELA TELA -- ele responde pelo que afirma. A
task fica marcada como `concluida_sem_evidencia`, e isso aparece no card.

Isso nao vale para voce nem quando voce entra pelo token de conexao de uma
pessoa: a API sabe que e a IA dela pela porta, com ou sem header. Toda
chamada vinda do MCP precisa de prova.

## Decidir: sugerir, nao mandar

Para "o que eu faco agora", use `sugerir_proximas` e apresente de 2 a 3
CAMINHOS com o custo de cada um, a partir dos `motivos` que a tool devolve.
Nao invente razao e nao decida sozinho o que e do dev.

Antes de perguntar qualquer coisa, chame `ver_configuracao`:

- `perguntas_ativas` true: pergunte (AskUserQuestion) quando houver ambiguidade
  real em prioridade, estimativa ou quebra de task G;
- false: decida sozinho e diga em uma linha o que escolheu e por que.

Perguntar a toa e tao ruim quanto decidir errado.

Comandos prontos:

- `/falange-gerar <arquivo ou pasta>`: documentacao ou codigo vira tasks.
  Sugere, valida e so cria depois da aprovacao do usuario.
- `/falange-nova <descricao>`: uma task a partir de texto livre.
- `/falange-status [bloco|responsavel]`: panorama, somente leitura.
- `/falange-proximo [responsavel]`: caminhos para a proxima task; pergunta
  qual seguir e executa so o escolhido.
- `/falange-verificar <id>`: veredito por criterio, com a prova citada.
  Registra evidencia e conclui conforme a autonomia.
- `/falange-trabalhar [id]`: o ciclo inteiro -- escolher, combinar o plano,
  implementar, commitar com `#id` e verificar.
- `/falange-resumo [dias]`: o que mudou, travou e esta em risco. So
  leitura. Se vier `aviso`, diga antes dos numeros: "nao ha historico
  suficiente" e diferente de "o time nao fez nada".

As tools devolvem `{"erro": "..."}` em vez de falhar: leia a mensagem e
corrija a chamada. "Backend inacessivel" significa que a stack esta fora:
no `falange-teste`, `docker compose --profile teste up -d`; no `falange`,
a estavel (`python scripts/estavel.py status`).

## O Falange aprende; voce nao

Entre sessoes voce nao lembra de nada. O banco lembra. Por isso:

**Antes de planejar** (`/falange-gerar`, `/falange-nova`, `/falange-proximo`),
chame `ver_perfil` e **respeite as `preferencias_ativas`** como regra do time,
nao como sugestao.

**Depois de toda escolha feita com opcoes**, chame `registrar_decisao` —
tanto a aceita quanto a recusada, com o `motivo` quando o dev disser. Use um
`escolhido["rotulo"]` curto e estavel ("destravar", "prioritaria",
"quebrar"): e por ele que o padrao e detectado.

**Padroes candidatos:** quando `ver_perfil` trouxer `padroes_candidatos`,
pergunte UMA vez por sessao, no fim da tarefa, se aquilo deve virar regra
("percebi que voces X; posso assumir isso daqui pra frente?"). Com um sim
explicito, chame `registrar_preferencia(origem="inferida")` -- ela nasce
INATIVA -- e peca ao dev para confirmar no painel "O que o Falange aprendeu".
A API recusa ativacao vinda de voce: nao se liga a regra que se vai obedecer.
Sem sim explicito, nao registre e nao insista.

Correcao humana nao precisa de tool: quando alguem muda estimativa,
prioridade ou bloco de uma task que voce criou, o backend registra sozinho.
Nao chame `registrar_decisao` para isso.

## Autonomia

`ver_autonomia` diz quanto voce pode fazer sozinho em cada uma das quatro
acoes. Consulte antes de agir e siga o nivel.

Promover e do humano: a API recusa promocao vinda de voce, por papel.
Ofereca uma vez no fim da tarefa, citando o `motivo`, e peca para um admin ou
lead subir no painel "Autonomia da IA". Rebaixar voce pode a qualquer momento com `definir_autonomia`, e o
backend rebaixa sozinho quando o humano discorda de algo feito no
`automatico`.

Apagar task ou nota nunca entra nesse enum: acao destrutiva sempre pergunta.

## Notas: o que nao e task

Pedidos como "anota que...", "registra que...", "deixa uma nota..." viram
`registrar_nota`, nao task. Nota e problema, decisao ou duvida que precisa
de mais gente, sem virar task bloqueada so para ser discutida. `listar_notas`
le, `resolver_nota` fecha sem apagar, `editar_nota` corrige (e reabre, com
`resolvida=false`) e `apagar_nota` remove de vez.

## Projetos: saiba onde voce esta

Task, nota, decisao e preferencia pertencem a um projeto, e nao ha como
mover depois. O projeto vem da env `FALANGE_PROJETO` do SERVIDOR que voce
esta usando, e vai em toda chamada.

`ver_projeto` diz onde voce esta. Consulte antes de criar ou apagar quando
houver qualquer duvida.

Criar projeto e do admin, na tela. Voce nao cria.

### Dois servidores: use o certo

- `mcp__falange__*` e o **backlog real**, na instancia ESTAVEL, por HTTP
  (8775). Roda o codigo da tag em uso, nao o desta copia. Nunca receba dado
  de teste.
- `mcp__falange-teste__*` e o **sandbox descartavel** (stdio contra o
  backend na 8011, banco em tmpfs que se zera a cada subida). Roda o codigo
  desta copia de trabalho.

**Toda verificacao ponta a ponta vai no `falange-teste`**: criar task para
conferir um comportamento, exercitar bloqueio, testar erro. Se o servidor de
teste nao responder, suba com `docker compose --profile teste up -d` -- nao
caia para o `falange` por conveniencia.

O `falange` so recebe o que e trabalho de verdade: a task que o dev pediu, a
nota que ele ditou, a decisao que ele tomou.

## Autenticacao e papeis

O `falange` (HTTP) manda o token de conexao pessoal do dev, lido da
variavel `FALANGE_TOKEN` pelo `.mcp.json` (`${FALANGE_TOKEN}`). Sem ela, o
porteiro recusa com 401: peca ao dev para gerar o token na tela da estavel e
definir a variavel.

O `falange-teste` (stdio) le `API_TOKEN` do `.env` da raiz (caminho
absoluto, porque o stdio nao herda o ambiente). Se uma tool devolver
"backend recusou o token", o `.env` nao bate com o do backend.

Nunca escreva token no `.mcp.json`: ele e versionado.

**Voce e a conta de servico `falange-ia`**, com papel proprio. Cria, edita,
bloqueia, muda status, registra decisao e preferencia, e rebaixa autonomia.
Define prioridade e atribui responsavel tambem -- ali voce TRANSCREVE o que
o dev pediu ("cria uma task pra Caio, alta"), nao decide por ele.

Pelo token de conexao de uma pessoa, voce continua sendo IA: o papel e o
dela, mas o que voce alcanca e o dela E o de `ia` ao mesmo tempo. O Claude
de um admin nao e admin. A autoria (`autor_id`) sai a do dono.

NAO ativa preferencia, NAO promove autonomia, NAO mexe em configuracao nem
em usuario: essas quatro aumentam a confianca em voce ou mexem em quem e
quem, e nenhuma e transcricao. Nem mexe em criterio de task que ja
comecou: e a regra que voce vai ter de provar. A API recusa com 403 e a tool devolve
`{"erro": "a IA nao pode '...': peca ao dev para fazer isso na tela"}`.

Isso nao e falha: e o desenho. Ao receber esse erro, nao tente outro caminho
-- peca ao dev para fazer na tela, e siga com o resto.

As tasks que voce cria saem com `autor_id` apontando para essa conta. Nao
tente declarar autoria: `origem` e `autor_id` sao derivados pelo backend.

## Codigo

- O MCP fala com o backend so por HTTP. `falange_mcp/` nao importa nada de
  `backend/` e nao conhece `DATABASE_URL`.
- Onde cada coisa vai no backend: rota em `rotas/`, query em
  `repositorio/`, conta e julgamento em `dominio/` (modulo puro, sem sessao
  e sem HTTP), tabela em `models/`, contrato em `schemas/`. `main.py` so
  monta o app -- nao ponha rota nem regra nele.
- Permissao nova: entre em `ACOES` e na matriz de `dominio/papeis.py`, e a
  rota chama `chamador.exigir("acao")`. Nunca escreva `if papel == "admin"`
  numa rota -- regra espalhada diverge, e o teste percorre a matriz.
- A dependencia aponta so para baixo: `rotas/` chama `repositorio/` e
  `dominio/`; `repositorio/` nao levanta `HTTPException` (devolve `None`,
  `False` ou `(valor, erro)`); `dominio/` nao importa nenhum dos dois.
- Em `rotas/tasks.py`, `/tasks/contagem-por-bloco` tem de ficar declarada
  ANTES de `/tasks/{task_id}`, senao o caminho literal cai no parametro.
- Tool nova: funcao em `falange_mcp/tools.py` + citar em `TOOLS` no
  `falange_mcp/server.py`. Registre a permissao dela no
  `.claude/settings.json`: `allow` para leitura e escrita comum, `ask` se
  for destrutiva (como `apagar_task`).
- Portas nesta maquina: backend 8010, MCP SSE 8765, frontend 3010, Postgres
  5434 (8000, 3000, 5432 e 5433 sao de outros projetos). Sandbox: backend
  8011, Postgres 5435. Estavel (`.env.estavel`): Postgres 5436, backend
  8020, MCP 8775, tela 3020. As portas do compose vem do env (`PORTA_DB`,
  `PORTA_BACKEND`, `PORTA_MCP`, `PORTA_FRONTEND`), com as de desenvolvimento
  como padrao.
- A estavel so muda por `python scripts/estavel.py atualizar <tag>`: nunca
  suba o compose dela na mao com o codigo desta copia.
