# STAGE SELECT — plano

> Pasta do projeto: `stage-select/`. O protótipo continua em `../torre-de-musgo/`
> (`index.html`), a
> prova de conceito: uma foto fixa virou um palco de luta com 7 camadas de parallax.

## A ideia em uma frase

Você sobe qualquer imagem e ela vira um cenário de game em pixel art, em camadas
que se mexem em velocidades diferentes, com vida própria (nuvens, água, vapor,
plateia), pronto para ver, gravar como GIF ou levar para um engine.

## O que o protótipo já provou

| Etapa | Como foi feito na Torre de Musgo | O que falta para qualquer imagem |
|---|---|---|
| Resolução | 384×224 fixo | presets (CPS, Neo Geo, SNES, Mega Drive, Game Boy) |
| Paleta | k-means de 24 cores + empurrão de matiz | presets de console, quantidade ajustável, OKLab |
| Separar o céu | flood fill por cor clara e pouco saturada | funcionar com céu escuro, noite, interior sem céu |
| Camadas | 1 camada da foto + 6 pintadas por código | cortar a própria foto em várias camadas por profundidade |
| Alargar o palco | laterais de musgo pintadas na paleta | pintura das laterais que combine com qualquer cena |
| Chão | lajes procedurais com line-scroll | chão tirado da base da foto, ou texturas por tema |
| Vida | vapor, gotas, cipós, esporos, plateia em posições fixas | colocar automático + editor para ajustar |

## Como vai funcionar (pipeline)

1. **Entrada.** Arrastar, colar ou escolher arquivo. Tudo roda no navegador, a
   imagem nunca sai da máquina.
2. **Profundidade.** Dois modos:
   - *Rápido* (padrão): heurísticas do protótipo — céu por flood fill, posição
     vertical, luminância, saturação, bordas.
   - *Profundo* (opcional, carregado sob demanda): modelo de profundidade monocular
     pequeno (Depth Anything V2 Small) via onnxruntime-web com WebGPU, ~25 MB.
     Gera o mapa de profundidade que corta a imagem em N camadas.
3. **Corte em camadas.** 3 a 6 faixas de profundidade, cada uma com máscara
   limpa (sem pixels soltos) e contorno. Os buracos que ficam atrás de uma
   camada cortada são preenchidos (difusão de borda + textura copiada da vizinhança).
4. **Pixelização.** Reduz para a resolução escolhida, extrai a paleta (ou aplica
   a de um console), dithering (nenhum, Bayer, Floyd–Steinberg), luz de contorno
   no alto das formas.
5. **Montagem do palco.** Alarga cada camada para cobrir o curso da câmera
   (espelho suave + pintura procedural nas cores da cena), gera o chão em
   line-scroll e a moldura da frente.
6. **Vida.** Detecção simples por cor e região: céu → nuvens e pássaros; água →
   brilho por ciclo de paleta; vegetação → balanço; luzes → piscar; mais
   partículas a escolher (chuva, neve, vapor, esporos, faíscas) e plateia.
7. **Saída.** Ver em tela cheia, gravar loop, exportar camadas.

## Gêneros (templates)

- **Luta** (primeiro): câmera horizontal curta, chão em line-scroll, plateia.
- **Side-scroller**: camadas que repetem sem emenda, loop infinito.
- **Shmup vertical**: rolagem de cima para baixo, camadas empilhadas.
- **Beat 'em up**: corredor longo com chão largo (depois).

## Editor

- Lista de camadas com velocidade, ligar/desligar, ordem (já existe no protótipo).
- Limiares de profundidade arrastáveis sobre um histograma.
- Pincel de máscara para corrigir o que foi para a camada errada.
- Colocar emissores (vapor, cachoeira, fogo) clicando na cena.
- Personagem de teste andando e pulando, para sentir a escala do palco.
- Desfazer/refazer, projeto salvo no navegador.

## Exportação

- GIF e MP4/WebM em loop (WebCodecs).
- PNG de cada camada + JSON com velocidades e emissores.
- Cena pronta para Godot (`ParallaxBackground`) e Phaser.
- HTML único autônomo para publicar o cenário.

