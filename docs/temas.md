# Falange - temas (depois de docs/visual.md)

So comeca depois que `docs/visual.md` estiver entregue. O mecanismo ja
existe ao fim dele: tokens como variaveis CSS, sobrescritas por seletor, e
`checar-cores` medindo o contraste. Tema novo = um conjunto de variaveis,
nao componente novo.

As paletas sao escolhidas pelo Caio. Onde diz "a definir", nao invente:
pergunte.

## Mecanismo
- `[data-tema="<nome>"]` no `<html>`, sobrescrevendo os mesmos tokens do
  Brasa. O war room continua com `[data-modo]` e tem de funcionar em todo
  tema (cada tema define tambem a sua variante war room ou herda a do
  Brasa).
- Preferencia por pessoa: `usuario.tema` no backend (migration + rota em
  `/eu`), com "automatico" seguindo `prefers-color-scheme`. Sem login, fica
  guardada no navegador.
- Aplicar o tema antes da pintura (script inline no layout), para a tela
  nao piscar no tema errado.
- `checar-cores` passa a verificar os pares de TODOS os temas.

## Temas
1. **Brasa escuro** - versao escura do principal, derivada dos tokens do
   war room, com o board legivel por horas (menos saturacao nas
   superficies).
2. **Good vibes** - o modo tranquilo da ideia original. Paleta: a definir.
   - Player lo-fi opcional, com arquivos locais em `public/lofi/` que o
     time coloca (sem streaming externo, coerente com o principio
     interno). Desligado por padrao, sem autoplay, volume lembrado.
   - Menos alerta na tela: avisos aparecem num resumo, nao como faixa.
3. **Alto contraste** - meta AAA (7.0) em todo texto, bordas mais
   grossas, sem textura de fundo.
4. **Seguro para daltonismo** - as quatro prioridades e as quatro
   regioes do war room distinguiveis por luminancia, nao so por matiz.
   Paleta: a definir.

## Extras do war room
- Sons locais opcionais (conquista, regiao tomada), desligados por padrao.
- Replay da campanha: a linha do tempo dos eventos animada no mapa, do
  inicio do marco ate hoje.
- Fim de marco: tela de encerramento com o mapa final, o % sem prova e as
  fortalezas que mais travaram, como retrospectiva.

## Checklist de cada tema
- Todos os tokens preenchidos (o `checar-cores` acusa o que faltar).
- Contraste aprovado no `checar-cores`.
- Captura do board, do card bloqueado e do war room, para revisao.
