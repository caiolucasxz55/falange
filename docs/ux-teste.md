# Falange - teste de usabilidade (U6)

Roteiro do teste com alguem que nunca usou o Falange, a ultima parte da
etapa U6 de `docs/ux.md`. A reforma (U1 a U5) esta pronta; este teste diz o
que ainda trava quem chega sem ajuda. As tabelas abaixo ficam em branco ate
o teste; cada travamento vira task depois, no backlog real.

## Quem e quantos

- 3 a 5 pessoas que **nunca** usaram o Falange. Dev ou lead de outro time
  serve; quem ajudou a construir, nao.
- Uma de cada vez, uns 30 minutos cada.

## Preparacao (antes de cada pessoa)

- [ ] Uma instancia de pe (a estavel ou a de desenvolvimento) e uma conta
      de papel **dev** para a pessoa, com a senha anotada num papel.
- [ ] Um projeto com tasks de verdade, contendo:
      - pelo menos uma task **bloqueada** por outra (tarefa 3);
      - tasks abertas com prioridade variada, para a faixa "Proxima
        sugerida" ter o que sugerir (tarefa 4);
      - um **marco com data**, com tasks dentro (tarefa 6).
- [ ] Um cliente de IA com MCP instalado na maquina (o Claude Code serve),
      para a tarefa 5 poder ir ate o "ultimo uso: agora".
- [ ] **Tarefa 2:** hoje a tela nao cria criterio de aceite (a Nova task nao
      tem o campo; so o MCP cria). Antes do teste, decida: ou a Nova task
      ganha os criterios, ou a tarefa 2 vira "criar uma task" e os criterios
      ficam para outra rodada. Sem isso a pessoa trava por falta de funcao,
      nao de usabilidade, e o teste nao diz nada.
- [ ] O navegador limpo (janela anonima): sem sessao, sem "Minhas" lembrado,
      sem a lista de primeiros passos escondida.
- [ ] Um cronometro e esta folha impressa, ou aberta em outra tela.

## Regras para quem conduz

- Leia o enunciado da tarefa como esta escrito, e so ele. Nao aponte, nao
  diga o nome do botao, nao explique o conceito.
- Peca para a pessoa **pensar em voz alta**. Anote as frases como ela disse,
  mesmo as que parecem bobas ("onde fica...?", "achei que isso fosse...").
- Se ela perguntar, devolva: "o que voce faria se eu nao estivesse aqui?".
- Limite de **5 minutos** por tarefa. Passou, anote "nao", diga que esta
  tudo bem, e siga para a proxima.
- Tempo: do fim da leitura do enunciado ate a pessoa dizer que terminou (ou
  ate o limite).

Como anotar "Conseguiu": **sim** (sozinha, sem hesitar muito), **com
dificuldade** (chegou, mas errou caminho ou parou para pensar mais de 30s)
ou **nao** (desistiu ou estourou os 5 minutos).

## As 6 tarefas

### Tarefa 1 - entrar e achar o projeto

Enunciado: "Voce recebeu esta conta. Entre e abra o projeto **<nome do
projeto>**."

Ponto de partida: a tela de entrada. Conta como conseguiu: o board aberto,
com o nome do projeto no seletor da barra lateral.

| Pessoa | Conseguiu | Tempo | Onde travou | O que disse |
|---|---|---|---|---|
| P1 | | | | |
| P2 | | | | |
| P3 | | | | |
| P4 | | | | |
| P5 | | | | |

### Tarefa 2 - criar uma task com 2 criterios

Enunciado: "Crie uma task para 'mostrar a data da ultima atualizacao no
rodape', com dois criterios de aceite: como se sabe que ela ficou pronta."

Ponto de partida: o board. Conta como conseguiu: a task nova no board, com
os 2 criterios (o card mostra "0/2 criterios"). Veja a nota da preparacao:
sem o campo na tela, esta tarefa precisa mudar antes do teste.

| Pessoa | Conseguiu | Tempo | Onde travou | O que disse |
|---|---|---|---|---|
| P1 | | | | |
| P2 | | | | |
| P3 | | | | |
| P4 | | | | |
| P5 | | | | |

### Tarefa 3 - descobrir por que uma task esta bloqueada

Enunciado: "A task **#<numero da bloqueada>** esta parada. Descubra por que,
e o que precisa acontecer para ela andar."

Ponto de partida: o board. Conta como conseguiu: a pessoa diz de qual task
ela depende (a faixa "Depende de #x" no card, ou a frase de dependencias no
painel de detalhe) e que essa outra precisa ser concluida.

| Pessoa | Conseguiu | Tempo | Onde travou | O que disse |
|---|---|---|---|---|
| P1 | | | | |
| P2 | | | | |
| P3 | | | | |
| P4 | | | | |
| P5 | | | | |

### Tarefa 4 - achar o que fazer a seguir

Enunciado: "Voce acabou de chegar e quer pegar a proxima coisa para fazer.
Qual seria, e por que?"

Ponto de partida: o board. Conta como conseguiu: a pessoa aponta a "Proxima
sugerida" (ou uma das outras opcoes) e diz o motivo que a tela da para ela.

| Pessoa | Conseguiu | Tempo | Onde travou | O que disse |
|---|---|---|---|---|
| P1 | | | | |
| P2 | | | | |
| P3 | | | | |
| P4 | | | | |
| P5 | | | | |

### Tarefa 5 - conectar a IA

Enunciado: "Voce usa o Claude no dia a dia. Faca ele trabalhar neste
projeto."

Ponto de partida: o board. Conta como conseguiu: o token gerado, a
configuracao colada no cliente e, depois de uma pergunta ao Claude, o passo
3 de "Conectar sua IA" (em Time) mostrando "ultimo uso: agora". Sem o
cliente instalado, vale ate copiar a configuracao: anote que parou ali.

| Pessoa | Conseguiu | Tempo | Onde travou | O que disse |
|---|---|---|---|---|
| P1 | | | | |
| P2 | | | | |
| P3 | | | | |
| P4 | | | | |
| P5 | | | | |

### Tarefa 6 - ver se um marco vai chegar a tempo

Enunciado: "O time prometeu a entrega **<nome do marco>** para **<data>**.
Vai dar tempo?"

Ponto de partida: o board. Conta como conseguiu: a pessoa chega na Evolucao
(ou no war room do marco) e responde com o veredito da previsao (no prazo,
em risco, atrasado) e a conta que a tela mostra.

| Pessoa | Conseguiu | Tempo | Onde travou | O que disse |
|---|---|---|---|---|
| P1 | | | | |
| P2 | | | | |
| P3 | | | | |
| P4 | | | | |
| P5 | | | | |

## No fim de cada pessoa (2 minutos)

- "O que foi mais facil?" e "Onde voce se sentiu perdido?" - anote as
  palavras dela.
- "Tinha alguma palavra na tela que voce nao entendeu?" (estimativa,
  calibracao, evidencia, autonomia...) - anote quais, e se ela achou o "?".

## Depois do teste

- Cada linha com "com dificuldade" ou "nao" vira uma task no backlog real,
  com a tarefa, onde a pessoa travou e o que ela disse, nas palavras dela.
  Duas pessoas travando no mesmo lugar e prioridade alta.
- O que ninguem conseguiu vem antes do que foi so lento.
- Guarde esta folha preenchida junto do resultado: e a base para repetir o
  teste depois das correcoes e comparar.