## Tecnologia

- HTML + JS puro em módulos, Canvas 2D para desenhar, Web Workers para o
  processamento pesado (k-means, dithering, máscaras). Sem build, como os outros
  projetos.
- onnxruntime-web só no modo profundo, carregado sob demanda.
- Site estático no GitHub Pages.
- Testes em Node para as funções puras (paleta, dithering, máscaras), com imagens
  de amostra fixas e resultados comparados por hash.

## Fases

| Fase | Entrega | Pronto quando |
|---|---|---|
| 0 — Base | repo, upload, pipeline do protótipo separado em módulos, 6 imagens de teste (paisagem, cidade, interior, noite, praia, floresta) | qualquer imagem vira o palco da Torre de Musgo sem quebrar |
| 1 — Laboratório de pixel | presets de resolução e paleta, 3 dithers, antes/depois | as 6 imagens leem como jogo nos 5 presets |
| 2 — Camadas | heurística generalizada + modo profundo, preenchimento de buracos, pincel de máscara | 4+ camadas limpas nas 6 imagens |
| 3 — Palco de luta | alargamento, chão, moldura, câmera, personagem de teste | template de luta completo |
| 4 — Vida | detecção automática + partículas + ciclo de paleta + plateia | cada imagem de teste ganha animação sem ajuste manual |
| 5 — Mais gêneros | side-scroller em loop, shmup vertical | os 3 templates funcionam com as 6 imagens |
| 6 — Exportação e lançamento | GIF/vídeo, PNG+JSON, Godot, Pages com galeria de exemplos | site no ar com GIFs |

## Riscos

- **Profundidade em fotos difíceis** (interiores, fotos de tela com reflexo,
  como a da Torre de Musgo): o pincel de máscara é a saída manual.
- **Buracos atrás das camadas**: preenchimento simples pode ficar visível;
  a câmera curta do template de luta esconde a maior parte.
- **Peso do modelo** no celular: por isso o modo rápido é o padrão.
- **Direitos de imagem**: a ferramenta roda local e não publica nada; os
  sprites (plateia, personagem de teste) são genéricos e nossos, sem copiar
  jogo existente.

## Decisões

1. Nome: **STAGE SELECT** (escolhido em 2026-12-15).
2. Idioma do site e da interface: inglês, como os últimos projetos (padrão assumido; dá para mudar).
3. Modo profundo com modelo de IA: continua previsto para a Fase 2, opcional.

## Status

- **Fase 0 — feita.** Pipeline separado em `src/core/` (puro, testado em Node) e
  `src/stage.js` + `src/render.js` (navegador). Upload por arquivo, arrastar ou colar.
  Testado com 6 imagens locais (`samples/README.md`): todas viram palco em 80–120 ms.
  Mudanças em relação ao protótipo: céu achado por crescimento de região (funciona
  à noite), laterais feitas espelhando a própria imagem em vez de pintura procedural,
  rampas de cor tiradas das bordas e da base da imagem.
- **Fase 1 — feita.** Laboratório de pixel: 6 presets (Free, CPS-1, Neo Geo, SNES,
  Mega Drive, Game Boy) com resolução, profundidade de cor por canal e número de
  cores; pontilhado nenhum / ordenado / difusão (Floyd–Steinberg); controle de
  cores (2–64); comparação cor real × console com divisória arrastável; escolhas
  lembradas no navegador. Mudança de arquitetura: as camadas são montadas em cor
  real, uma **paleta única** sai de dois quadros de referência, cada camada é
  quantizada com o pontilhado preso a ela, e todo quadro final é remapeado para
  a paleta. Verificado: nas 36 combinações (6 imagens × 6 presets) todo pixel da
  tela está na paleta e na grade de bits do hardware; 20–230 ms por montagem.
  Os presets imitam o visual de cada máquina, não são emulação exata.
