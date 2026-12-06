# Diretrizes e Regras de Desenvolvimento do Projeto Wingene

## Regra Obrigatória Pré-Commit (Sincronização de Metadados, Tags e JSONs)

**ANTES de executar qualquer `git commit` ou `git push` neste repositório**, o agente **Antigravity DEVE obrigatoriamente ler e executar integralmente** o procedimento descrito em:

- [`_aux/sync_json_from_index.md`](./_aux/sync_json_from_index.md)

Isso garante que:
1. Todos os arquivos `_data/*.json` (`wingene`, `cascudo`, `cronicas`, `ipes`, `poesias`, `reflexoes`) estejam sincronizados com os respectivos `index.md` e frontmatters `.md`.
2. Qualquer artigo, crônica, poesia, reflexão ou post em `_posts/*.md` sem `description` ou `tags` receba metadados gerados diretamente pelo Antigravity seguindo o tom autoral do site (sem depender de `GEMINI_API_KEY` ou do antigo script Node).
3. As tags e descrições de `_data/*.json` estejam sincronizadas de volta com os frontmatters YAML dos arquivos `.md`.
4. Todos os arquivos `.json` e `.md` atualizados sejam incluídos no staging (`git add`) antes do commit.

## Gerenciamento de Tags e Metadados

1. **Diretivas Editoriais**: Sempre que criar, revisar ou refatorar descrições e tags em posts, crônicas, poesias, ensaios ou reflexões, seguir rigorosamente as diretivas de `_aux/sync_json_from_index.md` (e, para consolidação em massa de taxonomia, a lista master de `_aux/refatorar_todas_as_tags.js`).
2. **Limite Global**: O catálogo de tags do site deve permanecer denso e coeso, respeitando o limite máximo de **36 tags únicas** no total.
3. **Normalização**: Seguir a convenção exata de capitalização e acentuação padrão (ex.: `"Vida"`, `"Atenção"`, `"Decisões"`, `"Valores"`, `"Imperfeições"`, `"Sistema GENE"`, `"Método VIDA"`, `"Futuro Ancestral"`).
