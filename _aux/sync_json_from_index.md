# Sincronização de Metadados, Tags e JSONs (Procedimento Pré-Commit)

> **Propósito:** Este documento substitui a execução do script `_aux/sync_json_from_index.js` por um procedimento nativo executado diretamente pelo agente **Antigravity** antes de qualquer `git commit` ou `git push`, sem necessidade de chaves externas (`GEMINI_API_KEY`) ou chamadas de API externas.

---

## 1. Quando Executar

Executar este procedimento **obrigatoriamente antes de qualquer `git commit`** neste repositório, especialmente quando houver criação, edição, remoção ou reordenação de:
- Arquivos `index.md` das seções do site;
- Artigos, crônicas, poesias, reflexões ou contos em `.md`;
- Posts em `_posts/*.md`;
- Arquivos de dados em `_data/*.json`.

Se o usuário solicitar explicitamente reclassificação forçada de tags nos posts (equivalente às antigas flags `--force` / `--force-posts-tags`), regenerar as tags de `_posts/*.md` mesmo quando já preenchidas.

---

## 2. Mapeamento de Seções (`FOLDER_MAP`)

| Chave | Tipo | Pasta de origem | Arquivo JSON de destino |
| :--- | :--- | :--- | :--- |
| `wingene` | Plana | `wingene/` | `_data/wingene.json` |
| `cascudo` | Plana | `o-cascudo-e-outras-historias/` | `_data/cascudo.json` |
| `ipes` | Plana | `ipes-e-tijolos/` | `_data/ipes.json` |
| `poesias` | Plana | `poesias-e-aforismos/` | `_data/poesias.json` |
| `reflexoes` | Plana | `reflexoes/` | `_data/reflexoes.json` |
| `cronicas` | Volumes | `cronicas/` | `_data/cronicas.json` |
| `posts` | Posts | `_posts/` | *(sem JSON; apenas frontmatter `.md`)* |

---

## 3. Fluxo de Execução Passo a Passo

### Passo 1 — Levantar o Catálogo Global de Tags e Auditar Pendências

Antes de editar qualquer arquivo, faça uma varredura rápida (pode usar um comando somente-leitura no terminal ou leitura direta dos arquivos) para:

1. **Coletar todas as tags já existentes no site** (ordenadas alfabeticamente, sem duplicatas e com `trim`):
   - De todos os arquivos `_data/*.json` (tanto `item.tags` quanto `item.stories[].tags` em estruturas de volumes).
   - Do frontmatter YAML (`tags:` em lista `- Tag` ou inline `[Tag1, Tag2]`) de todos os arquivos `*.md` dentro de todas as pastas do `FOLDER_MAP` (varredura recursiva).
2. **Identificar rapidamente o que precisa de atualização**:
   - Divergências entre os links/ordem/títulos/tempos de cada `index.md` e o respectivo `_data/*.json`.
   - Itens ou posts `.md` com `description`/`desc` ausente ou vazia, ou com `tags` ausentes ou vazias.
   - Divergências entre `tags`/`desc` no `_data/*.json` e o frontmatter YAML dos arquivos `.md` correspondentes.

> **Dica de eficiência:** Execute `node _aux/check_sync_needed.js` para uma auditoria somente-leitura instantânea (~40 ms). Se retornar código `0`, todos os `_data/*.json`, `_posts/*.md` e frontmatters já estão completos e sincronizados — nenhuma edição é necessária. Se retornar `1`, o script lista exatamente as pendências a resolver.

---

### Passo 2 — Regras de Leitura dos Arquivos `index.md`

Para cada `index.md` processado, extrair a lista ordenada de itens seguindo estas regras:

1. Reconhecer linhas que contenham links Markdown no formato:
   ```markdown
   ### 📄 [Título do Texto](./slug-do-texto.html) <span class="word-count">[5 min]</span>
   ```
   *(O prefixo `##`/`###`, o emoji `📄`, o prefixo `./` e o `<span>` com tempo em minutos são opcionais.)*
2. Extrair de cada linha válida:
   - **`title`**: texto dentro de `[...]`.
   - **`rawPath`**: caminho dentro de `(...)`.
   - **`time`**: tempo de leitura dentro do `<span>` (ex.: `5 min`), quando presente.
   - **`slug`**: último segmento de `rawPath`, removendo a extensão `.html` ou `.md` (case-insensitive).
   - **`filename`**:
     - Seções planas: `<slug>.html`
     - `cronicas`: `<pasta-do-volume>/<slug>.html` (sem barra dupla)