- **Fase 2 — feita.** A imagem vira de 2 a 5 camadas por profundidade, cada uma
  com sua velocidade (longe 0,40× → perto 0,62×). Profundidade **rápida**
  (altura, névoa e nitidez, suavizada respeitando as bordas) ou **modelo de IA**
  (Depth Anything V2 Small via transformers.js 4.3.2, 27 MB baixados uma vez do
  Hugging Face, a imagem não sai da máquina; ~2,3 s por imagem). Cortes nos vales
  do histograma; pedaços pequenos juntados ao vizinho; buracos atrás de cada
  camada preenchidos por push-pull com interpolação bilinear. Editor com pincel
  (céu ou camada), desfazer e limpar; edições guardadas em 320×192 e válidas em
  todos os presets. Verificado: 6 imagens × 4 camadas nos dois modos, todas com as
  4 camadas preenchidas; 72 montagens extras sem erro; 21 testes em Node.
- **Fase 3 — feita.** Template de luta completo: dois lutadores de teste
  originais (desenhados por código, cores tiradas da paleta do palco, ~96 px
  em 224 linhas e proporcionais nos outros presets) com andar, pular, agachar,
  soco e chute, acerto com recuo, faísca, KO e reinício. Ficam no chão na
  mesma velocidade da linha do chão sob os pés, presos às bordas do palco e a
  uma tela de distância, sempre virados um para o outro. A câmera segue o meio
  dos dois. HUD com barras de vida, relógio e nomes. Controle por teclado
  (setas ou WASD, J soco, K chute), botões na tela e gamepad; parado por 8 s,
  o CPU assume (modo demonstração). Botões para desligar lutadores e HUD.
  Verificado: 29 testes em Node (física, alcance dos golpes, soco passa por
  cima de quem agacha, limites, câmera em todos os presets, poses com pés no
  chão e ossos do tamanho certo); no navegador, controle, acerto, câmera e
  Game Boy.
- **Fase 4 — feita.** O cenário ganha vida sozinho. A imagem é lida em
  busca de água (ondulação horizontal repetida, abaixo do horizonte), plantas
  (verde com textura, ou capim de qualquer cor pela textura vertical das
  folhas) e luzes (pontos pequenos muito mais claros que o entorno). As
  camadas da imagem viram 8 quadros a 8 fps: água cicla pela própria rampa de
  cores da paleta, plantas balançam um pixel, luzes piscam; todo pixel continua
  na paleta. Clima automático pela cena (noite → vagalumes e estrelas, muito
  verde → folhas, céu quente → brasas, senão poeira) ou escolhido: nenhum,
  poeira, chuva, neve, folhas, brasas, vagalumes. A plateia pula quando um golpe
  acerta. Painel "Life" mostra o que foi achado. Verificado: 36 testes em Node;
  no navegador, 6 imagens × 6 presets × 8 climas (288 quadros) sem erro e todos
  na paleta; água achada só no litoral (névoa, cristas e capim noturno ficam de
  fora); capim noturno balança (~10 mil pixels mudam por quadro).
- **Fase 5 — feita.** Três modelos (seletor "Genre"). **Side-scroller:**
  as camadas da foto viram faixas que se repetem sem espelhar — o fim de cada
  faixa se mistura com o começo por pontilhado ordenado, então não há emenda
  nem simetria; morros e chão espelham. A câmera anda para sempre e um corredor
  de teste (o lutador visto de lado) corre e pula sozinho ou pelo teclado.
  **Shmup vertical:** tela em pé (224×384 no CPS, altura e largura trocadas em
  cada preset), as camadas de profundidade empilhadas e rolando para baixo em
  velocidades próprias, recortadas pixel a pixel e repetidas com a mesma
  mistura, com nuvens pontilhadas por cima e uma nave original de teste que
  voa e atira (piloto automático quando ninguém mexe). Clima e vida funcionam
  nos três. Verificado: 43 testes em Node (cobertura das faixas em qualquer
  posição, rolagem contínua, câmera do corredor, nave e piloto automático); no
  navegador, 6 imagens × 6 presets × 2 novos gêneros × 4 posições (288
  quadros) sem erro e todos na paleta; diferença na emenda do mesmo tamanho que
  entre colunas vizinhas quaisquer.