3. **Ignorar** qualquer link cujo `slug` seja vazio ou `index`, ou cujo `rawPath` comece com `http` ou `#`.
4. **Descrição inline do `index.md`**: se a linha imediatamente seguinte à linha do link não for vazia e **não** começar com `#`, `<`, `[`, `-`, `*` ou `---`, tratá-la como descrição candidata (`indexItem.desc`).

---

### Passo 3 — Localização do Arquivo `.md` Correspondente ao `slug`

Para localizar o arquivo Markdown de um item dentro da pasta da seção (ou da pasta do volume, no caso de `cronicas`), verificar nesta ordem de prioridade:

1. `<pasta>/<slug>.md`
2. `<pasta>/<slug>/index.md`
3. `<pasta>/<slug>/<slug>.md`
4. Qualquer arquivo diretamente em `<pasta>` cujo nome coincida com `<slug>.md` ignorando maiúsculas/minúsculas.

---

### Passo 4 — Sincronizar Seções Planas (`wingene`, `cascudo`, `ipes`, `poesias`, `reflexoes`)

Para cada seção plana onde tanto `_data/<chave>.json` (array JSON válido) quanto `<pasta>/index.md` existam e contenham itens:

1. Indexar os objetos existentes do JSON pelo campo `id` (ou `filename` sem `.html`).
2. Reconstruir o array **na ordem exata** dos itens extraídos de `<pasta>/index.md`:
   - `number`: posição sequencial começando em `1` (`1, 2, 3, ...`).
   - Se o `slug` já existir no JSON, **preservar** todas as propriedades extras já cadastradas (como `subtitle`, `category`, etc.) e atualizar `number`, `title` (se presente no `index.md`) e `filename`.
   - Se o `slug` for novo, criar o objeto base:
     ```json
     {
       "id": "<slug>",
       "number": 1,
       "title": "<título>",
       "time": "<tempo ou '1 min'>",
       "filename": "<slug>.html",
       "desc": "<descrição do index.md ou ''>"
     }
     ```
3. **Reconciliar com o frontmatter YAML do `.md`** (quando o arquivo existir):
   - **`tags`**: se o item no JSON ainda não tiver `tags` (ausente ou lista vazia) e o frontmatter tiver `tags` não vazias, copiar `meta.tags` para o item.
   - **`desc`**: se o frontmatter tiver `description` ou `desc`, esse valor **prevalece** em `item.desc`. Caso contrário, se `item.desc` estiver vazio e o `index.md` tiver descrição, usar `indexItem.desc`.
   - **`time`**: se o frontmatter tiver `reading_time`, definir `item.time = "<reading_time> min"`. Caso contrário, se o `index.md` informar `time`, usar `indexItem.time`.
   - Se o `.md` não existir: preencher `desc` e `time` com os dados do `index.md` apenas se estiverem vazios no JSON.
4. **Preencher metadados faltantes (Geração Editorial pelo Antigravity)**:
   - Se `item.desc` estiver vazio/ausente **ou** `item.tags` estiver vazio/ausente, e o `.md` possuir corpo de texto:
     - Ler o título e o corpo do artigo (considerando o conteúdo completo ou ao menos os primeiros ~3.500 caracteres).
     - Redigir **apenas** os campos faltantes (`desc` e/ou `tags`) seguindo rigorosamente a **Seção 8 (Diretrizes Editoriais)**.
     - Atualizar `item.desc` / `item.tags` no JSON.
     - Adicionar eventuais novas tags ao catálogo global em memória para os próximos itens.
     - Gravar os campos gerados no frontmatter YAML do `.md` correspondente (ver **Seção 9**).
5. **Salvar `_data/<chave>.json`** com indentação de **2 espaços** e quebra de linha final (`\n`), somente se o conteúdo tiver mudado.

---

### Passo 5 — Sincronizar Seção por Volumes (`cronicas`)

Para `_data/cronicas.json` (array de objetos de volume):