- **Fase 6 — feita.** Exportação: GIF (codificador próprio com a paleta do
  palco, sem pontilhado extra) e vídeo WebM gravados do que está na tela, de 1×
  a 4×; pacote .zip com cada camada em PNG (camadas animadas como folhas de
  quadros), `stage.json`, cena do Godot 4.3+ (`Parallax2D`), cena do Phaser 3 e
  o HTML único; o chão em line-scroll vira faixas finas, cada uma com seu fator.
  Lançamento: três imagens de exemplo pintadas por código (`examples/`, lago,
  porto à noite, ruínas ao pôr do sol), que exercitam água, luzes, capim e céu
  quente; README com capturas dos três gêneros; site estático pronto para o
  GitHub Pages (branch `main`, pasta raiz). Ajustes que os exemplos pediram:
  céu em degradê longo (pôr do sol) agora entra inteiro, cor perto do topo não
  atravessa borda forte, e capim por textura precisa não ser escuro. Verificado:
  48 testes em Node (GIF ida e volta com paletas de 2 a 64 cores, ZIP aberto pelo
  `unzip` do sistema, CRC); o navegador decodifica o GIF com 0 pixels
  diferentes e lê os 4 quadros; o Godot 4.7 carrega a cena exportada com os
  fatores, repetições e a animação certos; o HTML único toca sozinho só com as
  cores da paleta; 9 imagens × 6 presets × 3 gêneros (162 quadros) e 36
  pacotes sem erro, todos na paleta. O Phaser não foi testado num jogo de verdade.
- **Site: guia e estudos — feito (2026-12-16).** Guia "How it works"
  (`guide/`, em formato de wiki com sumário: presets, céu, paleta e pontilhado,
  camadas, a conta do parallax, chão linha a linha, vida, gêneros, exportação,
  app × estudo, limites). Seção "Studies" (`studies/`) com estudos feitos à mão,
  um por foto, sobre um kit comum (`studies/kit.js`): 01 Torre de Musgo (o
  protótipo, portado e traduzido), 02 Beach base (vista aérea com parallax
  linha a linha, ondas e espuma, nave da foto apagada e trocada por uma
  original), 03 Landing (motores que giram e pulsam, faíscas, neblina, laterais
  de rocha pintadas), 04 Fern hollow (side-scroller sem fim, vagalumes, orvalho,
  o olho que pisca). Torre de Musgo virou exemplo no app
  (`studies/moss-tower/source.jpg`). Ícone em pixel (`icon.svg` + PNGs) e imagem
  de compartilhamento (`og.png`, 1200×630) com Open Graph e Twitter em todas as
  páginas. As fotos dos estudos são fotos da tela de uma TV; legendas e cursor
  saíram no recorte.
- Limites conhecidos: nuvem clara colada na borda fica como parte da imagem;
  chão é sempre de lajes; processamento ainda na thread principal;
  no preset Mega Drive a grade de 9 bits junta cores e sobram 10–15 das 24 pedidas;
  a profundidade rápida erra objetos altos e próximos (o capim da foto noturna),
  o modo IA acerta; os lutadores não têm defesa nem golpes especiais (são só
  para sentir a escala); mar calmo e liso não é reconhecido como água; prédios tão escuros quanto o
  topo do céu noturno viram céu; GIFs ficam grandes (~1,4 MB por segundo a 2×);
  clima, plateia e personagens não vão para o pacote de camadas; no shmup a foto continua vista
  de lado (não vira vista de cima) e a repetição vertical é visível; textura
  vertical de rocha às vezes balança como planta; o preenchimento é liso, sem textura, e aparece quando a
  câmera revela muito; o modelo roda na thread principal (a página para ~2 s).

## Opções de nome

- **STAGE SELECT** — a tela de escolha de fase dos arcades; você "seleciona" a sua foto como fase.
- **BACKLOT** — o terreno do estúdio onde ficam os cenários; foto entra, cenário sai.
- **PARALLAX PRESS** — prensa que achata a foto em camadas.
- **LAYER CAKE** — a imagem fatiada em camadas.
- **INSERT STAGE** — trocadilho com "insert coin".
- **DEPTH CHARGE** — a profundidade da foto carregando o cenário.
- **SCROLLWORK** — rolagem + ornamento.
- **CENÁRIO** — direto, em português.