1. Iterar sobre cada volume que possua o array `stories`.
2. Determinar a pasta relativa do volume: `volume.folder` (removendo barra `/` final) ou `volume.id`.
3. Ler `cronicas/<volFolderRel>/index.md`. Se não existir ou não contiver itens, pular o volume.
4. Indexar os itens existentes de `volume.stories` pelo `id` (ou nome base do `filename` sem `.html`).
5. Reconstruir `volume.stories` na ordem do `index.md` do volume:
   - Preservar campos extras dos itens existentes ou criar objeto novo:
     ```json
     {
       "id": "<slug>",
       "title": "<título>",
       "time": "<tempo ou '1 min'>",
       "filename": "<volFolderRel>/<slug>.html",
       "desc": "<descrição do index.md ou ''>"
     }
     ```
   - Atualizar `title` e garantir `filename = "<volFolderRel>/<slug>.html"` (não adicionar campo `number`).
   - Aplicar exatamente as mesmas regras de reconciliação com frontmatter `.md` e geração editorial de `desc`/`tags` faltantes descritas no **Passo 4**.
6. Atualizar `volume.stories` com a nova lista e atualizar `volume.count` com a quantidade total de histórias (`newStories.length`).
7. **Salvar `_data/cronicas.json`** com indentação de **2 espaços** e quebra de linha final (`\n`), somente se houver alterações.

---

### Passo 6 — Processar Posts em `_posts/`

1. Listar todos os arquivos `*.md` dentro de `_posts/` em ordem alfabética (ignorando `index.md`).
2. Para cada arquivo:
   - Ler o frontmatter YAML e o corpo (`body`).
   - Obter `title`: usar `meta.title`; se ausente, derivar do nome do arquivo removendo `.md`, removendo o prefixo `YYYY-MM-DD-` e substituindo `-` por espaços.
   - Verificar se precisa de atualização:
     - `needsDesc`: ausência de `description` e `desc` no frontmatter.
     - `needsTags`: ausência/vazio de `tags` no frontmatter (ou sempre `true` em modo de reclassificação forçada).
   - Se `(needsDesc || needsTags)` e houver corpo de texto:
     - Redigir os metadados faltantes seguindo a **Seção 8 (Diretrizes Editoriais)**.
     - Atualizar apenas os campos necessários no frontmatter YAML do post (ver **Seção 9**).
     - Incorporar eventuais novas tags ao catálogo global em memória.

---

### Passo 7 — Sincronização Reversa: `_data/*.json` → Frontmatter `.md`

*(Equivalente à etapa final do script que invocava `_aux/sync_tags_from_json.js`.)*

Para garantir consistência bidirecional entre os JSONs e os arquivos Markdown das seções (`wingene`, `cascudo`, `cronicas`, `ipes`, `poesias`, `reflexoes`):

1. Percorrer todos os itens com `tags` em `_data/*.json` (incluindo `stories` em `cronicas.json`).
2. Localizar o `.md` correspondente (por `filename` com `.html` → `.md`, por `<id>.md`, ou busca recursiva case-insensitive na pasta da seção).
3. Garantir que o frontmatter YAML do `.md` contenha exatamente:
   - `description`: igual a `item.desc` (quando `item.desc` existir e não estiver vazio).
   - `tags`: igual à lista `item.tags` (normalizada com `trim` e sem entradas vazias).
4. Atualizar o arquivo `.md` apenas se houver diferença real no frontmatter.

---

### Passo 8 — Staging (`git add`) e Verificação Pré-Commit

1. Executar `git add` em todos os arquivos `_data/*.json` e `*.md` que tenham sido modificados durante este procedimento.
2. Conferir `git status` e verificar que:
   - Todos os JSONs modificados são válidos (JSON bem-formado).
   - Nenhum frontmatter YAML ficou quebrado ou com aspas não escapadas.
   - O número total de tags únicas no site respeita o limite global de **no máximo 36 tags**.
3. Somente após essa validação, prosseguir com o `git commit`.

---

## 8. Diretrizes Editoriais para Geração de Metadados

Sempre que o Antigravity precisar gerar `description` (`desc`) ou `tags` para qualquer artigo, crônica, poesia, reflexão ou post, deve atuar como editor literário e filosófico do site **Wingene**, observando rigorosamente:

### 8.1. Regras para `description` (`desc`)
- **Formato:** 1 única frase em português, com **no máximo 160 caracteres**.
- **Tom:** elegante, poético, denso e filosófico, fiel ao estilo autoral do site.
- **Proibições:** nunca usar linguagem comercial, instrucional genérica ou de marketing (ex.: *"neste artigo você aprenderá..."*, *"descubra como..."*, *"veja dicas de..."*).
- **Objetivo:** capturar a essência temática, existencial ou reflexiva do texto com concisão e expressividade.

**Exemplos reais do site (referência de tom e extensão):**
- *"O espírito não metafísico: a fauna consciente que habita o ecossistema mental e ampara os momentos difíceis."*
- *"A coexistência poética entre os muros rígidos do concreto urbano e a delicada explosão dos ipês floridos."*
- *"Superar a ilusão das telas e do imediatismo virtual para vivenciar o concreto da existência."*
- *"O guia completo do Método VIDA: quatro pilares práticos (Valores, Imperfeições, Decisões, Atenção) para calibrar a bússola ética e construir a eudaimonia diária."*
- *"Sentenças breves e lapidadas sobre ciência, consciência, amor, virtudes, eudaimonia e existência."*
- *"O estado de plenitude silenciosa que floresce na mente desperta."*
- *"Vovô Aurélio mostra a Marcos um precioso relógio de família e revela que o que realmente dá corda e faz a vida funcionar é a nossa atenção."*

### 8.2. Regras para `tags`
- **Quantidade:** entre **3 e 4** tags por texto.
- **Estilo:** palavras-chave curtas, em português, sem numeração, hashtags (`#`) ou símbolos.
- **Limite global:** o catálogo de tags de todo o site deve permanecer coeso e relevante, com o **limite máximo de 36 tags únicas** no total.
- **Prioridade ao catálogo existente:** dar preferência às tags já existentes no site sempre que forem precisas e representativas.
- **Novas tags:** só propor uma nova tag quando expressar o tema com densidade e relevância claramente superiores às opções existentes, sem violar o teto global de 36 tags (se necessário, consolidar sinonímias).
- **Normalização e capitalização padrão (Catálogo Master de 36 tags de referência):**
  - `Atenção`, `Decisões`, `Valores`, `Imperfeições`, `Método VIDA`, `Wingene`, `Sistema GENE`, `Eudaimonia`, `Metaconsciência`, `Propriocepção`, `Presença`, `Consciência`, `Autoconhecimento`, `Silêncio`, `Pausa`, `Ação`, `Hábitos`, `Cotidiano`, `Natureza`, `Contemplação`, `Sensações`, `Euforia`, `Harmonia`, `Resiliência`, `Amor`, `Afeto`, `Família`, `Café`, `Música`, `Arte`, `Tempo`, `Memória`, `Existência`, `Filosofia`, `Sociedade`, `Futuro Ancestral`.
  - Manter acentuação e capitalização exatas (ex.: `"Método VIDA"`, `"Sistema GENE"`, `"Futuro Ancestral"`, `"Atenção"`, `"Decisões"`, `"Valores"`, `"Imperfeições"`).

---

## 9. Padrão de Formatação do Frontmatter YAML

Ao atualizar o frontmatter YAML de qualquer arquivo `.md`:

1. **Preservar intactos** o corpo do texto após o segundo `---` e todas as demais propriedades existentes no frontmatter (`layout`, `title`, `date`, `reading_time`, `pillar`, `semantic_order`, etc.).
2. Se o arquivo não tiver bloco de frontmatter (`--- ... ---`), não injetar frontmatter arbitrariamente sem verificar se o arquivo realmente deveria tê-lo.
3. **`description`**:
   - Atualizar a linha existente que comece com `description:` ou `desc:` (case-insensitive) ou adicionar ao final do bloco YAML.
   - Formatar sempre como:
     ```yaml
     description: "Texto da descrição com eventuais \"aspas\" escapadas."
     ```
4. **`tags`**:
   - Substituir integralmente o bloco `tags:` existente (seja inline `[...]` ou lista multilinha) ou adicionar ao final do bloco YAML.
   - Formatar sempre em lista YAML indentada com 2 espaços:
     ```yaml
     tags:
       - Tag1
       - Tag2
       - Tag3
     ```
   - Caso a lista seja explicitamente vazia na sincronização reversa: `tags: []`.
